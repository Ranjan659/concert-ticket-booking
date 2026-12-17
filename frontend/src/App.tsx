import { useEffect, useState, useCallback } from "react";
import { GLOBAL_MOCK_USERS } from "./types";
import type { Booking, MockUser, TicketTier } from "./types";
import {
  fetchRecentBookings,
  fetchTickets,
  fetchUserBookings,
} from "./api/ticketApi";
import { TicketCatalog } from "./components/TicketCatalog";
import { BookingForm } from "./components/BookingForm";

export function App() {
  const [tiers, setTiers] = useState<TicketTier[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [myBookings, setMyBookings] = useState<Booking[]>([]);
  const [selectedTierId, setSelectedTierId] = useState<string>("VIP");
  const [currentUser, setCurrentUser] = useState<MockUser>(
    GLOBAL_MOCK_USERS[0],
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [ticketList, bookingList, userBookingList] = await Promise.all([
        fetchTickets(),
        fetchRecentBookings(),
        fetchUserBookings(currentUser.id),
      ]);
      setTiers(ticketList);
      setBookings(bookingList);
      setMyBookings(userBookingList);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to reach backend server.",
      );
    } finally {
      setLoading(false);
    }
  }, [currentUser.id]);

useEffect(() => {
  loadData();
  const interval = setInterval(loadData, 5000);
  return () => clearInterval(interval);
}, [loadData]);

  const selectedTier = tiers.find((t) => t.id === selectedTierId) || tiers[0];

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              World Tour 2026 — Global Box Office
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              All prices displayed in USD • Row-locked atomic inventory
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="user-select"
              className="text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              Active Global Buyer
            </label>
            <select
              id="user-select"
              value={currentUser.id}
              onChange={(e) => {
                const found = GLOBAL_MOCK_USERS.find(
                  (u) => u.id === e.target.value,
                );
                if (found) setCurrentUser(found);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              {GLOBAL_MOCK_USERS.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} — {u.region}
                </option>
              ))}
            </select>
          </div>
        </header>

        {error && (
          <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Loading live ticket inventory...
          </p>
        ) : (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-slate-900">
                  1. Select Ticket Tier
                </h2>
                <button
                  type="button"
                  onClick={loadData}
                  className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                >
                  Refresh Inventory
                </button>
              </div>
              <TicketCatalog
                tiers={tiers}
                selectedTierId={selectedTier?.id || ""}
                onSelectTier={setSelectedTierId}
              />
            </section>

            <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <BookingForm
                selectedTier={selectedTier}
                currentUser={currentUser}
                onBookingSuccess={loadData}
              />

              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="mb-3 text-lg font-semibold text-slate-900">
                  My Tickets ({currentUser.name})
                </h2>
                {myBookings.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    You haven&apos;t purchased any tickets yet.
                  </p>
                ) : (
                  <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto">
                    {myBookings.map((b) => (
                      <li
                        key={b.id}
                        className="flex items-center justify-between py-2.5 text-sm"
                      >
                        <div className="text-slate-600">
                          <strong className="text-slate-900">
                            {b.quantity}x {b.tier?.name || b.tierId}
                          </strong>{" "}
                          <span className="text-xs text-slate-400">
                            Ref: {b.id.slice(0, 8)}
                          </span>
                        </div>
                        <span className="ml-3 shrink-0 rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">
                          ${b.totalPriceUsd} USD
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export default App;
