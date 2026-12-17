import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { AppError, CreateBookingInput } from "../types";

interface LockedTierRow {
  id: string;
  name: string;
  priceUsd: number;
  totalQuantity: number;
  availableQuantity: number;
}

export class BookingService {
  async getAllTiers() {
    return prisma.ticketTier.findMany({
      orderBy: { priceUsd: "desc" },
    });
  }

  async getRecentBookings(userId?: string) {
    console.log({userId})
    return prisma.booking.findMany({
      where: userId? {userId}: undefined,
      include: { tier: true },
      orderBy: { createdAt: "desc" },
      take: userId? undefined: 20,
    });
  }

  async createBooking(input: CreateBookingInput) {
    const {
      userId,
      userName,
      tierId,
      quantity,
      simulatePaymentFailure,
      idempotencyKey,
    } = input;

    // Generate a fingerprint to detect different requests using the same key.
    const requestHash = createHash("sha256")
      .update(
        JSON.stringify({
          userId,
          userName,
          tierId,
          quantity,
          simulatePaymentFailure: Boolean(simulatePaymentFailure),
        }),
      )
      .digest("hex");

    return prisma.$transaction(
      async (tx) => {
        // Lock requests sharing the same idempotency key.
        await tx.$executeRaw`
  SELECT pg_advisory_xact_lock(
    hashtextextended(${idempotencyKey}, 0)
  )
`;

        // Return the previous response if this request was already processed.
        const existing = await tx.idempotencyKey.findUnique({
          where: { key: idempotencyKey },
        });

        if (existing) {
          if (existing.requestHash !== requestHash) {
            throw new AppError(
              409,
              "IDEMPOTENCY_KEY_REUSED",
              "This idempotency key has already been used with a different request.",
            );
          }

          return {
            statusCode: existing.statusCode,
            body: existing.responseBody,
            replayed: true,
          };
        }

        // Save the response in the same transaction as the booking.
        const saveResponse = async (
          statusCode: number,
          body: Prisma.InputJsonValue,
        ) => {
          await tx.idempotencyKey.create({
            data: {
              key: idempotencyKey,
              requestHash,
              statusCode,
              responseBody: body,
            },
          });

          return { statusCode, body, replayed: false };
        };

        try {
          if (!Number.isInteger(quantity) || quantity < 1) {
            throw new AppError(
              400,
              "INVALID_QUANTITY",
              "Quantity must be an integer of at least 1.",
            );
          }

          // Lock the tier row to prevent concurrent bookings from overselling.
          const rows = await tx.$queryRaw<LockedTierRow[]>`
            SELECT id, name, "priceUsd", "totalQuantity", "availableQuantity"
            FROM "TicketTier"
            WHERE id = ${tierId}
            FOR UPDATE
          `;

          const tier = rows[0];

          if (!tier) {
            throw new AppError(
              404,
              "TIER_NOT_FOUND",
              `Ticket tier '${tierId}' does not exist.`,
            );
          }

          if (tier.availableQuantity < quantity) {
            throw new AppError(
              409,
              "INSUFFICIENT_TICKETS",
              tier.availableQuantity === 0
                ? `${tier.name} tickets are sold out.`
                : `Only ${tier.availableQuantity} ${tier.name} ticket(s) remaining.`,
            );
          }

          // Simulate a declined payment for testing.
          if (simulatePaymentFailure) {
            throw new AppError(
              402,
              "PAYMENT_FAILED",
              "Simulated payment declined. No tickets were booked or charged.",
            );
          }

          const totalPriceUsd = tier.priceUsd * quantity;

          // Decrease inventory and create the booking atomically.
          await tx.ticketTier.update({
            where: { id: tierId },
            data: {
              availableQuantity: { decrement: quantity },
            },
          });

          const booking = await tx.booking.create({
            data: {
              userId,
              userName,
              tierId,
              quantity,
              totalPriceUsd,
              status: "CONFIRMED",
              idempotencyKey,
            },
            include: { tier: true },
          });

          const body = JSON.parse(JSON.stringify({ booking }));

          return await saveResponse(201, body as Prisma.InputJsonValue);
        } catch (err) {
          if (!(err instanceof AppError)) {
            throw err;
          }

          // Cache business errors so retries receive the same response.
          return await saveResponse(err.statusCode, {
            error: {
              code: err.code,
              message: err.message,
            },
          });
        }
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 15000,
        timeout: 10000,
      },
    );
  }
}

export const bookingService = new BookingService();
