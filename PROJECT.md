# SalonPro — Project Guide

> A complete engineering overview of the SalonPro app: what it is, how it is
> structured, and the rules that drive its business logic.
> Last reviewed against app version **2.2.0** / schema version **4**.

---

## 1. What is SalonPro?

SalonPro is a multi-tenant salon management platform made of **one API** and
**one React Native Android app** that opens **three role-based workspaces**:

| Workspace | Who | Role(s) | What they do |
|---|---|---|---|
| **Client** | Salon customers | `customer` | Book appointments, pay from wallet, view visits, wallet & offers, referrals, notifications, review a completed visit |
| **Vendor** | A salon tenant | `salon_owner`, `branch_manager`, `receptionist`, `salon_staff` | Run the salon: today's overview, schedule & status changes, customers, money/refunds, staff, services, offers, reminders, reviews, settings, audit |
| **Platform** | SaaS operator | `super_admin` | Cross-salon overview, create/list/suspend salons, vendors, platform audit, account |

A **vendor is a salon tenant**, not a person. The platform holds many salons;
each salon has its own owner, branches, staff, services, customers, wallets and
settings. Data access is scoped by the **server session** — never by request
bodies.

The product's defining stance is **"honesty first"**: when no SMS, Razorpay,
WhatsApp, Firebase or push provider is configured, the app never claims a
message was sent or money was charged. `GET /api/health` reports the real
integration state, simulated payments are labelled, and dev OTPs are shown on
screen with "no real SMS was sent".

---

## 2. Repository Map

```
salonpro/
├── apps/
│   ├── next/                     # Deployed API + hosted web pages (Next.js 16)
│   │   ├── app/api/[...path]/route.ts             # ONE catch-all → packages/core dispatch()
│   │   ├── app/api/internal/reminders/[[...job]]/route.ts  # secret-protected cron endpoint
│   │   ├── app/page.tsx                           # Marketing/landing page
│   │   ├── app/r/[salonId]/page.tsx               # Hosted review page
│   │   ├── lib/reminders.ts                       # Opportunistic reminder sweep on /api/health
│   │   └── vercel.json                            # 2 daily Vercel crons
│   ├── mobile/                   # Unified RN app (com.salonpro.app, v2.2.0)
│   │   ├── src/navigation/       # Root + Client/Vendor/Platform navigators, GlobalTabBar
│   │   ├── src/screens/          # client/, vendor/, platform/, SignIn, ServerSettings
│   │   ├── src/shared/           # GENERATED copy of mobile-shared + packages/shared
│   │   ├── src/core/             # GENERATED copy of packages/shared
│   │   ├── src/config.ts         # BUILD_API_BASE, APP_VERSION, presets
│   │   └── android/              # RN 0.87 Android project
│   ├── mobile-shared/src/        # Source of truth for mobile theme, API, auth, UI, updater
│   ├── mobile-customer/          # Frozen 1.0.5 reference build
│   └── mobile-admin/             # Frozen 1.0.5 reference build (retired package)
├── packages/
│   ├── core/src/
│   │   ├── server.ts             # buildRouter() + dispatch() — transport-agnostic HTTP
│   │   ├── db.ts                 # pg / PGlite driver, toPg(), schema, tx(), migrations
│   │   ├── auth.ts               # sessions, RBAC, scoping, audit, password hashing
│   │   ├── env.ts                # .env loader + typed config + integration flags
│   │   ├── seed.ts               # Demo seed (--reset) and production bootstrap
│   │   ├── lib/                  # router, http helpers, zod schemas, policy, scope
│   │   ├── routes/               # auth, public, catalog, customer, payments, admin, platform
│   │   └── services/             # booking, availability, wallet, payments, refunds,
│   │                             # referral, reviews, notifications, analytics, settings
│   ├── core/test/                # Bun tests against in-memory PGlite
│   └── shared/src/               # Domain types, permissions, money/format helpers
├── scripts/                      # serve, build, APK build/sync/install, icons
├── docs/                         # UNIFIED-APP.md, RELEASE-2.0.0.md, RELEASE-2.1.0.md
├── artifacts/                    # Built APKs (gitignored)
├── .github/workflows/reminders.yml  # 15-minute cron fallback
├── README.md                     # User-facing setup & operations guide
├── DEPLOY.md                     # Vercel + Neon deployment walkthrough
├── REVIEW.md                     # Spec critique & gap analysis
└── PROJECT.md                    # ← this file
```

---

## 3. Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| **API** | Next.js 16 App Router (`apps/next`) | Deployed on Vercel. One catch-all serverless function dispatches into `packages/core`; no Express. |
| **Domain/API core** | TypeScript + Bun (`packages/core`) | Own mini-router, zod validation, service layer. |
| **Mobile** | React Native 0.87.1 + React 19 + React Navigation 7 | Hermes, new architecture. One APK (`com.salonpro.app`). |
| **Mobile storage** | `@react-native-async-storage/async-storage` | Stores bearer token + per-phone server address. |
| **Mobile visuals** | Plain `StyleSheet` + RN `Animated` | No NativeWind/Reanimated → no NDK-level styling deps. Bundled Instrument Serif display font. |
| **Payments SDK** | `react-native-razorpay` | Lazily loaded; verified server-side before anything is marked paid. |
| **Database** | Postgres — Neon (`pg`) in prod; PGlite (Postgres-in-WASM) for dev/tests | Same SQL dialect everywhere; tests need no DB server. |
| **Validation** | zod | One schema per boundary. |
| **Scheduler** | Vercel Cron (daily) + GitHub Actions (15-min) + opportunistic sweep on `/api/health` | No long-lived worker server. |
| **Tooling** | Bun ≥ 1.2 | Package manager, runtime, test runner. Node/npm not required for repo scripts. |
| **Android build** | Gradle, JDK 17, Android SDK 36, NDK 27.1.12297006, CMake 3.22.1 | Release APK signed with debug keystore (sideload only). |

Money is stored as **integer paise** everywhere (₹1 = 100 paise). Never floats.

---

## 4. System Architecture

### 4.1 High-level

```
┌──────────────────────────────┐      ┌──────────────────────────────┐
│  Android App (unified APK)   │      │  Browser                     │
│  apps/mobile : com.salonpro.app│     │  • /            landing      │
│                              │      │  • /r/<salonId> review page  │
│  SignIn → session workspace  │      └──────────────┬───────────────┘
│   ├─ ClientNavigator         │                     │
│   ├─ VendorNavigator         │                     │
│   └─ PlatformNavigator       │                     │
└──────────────┬───────────────┘                     │
               │ HTTPS/JSON (Bearer token)           │
               ▼                                     ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Next.js 16 on Vercel — apps/next                                   │
│                                                                     │
│  app/api/[...path]/route.ts ──► dispatch()  ──► buildRouter()       │
│      (one serverless fn)          │                 │              │
│                                   │                 ├─ /api/auth     │
│                                   │                 ├─ /api/public   │
│                                   │                 ├─ /api/catalog  │
│                                   │                 ├─ /api/customer │
│                                   │                 ├─ /api/payments │
│                                   │                 ├─ /api/admin    │
│                                   │                 └─ /api/platform │
│                                   ▼                                    │
│  packages/core: routes → services → db (one/one/all/run/scalar/tx)  │
│                                                                     │
│  app/api/internal/reminders/[[...job]]  (CRON_SECRET - protected)   │
└──────────────────────────────┬──────────────────────────────────────┘
                               │ pg Pool (pooled Neon endpoint)
                               ▼
                    ┌──────────────────────┐
                    │  Postgres (Neon)     │  ← prod
                    │  or PGlite (WASM)    │  ← dev / tests
                    └──────────────────────┘
```

