import type { Booking, TicketTier } from '../types.ts';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

export interface CreateBookingPayload {
  userId: string;
  userName: string;
  tierId: string;
  quantity: number;
  simulatePaymentFailure: boolean;
}

// Carries the HTTP status so callers can tell a definite "no" from an unknown outcome.
export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function fetchTickets(): Promise<TicketTier[]> {
  const res = await fetch(`${API_BASE}/tickets`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || 'Failed to load ticket tiers.');
  }
  return data.tickets;
}

export async function fetchUserBookings(userId: string): Promise<Booking[]> {
  const res = await fetch(
    `${API_BASE}/bookings?userId=${encodeURIComponent(userId)}`
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || 'Failed to load your bookings.');
  }
  return data.bookings;
}

export async function fetchRecentBookings(): Promise<Booking[]> {
  const res = await fetch(`${API_BASE}/bookings`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || 'Failed to load recent bookings.');
  }
  return data.bookings;
}

export async function createBooking(
  payload: CreateBookingPayload,
  idempotencyKey: string
): Promise<Booking> {
  const res = await fetch(`${API_BASE}/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new ApiError(data.error?.message || 'Booking request failed.', res.status);
  }
  return data.booking;
}