# Security Best Practices Report — SalonPro

**Date:** 2026-12-28
**Review type:** Static security audit against the `security-best-practices` skill guidance (TypeScript/Node, Next.js App Router, React frontend, React Native/Android, with shared SQL data layer).
**Scope:** `salonpro/` monorepo — `packages/core` (API server, routes, services, auth, DB schema, env), `packages/shared` (role/permission catalog, types), `apps/next` (hosted API proxy, review page, config), `apps/mobile-shared` and Android manifests/native updater code.
**Not modified:** No application code was changed as part of this review. Findings are advisory until fixes are approved.

## Executive Summary

The codebase has a solid structural foundation (parameterized SQL, scrypt password hashing, hashed random session tokens, per-request session re-resolution, fail-closed cron endpoint, patched Next.js 16.4.2, no dangerous HTML/SQL injection sinks found). However, there are **5 Critical**, **8 High**, **10 Medium**, and **5 Low** findings.

The most urgent risks are authorization and money-movement flaws in the admin and payment surfaces:

1. **Critical — Forgeable Razorpay webhooks** via a hard-coded fallback secret.
2. **Critical — Payment simulation enabled by default**, letting any signed-in customer mint wallet balance.
3. **Critical — Cross-tenant role escalation** through `PATCH /api/admin/users/:id` (owner can assign `super_admin` to any account).
4. **Critical — Refund endpoint** can mint arbitrary wallet balance without a payment and can double-refund a live order (Razorpay + wallet).
5. **Critical — Staff creation lets a branch manager mint a `salon_owner` account**, and the scope helper silently falls back to the **first salon in the database** for accounts without a salon link.

Because several Critical findings are **configuration-dependent** (they require missing/weak environment values that have unsafe defaults), the default configuration is not safe for multi-tenant or real-money production use. Fix the Critical items before any public deployment, then work through the High cross-tenant IDOR/scoping findings.

No live secrets were read or printed in this report; the only literal credential-like values quoted below are hard-coded development fallbacks already present in committed source code.

---

## Scope, Methodology & Severity

- **Method:** Manual code review of all route handlers, auth/session middleware, payment/refund services, booking/availability services, RBAC map, schema defaults, server CORS/error handling, hosted Next.js routes/config, and mobile networking/storage/updater code. Targeted static searches for injection sinks, `dangerouslySetInnerHTML`, `eval`, secret defaults, unscoped queries, and role checks.
- **Did not execute live exploit requests** against any environment. Exploitability statements assume standard attacker capabilities (any authenticated customer/staff/owner of a tenant, or unauthenticated network access as noted).
- **Severity scale:**
  - **Critical:** Direct tenant/platform takeover, arbitrary money/value creation, or full auth bypass.
  - **High:** Cross-tenant data exposure or write access, privilege boundary bypass, or significant financial integrity failure.
  - **Medium:** Meaningful privacy/compliance/abuse risk or defense-in-depth failure requiring additional conditions.
  - **Low:** Hardening issues, information leakage, or latent issues in currently disabled features.
- **Out of scope:** TLS termination/hosting infrastructure, cloud IAM/firewalls, Razorpay dashboard configuration, database backups/operational security, physical device security, and third-party dependency audit beyond the checked Next.js framework version. Lack of TLS itself is not reported (the mobile cleartext finding concerns the app allowing cleartext explicitly).

---

## Critical Findings

### 1. Razorpay webhook signatures fall back to a public hard-coded secret

**Severity:** Critical
**Files:**
- `packages/core/src/services/payments.ts:22, 28-30, 49-55`
- `packages/core/src/env.ts:89`
- `packages/core/src/routes/payments.ts:349-414` (verification at `:356`; credit/settle at `:368-386`)

**Evidence:**
```ts
// services/payments.ts
22  const DEV_SECRET = 'dev_razorpay_secret_not_for_production';
...
49  export function verifyWebhookSignature(rawBody: string, signature: string): boolean {
50    const secret = env.razorpayWebhookSecret || DEV_SECRET;
51    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
```
```ts
// routes/payments.ts
356  if (!verifyWebhookSignature(raw, signature)) { ... }
...
381  if (type === 'payment.captured' || type === 'order.paid') {
382    const paymentId = String(paymentEntity.id ?? `pay_wh_${order.id}`);
383    if (order.purpose === 'wallet_recharge') await applyRecharge(order.id, paymentId, `webhook:${eventId}`);
384    else await settleAppointmentPayment(order.id, paymentId);
```
`env.ts:89` defaults `razorpayWebhookSecret` to an empty string, and `integrations.razorpayLive` (`env.ts:135`) does not require a webhook secret. The handler also does not verify that the webhook payment `amount`/`currency`/`status` matches the stored order.

**Impact:** If `RAZORPAY_WEBHOOK_SECRET` is unset (the default), anyone who can read this public source can sign a `payment.captured`/`order.paid` payload with the known constant and credit their own wallet or settle an appointment without paying, even with live Razorpay API keys configured.

**Fix:**
- Fail startup in production if `RAZORPAY_WEBHOOK_SECRET` (or live Razorpay config) is missing; never fall back to a constant for webhook/checkout verification in production.
- Scope the dev fallback to non-production explicitly and, ideally, generate a random per-process/per-deployment secret for local mocks instead of a fixed literal.
- In the handler, validate `event` type, `paymentEntity.order_id` ownership, `status === 'captured'` and `amount === order.amount` (and currency) before crediting/settling; reject/ignore mismatches.
- Add replay/already-paid assertions (order status checks) and audit logging for rejected webhooks.

**Mitigation until fixed:** Set a strong random `RAZORPAY_WEBHOOK_SECRET` in every environment; do not expose `/api/payments/webhook` until it is set; disable payment operations if live keys exist without a webhook secret.

---

### 2. Payment simulation defaults to enabled and lets any customer mint balance

**Severity:** Critical
**Files:**
- `packages/core/src/env.ts:91`
- `packages/core/src/routes/payments.ts:41-49, 59-72, 88-97, 141-143, 309-343`
- `packages/core/src/services/payments.ts:24-32`

**Evidence:**
```ts
// env.ts
91  allowPaymentSimulation: bool('ALLOW_PAYMENT_SIMULATION', true),
```
```ts
// routes/payments.ts
313  if (integrations.razorpayLive) throw badRequest('Live Razorpay keys are configured — use Razorpay Checkout.');
314  if (!env.allowPaymentSimulation) throw badRequest('Payment simulation is disabled.');
...
319  const order = await getOrderByRazorpayId(body.razorpayOrderId);
321  if (order.customerId !== req.auth!.id) throw badRequest('That payment does not belong to this account.');
...
330  const paymentId = `pay_sim_${order.id}`;
335  await claimEvent(...);
336  if (order.purpose === 'wallet_recharge') {
337    const result = await applyRecharge(order.id, paymentId, 'simulated');
```
Recharge orders accept a caller-provided `amount` with only a minimum (`routes/payments.ts:45` `min(10000)`, no maximum), and `/orders` returns the simulated signature/payment id whenever `PAYMENT_MODE === 'simulated'` (`:142-143`; `services/payments.ts:32`).

**Impact:** In any production deployment where live Razorpay keys are not configured (the default mode), any authenticated customer can create a recharge order for an arbitrary amount and call `/api/payments/simulate` to credit their wallet for free; appointment orders can likewise be marked paid without money moving.

