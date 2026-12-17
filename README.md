# Global Concert Ticket Booking System

## About the project

An end-to-end concert ticket booking app where users around the world can view ticket tiers and book one or more tickets. Its main goal is that inventory is never oversold, even when many people book at once.

| Tier | Price (USD) | Total Seeded |
| --- | ---: | ---: |
| VIP | $100 | 50 |
| Front Row | $50 | 100 |
| General Admission (GA) | $10 | 500 |
| **Total** | | **650** |

Users are mocked, payments are simulated and prices are in USD.


**Stack:** Node.js, Express, TypeScript, PostgreSQL (Neon or Docker), Prisma, Vitest, Supertest. React, TypeScript, Vite and Tailwind CSS for the frontend.

## Features

- Ticket catalog with prices and remaining quantities
- Booking one or more tickets from a tier
- Mock buyers from different countries
- Recent confirmed bookings, refreshed every 5 seconds
- Simulated payment success and failure
- No overselling and no duplicate bookings on retry
- "My Tickets" view showing the active buyer's own bookings

## Project structure

```
concert-ticket-booking/
├── backend/
│   ├── prisma/            # Database schema and seed data
│   ├── src/
│   │   ├── routes/        # HTTP handling and input validation
│   │   ├── services/      # Booking rules, transactions and locking
│   │   ├── middlewares/   # Central error handling
│   │   ├── types/         # Shared types and errors
│   │   ├── db.ts          # Single Prisma client
│   │   └── index.ts       # App setup
│   └── tests/             # Integration tests
├── frontend/
│   └── src/
│       ├── api/           # All calls to the backend
│       ├── components/    # Ticket catalog and booking form
│       ├── App.tsx        # Page state and layout
│       └── types.ts       # Types and mock users
├── docker-compose.yml     # Local PostgreSQL
└── README.md
```

**Why this structure**

- **Separate `backend` and `frontend`:** each has its own dependencies and can be deployed on its own.
- **Routes and services:** concurrency logic lives in one place and does not depend on HTTP, so a queue worker could reuse it.
- **One API module in the frontend:** request and error handling stay out of the UI components.
- **Kept small:** no extra layers that an app of this size does not need.

## Prerequisites

- Node.js 20.19+ and npm
- One database option: a [Neon](https://neon.tech) account, or Docker with Docker Compose

## Running the application

### 1. Install

```bash
git clone https://github.com/Ranjan659/concert-ticket-booking.git
cd concert-ticket-booking/backend
npm install
cp .env.example .env
```

### 2. Choose a database

**Option A: Neon (used during development)**

Create a Neon project and copy its **direct** connection string (the host without `-pooler`) into `backend/.env`:

```bash
PORT=3000
DATABASE_URL="postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require"
```

**Option B: Docker (local PostgreSQL)**

From the `backend` folder, start the database defined in the top-level `docker-compose.yml`:

```bash
docker compose -f ../docker-compose.yml up -d --wait
```

Then set this in `backend/.env`:

```bash
PORT=3000
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/tickets?schema=public"
```

If port 5432 is already in use, change the mapping to `"5433:5432"` and use port 5433 in the URL.

### 3. Initialize and start

```bash
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

The API runs at `http://localhost:3000`. Check it at `/health`.

### 4. Start the frontend

In a second terminal, from the project root:

```bash
cd frontend
npm install
npm run dev
```

Open the URL Vite prints, usually `http://localhost:5173`. The frontend calls `http://localhost:3000/api`; to change this, set `VITE_API_URL` in `frontend/.env`.

## API

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/health` | Health check |
| GET | `/api/tickets` | Tiers, prices and remaining inventory |
| GET | `/api/bookings` | 20 most recent bookings (pass `?userId=<id>` to filter to one buyer's tickets) |
| POST | `/api/bookings` | Create a booking (needs an `Idempotency-Key` header) |

```json
{ "userId": "user-123", "userName": "John Doe", "tierId": "VIP", "quantity": 2 }
```

### Create a booking

```bash
curl -X POST http://localhost:3000/api/bookings \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: booking-request-001" \
  -d '{
    "userId": "usr-np-04",
    "userName": "Aarav Sharma",
    "tierId": "VIP",
    "quantity": 2
  }'
