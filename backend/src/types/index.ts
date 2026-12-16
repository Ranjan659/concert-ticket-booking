export interface CreateBookingInput {
  userId: string;
  userName: string;
  tierId: string;
  quantity: number;
  simulatePaymentFailure?: boolean;
  idempotencyKey: string;
}

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}