**Fix:**
- Default `ALLOW_PAYMENT_SIMULATION` to `false` in every environment; allow simulation only when `NODE_ENV !== 'production'` **and** an explicit `ALLOW_PAYMENT_SIMULATION=true` is set.
- Remove `simulatedSignature`/`simulatedPaymentId` from `/orders` responses unless a dedicated dev flag is enabled.
- In production, fail closed if payment keys are missing instead of entering simulated mode silently (`PAYMENT_MODE` derived from config with an explicit "misconfigured" state).
- Bound recharge amounts (server-side offers or a configured maximum) instead of accepting unbounded caller-specified `amount`.

**Mitigation until fixed:** Set `ALLOW_PAYMENT_SIMULATION=false` everywhere; if live keys are not yet available, do not deploy wallet/payment flows publicly.

---

### 3. Any salon owner can change any account's role to `super_admin`

**Severity:** Critical
**Files:**
- `packages/core/src/routes/admin.ts:1079-1097`
- `packages/core/src/lib/schemas.ts:35-42`
- `packages/shared/src/index.ts:17-24, 118-146, 211-218`

**Evidence:**
```ts
// schemas.ts
35  export const roleSchema = z.enum(ROLES);          // ROLES includes 'super_admin'
37  export const userUpdateSchema = z.object({
...
40    role: roleSchema.optional(),
```
```ts
// routes/admin.ts
1079 adminRouter.patch('/users/:id',
1081   requireCapability(can.manageSettings, 'Only an owner can change roles.'),
1082   handler(async (req, res) => {
1083     const body = userUpdateSchema.parse(req.body);
1084     const user = await one<{ id: string; role: string }>('SELECT id, role FROM users WHERE id = ?', req.params.id!);
1085     if (!user) throw notFound('User not found.');
1086     if (user.id === req.auth!.id && body.role && body.role !== user.role) throw badRequest('You cannot change your own role.');
1087     if (body.role) await run('UPDATE users SET role = ?, updatedAt = ? WHERE id = ?', body.role, new Date().toISOString(), user.id);
```
`can.manageSettings` maps to `salon.user.manage` (`auth.ts:231`), which `salon_owner` holds via `ALL_SALON_PERMISSIONS` (`packages/shared/src/index.ts:118-146, 213`). The target user query has no tenant/salon filter; only changing one's **own** role is blocked, and `userUpdateSchema.role` accepts every role in `ROLES`, including `super_admin`.

**Impact:** Any salon owner can promote any account (for example a phone-controlled account they create via `POST /api/admin/staff`, then update) to `super_admin`, or deactivate platform admins and revoke their sessions — achieving full platform takeover.

**Fix:**
- Remove `super_admin` (and ideally all platform roles) from `userUpdateSchema` for salon-facing routes; restrict role assignment to a dedicated platform endpoint requiring `platform.vendor.invite`/`platform.salon.manage`.
- Scope the target user to the caller's salon: join `staff`/`user_branches`/`salons.ownerId` and require the target belongs to the caller's tenant. Never allow modifying platform admins or other tenants' users.
- Explicitly enumerate assignable salon roles (`salon_staff`, `receptionist`, `branch_manager`) and enforce owner-only transitions with audit; disallow changing role for users in another salon.
- Add authorization regression tests: owner of salon A cannot read/update users of salon B or assign `super_admin`.

**Mitigation until fixed:** Temporarily disable `PATCH /api/admin/users/:id` or restrict it to a reviewed allow-list until patched.

---

### 4. Refund endpoint mints arbitrary wallet balance and double-refunds live orders

**Severity:** Critical
**Files:**
- `packages/core/src/services/refunds.ts:27-44, 50-99, 117-128, 150-156`
- `packages/core/src/routes/admin.ts:507-523`
- `packages/shared/src/index.ts:134, 162`