```



Running this again replays the first response. Use a new key to make another booking.

Add `"simulatePaymentFailure": true` to simulate a declined payment.

### Get a buyer's own tickets

```bash
curl "http://localhost:3000/api/bookings?userId=usr-np-01"
```

`userId`, `userName` and `tierId` must be non-empty strings, `quantity` a whole number of at least 1, and `Idempotency-Key` at most 255 characters.

Errors have the form `{ "error": { "code": "...", "message": "..." } }`:

| Status | Code | When |
| --- | --- | --- |
| 400 | `INVALID_IDEMPOTENCY_KEY` | Header is missing or too long |
| 400 | `MISSING_FIELDS` | A required text field is missing or empty |
| 400 | `INVALID_QUANTITY` | Quantity is not a positive whole number |
| 402 | `PAYMENT_FAILED` | Simulated payment was declined |
| 404 | `TIER_NOT_FOUND` | Tier does not exist |
| 409 | `INSUFFICIENT_TICKETS` | Not enough tickets remain |
| 409 | `IDEMPOTENCY_KEY_REUSED` | Key was used with a different payload |

## How double-booking is prevented

**The problem:** one VIP ticket is left and two people click "Book" together. If both read "1 available" before either saves, both get a ticket.

**The solution:** each booking runs in one PostgreSQL transaction (`READ COMMITTED`) with two locks.

1. **Lock the idempotency key** (`pg_advisory_xact_lock`), so copies of the same request run one at a time.
2. **Check for an earlier result.** The same key and payload returns the saved response with `replayed: true`. The same key with a different payload returns `409 IDEMPOTENCY_KEY_REUSED`. Payloads are compared by SHA-256 hash.
3. **Validate the quantity**, which must be a whole number of at least 1.
4. **Lock the tier row** (`SELECT ... FOR UPDATE`). Other buyers of this tier wait here.
5. **Check availability and simulate payment.**
6. **Save everything together:** reduce inventory, create the booking and store the response. Committing releases both locks.

| Two buyers, one VIP ticket | Buyer A | Buyer B |
| --- | --- | --- |
| 1 | Locks the VIP row, sees 1 ticket | |
| 2 | | Asks for the lock and waits |
| 3 | Books the ticket and commits | |
| 4 | | Gets the lock, sees 0 tickets |
| 5 | `201 Created` | `409 INSUFFICIENT_TICKETS` |

**When something fails**

- **Business errors** (invalid quantity, unknown tier, not enough tickets, declined payment) happen before any inventory change. The error is saved against the key, so a retry with that key gets the same answer. A new attempt needs a new key.
- **Unexpected errors** (such as a lost database connection) roll back the whole transaction, so the same key can safely be retried.

## Frontend behaviour

- **My Tickets:** switching the active buyer immediately re-fetches and polls that user's confirmed bookings via `GET /api/bookings?userId=<id>`.
- **Safe retries:** if a booking's outcome is unknown (network or server error), pressing Confirm again reuses the same idempotency key, as long as the choices are unchanged and the page stays open. A definite answer starts a fresh key.
- **Availability:** refreshed every 5 seconds and after each booking attempt. The server makes the final check.
- **Feedback:** loading, submitting, success and error states; sold-out tiers are disabled.



## Testing

The tests delete all bookings and idempotency keys, so use a separate database: a separate Neon branch, or a `tickets_test` database with Docker.

### Test coverage

The concurrency test suite covers six scenarios:

- **Concurrent bookings:** 25 buyers compete for 5 VIP tickets and only 5 succeed.
- **Multi-ticket orders:** Competing group orders are never partially filled.
- **Payment failure:** No booking is created and inventory is unchanged.
- **Duplicate retries:** Simultaneous requests with the same idempotency key create one booking.
- **Key reuse:** The same key with a different payload is rejected.
- **Invalid quantities:** Negative, zero and decimal values are rejected.

### Create the test database (Docker only)

```bash
docker compose -f ../docker-compose.yml exec db \
  psql -U postgres -c "CREATE DATABASE tickets_test;"