External services (all optional, all reported in `/api/health`):
Razorpay REST API, WhatsApp Cloud API, GitHub Releases API (APK updater),
Vercel Cron / GitHub Actions.

### 4.2 API request lifecycle

1. Next's catch-all route receives the request, calls `ensureSchema()` once per
   instance (memoised; retries on failure), reads raw body bytes.
2. `dispatch()` (`packages/core/src/server.ts`):
   - sets CORS + hardening headers (`nosniff`, `referrer-policy`,
     `X-Frame-Options: DENY`),
   - enforces body limits — JSON 2 MB, raw webhook 1 MB, else 413,
   - parses JSON (except `POST /api/payments/webhook`, which gets the raw
     `Buffer` so signature checks run on the exact signed bytes),
   - builds a `RequestLike` shim (`params`, `query`, `body`, `headers`, `ip`,
     `protocol`),
   - runs the router, then maps errors uniformly:
     - `ZodError` → `400 { error: 'validation_error', message, details[] }`
     - `HttpError` → `status { error: code, message, details }`
     - anything else → `500 { error: 'server_error', message }`
3. The mini-router (`lib/router.ts`) matches `METHOD + pattern` with `:param`
   segments and `use(prefix, router)` mounts. Middleware chains follow the
   Express-style `next()` / `next(err)` contract.
4. Route middleware (`requireAuth`, `requirePermission`, `requireRole`,
   `requireAdmin`) resolves the session and checks permissions.
5. Routes validate input with zod and delegate business logic to `services/*`.
6. Services read/write via `db.ts` helpers; multi-step money/status changes run
   inside `tx()`.

The **same `dispatch()`** is used by the deployed Next route, the Bun test
harness, and the local `node-server` listener — so tests exercise the exact
production path.

### 4.3 Database abstraction — one SQL, two drivers

`packages/core/src/db.ts` picks its driver from `DATABASE_URL`:

| `DATABASE_URL` | Driver | Use |
|---|---|---|
| `postgresql://…` | `pg.Pool` | Neon production / staging |
| `pglite:memory:` | PGlite in-memory | tests |
| `pglite:file:<dir>` | PGlite file-backed | local dev (default `data/pglite`) |

Code everywhere writes SQLite-flavoured SQL (`?` placeholders, camelCase
identifiers). `toPg(sql)` rewrites on the way out:

- `?` → `$1, $2, …` (string literals and comments are preserved untouched),
- camelCase identifiers and `timestamp` are double-quoted so Postgres preserves
  case (`row.createdAt` keeps working).

Other details:

- API surface: `one`, `all`, `run`, `scalar`, `tx`, `parseJson`.
- `pg` int8/numeric type parsers are coerced to JS numbers; PGlite bigints in
  result rows are normalised too.
- **Transactions**: `tx(fn)` opens `BEGIN`/`COMMIT`/`ROLLBACK` on a dedicated
  connection from the pool. Nested `tx()` joins the outer transaction via
  `AsyncLocalStorage`. On PGlite (single connection), queries and transactions
  are serialised through a queue.
- Parallel requests on Postgres never share a transaction connection.
- `normalize()` maps `undefined` → `null` and booleans → `0/1`.
- `ensureSchema()` reads `schema_meta.version`; only runs `migrate()` when the
  DB is new or version differs (`SCHEMA_VERSION = '4'`). `migrate()` executes
  the idempotent `SCHEMA` statement-by-statement, then ensures `app_meta` row 1.
- `resetDatabase()` drops every public table (tests and `seed --reset`).

### 4.4 Hosted web surfaces (`apps/next/app`)

| Route | Purpose |
|---|---|
| `/` | Marketing landing page (React 19 + framer-motion + lucide-react). |
| `/r/[salonId]` | **Hosted review page** — fetches `/api/public/reviews/:salonId`, renders star picker. 4–5★ shows "copy review + open Google" hand-off (only when the salon has a Place ID); 1–3★ is saved privately. Supports `?t=<signed review token>` to show "Reviewing as <name>". |
| `/api/[...path]` | API catch-all → `dispatch()`. Also kicks off an opportunistic reminder sweep (`waitUntil(maybeReminderSweep())`) whenever `GET /api/health` succeeds. |
| `/api/internal/reminders` | `CRON_SECRET`-protected (timing-safe compare; 503 if unset, 401 if wrong). Jobs: base path = day 7/14/30 passes; `/appointments` = tomorrow's appointment reminders. |

---

## 5. Backend Deep Dive

### 5.1 Auth, sessions & identity (`routes/auth.ts`, `auth.ts`)

**Phone OTP flow**

- `POST /api/auth/otp/request` — normalises phone to last 10 digits, checks
  rate limit (`otp:<phone>`, 10/hour), generates a 6-digit code (configurable),
  stores **SHA-256 hash** in `otp_codes` with TTL (5 min default), records
  attempt.
  - If no OTP provider is configured: dev mock returns `devCode` in the
    response plus a clear `notice` (`deliveryMode: 'development_mock'`).
  - In **production** with no provider and `ALLOW_DEV_OTP` off → **503
    `otp_unavailable`** (never fakes delivery).
  - Hosted demos can opt in with `ALLOW_DEV_OTP=true`; they still label the
    code as a dev code.
- `POST /api/auth/otp/verify` — checks rate limit, latest unconsumed code,
  expiry, attempt count, constant-ish hash match; marks consumed. New phone →
  self-registers as `customer`, creates `customer_profiles`,
  `notification_preferences`, `referral_codes` (optionally resolves referral
  attribution from `referralToken`). Creates session and returns
  `{ token, user, wallet }`.

**Sessions**

- Token = 32 random bytes base64url; DB stores `sha256(token + SESSION_SECRET)`.
- TTL `SESSION_TTL_DAYS` (30). `Authorization: Bearer <token>` header.
- `requireAuth` looks up token hash, rejects revoked/expired, rebuilds the
  session user on **every request** (`buildSessionUser`), so role changes and
  deactivation take effect immediately.
- Logout revokes one token; logout-all revokes all; password change revokes all
  then issues a fresh token.
- Passwords (demo accounts / optional password endpoint) use **scrypt** with a
  random salt, verified with `timingSafeEqual`.

**Session user shape (`SessionUser`)**

```
{ id, name, phone, email, role, salonId, branchIds, staffId, permissions[], workspace }
```

- `salon_owner` → their salon + all its branches.
- `branch_manager` / `receptionist` → salon from `staff` row; branches from
  `user_branches` (or staff row branch).
- `salon_staff` → salon/staff row branch.
- `customer` → profile salon (or first salon fallback).
- `super_admin` → `salonId = null`; `workspace = 'platform'`.
- **Suspended salon**: `buildSessionUser` returns `null`, so every request by
  that tenant's users fails; login revokes the just-created token. Platform
  admins are exempt so they can reactivate it.
