import crypto from 'node:crypto';
import type { PaymentMethod, PaymentOrder, PaymentOrderStatus } from '@salonpro/shared';
import { all, one, parseJson, run, tx } from '../db';
import { badRequest, conflict, HttpError, notFound } from '../lib/http';
import { env, integrations } from '../env';
import { DbRow } from '../lib/types';

/**
 * Razorpay integration.
 *
 * Truth rules enforced here:
 *  - A payment is only ever credited after the **server** verifies the
 *    signature (checkout flow) or a signed webhook (async flow).
 *  - Every payment event is stored with a unique event id and processed once.
 *  - When no live keys are configured the service runs in SIMULATED mode. It
 *    still performs the real signature verification maths against a local dev
 *    secret, so the verification path is genuinely exercised. Simulated orders
 *    are always labelled `mode = 'simulated'` and are excluded from production
 *    reporting.
 */

const DEV_SECRET = 'dev_razorpay_secret_not_for_production';

/** Maximum caller-specified wallet top-up (₹50,000) to bound simulated/abuse exposure. */
export const MAX_RECHARGE_AMOUNT = 5_000_000;

const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{8,80}$/;

export function keyId(): string {
  if (env.razorpayKeyId) return env.razorpayKeyId;
  if (env.nodeEnv === 'production') return '';
  return 'rzp_test_simulated';
}

function keySecret(): string {
  if (env.razorpayKeySecret) return env.razorpayKeySecret;
  if (env.nodeEnv === 'production') {
    /* Never sign or verify with a public constant in production. */
    throw new Error('Razorpay keys are not configured.');
  }
  return DEV_SECRET;
}

export const PAYMENT_MODE: PaymentOrder['mode'] = integrations.razorpayLive ? 'live' : 'simulated';

/**
 * Payment operations fail closed in production when live Razorpay keys (and the
 * webhook secret) are not configured; simulated mode is only available in
 * non-production environments.
 */
export function paymentsAvailable(): boolean {
  return env.nodeEnv !== 'production' || integrations.razorpayLive;
}

/* ------------------------------------------------------------------ */
/* Signature maths                                                     */
/* ------------------------------------------------------------------ */

export function signCheckout(orderId: string, paymentId: string): string {
  return crypto.createHmac('sha256', keySecret()).update(`${orderId}|${paymentId}`).digest('hex');
}

