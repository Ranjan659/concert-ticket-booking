import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import { v4 as uuidv4 } from "uuid";
import { app } from "../src/index";
import { prisma } from "../src/db";

// WARNING: this suite deletes all bookings and idempotency keys.
// Run it only against a dedicated test database.

async function getVipAvailability() {
  const tier = await prisma.ticketTier.findUnique({ where: { id: "VIP" } });
  return tier?.availableQuantity;
}

function book(body: object, key: string = uuidv4()) {
  return request(app)
    .post("/api/bookings")
    .set("Idempotency-Key", key)
    .send(body);
}

describe("Concurrency, Row-Level Locking & Transactional Idempotency", () => {
  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.idempotencyKey.deleteMany();

    await prisma.ticketTier.upsert({
      where: { id: "VIP" },
      update: { availableQuantity: 5, totalQuantity: 50 },
      create: {
        id: "VIP",
        name: "VIP",
        priceUsd: 100,
        totalQuantity: 50,
        availableQuantity: 5,
      },
    });
  });

  afterAll(async () => {
    await prisma.booking.deleteMany();
    await prisma.idempotencyKey.deleteMany();
    await prisma.ticketTier.update({
      where: { id: "VIP" },
      data: { availableQuantity: 50 },
    });
    await prisma.$disconnect();
  });

  it("prevents double-booking when 25 concurrent users compete for 5 VIP tickets", async () => {
    const responses = await Promise.all(
      Array.from({ length: 25 }, (_, idx) =>
        book({
          userId: `user-${idx + 1}`,
          userName: `Global Fan #${idx + 1}`,
          tierId: "VIP",
          quantity: 1,
        }),
      ),
    );

    const succeeded = responses.filter((res) => res.status === 201);
    const soldOut = responses.filter((res) => res.status === 409);

    expect(succeeded).toHaveLength(5);
    expect(soldOut).toHaveLength(20);
    // 409 is also used for key reuse, so make sure that is not the cause.
    for (const res of soldOut) {
      expect(res.body.error.code).not.toBe("IDEMPOTENCY_KEY_REUSED");
    }

    expect(await getVipAvailability()).toBe(0);
    expect(await prisma.booking.count({ where: { tierId: "VIP" } })).toBe(5);
  }, 25000);

  it("never partially fills an order when buyers compete for multiple tickets", async () => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        book({
          userId: `group-${idx + 1}`,
          userName: `Group Buyer #${idx + 1}`,
          tierId: "VIP",
          quantity: 2,
        }),
      ),
    );

    expect(responses.filter((res) => res.status === 201)).toHaveLength(2);
    expect(responses.filter((res) => res.status === 409)).toHaveLength(8);
    expect(await getVipAvailability()).toBe(1);
    expect(await prisma.booking.count({ where: { tierId: "VIP" } })).toBe(2);
  }, 25000);

  it("rolls back inventory cleanly when payment fails", async () => {
    const res = await book({
      userId: "user-fail",
      userName: "Unlucky Buyer",
      tierId: "VIP",
      quantity: 2,
      simulatePaymentFailure: true,
    });

    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe("PAYMENT_FAILED");
    expect(await getVipAvailability()).toBe(5);
    expect(await prisma.booking.count()).toBe(0);
  });

  it("serializes simultaneous duplicate retries using the same Idempotency-Key", async () => {
    const sharedKey = uuidv4();
    const payload = {
      userId: "user-retry",
      userName: "Tokyo User",
      tierId: "VIP",
      quantity: 2,
    };

    // Fire 5 identical retries together to exercise pg_advisory_xact_lock
    const retries = await Promise.all(
      Array.from({ length: 5 }, () => book(payload, sharedKey)),
    );

    for (const res of retries) {
      expect(res.status).toBe(201);
      expect(res.body.booking.id).toBe(retries[0].body.booking.id);
    }
    // Exactly one request creates the booking; the others replay its response.
    expect(retries.filter((res) => res.body.replayed === false)).toHaveLength(1);
    expect(retries.filter((res) => res.body.replayed === true)).toHaveLength(4);

    // Inventory must only be decremented once (5 - 2 = 3)
    expect(await getVipAvailability()).toBe(3);
    expect(await prisma.booking.count()).toBe(1);
  }, 15000);

  it("rejects reusing an Idempotency-Key with a different request payload", async () => {
    const sharedKey = uuidv4();
    const payload = {
      userId: "user-1",
      userName: "London User",
      tierId: "VIP",
      quantity: 1,
    };

    const first = await book(payload, sharedKey);
    expect(first.status).toBe(201);

    const reused = await book({ ...payload, quantity: 4 }, sharedKey);
    expect(reused.status).toBe(409);
    expect(reused.body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");

    expect(await getVipAvailability()).toBe(4);
    expect(await prisma.booking.count()).toBe(1);
  });

  it.each([-5, 0, 1.5])("rejects invalid quantity %s", async (quantity) => {
    const res = await book({
      userId: "user-invalid",
      userName: "Invalid Buyer",
      tierId: "VIP",
      quantity,
    });

    expect(res.status).toBe(400);
    expect(await getVipAvailability()).toBe(5);
    expect(await prisma.booking.count()).toBe(0);
  });
});