- `permissions` is the full role bundle; `workspace` is `platform` / `vendor` /
  `client`.

**Developer / demo sign-in** (dev server or `ALLOW_DEV_OTP=true` only)

- `GET /api/auth/dev-mode` → `{ enabled, note }` (never sends the PIN).
- `POST /api/auth/dev-login` → `{ pin, phone?, role? }`. PIN defaults to
  `1234` in dev/demo, configurable via `DEV_LOGIN_PIN`. Can sign in by phone,
  by role shortcut (`super_admin | salon_owner | branch_manager | receptionist | customer`),
  or default to owner/super admin. Rate-limited per IP + global; audited with
  `method: 'dev_pin'`. Closed on real production deployments.
- `GET /api/auth/demo-accounts` and `POST /api/auth/demo-login` — development
  only (404 in production). Demo password: `salonpro123`.

**Staff invite** — `POST /api/auth/invite` requires `salon.staff.manage`,
branches scoped, creates user (`salon_staff`, active) + `staff` row (default
working hours, 8%/3% commission rules) + branch link in one transaction.

### 5.2 Permission catalog & scoping (`packages/shared/src/index.ts`, `lib/scope.ts`)

Roles are bundles of permission strings. The same catalog is sent in the
session so the mobile app can render/hide controls, **but every API route
re-checks permissions server-side** ("a hidden button is not security").

| Role | Bundle summary |
|---|---|
| `super_admin` | All `platform.*` + all `salon.*` (compatibility; platform console uses `platform.*` only) |
| `salon_owner` | All `salon.*` (settings, branches, services, staff, customers, appointments, payments, refunds, wallet adjust, reports, reviews, offers, reminders, referrals, users, audit) |
| `branch_manager` | Salon read, service/staff/customer manage, appointment manage+complete, payment read/collect/refund, reports, reviews read, offers/reminders/referrals read |
| `receptionist` | Salon/service/branch read, customer read+manage, appointment read/manage/complete, payment read/collect |
| `salon_staff` | Salon/branch/service/appointment read, appointment complete |
| `customer` | All `client.*` (profile, booking, cancel, wallet, payment create, offers, referrals, notifications) |

**Scoping rules**

- `SCOPED(req)` derives `{ salonId, branchIds }` from the **session**:
  - `super_admin` may pass `?salonId=` to switch tenants on admin endpoints;
  - otherwise `salonId = auth.salonId`;
  - owner/super_admin get all branches of that salon; others get `auth.branchIds`.
- `assertBranchAccess(auth, branchId)` blocks staff from touching other branches.
- Customers are scoped by **ownership** (`customerId = req.auth.id`), not branch
  membership.
- Platform routes are installation-wide, each guarded by an explicit
  `platform.*` permission; tenant ids for writes are never trusted from caller.

**Audit logging** — `audit(actorId, action, entityType, entityId, meta, ip)`
inserts into `audit_logs` for logins, bookings, status changes, completions,
refunds, wallet adjustments, staff invites, referral reward/reversal, platform
salon create/update, etc.

### 5.3 Domain settings (`services/settings.ts`)

Each salon has a JSON `settings` blob merged over defaults:

| Setting | Default |
|---|---|
| `spendingOrder` | `['bonus', 'cash']` (spend promotional bonus first) |
| `reminderStages` | `['day7', 'day14', 'day30']` |
| `reminderChannels` | `['whatsapp', 'push']` |
| `referral.referrerReward` / `refereeReward` | `5000` / `5000` paise (₹50 each) |
| `referral.maxRewardsPerMonth` | `10` |
| `referral.requireFirstPaidVisit` | `true` |
| `bonusExpiryDays` / `cashExpiryDays` | `null` / `null` (cash never expires) |
| `slotGranularityMinutes` | `15` |
| `loyaltyEnabled` / `loyaltyPointsPerHundred` | `true` / `1` |
| `templates` | default text for `day7`, `day14`, `day30`, `appointment_confirmation`, `referral_reward`, `wallet_credit` |
| `googlePlaceId` | `null` |

`renderTemplate()` substitutes `{{placeholders}}`.

---

## 6. Business Logic & Invariants

### 6.1 Booking & appointments (`services/booking.ts`, `services/availability.ts`)

**Availability algorithm** (`findSlots`):

```
branch opening hours for weekday
  − holidays (branch/date)
  − staff working-hours window for that day (off days skipped)
  − staff breaks for that weekday
  − existing appointments with blocking statuses
    (booked, confirmed, checked_in, in_progress)
  − optional "now" cutoff for today
= free slots (15-min default step)
```

- With a specific `staffId`: return that staff's slots.
- "Any stylist": collapse identical times to the first free staff member.
- `pickAvailableStaff()` picks the preferred staff if free, otherwise the first
  free active staff in the branch.

**Booking creation** (`createBooking`) — everything inside one `tx()`:

1. Replay check on `idempotencyKey` → returns the same appointment.
2. Branch must exist in salon and be `active`.
3. Resolve services: exist in salon, `active`, not disabled at branch; apply
   branch price override; sum subtotal + duration.
4. Concurrency-safe slot check **inside the transaction** via
   `pickAvailableStaff` (conflict `slot_unavailable` if taken).
5. Coupon validation (active, date window, usage limit, min amount; percent or
   flat, optional max discount, capped at subtotal). Increments `usedCount` and
   inserts `coupon_redemptions`.
6. Referral attribution from a signed token (see §6.4).
7. Insert appointment (`status: booked`, `paymentStatus: unpaid`).
8. Optional wallet prepayment (`paymentPreference: 'wallet'`) — checks
   balance, debits via wallet service with key `appt_pay_<id>`, marks paid.
9. Audit `appointment.create`.

**Appointment state machine** (`assertTransition`):

```
booked ──────► confirmed ──────► checked_in ──────► in_progress ──────► completed
  │               │                   │                  │
  ├──► checked_in ├──► checked_in     └──► cancelled     └──► cancelled
  ├──► cancelled  ├──► cancelled
  └──► no_show    └──► no_show
```
Terminal states: `completed`, `cancelled`, `no_show`. Same-state transition is
a no-op.

**Completion** (`changeStatus` → `completed`) — one transaction:

- Settles any remaining `due = totalAmount − paidAmount` by method:
  - `wallet` → wallet debit (idempotency key `appt_settle_<id>`),
  - `cash` / `pay_at_salon` → recorded as cash,
  - otherwise (online) → recorded as online.
- Inserts a `service_records` row (`ON CONFLICT(appointmentId) DO NOTHING`)
  with gross/discount/final and split amounts (`walletAmount`, `onlineAmount`,
  `cashAmount`).
- Updates `customer_profiles`: `lastVisitAt`, increments `totalVisits` and
  `totalCompletedSpend`, merges preferred service ids.
- Loyalty: if enabled, awards
  `floor((totalAmount / 10000) * loyaltyPointsPerHundred)` points (default 1
  point per ₹100) and writes `loyalty_transactions`.
- Marks appointment `completed`, `paidAmount = totalAmount`, `paymentStatus =
  paid`.