export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string): boolean {
  const expected = signCheckout(orderId, paymentId);
  const a = Buffer.from(expected);
  const b = Buffer.from(signature ?? '');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function verifyWebhookSignature(rawBody: string, signature: string): boolean {
  /* Production refuses the public development fallback: an unset webhook
   * secret means no webhook can be trusted, not that anyone may sign one. */
  if (!env.razorpayWebhookSecret && env.nodeEnv === 'production') return false;
  const secret = env.razorpayWebhookSecret || DEV_SECRET;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature ?? '');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

interface CreateOrderArgs {
  salonId: string;
  customerId: string;
  amount: number;
  purpose: 'wallet_recharge' | 'appointment';
  referenceId?: string | null;
  receipt?: string;
  notes?: Record<string, string>;
  idempotencyKey?: string;
}

export function createOrder(args: CreateOrderArgs) {
  return tx(async () => {
    /* Wallet top-ups can still be requested when online payments are not
     * configured: the salon confirms them at the counter. Anything else needs
     * a configured payment provider. */
    if (!paymentsAvailable() && args.purpose !== 'wallet_recharge') {
      throw new HttpError(503, 'payments_unavailable', 'Payments are not configured on this server.');
    }
    if (args.amount < 100) throw badRequest('The minimum payment is \u20b91.');
    if (args.purpose === 'wallet_recharge' && args.amount > MAX_RECHARGE_AMOUNT) {
      throw badRequest(`Wallet recharge cannot exceed \u20b9${(MAX_RECHARGE_AMOUNT / 100).toLocaleString('en-IN')}.`);
    }

    /* Idempotency keys are scoped to (salon, customer, purpose) and bound to
     * the request fingerprint, so one caller's key can never replay, expose or
     * silently mutate another customer's order. */
    const rawKey = args.idempotencyKey ?? null;
    if (rawKey !== null && !IDEMPOTENCY_KEY_RE.test(rawKey)) {
      throw badRequest('Idempotency keys must be 8-80 characters of letters, digits, dot, underscore, colon or hyphen.');
    }
    const scopedKey = rawKey ? `${args.salonId}:${args.customerId}:${args.purpose}:${rawKey}` : null;
    const fingerprint = JSON.stringify({
      salonId: args.salonId,
      customerId: args.customerId,
      amount: args.amount,
      purpose: args.purpose,
      referenceId: args.referenceId ?? null,
      notes: args.notes ?? null,
    });
    if (scopedKey) {
      const existing = await one<DbRow>(
        'SELECT * FROM payment_orders WHERE idempotencyKey = ?',
        scopedKey,
      );
      if (existing) {
        if (existing.idempotencyFingerprint && existing.idempotencyFingerprint !== fingerprint) {
          throw conflict('That idempotency key was already used for a different payment request.');
        }
        return existing;
      }
    }

    /* No live keys and production: the top-up waits for the salon to confirm
     * it. Nothing is credited until an owner or staff member confirms. */
    const counterMode = !integrations.razorpayLive && env.nodeEnv === 'production' && args.purpose === 'wallet_recharge';
    const razorpayOrderId = integrations.razorpayLive
      ? `order_pending_${crypto.randomUUID()}` // replaced after the live API call
      : counterMode
        ? `order_counter_${crypto.randomBytes(8).toString('hex')}`
        : `order_sim_${crypto.randomBytes(8).toString('hex')}`;
    const id = crypto.randomUUID();
    await run(
      `INSERT INTO payment_orders
        (id, salonId, customerId, razorpayOrderId, amount, amountPaid, currency, purpose, status, mode, referenceId, receipt, notes, idempotencyKey, idempotencyFingerprint, createdAt)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id,
      args.salonId,
      args.customerId,
      razorpayOrderId,
      args.amount,
      0,
      'INR',
      args.purpose,
      'created',
      counterMode ? 'counter' : PAYMENT_MODE,
      args.referenceId ?? null,
      args.receipt ?? null,
      args.notes ? JSON.stringify(args.notes) : null,
      scopedKey ?? `order_${id}`,
      fingerprint,
      new Date().toISOString(),
    );
    return (await one<DbRow>('SELECT * FROM payment_orders WHERE id = ?', id))!;
  });
}

/** Called from the payments route after the live order is created upstream. */
export async function attachRazorpayOrderId(orderId: string, razorpayOrderId: string) {
  await run('UPDATE payment_orders SET razorpayOrderId = ? WHERE id = ?', razorpayOrderId, orderId);
}

export function getOrderByRazorpayId(razorpayOrderId: string) {
  return one<DbRow>('SELECT * FROM payment_orders WHERE razorpayOrderId = ?', razorpayOrderId);
}

export function getOrder(id: string) {
  return one<DbRow>('SELECT * FROM payment_orders WHERE id = ?', id);
}

/** Record a payment attempt (no money moves). */
export async function markAttempted(orderId: string) {
  await run("UPDATE payment_orders SET status = 'attempted' WHERE id = ? AND status = 'created'", orderId);
}

export async function markFailed(orderId: string, reason?: string) {
  await run(
    "UPDATE payment_orders SET status = 'failed', notes = COALESCE(?, notes) WHERE id = ? AND status IN ('created','attempted')",
    reason ?? null,
    orderId,
  );
}

export async function markPaid(orderId: string, paymentId: string, signature: string | null) {
  await run(
    "UPDATE payment_orders SET status = 'paid', paymentId = ?, signature = ?, amountPaid = amount, verifiedAt = ? WHERE id = ?",
    paymentId,
    signature,
    new Date().toISOString(),
    orderId,
  );
}

/* ------------------------------------------------------------------ */
/* Webhook / event idempotency                                         */
/* ------------------------------------------------------------------ */

/**
 * Claim a provider event id. Returns false when the event was already
 * processed — the caller then returns 200 without repeating side effects.
 */
export async function claimEvent(eventId: string, type: string, paymentOrderId: string | null, payload: unknown): Promise<boolean> {
  const existing = await one<{ id: string }>('SELECT id FROM payment_events WHERE eventId = ?', eventId);
  if (existing) return false;
  await run(
    'INSERT INTO payment_events (id, paymentOrderId, eventId, type, payload, processedAt, createdAt) VALUES (?,?,?,?,?,?,?)',
    crypto.randomUUID(),
    paymentOrderId,
    eventId,
    type,
    JSON.stringify(payload ?? {}),
    new Date().toISOString(),
    new Date().toISOString(),
  );
  return true;
}

/* ------------------------------------------------------------------ */
/* Mapping / presentation                                              */
/* ------------------------------------------------------------------ */

export function toPaymentOrder(row: DbRow, customerName?: string): PaymentOrder {
  return {
    id: row.id,
    salonId: row.salonId,
    customerId: row.customerId,
    customerName,
    razorpayOrderId: row.razorpayOrderId,
    paymentId: row.paymentId,
    amount: row.amount,
    amountPaid: row.amountPaid,
    currency: row.currency,
    purpose: row.purpose,
    status: row.status as PaymentOrderStatus,
    mode: row.mode,
    referenceId: row.referenceId,
    receipt: row.receipt,
    verifiedAt: row.verifiedAt,
    createdAt: row.createdAt,
  };
}

export async function listOrders(salonId: string, opts: { limit?: number; status?: string; customerId?: string } = {}) {
  const clauses = ['o.salonId = ?'];
  const params: (string | number)[] = [salonId];
  if (opts.status) {
    clauses.push('o.status = ?');
    params.push(opts.status);
  }
  if (opts.customerId) {
    clauses.push('o.customerId = ?');
    params.push(opts.customerId);
  }
  params.push(opts.limit ?? 100);
  const rows = await all<DbRow>(
    `SELECT o.*, u.name AS customerName FROM payment_orders o
       JOIN users u ON u.id = o.customerId
      WHERE ${clauses.join(' AND ')}
      ORDER BY o.createdAt DESC LIMIT ?`,
    ...params,
  );
  return rows.map((r) => toPaymentOrder(r, r.customerName));
}

export function parseOrderNotes(row: DbRow): Record<string, string> {
  return parseJson<Record<string, string>>(row.notes, {});
}

/** Razorpay's public key id for the browser checkout (never the secret). */
export function publicConfig() {
  return {
    provider: 'razorpay' as const,
    mode: PAYMENT_MODE,
    keyId: keyId(),
    configured: integrations.razorpayLive,
    webhookConfigured: integrations.razorpayWebhook,
    simulationAllowed: env.nodeEnv !== 'production' && env.allowPaymentSimulation && !integrations.razorpayLive,
  };
}