**Evidence:**
```ts
// services/refunds.ts
28  const order = args.paymentOrderId
29    ? await one('SELECT * FROM payment_orders WHERE id = ? AND salonId = ?', ...)
...
36    : null;
38  const refundable = order ? order.amountPaid - (await refundedAmount(order.id)) : Number.MAX_SAFE_INTEGER;
39  if (order && args.amount > refundable) throw conflict(...);
42  if (!order && !args.toWallet) throw badRequest(...);
```
```ts
50  if (order && order.status === 'paid' && order.mode !== 'simulated') {
...
56    const res = await fetch(`https://api.razorpay.com/v1/payments/${order.paymentId}/refund`, ...);
...
84  if (status === 'processed' && args.toWallet !== false) {
85    const wallet = await getOrCreateWallet(args.salonId, args.customerId);
86    const entry = await postEntry({ ... amount: args.amount, balanceType: 'cash', ... });
...
125 if (args.appointmentId) {
126   await run("UPDATE appointments SET paymentStatus = 'refunded', paidAmount = 0, updatedAt = ? WHERE id = ?", now, args.appointmentId);
```
```ts
// routes/admin.ts
507 adminRouter.post('/refunds', requireCapability(can.processRefund, ...), ...)
519   toWallet: z.boolean().default(true),
```
- When no `paymentOrderId`/`appointmentId` resolves to an order, `refundable` is `Number.MAX_SAFE_INTEGER` and any amount is accepted; `toWallet` is `true` by default.
- `args.customerId` is never compared to `order.customerId`; the wallet credit goes to whatever caller-supplied customer id is passed.
- For a live paid order with `toWallet: true`, the code **both** executes a Razorpay refund and credits the wallet (line 84 checks status, not payment channel).
- `appointmentId` is not verified to belong to the salon or to the refunded order; partial refunds always mark the appointment `refunded` with `paidAmount = 0`.
- `can.processRefund` is held by both `salon_owner` and `branch_manager` (`shared/index.ts:162`).

**Impact:** An owner or branch manager can credit unlimited wallet balance with no payment and can extract a refund from Razorpay while also crediting the same amount to a wallet, causing direct financial loss and fake wallet balances.

**Fix:**
- Require an existing paid order scoped to `(id, salonId)` and derive `customerId` from the order; verify the order belongs to the given customer and appointment (and that the appointment belongs to the salon/order).
- Remove the "no order" path (or require an explicit compensating adjustment with separate permission/audit); cap at `amountPaid - refundedAmount` including pending/processed refunds; reject non-positive/zero-paid orders.
- Never both call the provider refund and credit the wallet for the same amount; choose one destination based on payment source/order mode, and record provider refund id/status atomically.
- Mark orders/appointments as `partially_refunded` correctly; update `paidAmount` by the actual refunded amount, not to zero unconditionally.
- Make idempotency key per refund operation/idempotency token, not `refund_${order}_${amount}`; hold transaction/lock around eligibility checks.
- Verify the appointment belongs to the salon for regardless of order branch; require capability `salon.payment.refund` only for properly scoped refunds.

**Mitigation until fixed:** Set `toWallet` default to `false`, require a valid `paymentOrderId` in API validation, and freeze/disable `/api/admin/refunds` for branch managers until patched.

---

### 5. Staff creation can mint `salon_owner` accounts, and `SCOPED` falls back to the first salon

**Severity:** Critical
**Files:**
- `packages/core/src/routes/admin.ts:750-792` (role handling `:768-779`; inserts `:782-788`)
- `packages/core/src/lib/schemas.ts:67-77` (`role` enum at `:73`)
- `packages/core/src/lib/scope.ts:12-35` (fallback at `:19-27`, branch fan-out at `:29-32`)
- `packages/core/src/auth.ts:107-114, 124-144, 149-152`
- `packages/shared/src/index.ts:17-24, 148-168, 213`

**Evidence:**
```ts
// routes/admin.ts
750 adminRouter.post('/staff',
752   requireCapability(can.manageStaff),
...
768     const role = body.role ?? 'salon_staff';
...
775     else {
776       userId = crypto.randomUUID();
777       await run('INSERT INTO users (id, name, phone, role, status, isDemo, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?)',
778         userId, body.name!, phone, role, 'active', 0, now, now);
779     }
```
```ts
// lib/scope.ts
19  if (auth.role === 'super_admin' && requestedSalon) {
20    salonId = requestedSalon;
21  } else if (auth.salonId) {
22    salonId = auth.salonId;
23  } else {
24    const salon = await one<{ id: string }>('SELECT id FROM salons LIMIT 1');
25    if (!salon) throw notFound('No salon is configured yet.');
26    salonId = salon.id;
27  }
28
29  let branchIds = auth.branchIds;
30  if (auth.role === 'super_admin' || auth.role === 'salon_owner') {
31    branchIds = (await all('SELECT id FROM branches WHERE salonId = ?', salonId)).map((b) => b.id);
32  }
```
`staffSchema.role` accepts `'salon_owner'` (`schemas.ts:73`), and `salon.staff.manage` is available to both owners and branch managers (`shared/index.ts:154, 162`). `buildSessionUser` resolves `salon_owner` solely through `salons.ownerId` (`auth.ts:107-114`); a newly created `salon_owner` user is not recorded as `ownerId`, so `salonId` is `null`. `SCOPED()` then falls into the `else` branch and returns the **first salon in the whole database**; the `salon_owner` check on line 30 then grants **all branches** of that salon, and `salon_owner` permissions include owner-only capabilities (user management, audit, settings, refunds).

**Impact:** A branch manager (or any tenant owner) can create a new account with their own phone, sign in via OTP, and obtain full `salon_owner` access to whichever salon happens to be first in the database (potentially another tenant), and from there reach `super_admin` via finding #3.

**Fix:**
- Remove `salon_owner` (and any platform role) from `staffSchema.role`; only create staff accounts as `salon_staff`, and require explicit owner/admin action with unambiguous tenant linkage for manager/receptionist roles.
- Never create a user with an elevated role based on staff-creation input; validate the caller's authorization for the target role.
- In `SCOPED()` and `scopedSalonId()`, throw `forbidden` when a non-`super_admin` session has no `salonId`; never fall back to `SELECT ... FROM salons LIMIT 1`. `salon_owner` access must be based on the `salons.ownerId` relationship, and an account must not gain scope from the first-row fallback.
- Ensure staff accounts are linked to the same salon as the caller, and audit role assignment.

**Mitigation until fixed:** Remove `salon_owner` from the allowed staff schema/UI, and ensure no production data has unmapped admin roles; do not expose admin routes until fixed.

---

## High Findings

### 6. Hard-coded fallback `SESSION_SECRET` used for session hashing and HMAC tokens

**Severity:** High
**Files:**
- `packages/core/src/env.ts:70`
- `packages/core/src/auth.ts:56-68, 173-188`
- `packages/core/src/services/reviews.ts:65-67, 94-122`
- `packages/core/src/services/referral.ts:54-68`

**Evidence:**
```ts
// env.ts
70  sessionSecret: str('SESSION_SECRET', 'dev-session-secret-change-me'),
```
```ts
// auth.ts
63  sha256(token + env.sessionSecret),
...
100 ... // review tokens
// services/reviews.ts
65  function signReviewBody(body: string): string {
66    return crypto.createHmac('sha256', env.sessionSecret).update(body).digest('base64url');
67  }
// services/referral.ts
57  const sig = crypto.createHmac('sha256', env.sessionSecret).update(payload).digest('base64url');
```
There is no startup validation in `env.ts` that rejects the default/empty secret when `NODE_ENV=production`.

**Impact:** A production deployment that forgets `SESSION_SECRET` uses a publicly known key for all HMAC-signed review hand-off and referral attribution tokens (and session hash derivation), allowing forged tokens for any tuple/code an attacker can identify and undermining the secrecy of all derived credentials.

**Fix:**
- Validate at startup: in production, require a non-default `SESSION_SECRET` of sufficient entropy (e.g., ≥32 bytes) and crash on failure.
- Use separate secrets/purpose-specific keys for session hashing, review tokens, referral tokens, and payment signatures; support key rotation.
- Document secret generation and rotate the default away in all existing deployments.

**Mitigation until fixed:** Generate and set a unique strong `SESSION_SECRET` in every environment before deployment.

---

### 7. Admin user directory leaks all tenants' staff and platform accounts

**Severity:** High
**Files:** `packages/core/src/routes/admin.ts:1059-1077`

**Evidence:**
```ts
1063  const { salonId } = await scope(req);
1064  const users = await all(
1065    `SELECT u.id, u.name, u.phone, u.email, u.role, u.status, u.createdAt,
1066            (SELECT string_agg(b.name, ',') FROM user_branches ub JOIN branches b ON b.id = ub.branchId WHERE ub.userId = u.id) AS branchNames,
1067            (SELECT COUNT(*) FROM sessions s WHERE s.userId = u.id AND s.revokedAt IS NULL AND s.expiresAt > ?) AS activeSessions
1068       FROM users u
1069      WHERE u.role <> 'customer'
1070         OR EXISTS (SELECT 1 FROM referrals r WHERE r.salonId = ? AND (r.referrerId = u.id OR r.referredCustomerId = u.id))
1071      ORDER BY u.role, u.name`,
```
Only `salon.manageSettings` (salon owners) is required, and the fetched `salonId` is used only for the referral subquery — every non-customer user across every salon (and `super_admin` platform accounts) is returned with phone, email, role, status, branch names, and active session counts.

**Impact:** Any salon owner can enumerate all staff and platform administrators across tenants (phone/email/role/active sessions), exposing cross-tenant personal data and enabling targeting of finding #3.

**Fix:** Scope the query to users affiliated with the caller's salon (staff/user_branches/salon owner, plus referred customers), exclude platform roles from salon-facing listings, and add a separate platform-only endpoint for platform account listing with `platform.*` permission.

**Mitigation:** Suppress or restrict `/api/admin/users` until scoping is fixed.

---

### 8. Admin audit log is not tenant-scoped

**Severity:** High
**Files:** `packages/core/src/routes/admin.ts:1099-1126`
Related: `packages/core/src/auth.ts:286-305` (`audit_logs` has no `salonId`)

**Evidence:**
```ts
1102  const query = z.object({ limit: ..., entityType: ..., action: ... }).parse(req.query);
1106  const clauses: string[] = ['1=1'];
...
1119  `SELECT al.*, u.name AS actorName FROM audit_logs al LEFT JOIN users u ON u.id = al.actorId
1120    WHERE ${clauses.join(' AND ')} ORDER BY al."timestamp" DESC LIMIT ?`,
```
`can.viewAudit` maps to owner-only `salon.audit.read`, but no `salonId`/tenant predicate is applied and `audit()` does not store a salon id.

**Impact:** Any salon owner can read every salon's audit entries (actor names, actions, entity ids, arbitrary metadata, IP addresses), leaking cross-tenant operational and personal data.

**Fix:** Add `salonId` (nullable for platform) to `audit_logs` and populate it in `audit()` call sites/context; filter `/admin/audit` by `salonId` (and platform-wide logs only in a `platform.audit.read` route). Backfill/migrate legacy rows and avoid exposing legacy rows to salon owners.

**Mitigation:** Restrict `/api/admin/audit` to platform admins until tenant scoping is implemented.

---

### 9. Staff create/update accepts arbitrary `branchId`/`userId`, enabling cross-tenant branch linkage

**Severity:** High
**Files:**
- `packages/core/src/routes/admin.ts:750-792, 794-813`
- `packages/core/src/auth.ts:124-144`
- `packages/core/src/routes/admin.ts:163-169, 241-267`
- `packages/core/src/lib/scope.ts:29-32`

**Evidence:**
```ts
// routes/admin.ts POST /staff
755  const body = staffSchema.parse(req.body);
...
771  if (!userId) {
...
782  await run('INSERT INTO staff (id, salonId, branchId, userId, ...)', staffId, salonId, body.branchId, userId, ...);
788  await run('INSERT INTO user_branches (userId, branchId) VALUES (?,?) ON CONFLICT DO NOTHING', userId, body.branchId);
// PATCH /staff/:id
798  const { salonId } = await scope(req);
799  const staff = await one('SELECT * FROM staff WHERE id = ? AND salonId = ?', req.params.id!, salonId);
...
803  'UPDATE staff SET ... branchId = ? WHERE id = ?', ..., body.branchId ?? staff.branchId, staff.id,
```
`branchId` is never verified to belong to `salonId`/caller `branchIds`, and an existing `userId` is accepted without verifying affiliation. `buildSessionUser` derives `branchIds` for branch managers/receptionists from `user_branches`, and endpoints such as `GET /appointments/:id` (`admin.ts:168`) and `POST /appointments/:id/status` (`:254`) check only `branchIds.includes(appt.branchId)` without checking `appt.salonId === salonId`.

**Impact:** A manager can create a new staff/receptionist account with a victim tenant's `branchId`; that account then receives the victim branch in its `branchIds` and can read or transition victim-branch appointments by ID (and an arbitrary existing `userId` can be linked into the attacker's staff roster and branch assignments). Cross-tenant branch isolation is broken for appointment detail/status.

**Fix:**
- Validate `branchId` with `SELECT id FROM branches WHERE id = ? AND salonId = ?` and require it is in the caller's authorized `branchIds`.
- Validate `userId`: must not belong to another salon/staff record; reject or require platform support for linking existing users; never insert `user_branches` for a branch outside the caller's salon.
- In appointment detail/status/cancel/reschedule handlers, require `appt.salonId === salonId` in addition to branch membership; filter branchIds by salon when building the session.
- Audit staff/branch changes; add cross-tenant tests.

---

### 10. Booking read/reschedule IDOR and missing branch/staff validation

**Severity:** High
**Files:**
- `packages/core/src/routes/customer.ts:153-163` (GET booking), `:186-221` (reschedule), `:165-184` (cancel)
- `packages/core/src/services/booking.ts:158-173, 192-223` (create booking)
- `packages/core/src/services/availability.ts:73-88, 105-149, 152-165`

**Evidence:**
```ts
// routes/customer.ts GET /bookings/:id
157  const appt = await getAppointment(req.params.id!);
...
160  if (appt.customerId !== req.auth!.id && req.auth!.role === 'customer') throw forbidden();
161  res.json({ appointment: appt });
// POST /bookings/:id/reschedule
199  if (appt.customerId !== req.auth!.id && req.auth!.role === 'customer') throw forbidden();
...
206  const staffId = await pickAvailableStaff(appt.branchId, body.date, start, end, body.staffId ?? appt.staffId);
...
209  await run('UPDATE appointments SET date = ?, startTime = ?, endTime = ?, staffId = ?, updatedAt = ? WHERE id = ?', ...);
```
```ts
// services/availability.ts
159  if (preferredStaffId) {
160    return (await isFree(preferredStaffId, date, start, end)) ? preferredStaffId : null;
161  }
```
For any non-customer role (all staff/owner roles), the ownership check is skipped. `GET /bookings/:id` returns the raw appointment row (customer id, notes, totals, payment status) across tenants; `reschedule` performs a direct `UPDATE ... WHERE id = ?` with no `assertBranchAccess`/salon check. `pickAvailableStaff` with a caller-supplied `staffId` only checks `isFree` (staff working hours/breaks/conflicts) and never verifies the staff belongs to the salon/branch; `isFree` does not check branch opening hours/holidays. The same helper is used by `createBooking` (`booking.ts:168`) and `/customer/bookings` accepts caller `staffId`.

**Impact:** Any authenticated staff account can read arbitrary appointments across tenants and reschedule them to any date/time/stylist; customers can attach victim-salon staff to their bookings and book/reschedule outside branch hours or on holidays, leaking cross-tenant scheduling data and corrupting calendars.

**Fix:**
- Enforce explicit ownership: customers must match `appt.customerId`; staff must have `appt.salonId === scopedSalonId` and `branchIds.includes(appt.branchId)` (use `assertBranchAccess`), otherwise 404/403. Apply to GET/cancel/reschedule uniformly.
- Validate `staffId` belongs to the appointment's branch/salon (`staff.salonId === appt.salonId AND staff.branchId === appt.branchId`), and validate the new slot against branch opening hours, holidays, past-date rules, and staff breaks/working hours; pass `excludeAppointmentId: appt.id` on reschedule.
- Restrict rescheduling states to `booked`/`confirmed` (not `in_progress`) and re-check conflict inside a transaction.
- Remove staff-id trust from customer-supplied booking bodies unless validated against branch.

---

### 11. Unvalidated `branchId` leaks cross-tenant staff schedules and commission rules

**Severity:** High
**Files:**
- `packages/core/src/routes/catalog.ts:67-92` (staff), `:95-133` (availability)
- `packages/core/src/routes/admin.ts:282-309` (admin availability)
- `packages/core/src/services/availability.ts:11-31, 59-66, 105-148`

**Evidence:**
```ts
// routes/catalog.ts
71  const branchId = z.string().min(1).parse(req.query.branchId);
72  const includeInactive = req.query.includeInactive === 'true' && req.auth!.role !== 'customer';
73  const staff = await staffForBranch(branchId, includeInactive);
...
86  workingHours: parseJson(staffRow.workingHours, {}),
87  commissionRules: parseJson(staffRow.commissionRules, {}),
...
95  catalogRouter.get('/availability', requireAuth, ...)
101   branchId: z.string().min(1),
110   const services = await resolveServices(salonId, query.branchId, serviceIds);
119   const result = await findSlots({ branchId: query.branchId, ... });
```
```ts
// routes/admin.ts
285  const { salonId } = await scope(req);
287  const query = z.object({ branchId: z.string(), ... }).parse(req.query);
300  await findSlots({ branchId: query.branchId, ... });
```
The catalog endpoints only require authentication (any customer/staff) and pass the caller-provided `branchId` directly into unscoped queries (`staffForBranch`, `findSlots`, `branchDayHours`, `isHoliday`, `staffWorkingWindow`). The admin availability handler also lacks any check that `branchId` is in the caller's `branchIds`.

**Impact:** Any authenticated user, including a customer, can enumerate any branch's staff names, working hours, breaks/availability and internal commission rates (`commissionRules`) across tenants by supplying arbitrary branch IDs; admin availability has the same cross-tenant slot/staff leak for any admin role.

**Fix:** Resolve `branchId` only after verifying `branches.id = ? AND salonId = ?` (and `branchIds.includes(branchId)` in admin routes); derive customer branch from the session/profile where possible. Return only public display fields (never `commissionRules`) from `/api/catalog/staff`; restrict `includeInactive` and sensitive attendance data to authorized staff. Add tests with cross-salon branch IDs.

---

### 12. Admin customer detail, consent, and wallet endpoints are not salon-scoped

**Severity:** High
**Files:**
- `packages/core/src/routes/admin.ts:342-363` (detail), `:392-401` (consent), `:365-389` (wallet adjust), `:173-220` (walk-in/booking customer lookup)
- `packages/core/src/services/analytics.ts:410-418`
- `packages/core/src/services/notifications.ts:21-41` (defaults used for missing profile)

**Evidence:**
```ts
// routes/admin.ts GET /customers/:id
348  const profile = await customerProfile(salonId, id);
...
357  rewards: await all('SELECT * FROM reward_transactions WHERE customerId = ? ORDER BY createdAt DESC', id),
358  referrals: await all('SELECT * FROM referrals WHERE referrerId = ? OR referredCustomerId = ? ORDER BY createdAt DESC', id, id),
360  loyalty: await one('SELECT * FROM loyalty_accounts WHERE customerId = ?', id),
```
```ts
// services/analytics.ts
410 export async function customerProfile(salonId: string, customerId: string) {
411   const row = await one(
412     `SELECT u.id, u.name, u.phone, u.createdAt, p.*
413        FROM users u LEFT JOIN customer_profiles p ON p.customerId = u.id
414       WHERE u.id = ?`,       // no role / salon predicate
415     customerId);
```
```ts
// routes/admin.ts POST /customers/:id/consent
394  requireCapability(can.viewCustomers),
397  await run('UPDATE customer_profiles SET marketingConsent = ? WHERE customerId = ?', body.marketingConsent, req.params.id!);
```
`customerProfile` matches any `users.id` (including staff/platform accounts) and does not require `p.salonId === salonId`. Rewards/referrals/loyalty and consent update are keyed only by `customerId`. `/admin/customers/:id/wallet/adjust` (owner-only) creates/adjusts a wallet in the caller's salon for any `customerId`, and walk-in booking accepts any existing user by `customerId`/phone without checking salon membership (`admin.ts:199-220`).

**Impact:** Owner/manager/receptionist staff can read cross-tenant customers' (and even non-customer users') PII (name, phone, birthday, marketing consent), reward/referral/loyalty data, and alter marketing consent globally; owners can create/adjust wallets for arbitrary users. This is a cross-tenant privacy and data-integrity breach.

**Fix:**
- Scope `customerProfile` to `u.role = 'customer'` and the customer's membership in the salon (`p.salonId = ?` or verified service/wallet/appointment relationship); filter rewards/referrals/loyalty by `salonId` and/or verified membership.
- Apply `WHERE customerId = ? AND salonId = ?` for consent updates (or require a salon-scoped profile row), check affected rows, and require an appropriate capability (`salon.customer.manage` for write).
- Verify `customerId` exists and belongs to the caller's salon for walk-in booking, wallet adjust, and appointment creation.
- Add cross-tenant access tests using two seeded salons.

---

### 13. Appointment completion trusts staff-selected "online" payment without verification

**Severity:** High
**Files:**
- `packages/core/src/services/booking.ts:354-418, 488-497`
- `packages/core/src/routes/admin.ts:241-267`
- `packages/shared/src/index.ts:183-189`

**Evidence:**
```ts
// services/booking.ts changeStatus
366  if (args.status === 'completed') {
368    const method: PaymentMethod = args.paymentMethod ?? appt.paymentMethod ?? 'pay_at_salon';
369    const due = appt.totalAmount - appt.paidAmount;
...
388    } else if (due > 0 && (method === 'cash' || method === 'pay_at_salon')) {
389      cashAmount = due;
390    } else if (due > 0) {
391      onlineAmount = due;       // no payment order / gateway verification
392    }
394    const paidAmount = appt.totalAmount;
...
488    await run("UPDATE appointments SET status = 'completed', paidAmount = ?, paymentStatus = 'paid', paymentMethod = ?, ...", paidAmount, method, ...);
496    await referralService.qualifyForAppointment(appt.id);
```
```ts
// routes/admin.ts
241 adminRouter.post('/appointments/:id/status',
243   requireCapability(can.completeService, ...),
249   paymentMethod: z.enum(['wallet', 'online', 'pay_at_salon', 'cash', 'upi_card']).optional(),
```
`salon_staff` has `salon.appointment.complete`; the status route allows `salon_staff` to complete appointments. Any non-wallet, non-cash method (`online`, `upi_card`) with `due > 0` falls into the final `else if` branch and marks the appointment fully paid while recording online revenue, without checking for a paid `payment_orders` row.

**Impact:** Staff can fabricate online/UPI payments to mark appointments paid, inflate revenue reports/commissions and service records, and trigger loyalty credits and referral wallet rewards (`qualifyForAppointment` checks only `paymentStatus === 'paid'`); no money was actually collected.

**Fix:**
- For `online`/`upi_card` completion, require a verified paid `payment_orders` row linked to the appointment/customer whose `amountPaid >= due` (verified via signature/webhook/live provider lookup), and derive `paidAmount` from actual payments rather than setting it to `totalAmount`.
- Restrict `paymentMethod` selection to permitted roles/operational flows; require wallet debit atomicity; consider manager/owner approval for offline-other payment methods and audit.
- Recompute loyalty/referral qualification only from recorded payments/ledger entries.

---

## Medium Findings

### 14. Global idempotency key collisions expose other users' bookings/orders

**Severity:** Medium
**Files:**
- `packages/core/src/services/payments.ts:72-80, 87-105`
- `packages/core/src/services/booking.ts:144-156`
- `packages/core/src/routes/payments.ts:41-49, 88-97`
- `packages/core/src/routes/customer.ts:107-128`; `routes/admin.ts:173-236`

**Evidence:** `createOrder` queries `SELECT * FROM payment_orders WHERE idempotencyKey = ?` and returns the existing row without customer/salon scoping (`services/payments.ts:74-79`). `createBooking` queries `SELECT * FROM appointments WHERE idempotencyKey = ?` and returns `hydrateAppointment(existing)` (`services/booking.ts:150-155`), which includes customer name and phone (`booking.ts:292-300`). Both keys are caller-supplied optional strings.

**Impact:** A caller who reuses or guesses another customer's/tenant's idempotency key receives that customer's order data or full appointment details (PII/services) instead of a new resource; order/appointment IDs and simulated signatures can leak if predictable keys are used.

**Fix:** Store and query idempotency keys scoped to `(salonId, customerId, purpose, idempotencyKey)` with a matching unique DB constraint; verify request fingerprint/owner before returning; never return hydrated data for a mismatched owner (return conflict/404). Validate key format/length and reject collisions across users.

---

### 15. OTP endpoints lack IP rate limiting, enumerate accounts, and use non-constant-time comparison

**Severity:** Medium
**Files:** `packages/core/src/routes/auth.ts:43-95, 99-136`

**Evidence:**
- Request limiter is keyed only on phone: `await assertUnderRateLimit(\`otp:${phone}\`, 'otp_request', ...)` (`:50`); verify limiter keyed only on phone (`:112`). No per-IP/global ceiling on OTP requests/verification (dev PIN has a global ceiling at `:247-250`, OTP does not).
- Response exposes `isNewUser: !existingUser` (`:81-86`) and `devCode` when no provider (`:66, :89-90`).
- Verification hash comparison uses `===` (`:130-131`).

**Impact:** Attackers can enumerate registered phone numbers (via `isNewUser`), send OTP spam/SMS-cost abuse from many IPs or rotate numbers to bypass per-phone limits; timing on hash comparison is a minor side channel. (Dev-code exposure in production requires the demo flag; see #17.)

**Fix:** Add per-IP and global rate limits (using trusted client IP — see #16) alongside phone limits, return a generic request response that does not reveal account existence (and consider deferring account creation decisions), compare SHA-256 hex digests with `crypto.timingSafeEqual` after length checks, and add lockout/backoff + cleanup of `auth_attempts`/`otp_codes`.

---

### 16. Client IP is trusted from `X-Forwarded-For`, making rate limits spoofable and audit IPs forgeable

**Severity:** Medium
**Files:**
- `packages/core/src/server.ts:268, 273`
- `packages/core/src/lib/http.ts:36-40`
- Used at `packages/core/src/routes/auth.ts:246-250`, `packages/core/src/routes/public.ts:82-84, 114`, and audit calls (e.g., `admin.ts` audit with `req.ip`)

**Evidence:** `server.ts:268` sets `ip: input.ip ?? firstHeader(headers, 'x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'`; `clientIp()` (`lib/http.ts:37-39`) similarly trusts the header. On self-hosted Node/direct setups (e.g., `scripts/serve.sh`) an attacker controls `X-Forwarded-For`; the header is also used as `socket.remoteAddress` (`server.ts:273`).

**Impact:** Attackers can bypass IP-based limits (developer PIN, public review submission) and poison audit trail IP addresses; combined with #15, OTP abuse limits are not IP-enforced at all.

**Fix:** Only trust proxy headers when the request arrives from configured trusted proxies (or platform-specific verified headers); otherwise use the socket peer address. Normalize/limit header parsing, do not use client-supplied XFF as the primary audit identity, and add rate-limit tests for spoofed headers.

---

### 17. Production demo flag (`ALLOW_DEV_OTP`) enables dev codes and default-PIN login as any role

**Severity:** Medium (deployment hazard; high blast radius if enabled)
**Files:**
- `packages/core/src/env.ts:54, 108-124`
- `packages/core/src/routes/auth.ts:62-94, 184-303` (gating `:236-238`, PIN `:251`, role/phone selection `:255-289`)
- `packages/core/src/routes/auth.ts:306-349` (demo-accounts/demo-login blocked in production)

**Evidence:**
```ts
// env.ts
54  const ALLOW_DEV_OTP = bool('ALLOW_DEV_OTP', false);
...
124 devLoginPin: str('DEV_LOGIN_PIN', '') || (ALLOW_DEV_OTP || NODE_ENV !== 'production' ? '1234' : ''),
```
```ts
// routes/auth.ts
236  if (env.nodeEnv === 'production' && !env.allowDevOtp) throw forbidden(...);
251  if (body.pin !== env.devLoginPin) throw unauthorized(...);
...
261  } else if (body.role) {
276    user = await one("SELECT ... FROM users WHERE role = ? AND status <> 'deactivated' ORDER BY isDemo DESC, createdAt LIMIT 1", body.role);
...
286    "SELECT ... WHERE role IN ('salon_owner','super_admin') ORDER BY ... LIMIT 1"
```
When `ALLOW_DEV_OTP=true`, production permits `dev-login` with default PIN `1234` (unless `DEV_LOGIN_PIN` set) for any phone/role including `super_admin` and `salon_owner`, and OTP requests return `devCode` (`auth.ts:89-90`) in the response when no OTP provider is configured. This is documented as an intentional hosted-demo feature, and `demo-accounts`/`demo-login` themselves are blocked in production (`:309, :328`).

**Impact:** If the demo flag is left enabled on an internet-facing production deployment, anyone can sign in as any role/phone without possessing the number, or request an OTP and read the code from the response — full platform takeover.

**Fix:** Do not allow dev OTP/dev login in production; if hosted demos are required, use a separate environment with demo-only data and an explicit non-default `DEV_LOGIN_PIN`, never allow `super_admin`/`salon_owner` selection via dev-login, restrict to `isDemo = 1` accounts, and add loud startup warnings/health checks plus automated deployment guardrails that reject `ALLOW_DEV_OTP=true` for production.

---

### 18. Public review endpoint accepts unverified tokenless reviews with IP-spoofable limits

**Severity:** Medium
**Files:** `packages/core/src/routes/public.ts:70-126` (token handling `:85-113`; rate limit `:82-84, 114`)

**Evidence:**
```ts
82  const ip = clientIp(req);
83  await assertUnderRateLimit(`review:${salon.id}:${ip}`, 'review_submit', 10, 60);
85  const identity = body.token ? await reviewerFromToken(body.token, salon.id) : null;
86  if (body.token && !identity) throw unauthorized(...);
89  if (identity) { ... }
101 const review = await createSalonReview({ ..., customerId: identity?.customerId ?? null, ... source: identity ? 'customer_session' : 'hosted_review', ... });
```
`body.token` is optional, so anonymous visitors can create reviews (including for salons they never visited). The limiter uses client-supplied XFF-derived `clientIp` and only per-salon+IP (no global cap), and reviews are stored alongside verified ones in admin listing (`services/reviews.ts:259-270`).

**Impact:** Spam/fake reviews, rating manipulation, and lower trust in salon review data; abusable at scale with spoofed IPs. If anonymous hosted reviews are an intentional product feature, they still need anti-abuse controls and clear unverified labeling.

**Fix:** Require a signed review token (or authenticated completed-visit check) for creating verified reviews; if anonymous feedback must be accepted, mark it explicitly as unverified, add moderation/rate limits by global+IP with a captcha or Turnstile, and limit body/rating abuse. Do not trust client IP; fix #16.

---

### 19. Sensitive admin GET routes omit capability checks

**Severity:** Medium
**Files:**
- `packages/core/src/routes/admin.ts:717-747` (`GET /staff`)
- `packages/core/src/routes/admin.ts:1142-1154` (`GET /settings`)
- `packages/core/src/routes/admin.ts:568-583` (`GET /reminders`)
- `packages/core/src/routes/admin.ts:916-927` (`GET /offers`)
- Permission catalog `packages/shared/src/index.ts:148-189`

**Evidence:** `adminRouter` requires only `requireAuth` + `requireAdmin`, where `ADMIN_ROLES` includes all vendor roles (`shared/index.ts:37-43`). `GET /staff` has no `requireCapability(can.viewStaff)` and returns each staff member's `u.phone`, `u.email`, `commissionRules`, breaks, attendance, and revenue stats (`admin.ts:721-744`) to roles (e.g., `receptionist`, `salon_staff`) that do not hold `salon.staff.read`. `GET /settings` returns full salon settings and `integrations` to any admin role (including `salon_staff`); `GET /reminders` returns notification records/templates to roles lacking `salon.reminder.read`.

**Impact:** Low-privilege staff can view colleagues' PII, compensation rules, attendance and revenue, plus salon configuration/integration status and reminder data, despite RBAC intending restricted permissions.

**Fix:** Add `requireCapability(can.viewStaff)` to staff routes (and define/split capabilities for compensation/attendance if needed), require appropriate read capabilities on settings/reminders/offers, and audit every admin GET against `ROLE_PERMISSIONS` with route-level tests per role.

---

### 20. Calendar branch filter collapses to all-salon data; holidays query is global

**Severity:** Medium
**Files:**
- `packages/core/src/routes/admin.ts:131-160`
- `packages/core/src/services/booking.ts:565-571`
- `packages/core/src/services/analytics.ts:20-26`

**Evidence:**
```ts
// routes/admin.ts
144  branchIds: branchIds.filter((b) => (query.branchId ? b === query.branchId : true)),
150  const branch = query.branchId ? await one('SELECT * FROM branches WHERE id = ?', query.branchId) : ...
158  holidays: await all('SELECT * FROM holidays WHERE date = ?', query.date),
```
`listAppointments` treats an empty `branchIds` array as "no branch filter" (`booking.ts:568`: `if (q.branchIds && q.branchIds.length)`). Passing an unauthorized `branchId` produces an empty array, so all appointments in the salon are returned instead of none/403; the branch lookup also fetches arbitrary branches, and the holidays query joins no branch/salon filter (leaks all tenants' holidays for that date). The same empty-array semantics applies to analytics `branchClause` (`analytics.ts:20-26`).

**Impact:** Branch managers/receptionists can bypass branch isolation to view all salon appointments by passing any unauthorized branch id; any admin can read other branches'/tenants' opening hours and holiday entries.

**Fix:** Reject unauthorized `branchId` (like `/appointments` lines 113-114) with 403 before querying; filter the branch lookup by caller scope; return holidays only for scoped branch IDs; change `listAppointments`/`branchClause` semantics so `undefined` means no filter and `[]` means no rows (or explicit `allBranches` flag), updating call sites and adding tests.

---

### 21. Marketing and notification consent default to "on" for new customers

**Severity:** Medium
**Files:**
- `packages/core/src/db.ts:525-537` (`marketingConsent DEFAULT 1` at `:532`), `:669-677` (`notification_preferences` defaults `1` at `:671-673`)
- `packages/core/src/routes/auth.ts:155-160` (`:157` inserts `1`; `:159` `savePreferences(id, {})`)
- `packages/core/src/services/notifications.ts:33-40, 43-65`
- `packages/core/src/routes/admin.ts:214-215`
- `packages/core/src/services/booking.ts:440-452` (`:450` inserts `1`)
- `packages/core/src/services/analytics.ts:398`

**Evidence:** Schema defaults are `marketingConsent INTEGER NOT NULL DEFAULT 1`, `whatsappConsent DEFAULT 1`, `pushEnabled DEFAULT 1`, `promotionalConsent DEFAULT 1`; `preferences()` returns all `true` when no row exists (`notifications.ts:33-40`); registration and walk-in booking explicitly insert `marketingConsent = 1`; walk-in computes `Number(req.body.marketingConsent !== false)` (true unless explicitly false).

**Impact:** Customers are opted into marketing, WhatsApp, push, and promotional communications by default without an affirmative opt-in, creating privacy/consent compliance (e.g., DPDP/GDPR) and messaging-law exposure.

**Fix:** Default consent fields to `0`/`false`, require explicit opt-in at account creation/profile with separate granular consents (transactional vs promotional), avoid inserting default preferences on registration until the user chooses, fix `preferences()` missing-row default to false for promotional flags, and add a migration/consent audit. (Quiet hours defaults are fine.)

---

### 22. Raw internal error messages returned to clients in 500 responses

**Severity:** Medium
**Files:** `packages/core/src/server.ts:276-301` (`:291-294`), `apps/next/app/api/[...path]/route.ts:50-80`

**Evidence:**
```ts
// server.ts
291  const status = (err as { status?: number }).status ?? 500;
292  const message = (err as Error)?.message ?? 'Something went wrong.';
293  if (status >= 500) console.error(err);
294  res.status(status).json({ error: 'server_error', message });
```
**Impact:** Database errors, constraint names, internal URLs or other implementation details from unexpected exceptions can be returned to unauthenticated/authenticated clients, aiding reconnaissance and information disclosure.

**Fix:** For unexpected (non-`HttpError`) failures, log the error server-side with a request id/correlation id and return a generic message plus an error code (never `err.message`/stack/details) to clients; keep field validation details only for expected 400s.

---

### 23. Mobile apps allow cleartext HTTP, runtime server URLs, and store bearer tokens in AsyncStorage

**Severity:** Medium
**Files:**
- `apps/mobile-customer/android/app/src/main/AndroidManifest.xml:14`, `apps/mobile-admin/android/app/src/main/AndroidManifest.xml:14` (`android:usesCleartextTraffic="true"`)
- `apps/mobile-customer/src/config.ts:10-16`, `apps/mobile-admin/src/config.ts:10-16` (`http://` presets)
- `apps/mobile-shared/src/api.ts:13-18, 29-34, 53-68, 116-139`
- iOS ATS: `apps/mobile-customer/ios/SalonPro/Info.plist:29-36` (`NSAllowsArbitraryLoads=false`, `NSAllowsLocalNetworking=true`)

**Evidence:** `normalizeApiBase` coerces any bare host to `http://` and accepts `http://` URLs; the Android manifests permit all cleartext traffic; `TOKEN_KEY = 'salonpro.token'`/`BASE_KEY = 'salonpro.apiBase'` are stored and read via `AsyncStorage` (plaintext app storage) with `Authorization` bearer tokens sent to `getApiBase()`.

**Impact:** A release build can be pointed at an arbitrary HTTP server (or communicate over cleartext), exposing bearer tokens and customer/payment data to anyone on the network path; plaintext AsyncStorage tokens are recoverable on rooted/jailbroken/forensically accessed devices. (The default build URL is HTTPS and iOS disallows arbitrary loads, but Android's blanket cleartext allowance and user-configurable base remain.)

**Fix:** Use a release Android network security config disallowing cleartext (allow only debug/local domains in debug builds); remove or restrict `http://` presets/inputs in release builds and require HTTPS for release (reject HTTP in `normalizeApiBase` unless a debug flag is on); store session tokens in Keychain/Keystore-backed storage (`react-native-keychain`/`EncryptedSharedPreferences`), clear token on server-base change, and consider certificate pinning for the hosted API.

---

## Low Findings

### 24. Push subscription upsert cannot rebind a hijacked endpoint

**Severity:** Low (push delivery is currently a stub, `services/notifications.ts:101-106`)
**Files:** `packages/core/src/routes/customer.ts:523-538`

**Evidence:**
```ts
529  'INSERT INTO push_subscriptions (id, customerId, endpoint, keysJson, createdAt) VALUES (?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET keysJson = excluded.keysJson',
```
On endpoint conflict only `keysJson` is updated; `customerId` remains the original owner while an arbitrary authenticated caller can overwrite the keys for a known endpoint, or own an endpoint registered by someone else.

**Impact:** If push delivery is enabled, a malicious customer could overwrite another device's subscription keys (delivering victim-bound notifications to attacker keys) or bind a shared endpoint ambiguously. Currently latent because push send returns `push_provider_pending`.

**Fix:** Verify the existing `endpoint` row belongs to `req.auth.id` before updating (return 409/404 otherwise), or `ON CONFLICT(endpoint) DO UPDATE SET customerId = excluded.customerId, keysJson = excluded.keysJson` only if ownership is proven; add unique `(customerId, endpoint)` and delete stale endpoints on logout/unsubscribe.

---

### 25. In-app APK updater trusts an optional checksum from the same release response; debug keystores are tracked

**Severity:** Low
**Files:**
- `apps/mobile-shared/src/updates.tsx:132-177, 399`
- `apps/mobile-customer/android/app/src/main/java/com/salonpro/app/updater/ApkUpdaterModule.kt:86-93, 138-211, 214-236, 239-253`
- `apps/mobile-customer/android/app/src/main/AndroidManifest.xml:5, 30-38`
- Git index: `apps/mobile-*/android/app/debug.keystore` (3 files)

**Evidence:** `downloadAndInstall(..., expectedSha256)` skips digest verification when `expectedSha256` is blank (`verify` at `ApkUpdaterModule.kt:215-222`); the JS side reads `asset.digest ?? null` from the same GitHub Releases API response (`updates.tsx:173, 399`) rather than a pinned build-time checksum/signature. The native code does validate the APK package name and that versionCode is newer (`:224-236`), and the FileProvider is correctly `exported="false"`. `debug.keystore` files are tracked despite `*.keystore` in `.gitignore`.

**Impact:** If a release asset lacks a digest or the GitHub release/API response is compromised, the updater may install an unverified APK (the package installer still prompts; same-package signing key mismatch prevents installing over a differently-signed app, but debug/variant trust gaps remain). Committed debug keystores are a hygiene issue (not release signing keys).

**Fix:** Require a non-empty SHA-256 for every update (fail download if missing), serve checksums from a pinned/signed update manifest or embed the expected release signing certificate fingerprint and verify `PackageInfo.signingInfo` matches it in `verify()`; keep release signing keys out of the repo and untrack `debug.keystore` (`git rm --cached`) with pre-commit checks. Consider removing `REQUEST_INSTALL_PACKAGES` if sideloading updates are not needed.

---

### 26. Public metadata endpoints and role-skipping ownership checks leak limited info

**Severity:** Low
**Files:**
- `packages/core/src/server.ts:39-47` (`/api/health` returns `nodeEnv` and all `integrations` booleans)
- `packages/core/src/routes/catalog.ts:215-222` (public `/payment-status/:razorpayOrderId`)
- `packages/core/src/routes/payments.ts:255-297` (`/verify` ownership only enforced for `role === 'customer'` at `:269-271`, returns order + wallet on already-paid `:272-279`)

**Evidence:**
```ts
// server.ts
39 root.get('/api/health', (_req, res) => res.json({ ok: true, time: ..., nodeEnv: env.nodeEnv, integrations, policy: ... }));
// catalog.ts
218 const order = await getOrderByRazorpayId(req.params.razorpayOrderId!);
220 res.json({ status: order.status, amountPaid: order.amountPaid, mode: order.mode });
// payments.ts
269 if (order.customerId !== req.auth!.id && req.auth!.role === 'customer') throw badRequest(...);
272 if (order.status === 'paid') return res.json({ ok: true, alreadyProcessed: true, order: toPaymentOrder(order), wallet: await walletView(order.salonId, order.customerId) });
```
**Impact:** Unauthenticated clients learn deployment mode/integration availability from `/api/health`, order status/amount by known randomized order id, and any non-customer role can retrieve a paid order and customer wallet view for another customer if they know a `razorpayOrderId` (e.g., via admin payment listings within a salon).

**Fix:** Return minimal health info in production (no integration map/nodeEnv) or protect it; require the caller to be the order owner (or same-salon staff with payment permission) for payment status/verify; enforce `order.customerId === auth.id` for all roles in `/verify` unless explicitly authorized, and return only fields needed by the caller.

---

### 27. Permissive non-production CORS reflection and missing hosted-site security headers

**Severity:** Low
**Files:** `packages/core/src/server.ts:34, 218-228`; `apps/next/next.config.ts:1-18`

**Evidence:** `server.ts:220` allows any `Origin` with `access-control-allow-origin` + `access-control-allow-credentials: true` whenever `env.nodeEnv !== 'production'`; it does not set `Vary: Origin`. The production allowlist includes `http://localhost`, `https://localhost`, plus `WEB_ORIGIN`, localhost/127 port entries. `next.config.ts` only sets `poweredByHeader: false` and adds no CSP/security headers for the hosted pages (the Next.js app layout/page files set no custom security headers; API `dispatch` sets `x-content-type-options`, `referrer-policy`, `x-frame-options`).

**Impact:** In dev/staging deployments, any website can make credentialed cross-origin requests and read responses (less impactful because auth uses `Authorization` headers rather than cookies, but still weakens isolation and browser defense in depth). The Next.js marketing/review pages lack a Content-Security-Policy and related headers. Localhost origins in the production CORS list are unnecessary for the native apps (which send no Origin).

**Fix:** Do not reflect arbitrary Origins except under an explicit dev-only flag; return 403/omit CORS headers for unknown origins; add `Vary: Origin`; remove localhost origins from production unless a documented local web client requires them. Add security headers via `next.config.ts` `headers()` (CSP, `Referrer-Policy`, `X-Content-Type-Options`, `Permissions-Policy`, `frame-ancestors`).

---

### 28. Password endpoint skips current-password verification for accounts with no password hash

**Severity:** Low
**Files:** `packages/core/src/routes/auth.ts:424-438` (used only by demo-login `:325-348`)

**Evidence:**
```ts
428  const body = z.object({ current: z.string(), next: z.string().min(8) }).parse(req.body);
429  const row = await one<{ passwordHash: string | null }>('SELECT passwordHash FROM users WHERE id = ?', req.auth!.id);
...
431  if (row.passwordHash && !verifyPassword(body.current, row.passwordHash)) throw unauthorized(...);
434  await run('UPDATE users SET passwordHash = ?, updatedAt = ? WHERE id = ?', hashPassword(body.next), ...);
```
If an account has no existing password (all OTP-created accounts), `current` is ignored and any valid session can set a password. Normal password login is production-disabled (`demo-login` only, `:328`), which limits impact today.

**Impact:** A stolen/borrowed session on a passwordless account can set a password without re-authentication; currently only demo-login consumes password hashes in production, so exploitability is limited, but this becomes dangerous if password login is enabled later.

**Fix:** Require re-authentication (fresh OTP) before setting/initializing a password; if an initial password is allowed, verify a current credential or session freshness; keep password login disabled in production unless fully hardened; audit password changes.

---

## Verified Safe / Notable Positives

- **Framework version:** Installed Next.js is **16.4.2** (`apps/next/node_modules/next/package.json`), above the patched line for CVE-2025-66478 (<16.0.7).
- **Injection/XSS sink review:** No `eval`, `Function`, `dangerouslySetInnerHTML`, or user-controlled `innerHTML` sinks found in source. Next.js hosted review page renders text through React JSX; SQL queries are parameterized (dynamic identifiers/table names come from `information_schema` / server-built update clauses, e.g., `db.ts:888`, `platform.ts:349`, not request input).
- **Cron endpoint:** `apps/next/app/api/internal/reminders/[[...job]]/route.ts:34-53` fails closed with 503 when `CRON_SECRET` is unset and uses `crypto.timingSafeEqual` for comparisons.
- **Auth primitives:** Password hashing uses `scrypt` with random salt and timing-safe verification (`auth.ts:13-27`); session tokens are 32 random bytes and stored hashed (`auth.ts:56-70`); `requireAuth` reloads the user/role/tenant and blocks suspended tenants on each request (`auth.ts:149-152, 173-190`). `POST /auth/otp/verify` consumes OTP after success and enforces attempt limits.
- **Platform RBAC:** Platform routes require `platform.*` permissions (`routes/platform.ts`), and `ROLE_PERMISSIONS` grants platform permissions only to `super_admin` (`shared/index.ts:211-218`).
- **Demo endpoints:** `/auth/demo-accounts` and `/auth/demo-login` are blocked when `NODE_ENV === 'production'` (`auth.ts:309-311, 328`).
- **Review/referral token verification:** Timing-safe signature comparison and appointment/customer/salon validation are used (`reviews.ts:94-174`, `referral.ts:61-75`); the default-secret issue is covered in #6.
- **Mobile basics:** Android `allowBackup="false"`, FileProvider `exported="false"`, APK package name + newer-version validation, SHA-256 verification when digest present (`ApkUpdaterModule.kt:215-236`); iOS `NSAllowsArbitraryLoads` is `false` with only local networking allowed.
- **Repo hygiene:** `.env`, `deploy-secrets.local.txt`, and `*.keystore` are ignored by `.gitignore`; only development `debug.keystore` files are currently tracked (see #25). No real environment values were read/printed for this report.

---

## Recommended Remediation Order

1. **Before any public deployment:** Fix #1, #2, #3, #4, #5, #6 (rotation + startup validation).
2. **Next:** Fix #7, #8, #9, #10, #11, #12 (cross-tenant scoping) and #13 (payment completion integrity).
3. **Then:** Address Medium items (#14–#23), especially #15/#16 (rate-limit bypass), #17 (demo flag guardrails), #21 (consent defaults), #23 (mobile transport/storage).
4. **Hardening:** Low items (#24–#28), plus add regression tests for multi-tenant isolation, role capability matrix, refund/wallet invariants, and webhook signature rejection.

If you would like, I can fix these one finding at a time (starting with the Critical set), with tests and minimal behavioral changes for each.