- Calls `referralService.qualifyForAppointment(appt.id)`.
- Audit `appointment.complete`.

**Cancel / no-show**:

- Wallet-prepayed amounts are reversed by posting compensating `refund` ledger
  entries for each `spend` row on that appointment (`refund_<id>_<i>`, marked
  `refunded`, `paidAmount = 0`).
- Reverses any referral rewards if this was the qualifying visit.
- Audit.

**Reschedule & customer cancel** live in `routes/customer.ts`; reschedule
re-checks staff availability excluding the appointment itself and updates
date/time/staff.

**Cancellation/refund policy** (`lib/policy.ts`, surfaced on `/api/health`):
the written policy says >4h full wallet return, <4h salon may retain up to 20%,
no-shows not auto-refunded, online refunds after owner approval, bonus never
returned as cash. The automated cancellation path currently returns prepaid
wallet entries in full; the time-window fee is policy text, not an automatic
deduction.

### 6.2 Wallet ledger (`services/wallet.ts`)

**Core invariant: the wallet is append-only and has no balance column.**
Balances are always derived from `SUM(amount)` of `wallet_transactions` rows
where `status = 'posted'`, split into `cash` and `bonus`.

- Tables: `wallets` (one per salon+customer, status active/frozen) and
  `wallet_transactions` (ledger: signed paise amount, `balanceType` cash|bonus,
  `type` recharge|spend|refund|referral_bonus|adjustment|reversal|expiry,
  `idempotencyKey` unique, `status` posted|pending|reversed, payment/reference
  ids, reason, actor, timestamp).
- `postEntry()` is idempotent on `idempotencyKey`; zero amounts rejected;
  replay returns the original row.
- `debit()`:
  - checks total balance ≥ amount (never negative),
  - spends in `settings.spendingOrder` (default **bonus first, then cash**),
  - writes one ledger row per balance bucket with key
    `<key>:<index>` (e.g. `appt_pay_<id>:0`),
  - replay detection on `<key>:0` returns the existing split entries.
- `reverseEntry()` appends a compensating `reversal` row (`-amount`) and marks
  the original `reversed` (excluded from sums, so the net effect reverses it).
- `adjust()` — manual adjustment requiring a reason of ≥4 chars; negative
  adjustments cannot make a bucket negative; used by owner/super_admin with
  `salon.wallet.adjust`.
- `creditCash` / `creditBonus` wrappers.
- `liabilities(salonId)` sums outstanding cash + bonus liability for reports.

### 6.3 Payments, Razorpay & refunds (`services/payments.ts`, `routes/payments.ts`, `services/refunds.ts`)

**Truth rules**

- Nothing is marked paid until the **server** verifies an HMAC-SHA256
  signature (checkout callback) or a signed webhook.
- Every provider event is stored with a unique `eventId` in `payment_events`
  and processed once (`claimEvent`).
- Without keys, the server runs in **simulated** mode. Signature maths still
  runs for real against a local dev secret (`dev_razorpay_secret_not_for_production`),
  simulated orders are `mode = 'simulated'` and reported separately.
- Orders: `payment_orders` (purpose `wallet_recharge | appointment`, amount,
  status `created|attempted|paid|failed|refunded|partially_refunded`, mode
  `live|simulated`, `razorpayOrderId`, `paymentId`, `signature`, `verifiedAt`,
  idempotency key).

**Order flow**

1. `POST /api/payments/orders` (auth):
   - `wallet_recharge`: choose an active `recharge_offer` (pay + bonus) or a
     custom amount ≥ ₹100 (10000 paise).
   - `appointment`: must be the caller's appointment, not already paid; amount =
     remaining balance.
   - Creates order (idempotent on key), and when live keys exist creates the
     Razorpay order via REST and attaches the returned id.
   - Response includes `checkout` payload (`keyId`, `orderId`, amount, prefill,
     and in simulated mode a `simulatedPaymentId` + `simulatedSignature`).
2. App side (`mobile-shared/src/checkout.ts`):
   - simulated → calls `/api/payments/verify` with the server-signed payload
     (still exercises real verification), or `/api/payments/simulate`;
   - live → opens `react-native-razorpay` sheet and posts the returned
     signature to `/api/payments/verify`.
3. `POST /api/payments/verify`:
   - verifies HMAC `orderId|paymentId` with timing-safe compare,
   - marks order paid, credits wallet (`cash` for the paid amount + `bonus` for
     offer bonus, `balanceType` split, idempotent key `recharge_<orderId>`),
     or marks an appointment paid; triggers notification where applicable.
4. `POST /api/payments/webhook` (raw body): verifies
   `x-razorpay-signature` HMAC against raw bytes, claims event id (idempotent),
   handles captured/failed events.
5. `POST /api/payments/simulate`: only when simulation is allowed and not live;
   completes a simulated order server-side.

**Refunds** (`refundPayment`):

- Finds the payment order (by id or appointment), enforces cumulative refunds ≤
  `amountPaid` using processed rows.
- Live non-simulated Razorpay payment: calls provider refund API if live keys
  exist; otherwise records status `pending` with note
  `razorpay_not_configured — recorded as pending, no money moved`. Failures are
  recorded as `failed`.
- On `processed` and wallet destination: posts an idempotent `refund` ledger
  entry to `cash` (`refund_<orderOrApptOrWallet>_<amount>`).
- Inserts `refunds` row, updates order to `refunded` / `partially_refunded`,
  updates appointment to `refunded` + `paidAmount = 0`, reverses qualifying
  referral rewards, audits `payment.refund`.

### 6.4 Referrals (`services/referral.ts`)

```
Customer A shares code/link
        │
New customer B registers / books with signed attribution token
        │
referral row: status registered, both rewards pending
        │
B completes first paid visit (qualifying)
        │
Both rewards credited to wallets as bonus (₹50 + ₹50 default)
        │
status = rewarded (or qualified if one side rejected by monthly cap)
        │
Cancellation/refund of qualifying visit → compensating reversal
```

Details:

- **Codes**: `<first 4 letters of name uppercased><4 random chars>` from an
  unambiguous alphabet, retried up to 12× on clash; unique per customer+salon.
- **Attribution token**: base64url payload `<code>.<expiresAtMs>` +
  HMAC-SHA256 signature with `SESSION_SECRET` (30-day TTL). Verified with
  timing-safe compare.
- **Attribution** (`resolveAttribution`): valid active code, no self-referral,
  customer not already referred, **no prior completed service record at that
  salon** (new-customer abuse check). Creates referral (`registered`) with
  reward amounts snapshot; updates profile `referredByCode`.
- **Qualification** (`qualifyForAppointment`): appointment must be `completed`,
  `paid`, `totalAmount > 0`. If `requireFirstPaidVisit`, service-records count
  must be exactly 1. Credits referrer + referee rewards via `creditReward`:
  - monthly cap check against credited non-reversal `reward_transactions`
    since start of month → over cap is recorded as `rejected`;
  - credits **bonus** wallet ledger entry with idempotency key
    `referral_<referralId>_<referrer|referee>`;
  - writes `reward_transactions`, sends `referral_reward` notification, audits.
