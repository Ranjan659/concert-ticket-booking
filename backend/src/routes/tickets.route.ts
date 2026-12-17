import { Router, Request, Response, NextFunction } from "express";
import { bookingService } from "../services/booking.service";
import { AppError } from "../types";

const router = Router();

// GET /api/tickets - List available ticket tiers.
router.get(
  "/tickets",
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const tiers = await bookingService.getAllTiers();
      res.json({ tickets: tiers });
    } catch (err) {
      next(err);
    }
  },
);

// GET /api/bookings - List the latest bookings.
router.get(
  "/bookings",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId =
        typeof req.query.userId === "string" && req.query.userId.trim()
          ? req.query.userId.trim()
          : undefined;
      const bookings = await bookingService.getRecentBookings(userId);
      res.json({ bookings });
    } catch (err) {
      next(err);
    }
  },
);

// POST /api/bookings - Create an idempotent ticket booking.
router.post(
  "/bookings",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, userName, tierId, quantity, simulatePaymentFailure } =
        req.body;

      const idempotencyKey = req.header("Idempotency-Key")?.trim();

      if (!idempotencyKey || idempotencyKey.length > 255) {
        throw new AppError(
          400,
          "INVALID_IDEMPOTENCY_KEY",
          "A valid Idempotency-Key header is required.",
        );
      }

      if (
        typeof userId !== "string" ||
        !userId.trim() ||
        typeof userName !== "string" ||
        !userName.trim() ||
        typeof tierId !== "string" ||
        !tierId.trim()
      ) {
        throw new AppError(
          400,
          "MISSING_FIELDS",
          "Valid userId, userName, and tierId are required.",
        );
      }

      const result = await bookingService.createBooking({
        userId,
        userName,
        tierId,
        quantity: Number(quantity),
        simulatePaymentFailure: simulatePaymentFailure === true,
        idempotencyKey,
      });

      // Returned the original response when the request was repeated.
res.status(result.statusCode).json({
  ...(result.body as Record<string, unknown>),
  replayed: result.replayed,
});
    } catch (err) {
      next(err);
    }
  },
);

export default router;
