import { useRef, useState } from 'react';
import type { MockUser, TicketTier } from '../types';
import { ApiError, createBooking } from '../api/ticketApi';
import type { CreateBookingPayload } from '../api/ticketApi';

interface Props {
  selectedTier?: TicketTier;
  currentUser: MockUser;
  onBookingSuccess: () => Promise<void>;
}

interface PendingAttempt {
  signature: string;
  key: string;
  payload: CreateBookingPayload;
}

export function BookingForm({
  selectedTier,
  currentUser,
  onBookingSuccess,
}: Props) {
  const [quantity, setQuantity] = useState<number>(1);
  const [simulateFailure, setSimulateFailure] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const pending = useRef<PendingAttempt | null>(null);

  if (!selectedTier) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Select an available ticket tier above to continue.
      </div>
    );
  }

  const maxQty = Math.max(1, selectedTier.availableQuantity);
  const safeQty = Math.min(quantity, maxQty);
  const totalUsd = selectedTier.priceUsd * safeQty;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTier || selectedTier.availableQuantity < 1) return;

    setSubmitting(true);
    setStatusMessage(null);

    const signature = JSON.stringify([
      currentUser.id,
      selectedTier.id,
      quantity,
      simulateFailure,
    ]);

    if (pending.current?.signature !== signature) {
      pending.current = {
        signature,
        key: crypto.randomUUID(),
        payload: {
          userId: currentUser.id,
          userName: `${currentUser.name} (${currentUser.region})`,
          tierId: selectedTier.id,
          quantity: safeQty,
          simulatePaymentFailure: simulateFailure,
        },
      };
    }

    try {
      const booking = await createBooking(
        pending.current.payload,
        pending.current.key
      );
      pending.current = null;

      setStatusMessage({
        type: 'success',
        text: `Confirmed! Booked ${booking.quantity}x ${selectedTier.name} ($${booking.totalPriceUsd} USD) for ${currentUser.name}. Ref: ${booking.id.slice(0, 8)}`,
      });
      setQuantity(1);
    } catch (err) {
      if (err instanceof ApiError && err.status < 500) {
        pending.current = null;
        setStatusMessage({ type: 'error', text: err.message });
      } else {
        setStatusMessage({
          type: 'error',
          text: 'We could not confirm your booking. Press Confirm again to retry safely.',
        });
      }
    } finally {
      await onBookingSuccess();
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <h2 className="text-lg font-semibold text-slate-900">Checkout</h2>
      <p className="mt-1 text-sm text-slate-500">
        Booking as <strong className="text-slate-700">{currentUser.name}</strong>{' '}
        ({currentUser.region})
      </p>

      <div className="my-5 flex items-center justify-between gap-4">
        <label htmlFor="qty-input" className="text-sm text-slate-700">
          Tier: <strong>{selectedTier.name}</strong> (${selectedTier.priceUsd}{' '}
          USD each)
        </label>
        <input
          id="qty-input"
          type="number"
          min={1}
          max={maxQty}
          value={safeQty}
          disabled={selectedTier.availableQuantity === 0 || submitting}
          onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
          className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50"
        />
      </div>

      <label className="mb-5 flex cursor-pointer items-center gap-2 text-sm text-slate-600">
        <input
          type="checkbox"
          checked={simulateFailure}
          onChange={(e) => setSimulateFailure(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
        />
        Simulate payment failure (no tickets are booked)
      </label>

      <div className="flex items-center justify-between border-t border-slate-200 pt-4">
        <div className="text-base text-slate-700">
          Total: <strong className="text-slate-900">${totalUsd} USD</strong>
        </div>
        <button
          type="submit"
          disabled={submitting || selectedTier.availableQuantity === 0}
          className="cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? 'Booking...' : 'Confirm & Pay (USD)'}
        </button>
      </div>

      {statusMessage && (
        <div
          className={`mt-4 rounded-lg border p-3 text-sm ${
            statusMessage.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
              : 'border-red-300 bg-red-50 text-red-800'
          }`}
        >
          {statusMessage.text}
        </div>
      )}
    </form>
  );
}