- **Reversal** (`reverseRewards` / `reverseIfQualifyingCancelled`): appends
  negative bonus entries with type `reversal`, marks rewards + referral
  `reversed`, audits.
- **Dashboard**: code, link (`WEB_ORIGIN/join/<code>`), counts, pending/credited
  totals, referral list, top-10 leaderboard.
- **Salon stats** (`/api/admin/referrals`): totals, reward expense, top
  referrers, recent referrals, config.

### 6.5 Reviews funnel (`services/reviews.ts`, `routes/public.ts`, `app/r/[salonId]`)

- **Google Place ID** normalisation accepts a raw id or a Google Maps URL
  containing `place_id` / `query_place_id` / `!1s<ChIJ…>` / `/place/<ChIJ…>`;
  validates `/^[A-Za-z0-9_-]{5,300}$/`.
- Google review target: `https://search.google.com/local/writereview?placeid=<id>`.
- **Rating split** is server-decided, not browser-decided:
  - rating **4–5** and Place ID connected → `googleRedirected = 1`, response
    includes Google URL; hosted page copies the customer's text and opens
    Google's form in a new tab (Google doesn't allow pre-filling review text).
  - rating **1–3** (or no Place ID) → stored privately in SalonPro only, no
    Google URL can be returned.
- **Signed review token** (default 14 days, clamped 1–30):
  payload `{ v: 1, customerId, salonId, appointmentId, exp }` signed with
  HMAC-SHA256 `SESSION_SECRET`. Issued by `POST /api/customer/reviews/link` for
  one of the caller's completed visits; `reviewerFromToken` re-validates the
  token **and** joins `service_records` to prove the completed visit belongs to
  that active customer at that salon.
- Public endpoints:
  - `GET /api/public/reviews/:salonId` — only active salons; returns salon
    name/address, `googleConfigured`, `googleReviewUrl`, rating policy,
    reviewer `{name, phoneMasked, visitDate}` if valid token, `tokenInvalid`,
    `alreadyReviewed`.
  - `POST /api/public/reviews/:salonId` — rate limited (10/hour per salon+IP);
    rating 1–5; if token supplied must resolve (else 401); one review per
    appointment enforced by unique partial index (409 on duplicate).
    Stores `customerId`, `appointmentId`, name, phone only when token-verified;
    `source = customer_session | hosted_review`.
- Vendor reads: `GET /api/admin/reviews` requires `salon.review.read` (owners
  and managers; receptionists cannot). Returns reviews, stats (average,
  breakdown, positive, private feedback, Google hand-offs), placement info.
- Customers never see other customers' feedback; hosted page never lists
  reviews.
- **Policy note**: routing only happy customers to Google may be considered
  "review gating" and could violate Google's review policies — check policy for
  your market.

### 6.6 Notifications & reminders (`services/notifications.ts`)

**Honest delivery**

- `deliver()` only reports success when a real provider accepted the message:
  - WhatsApp → Meta Graph API `/{phoneNumberId}/messages` if configured;
  - push → returns `push_provider_pending` (intent recorded, no false claim);
  - sms/email → `*_not_configured`.
- A notification is marked `sent` (with `sentAt`) **only** on provider OK;
  otherwise it stays `pending` with `errorDetails`.
- Status vocabulary: `queued`, `pending`, `sent`, `delivered`, `failed`,
  `suppressed`.

**Creation** (`notifyCustomer`):

- Unique `reminderKey` prevents duplicate notifications.
- Renders the salon's template with customer/salon/booking vars.
- Customer preferences: `whatsappConsent`, `pushEnabled`, `promotionalConsent`,
  quiet hours (default 21:00–09:00).
- Transactional (`stage = 'transactional'`) uses WhatsApp only and ignores
  promotional opt-out; promotional stages use `settings.reminderChannels`.
- Channel choice = first allowed requested channel, else first requested.
- Opt-out → `suppressed` / `customer_opted_out` (final, even during quiet
  hours). Quiet hours → `pending` / `suppressed_quiet_hours`. Otherwise
  `queued`.
- `sendNow` attempts delivery immediately.

**Reminder engine**

- `runReminderPass(salonId, now)`: for each customer's latest `service_records`
  row (per salon), skip if they have any upcoming active appointment; pick the
  latest enabled stage whose threshold ≤ days since visit (`day7` = 7,
  `day14` = 14, `day30` = 30); key `<customerId>:<recordId>:<stage>`; skip if
  already exists; queue via `notifyCustomer`. Updates
  `app_meta.lastReminderRunAt`.
- `scheduleAppointmentReminders`: tomorrow's `booked`/`confirmed` appointments →
  `appointment_confirmation` stage `appointment`, key `appt_reminder_<id>`.
- `runAllReminderPasses` / `runAllAppointmentReminders`: sweep every salon,
  collect per-salon failures without aborting.
- Owner controls: `reminder_settings` row override stages/channels/intervals/
  enabled; templates editable through `PATCH /api/admin/reminders/templates`.

**Triggers**

1. Vercel Cron (`apps/next/vercel.json`): 03:00 UTC reminder passes, 03:30 UTC
   appointment reminders (daily).
2. GitHub Actions (`.github/workflows/reminders.yml`): every 15 min reminder
   pass; 03:30 UTC also appointment reminders (covers free-tier cron limits).
3. Opportunistic: every successful `GET /api/health` checks
   `lastReminderRunAt`; if older than 15 minutes it runs a sweep via
   `waitUntil`, with an in-flight promise to collapse stampedes.

### 6.7 Coupons, loyalty, offers

- **Coupons** (`coupons`, `coupon_redemptions`): percent or flat; `minAmount`,
  `maxDiscount`, `startAt`/`endAt`, `usageLimit`, `usedCount`, `active`.
  Case-insensitive lookup per salon. One redemption per coupon+appointment.
- **Recharge offers** (`recharge_offers`): pay amount + bonus amount + label;
  seeded/demo `₹500→₹550`, `₹1000→₹1150`, `₹2000→₹2400` (bootstrap uses
  Starter/Popular/Best value: ₹500→₹550, ₹1000→₹1150, ₹2000→₹2400).
- **Loyalty**: `loyalty_accounts` (points, lifetimePoints) +
  `loyalty_transactions`; awarded on completion when enabled.

### 6.8 Analytics & reports (`services/analytics.ts`)

- Branch-scoped via `{ salonId, branchIds }`.
- `todayOverview`: visits, new/returning customers, appointments by status,
  walk-ins vs online, revenue collected (service records + wallet recharges),
  wallet vs direct payments, registrations, referral visits, wallet
  cash/bonus liabilities, referral reward expense.
- `dailyTrend`: gap-filled day series from real dates.
- `revenueReport`: gross sales, discounts, refunds, net collected, outstanding,
  wallet cash collected / bonus granted, direct collected, referral expense,
  liabilities, by service, by method, daily series.
- `retentionReport`: inactive 30/60/90, popular services, repeat %, average
  spend, referral acquisition, reminder conversions.
- `topCustomers`, `customerProfile`; CSV exports for wallet, payments, revenue,
  customers.

### 6.9 Audit, data requests, platform console

- `audit_logs` records actor, action, entity, meta JSON, IP, timestamp.
- Customer data export (`GET /api/customer/data-export`) and account deletion
  request (`POST /api/customer/account-deletion` → `data_requests` row).