```

This step is optional if the test database already exists. Prisma can also create it when the PostgreSQL user has sufficient privileges.

### Run tests

```bash
export DATABASE_URL="postgresql://postgres:postgres@localhost:5432/tickets_test?schema=public"
npx prisma db push
npm test
unset DATABASE_URL
```

For Neon, replace the URL with your test branch's connection string.


## Trade-offs and decisions

| Decision | Benefit | Cost |
| --- | --- | --- |
| PostgreSQL over in-memory storage | Durable transactions and built-in locking | Needs a database server |
| Row locking over optimistic locking | Predictable under heavy contention | A popular tier becomes a bottleneck |
| Idempotency stored in the database | Works across restarts and instances | Extra database work per booking |
| Quantity counter over seat records | Simple | No assigned seating |
| Single write database | Consistent inventory | Slower writes for distant users |
| Polling over WebSockets | Simple to build and run | Up to 5 s stale; too much traffic at 50k users without caching |
| Tailwind CSS over hand-written CSS | Little custom CSS to maintain | Long class lists and a build dependency |
| Monolith over microservices | Easy to run and understand | Parts cannot be scaled separately |
| maxWait of 15 s | Bursts queue instead of failing | Slow requests can far exceed the 500 ms target |

Payment is simulated while the lock is held. With a real provider, tickets would be reserved first, paid for outside the transaction, then confirmed or released.

## Known limitations

- No authentication, so `userId` (including `?userId` filtering on `GET /api/bookings`) is trusted as sent
- `GET /api/bookings` shows every user's recent bookings, for demo purposes
- Idempotency keys are stored indefinitely; production would expire them
- No rate limiting or per-user ticket limit

## How this would evolve at scale

None of this is implemented. The rule throughout: PostgreSQL makes the final inventory decision.Caches and queues reduce load but never decide whether a ticket is sold.

**1. Cache the catalog (Redis).** Serve `GET /api/tickets` from a cache with a short expiry, refreshed after a booking commits. Displayed stock may be slightly stale; bookings still lock and check the database.

**2. Add a waiting room.** Admit users at a rate the database can handle. This limits traffic without changing the booking logic.

**3. Queue booking requests.** The API puts the request on a queue and returns `202 Accepted` with an ID. Workers run the same booking service, and the client polls for the result.

- Queues can deliver a message twice, so the idempotency key is still required.
- Limiting workers per tier reduces lock waiting, but the row lock stays as the safety net.
- The API and frontend must handle a "pending" state.

**4. Reserve before payment.** In one short transaction, lock the tier, reduce stock and create a reservation with an expiry. Take payment with no lock held. Then confirm, or release the stock if payment fails or time runs out. Confirming and expiring must each check the reservation is still pending, so only one can win.

**5. Split a popular tier into buckets.** Store its stock in several rows (for example 10 rows of 500), so buyers lock different rows. An order that needs several buckets locks them in a fixed order to avoid deadlocks, and checks them all before reporting sold out.

## Scaling and availability

These are design targets and have not been load tested: about 1M daily users, 50k concurrent users, 99.99% availability (about 52 minutes of downtime a year) and booking p95 under 500 ms.

- **Availability:** multiple API instances across zones, a standby database with automatic failover, backups, monitoring and a standby region
- **Traffic spikes:** a waiting room, connection pooling (PgBouncer as a future addition) and catalog caching
- **Latency:** short transactions, lock timeouts, and the API hosted near the database
- **Global users:** a CDN for the frontend and read replicas for browsing