- Platform: overview totals, list/search salons with counts and completed
  value, create salon (creates owner user + salon + branch + 3 standard
  recharge offers in a transaction), update salon (name/address/contact/status
  active↔suspended/plan trial|growth|pro), vendors list, platform audit.
  Suspended salons' public review page returns 404 and sessions are blocked.

---

## 7. Data Model (39 tables)

Grouped by purpose (full DDL is `SCHEMA` in `packages/core/src/db.ts`):

| Area | Tables |
|---|---|
| Meta / migrations | `schema_meta`, `app_meta` |
| Identity & auth | `users`, `sessions`, `otp_codes`, `auth_attempts` |
| Tenancy & org | `salons`, `branches`, `branch_settings`, `user_branches`, `staff`, `staff_breaks`, `staff_attendance` |
| Catalog | `services`, `branch_services`, `holidays` |
| Appointments & visits | `appointments`, `service_records`, `customer_profiles` |
| Wallet | `wallets`, `wallet_transactions` |
| Payments & refunds | `payment_orders`, `payment_events`, `refunds`, `recharge_offers` |
| Referrals | `referral_codes`, `referrals`, `reward_transactions` |
| Notifications | `notification_preferences`, `notifications`, `push_subscriptions`, `reminder_settings` |
| Promotions & loyalty | `coupons`, `coupon_redemptions`, `loyalty_accounts`, `loyalty_transactions` |
| Reviews | `salon_reviews` |
| Governance | `audit_logs`, `data_requests` |

Notable constraints:

- `wallet_transactions.idempotencyKey` UNIQUE (double-credit impossible).
- `appointments.idempotencyKey` UNIQUE.
- `notifications.reminderKey` UNIQUE.
- `salon_reviews` partial unique index on `appointmentId` (one review per visit).
- `refunds` cumulative check against `payment_orders.amountPaid`.
- `referrals` UNIQUE(`referrerId`, `referredCustomerId`).
- `services` prices and all money columns are integer paise; `appointments`
  stores a JSON snapshot of booked services.

---

## 8. API Surface (112 routes at time of writing)

`routeList()` in `packages/core/src/server.ts` is the authoritative inventory.
Groups:

| Group | Count | Examples |
|---|---|---|
| Health | 1 | `GET /api/health` |
| Auth `/api/auth` | 11 | `otp/request`, `otp/verify`, `dev-mode`, `dev-login`, `demo-accounts`, `demo-login`, `me`, `logout`, `logout-all`, `invite`, `password` |
| Public `/api/public` | 2 | `GET/POST /reviews/:salonId` |
| Catalog `/api/catalog` | 12 | `salon`, `branches`, `services`, `staff`, `availability`, `coupons`, `coupons/validate`, `recharge-offers`, `join/:code`, `referral-info`, `payment-status/:razorpayOrderId`, `cities` |
| Customer `/api/customer` | 20 | `home`, `bookings` CRUD/cancel/reschedule, `reviews/link`, `wallet` + receipt + CSV, `referrals`, `offers`, `profile`, `preferences`, `notifications` (+retry), `push-subscription`, `data-export`, `account-deletion` |
| Payments `/api/payments` | 7 | `orders`, `verify`, `simulate`, `webhook`, `config`, list orders, order fail |
| Admin `/api/admin` | 52 | overview, appointments (+calendar, status, no-show), availability, customers (+top, detail, wallet adjust, consent), wallet (+CSV), payments (+CSV), refunds, referrals (+config), reminders (settings/templates/run/retry), services, staff (+attendance), branches (+holidays), offers (recharge + coupons), reports (revenue + CSV, retention, customers CSV), users, audit, reviews, settings, me |
| Platform `/api/platform` | 7 | overview, salons list/create/detail/update, vendors, audit |
| Internal (outside dispatch) | 2 jobs | `/api/internal/reminders`, `/api/internal/reminders/appointments` (CRON_SECRET) |

Error shape is always `{ error: string, message: string, details?: unknown }`.
Protected routes return 401 anonymously, 403 on insufficient permission/branch.

---

## 9. Mobile App Architecture (`apps/mobile`)

### 9.1 One APK, three workspaces

- Package `com.salonpro.app`, version 2.2.0 / versionCode 11.
- `AuthProvider` restores a bearer token + server address from AsyncStorage on
  launch, calls `auth.me()`, and exposes `{ ready, user, wallet, signIn,
  signOut, refresh, patchUser }`. Any 401 clears the token and notifies the app
  via a listener.
- `RootNavigator` picks the shell from `user.workspace` (fallback from role):
  - no session → `AuthNavigator` (SignIn)
  - `client` → `ClientNavigator`
  - `vendor` → `VendorNavigator`
  - `platform` → `PlatformNavigator`

### 9.2 Workspaces & navigation

A **global bottom bar** (`GlobalTabBar` / `WorkspaceShell`) is rendered by each
stack's `layout`, not by the tab navigator — so it stays visible on pushed
details/forms and highlights the tab the screen belongs to. Tapping a tab
returns to the tab shell.

| Workspace | Tabs | Pushed screens |
|---|---|---|
| **Client** | Home · Book · Visits · Wallet · Profile | VisitDetail, Offers, Referral, Notifications, ProfileEdit, ServerSettings |
| **Vendor** | Today (`salon.report.read`) · Schedule (`salon.appointment.read`) · Customers (`salon.customer.read`) · Money (`salon.payment.read` or `.refund`) · More | AppointmentDetail, WalkIn, CustomerDetail, Analytics, Staff, Services, Reminders, Offers, Reviews, Settings, ServerSettings |
| **Platform** | Overview · Salons · Vendors · Audit · Account | SalonDetail, CreateSalon, ServerSettings |

Vendor tabs are **built from `user.permissions`** — a stylist sees Schedule +
More; a receptionist sees Schedule/Customers/Money subset; owner sees all.

### 9.3 Shared source pipeline (`apps/mobile-shared`)

The single source of truth for mobile code lives in
`apps/mobile-shared/src/`:

- `theme.ts` — design tokens (`colors`, `gradients`, `accents`, `space`,
  `radius`, `font`, `shadow`, `heading`, `label`, `body`, `statusColors`,
  `motion`). Aesthetic: warm paper/ink neutrals, vermilion-clay brand accent,
  Instrument Serif display headings, hairline rules, 4pt grid.
- `components.tsx` — UI kit: `Screen`, `GradientHeader`, `BrandMark`, `Card`,
  `Row`, `Divider`, `SectionTitle`, `Marquee`, `Button`, `Field`, `Chip`,
  `Banner`, `Badge`, `Empty`, `AppSheet`, `Loading`, `StatTile`, `Avatar`,
  `BarChart`, `ProgressBar`.
- `api.ts` — API client: runtime-selectable server address
  (`normalizeApiBase`, `initApiBase`, `setApiBase`, `checkApiBase`), token
  storage, `ApiError`, timeout/network errors, 401 auto-sign-out.
- `endpoints.ts` — typed endpoint map for auth/catalog/customer/payments/admin/
  platform.
- `types.ts` — API response/request types.
- `auth.tsx` — session context.
- `hooks.ts` — `useAsync`, `useDebounced`, `errorMessage`.
- `checkout.ts` — Razorpay checkout flow with honest simulated/live handling.
- `updates.tsx` — in-app APK updater.
- `ServerCard.tsx` — server address card used on sign-in and settings.

`scripts/sync-mobile-shared.sh` copies `apps/mobile-shared/src` →
`apps/mobile/src/shared/` and `packages/shared/src` → `apps/mobile/src/core/`;
copied files carry a `GENERATED FILE` header. Edit the shared sources and
re-run (the APK build also does this automatically). Never edit the copies.

### 9.4 App update mechanism (`updates.tsx`)

- Checks GitHub Releases at startup and at most every 10 minutes on foreground
  (and from a manual "Check for updates" row).
- Picks the newest published release with an asset matching the expected prefix
  (`mobile-customer-<version>.apk` — keeps compatibility with 1.0.5 updaters).
- Compares file-name version with installed `versionName`, downloads with
  progress, verifies package name, `versionCode` and GitHub SHA-256 digest when
  available, then opens Android's package installer.
- All prompts/progress/errors are SalonPro `AppSheet`s; only Android's final
  install confirmation (and permission screen) is system UI.
- APKs are signed with the same debug keystore as 1.0.4/1.0.5 (SHA-256
  `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`); keep
  `apps/mobile/android/app/debug.keystore` locally. Sideload-only; not Play
  Store eligible.
- Build: `SALONPRO_API_BASE=https://… bash scripts/build-mobile-apks.sh` →
  `artifacts/mobile-customer-<version>.apk`.

### 9.5 Server address & update configuration

- `src/config.ts`: `BUILD_API_BASE` (default hosted URL, rewritten at build
  time from `SALONPRO_API_BASE`), `SERVER_PRESETS`, `APP_VERSION`, `APP_NAME`,
  `APP_FLAVOR`.
- Sign-in / More → **Server address** lets each phone point at a different
  server; "Test and save" probes `/api/health` and requires `{ ok: true }` from
  a real SalonPro API before saving. Cleartext HTTP is allowed in the Android
  manifest for LAN servers.

### 9.6 Design rules in the app

- No native Android `Alert` dialogs for app-owned prompts — use `AppSheet`
  (monogram, serif title, custom motion). (A few less-used vendor screens still
  use native Alert — see Known gaps.)
- Every screen sits inside an error boundary showing a readable card + reload.
- Motion uses RN `Animated` only; no NativeWind/Reanimated/CSS runtime.
- Charts are hand-drawn with views (`BarChart`).

---

## 10. Configuration Reference (all optional)

Loaded from `.env` by the small parser in `env.ts` (no dotenv).

| Variable | Default | Effect |
|---|---|---|
| `PORT` | `4000` | API port |
| `DATABASE_URL` | `pglite:file:data/pglite` | Postgres connection (`postgresql://…` → Neon via `pg`; `pglite:*` → local WASM). Quote it in `.env` (contains `&`). |
| `SESSION_SECRET` | dev value | Hash key for session tokens, review tokens, referral tokens. Rotate to sign everyone out. |
| `SESSION_TTL_DAYS` | `30` | Session lifetime |
| `OTP_LENGTH` / `OTP_TTL_MINUTES` / `OTP_MAX_ATTEMPTS` | `6` / `5` / `5` | OTP settings |
| `OTP_RATE_LIMIT_PER_HOUR` | `10` | OTP requests per phone per hour |
| `OTP_PROVIDER_CONFIGURED` | `false` | Marks real OTP delivery; without it dev mock (or 503 in production) |
| `ALLOW_DEV_OTP` | `false` | Demo escape hatch: returns OTP in response even in production and enables dev PIN. Never for a real salon. |
| `DEV_LOGIN_PIN` | `1234` when dev/demo, empty otherwise | Developer sign-in PIN |
| `CRON_SECRET` | empty | Required for `/api/internal/reminders`; 503 when unset, timing-safe compare |
| `DATABASE_POOL_MAX` | `3` on Vercel, `6` otherwise | Pool size per instance |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | empty | Live-ish checkout/refund when both set; else simulated |
| `RAZORPAY_WEBHOOK_SECRET` | empty | Webhook HMAC secret (falls back to dev secret) |
| `ALLOW_PAYMENT_SIMULATION` | `true` | Allows signed simulated checkout payloads when not live |
| `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` | empty | WhatsApp Cloud API delivery |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | empty | Web push config flag |
| `WEB_ORIGIN` | `http://localhost:5173` | Base URL for message links and CORS allow-list |
| `NODE_ENV` | `development` | `production` disables demo login/PIN, refuses fake OTP, restricts CORS |

`GET /api/health` → `{ ok: true, time, nodeEnv, integrations, policy }` where
`integrations = { razorpayLive, razorpayWebhook, whatsapp, push, otpDelivery }`.

### Honesty matrix

| Integration | Unconfigured behaviour |
|---|---|
| OTP | Dev mock returns code on screen with notice; production → 503 `otp_unavailable` |
| Razorpay | `mode = 'simulated'`, real HMAC verification against dev secret, clearly labelled; never claims real money moved |
| Refunds | Non-simulated without keys → recorded `pending`, no false "processed" |
| WhatsApp / push / SMS | Never marked `sent`; stored `pending` with reason; opt-out `suppressed` |
| Push | Requires Firebase `google-services.json`; without it records "no device registered" |
| Google reviews | No Place ID → 4–5★ stored locally, no Google URL returned |

---

## 11. Running, Seeding & Scripts

Requires **Bun ≥ 1.2**.

```bash
bun install
bun run seed:reset      # DROP everything + seed demo data (LOCAL ONLY)
bun run dev             # API on :4000 (PGlite file DB if no DATABASE_URL)
curl -s localhost:4000/api/health
```

Production-style single process:

```bash
bun run build           # build Next.js API
bun start               # migrate then serve on :4000
bash scripts/serve.sh   # kill stale :4000, build if needed, print phone URL, start
```

**Live bootstrap (no demo data)** — one salon, one owner, one branch, 3 standard
recharge offers; idempotent (no-op if a salon already exists):

```bash
BOOTSTRAP_OWNER_PHONE=9812345678 \
BOOTSTRAP_OWNER_NAME="Deepa Menon" \
BOOTSTRAP_SALON_NAME="Blush Studio" \
BOOTSTRAP_ADDRESS="12 MG Road, Bengaluru" \
bun run seed:bootstrap
```

**Demo accounts** (password `salonpro123`, `isDemo = 1`, excluded from
production reporting; dev PIN `1234`):

| Role | Phone |
|---|---|
| Super admin | `9999999999` |
| Salon owner | `9800000001` |
| Branch manager | `9800000002` |
| Receptionist | `9800000003` |
| Stylist | `9800000010` |
| Customers | `9700000001` … `9700000020` |

**Scripts**

| Command | What it does |
|---|---|
| `bun run dev` / `build` / `start` | API dev / build / serve |
| `bun run seed` / `seed:reset` / `seed:bootstrap` | Seed empty DB / drop+seed demo / clean live salon |
| `bun run typecheck` | TS for core + next (tests included) |
| `bun run test` | shared + core + next parity |
| `bun run test:shared` / `test:api` / `test:next` / `test:smoke` | Subsets |
| `bun run mobile:sync` | Copy shared mobile source into the app |
| `bun run mobile:apks` | Build unified release APK into `artifacts/` |
| `bun run mobile:install` | `adb install` over USB |
| `cd apps/mobile && bun run test` | Jest smoke test rendering whole app |
| `cd apps/mobile && bunx tsc --noEmit` | Typecheck mobile app |
| `bash scripts/serve.sh` | Clean restart on :4000 |

Other scripts: `build-next.sh`, `sync-mobile-shared.sh`,
`build-mobile-apks.sh`, `install-apks.sh`, `fix-adb.sh`,
`generate-app-icons.py`, `ensure-demo-workspaces.ts`.

---

## 12. Deployment

- **API**: Vercel project with **Root Directory = `apps/next`**; Vercel
  installs from root `bun.lock`. Required env: `DATABASE_URL` (Neon pooled),
  `SESSION_SECRET`, `CRON_SECRET`; optional providers as above. First request
  runs schema migration. See `DEPLOY.md`.
- **Crons**: `apps/next/vercel.json` (2 daily jobs) + GitHub Actions workflow
  (needs repo variable `SALONPRO_API_URL` and secret `CRON_SECRET`; skips with
  warning if missing). `/api/health` opportunistic sweep is the final backstop.
- **Android**: `bash scripts/build-mobile-apks.sh` with JDK 17, Android SDK 36,
  build-tools 37.0.0, NDK 27.1.12297006, CMake 3.22.1. Output
  `artifacts/mobile-customer-<version>.apk`. Publish as a GitHub release tag
  with that exact filename for the in-app updater.
- **Legacy build**: `bash scripts/build-mobile-apks.sh legacy` builds the frozen
  1.0.5 customer/admin references. `com.salonpro.admin` is retired; admin users
  install the unified APK once manually.

---

## 13. Testing Strategy

- Runner: **Bun test**. Real router + real PGlite (Postgres WASM) — no DB
  server, network, or credentials needed.
- `test/setup-env.ts` sets `NODE_ENV=test`, `DATABASE_URL=pglite:memory:` and
  generous rate limits; must be imported first.
- `test/harness.ts` builds the router, resets+reseeds, serves on port 0, and
  exposes `get/post/patch/request/login` + direct `db`. Process-wide singleton;
  `close()` is a no-op because the in-memory DB dies with the process.
- Core suites cover: shared formatting helpers, db translation/tx/migrations/
  ledger-immutability, all routes (existence, auth 401, customer→admin 403, CSV
  exports), reviews funnel, smoke end-to-end journeys with SQL invariants,
  integration honesty, auth/sessions, booking state machine, wallet maths &
  bonus-before-cash, payments/signatures, referrals, RBAC/branch scoping,
  validation, analytics, platform tenancy.
- `apps/next/test/parity.test.ts` pins the deployed surface (catch-all dispatch
  parity, cron auth, 204/304 bodies, path handling).
- `packages/shared/test` covers paise formatting, rupee round-trip, phone
  masking, time conversion, date math.
- `cd apps/mobile && bun run test` renders and unmounts the whole app (Jest).
- `bun run typecheck` includes test files; a broken test fails typecheck.

---

## 14. Security Model (quick checklist)

- Sessions: random 256-bit bearer tokens, stored hashed with `SESSION_SECRET`;
  revocable individually/all; password change rotates sessions.
- OTP: hashed codes, TTL, attempt cap, per-phone rate limits, no fake delivery.
- Passwords: scrypt (random salt), timing-safe compare.
- RBAC enforced on server routes via permission catalog, plus branch/salon
  scoping derived from session; suspended tenants blocked at session resolution.
- Signed tokens: referral attribution, review hand-off, Razorpay checkout,
  Razorpay webhook, cron secret — all HMAC-SHA256 with timing-safe compares.
- Idempotency keys on bookings, payment orders, wallet ledger entries,
  notifications, provider events, refunds.
- Money integrity: append-only ledger, no negative wallet, transactions around
  multi-step money/status changes, `FOR`-style serialized PGlite queue (pg uses
  per-tx connections), commission/referral checks inside tx.
- HTTP hardening: body size limits, `nosniff`, `referrer-policy`,
  `X-Frame-Options: DENY`, CORS allow-list in production, raw bytes for webhook,
  uniform error shape, 401 on anonymous protected routes, 403 on cross-role
  access.
- Audit log for sensitive operations.
- Demo/dev escape hatches (`ALLOW_DEV_OTP`, dev PIN, demo login) are closed in
  real production and only opened by explicit opt-in for hosted demos.

---

## 15. Known Gaps & Constraints (tracked, not hidden)

- Staff **commission payouts** not built (raw data exists in `service_records`;
  commission rules stored on staff).
- **Bonus expiry sweep** not scheduled (setting/columns exist).
- **Retention policy** for PII not implemented (export/deletion request
  endpoints exist; `data_requests` is a queue).
- Loyalty/referral period boundaries use process clock, not a per-salon
  timezone library.
- APK is a **debug** build signed with debug keystore → sideload only, shows
  "unknown sources" warnings; cannot be uploaded to Play Store.
- In-app update last step remains Android's system installer confirmation
  (silent install needs device-owner provisioning).
- Push notifications require Firebase project + `google-services.json`; without
  it no device registers and no push is claimed.
- `WEB_ORIGIN` booking/referral links have no live booking page yet — nothing
  is sent without a WhatsApp provider; point `WEB_ORIGIN` at a future page or
  drop links when connecting a provider.
- A few less-used vendor screens (some appointments, refunds, reminders, staff
  attendance, role changes) still open Android's native `Alert` instead of
  `AppSheet`.
- Cancellation late-fee windows are written policy text; automated cancellation
  refunds prepaid wallet entries in full.
- Google reviews remain off for a salon until the owner sets its real Place ID.
- Hosted deployment: `https://salonpro-rosy.vercel.app` (per README/DEPLOY).
- On a LAN, phones must be on the same Wi-Fi as the server; use the app's
  Server address screen otherwise.

See `README.md` for operations detail and `REVIEW.md` for the spec critique and
recommended fixes.

---

## 16. Glossary

| Term | Meaning |
|---|---|
| **Wallet ledger** | Append-only `wallet_transactions`; balances derived, never stored |
| **Bonus** | Promotional credit; spent before cash by default, non-refundable as cash |
| **Cash** | Purchased wallet value; never expires |
| **Qualifying visit** | Referred customer's first completed & paid visit that triggers rewards |
| **Review token** | Short-lived HMAC token linking a review to one customer + completed visit |
| **Hosted review page** | Public `/r/<salonId>` page (4–5★ → Google hand-off, 1–3★ private) |
| **SCOPED** | Helper deriving salon/branch scope from the session |
| **Blocking statuses** | `booked`, `confirmed`, `checked_in`, `in_progress` — hold calendar slots |
| **Simulated mode** | Payment path with real signature maths against dev secret, labelled and no real money |
| **Dev mode** | OTP/PIN shortcuts for development and opted-in demos, always labelled |
