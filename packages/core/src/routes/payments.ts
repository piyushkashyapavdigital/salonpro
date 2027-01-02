import crypto from 'node:crypto';
import { Router, rawBody } from '../lib/router';
import { z } from 'zod';
import { audit, requireAuth, scopedSalonId } from '../auth';
import { all, one, run, tx } from '../db';
import { badRequest, conflict, forbidden, handler, HttpError, notFound } from '../lib/http';
import { env, integrations } from '../env';
import {
  attachRazorpayOrderId,
  claimEvent,
  createOrder,
  getOrder,
  getOrderByRazorpayId,
  keyId,
  markAttempted,
  markFailed,
  markPaid,
  MAX_RECHARGE_AMOUNT,
  parseOrderNotes,
  paymentsAvailable,
  publicConfig,
  signCheckout,
  toPaymentOrder,
  verifyCheckoutSignature,
  verifyWebhookSignature,
  PAYMENT_MODE,
} from '../services/payments';
import { creditBonus, creditCash, getOrCreateWallet, walletView } from '../services/wallet';
import { refundedAmount } from '../services/refunds';
import { readSettings } from '../services/settings';
import { notifyCustomer } from '../services/notifications';
import { formatMoney, type PaymentOrder, type Wallet } from '@salonpro/shared';

export const paymentsRouter = new Router();

/* ------------------------------------------------------------------ */
/* Create an order                                                     */
/* ------------------------------------------------------------------ */

paymentsRouter.post(
  '/orders',
  requireAuth,
  handler(async (req, res) => {
    const body = z
      .object({
        purpose: z.enum(['wallet_recharge', 'appointment']),
        offerId: z.string().optional(),
        amount: z.number().int().min(10000).max(MAX_RECHARGE_AMOUNT).optional(),
        appointmentId: z.string().optional(),
        idempotencyKey: z
          .string()
          .min(8, 'Idempotency keys must be at least 8 characters.')
          .max(80)
          .regex(/^[A-Za-z0-9._:-]+$/, 'Idempotency keys may only contain letters, digits, dot, underscore, colon and hyphen.')
          .optional(),
      })
      .parse(req.body);

    const salonId = await scopedSalonId(req.auth!);
    const customerId = req.auth!.id;

    let amount = 0;
    let bonus = 0;
    let referenceId: string | null = null;
    let label = '';

    if (body.purpose === 'wallet_recharge') {
      const offer = body.offerId
        ? await one<{ payAmount: number; bonusAmount: number; label: string; active: number }>(
            'SELECT * FROM recharge_offers WHERE id = ? AND salonId = ?',
            body.offerId,
            salonId,
          )
        : null;
      if (body.offerId && !offer) throw notFound('That recharge offer is not available.');
      if (offer && !offer.active) throw badRequest('That recharge offer has been disabled.');
      amount = offer?.payAmount ?? body.amount ?? 0;
      bonus = offer?.bonusAmount ?? 0;
      label = offer?.label ?? 'Custom recharge';
      if (amount < 10000) throw badRequest('The minimum wallet recharge is \u20b9100.');
      if (amount > MAX_RECHARGE_AMOUNT) {
        throw badRequest(`Wallet recharge cannot exceed \u20b9${(MAX_RECHARGE_AMOUNT / 100).toLocaleString('en-IN')}.`);
      }
    } else {
      if (!body.appointmentId) throw badRequest('Which appointment is this payment for?');
      const appt = await one<Record<string, any>>(
        'SELECT * FROM appointments WHERE id = ? AND customerId = ? AND salonId = ?',
        body.appointmentId,
        customerId,
        salonId,
      );
      if (!appt) throw notFound('Appointment not found.');
      if (appt.status === 'cancelled') throw conflict('That appointment has been cancelled.');
      if (appt.paymentStatus === 'paid') throw conflict('That appointment is already paid.');
      amount = appt.totalAmount - appt.paidAmount;
      referenceId = appt.id;
      label = 'Appointment payment';
      if (amount <= 0) throw badRequest('There is nothing left to pay on that appointment.');
      if (!paymentsAvailable()) {
        throw badRequest('Online payment is not available on this server. Pay at the salon or use your wallet.');
      }
    }

    const order = await createOrder({
      salonId,
      customerId,
      amount,
      purpose: body.purpose,
      referenceId,
      receipt: `sp_${Date.now().toString(36)}`,
      notes: { bonus: String(bonus), label, customerId },
      idempotencyKey: body.idempotencyKey ?? undefined,
    });

    /* Live Razorpay order creation when keys are present. An idempotent replay
     * of an already-attached order must not create a second upstream order. */
    if (integrations.razorpayLive && String(order.razorpayOrderId).startsWith('order_pending_')) {
      try {
        const res = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Basic ${Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64')}`,
          },
          body: JSON.stringify({
            amount,
            currency: 'INR',
            receipt: order.receipt,
            notes: { purpose: body.purpose, salonId, customerId },
          }),
        });
        if (!res.ok) {
          await markFailed(order.id, `razorpay_order_failed_${res.status}`);
          throw badRequest('Could not reach the payment provider. Please try again.');
        }
        const data = (await res.json()) as { id: string };
        await attachRazorpayOrderId(order.id, data.id);
      } catch (err) {
        if (err instanceof HttpError) throw err;
        await markFailed(order.id, `razorpay_order_error:${(err as Error).message}`);
        throw badRequest('Could not reach the payment provider. Please try again.');
      }
    }

    const fresh = (await getOrder(order.id))!;

    /* Counter top-up: no provider is configured in production, so the salon
     * confirms the money was received. Never credited before that. */
    if (fresh.mode === 'counter') {
      const salonRow = await one<{ name: string }>('SELECT name FROM salons WHERE id = ?', salonId);
      res.status(201).json({
        order: toPaymentOrder(fresh),
        pending: true,
        message: 'Top-up request saved. Pay at the salon; the salon will confirm it and the money will appear in your wallet.',
        checkout: {
          provider: 'counter',
          mode: 'counter',
          keyId: '',
          orderId: fresh.razorpayOrderId,
          amount: fresh.amount,
          currency: 'INR',
          name: salonRow?.name ?? 'SalonPro',
          description: label,
          prefill: { name: req.auth!.name, contact: req.auth!.phone },
        },
        offer: { payAmount: amount, bonusAmount: bonus, totalValue: amount + bonus, label },
      });
      return;
    }

    const simulated =
      env.nodeEnv !== 'production' && PAYMENT_MODE === 'simulated' && env.allowPaymentSimulation;
    res.status(201).json({
      order: toPaymentOrder(fresh),
      checkout: {
        provider: 'razorpay',
        mode: PAYMENT_MODE,
        keyId: keyId(),
        orderId: fresh.razorpayOrderId,
        amount: fresh.amount,
        currency: 'INR',
        name: 'SalonPro',
        description: label,
        prefill: { name: req.auth!.name, contact: req.auth!.phone },
        /** Only present when simulated checkout is allowed, so the test checkout can be exercised end to end. */
        simulatedSignature: simulated ? signCheckout(fresh.razorpayOrderId, `pay_sim_${fresh.id}`) : undefined,
        simulatedPaymentId: simulated ? `pay_sim_${fresh.id}` : undefined,
      },
      offer: { payAmount: amount, bonusAmount: bonus, totalValue: amount + bonus, label },
    });
  }),
);

/* ------------------------------------------------------------------ */
/* Verify a checkout payment (client callback)                          */
/* ------------------------------------------------------------------ */

export interface RechargeResult {
  wallet?: Wallet;
  credited: boolean;
  reason?: string;
}

/**
 * Credit a verified wallet recharge. Split into two ledger rows so cash and
 * bonus stay auditable separately. Idempotent on the payment id.
 */
export function applyRecharge(orderId: string, paymentId: string, eventRef: string): Promise<RechargeResult> {
  return tx(async () => {
    const order = await getOrder(orderId);
    if (!order) throw notFound('Payment order not found.');
    if (order.purpose !== 'wallet_recharge') throw badRequest('That payment order is not a wallet recharge.');
    if (!Number.isFinite(order.amount) || order.amount < 100 || order.amount > MAX_RECHARGE_AMOUNT) {
      throw badRequest('That recharge amount is not valid.');
    }
    const notes = parseOrderNotes(order);
    const bonus = Math.max(0, Number(notes.bonus ?? 0));
    if (!Number.isFinite(bonus)) throw badRequest('Invalid recharge bonus.');

    if (order.status === 'paid') {
      return {
        credited: false,
        reason: 'already_credited',
        wallet: await walletView(order.salonId, order.customerId),
      };
    }

    await markPaid(orderId, paymentId, null);

    const wallet = await getOrCreateWallet(order.salonId, order.customerId);
    await creditCash({
      walletId: wallet.id,
      customerId: order.customerId,
      salonId: order.salonId,
      amount: order.amount,
      type: 'recharge',
      idempotencyKey: `recharge_cash_${order.id}`,
      paymentId,
      referenceId: order.id,
      reason: 'Wallet recharge',
    });
    if (bonus > 0) {
      await creditBonus({
        walletId: wallet.id,
        customerId: order.customerId,
        salonId: order.salonId,
        amount: bonus,
        type: 'recharge',
        idempotencyKey: `recharge_bonus_${order.id}`,
        paymentId,
        referenceId: order.id,
        reason: 'Recharge bonus',
      });
    }

    const view = await walletView(order.salonId, order.customerId);
    await notifyCustomer({
      salonId: order.salonId,
      customerId: order.customerId,
      template: 'wallet_credit',
      stage: 'transactional',
      reminderKey: `wallet_credit_${order.id}`,
      vars: { amount: formatMoney(order.amount + bonus), balance: formatMoney(view.totalBalance) },
    });

    await audit(
      order.customerId,
      'wallet.recharge',
      'payment_order',
      order.id,
      { amount: order.amount, bonus, paymentId, eventRef },
      undefined,
      order.salonId,
    );

    return { credited: true, wallet: view };
  });
}

async function settleAppointmentPayment(orderId: string, paymentId: string) {
  return tx(async () => {
    const order = await getOrder(orderId);
    if (!order || !order.referenceId || order.purpose !== 'appointment') return false;
    if (order.status === 'paid') return false;
    if (!Number.isFinite(order.amount) || order.amount <= 0) throw badRequest('That payment amount is not valid.');
    const appt = await one<Record<string, any>>(
      'SELECT * FROM appointments WHERE id = ? AND salonId = ? AND customerId = ?',
      order.referenceId,
      order.salonId,
      order.customerId,
    );
    if (!appt) return false;

    await markPaid(orderId, paymentId, null);

    const onlinePaid = await one<{ total: number }>(
      "SELECT COALESCE(SUM(amountPaid), 0) AS total FROM payment_orders WHERE salonId = ? AND purpose = 'appointment' AND referenceId = ? AND status = 'paid'",
      order.salonId,
      appt.id,
    );
    const walletSpend = await one<{ total: number }>(
      "SELECT COALESCE(SUM(ABS(amount)), 0) AS total FROM wallet_transactions WHERE salonId = ? AND referenceId = ? AND type = 'spend' AND status = 'posted'",
      appt.salonId,
      appt.id,
    );
    const onlineAmount = Number(onlinePaid?.total ?? 0);
    const walletAmount = Number(walletSpend?.total ?? 0);
    const paidAmount = Math.min(appt.totalAmount, onlineAmount + walletAmount);
    const paymentStatus = paidAmount >= appt.totalAmount ? 'paid' : paidAmount > 0 ? 'partially_paid' : 'unpaid';
    const paymentMethod = onlineAmount > 0 ? 'online' : appt.paymentMethod ?? null;
    await run(
      'UPDATE appointments SET paidAmount = ?, paymentStatus = ?, paymentMethod = ?, updatedAt = ? WHERE id = ? AND salonId = ?',
      paidAmount,
      paymentStatus,
      paymentMethod,
      new Date().toISOString(),
      appt.id,
      appt.salonId,
    );
    await audit(
      order.customerId,
      'appointment.payment',
      'appointment',
      appt.id,
      { paymentOrderId: order.id, paymentId, paidAmount, paymentStatus },
      undefined,
      appt.salonId,
    );
    return true;
  });
}

function canAccessOrder(
  auth: { id: string; role: string; salonId: string | null; permissions: string[] },
  order: Record<string, any>,
): boolean {
  if (order.customerId === auth.id) return true;
  if (auth.role === 'customer') return false;
  if (auth.role === 'super_admin') return true;
  return (
    auth.salonId === order.salonId &&
    (auth.permissions.includes('salon.payment.read') || auth.permissions.includes('salon.payment.collect'))
  );
}

paymentsRouter.post(
  '/verify',
  requireAuth,
  handler(async (req, res) => {
    const body = z
      .object({
        razorpayOrderId: z.string(),
        razorpayPaymentId: z.string(),
        razorpaySignature: z.string(),
      })
      .parse(req.body);

    if (env.nodeEnv === 'production' && !integrations.razorpayLive) {
      throw badRequest('Online payment verification is not available on this server. Pay at the salon.');
    }
    const order = await getOrderByRazorpayId(body.razorpayOrderId);
    if (!order) throw notFound('Payment order not found.');
    if (!canAccessOrder(req.auth!, order)) {
      throw badRequest('That payment does not belong to this account.');
    }
    const isOwner = order.customerId === req.auth!.id;
    if (order.status === 'paid') {
      return res.json({
        ok: true,
        alreadyProcessed: true,
        order: toPaymentOrder(order),
        ...(isOwner ? { wallet: await walletView(order.salonId, order.customerId) } : {}),
      });
    }

    /* Server-side signature verification. Never trust the client's "success". */
    const valid = verifyCheckoutSignature(body.razorpayOrderId, body.razorpayPaymentId, body.razorpaySignature);
    if (!valid) {
      await markFailed(order.id, 'signature_mismatch');
      throw badRequest('We could not verify that payment. No money has been moved.');
    }

    const claimed = await claimEvent(`checkout:${body.razorpayPaymentId}`, 'checkout.verified', order.id, body);
    if (!claimed) {
      const fresh = await getOrder(order.id);
      if (fresh?.status === 'paid') {
        return res.json({
          ok: true,
          alreadyProcessed: true,
          order: toPaymentOrder(fresh),
          ...(isOwner ? { wallet: await walletView(fresh.salonId, fresh.customerId) } : {}),
        });
      }
      throw conflict('This payment is already being processed.');
    }

    if (order.purpose === 'wallet_recharge') {
      const result = await applyRecharge(order.id, body.razorpayPaymentId, 'checkout');
      return res.json({ ok: true, ...result, order: toPaymentOrder((await getOrder(order.id))!) });
    }

    await settleAppointmentPayment(order.id, body.razorpayPaymentId);
    res.json({ ok: true, credited: true, order: toPaymentOrder((await getOrder(order.id))!) });
  }),
);

/* ------------------------------------------------------------------ */
/* Simulated test checkout (development only)                          */
/* ------------------------------------------------------------------ */

/**
 * Exercises the real verification path against a locally-signed payload so the
 * full flow can be tested without live keys. Refuses to run when live keys are
 * configured or when simulation is switched off.
 */
paymentsRouter.post(
  '/simulate',
  requireAuth,
  handler(async (req, res) => {
    if (env.nodeEnv === 'production') throw badRequest('Payment simulation is disabled in production.');
    if (integrations.razorpayLive) throw badRequest('Live Razorpay keys are configured — use Razorpay Checkout.');
    if (!env.allowPaymentSimulation) throw badRequest('Payment simulation is disabled.');
    const body = z
      .object({ razorpayOrderId: z.string(), outcome: z.enum(['success', 'failure']).default('success') })
      .parse(req.body);

    const order = await getOrderByRazorpayId(body.razorpayOrderId);
    if (!order) throw notFound('Payment order not found.');
    if (order.customerId !== req.auth!.id) throw badRequest('That payment does not belong to this account.');
    if (order.mode !== 'simulated') throw badRequest('Only simulated orders can be completed through the test checkout.');

    if (body.outcome === 'failure') {
      await markAttempted(order.id);
      await markFailed(order.id, 'simulated_failure');
      await claimEvent(`sim_fail:${order.id}`, 'payment.failed', order.id, { simulated: true });
      return res.json({ ok: false, status: 'failed', order: toPaymentOrder((await getOrder(order.id))!) });
    }

    const paymentId = `pay_sim_${order.id}`;
    const signature = signCheckout(order.razorpayOrderId, paymentId);
    const valid = verifyCheckoutSignature(order.razorpayOrderId, paymentId, signature);
    if (!valid) throw conflict('Simulated signature failed verification.');

    await claimEvent(`sim_ok:${paymentId}`, 'payment.captured', order.id, { simulated: true });
    if (order.purpose === 'wallet_recharge') {
      const result = await applyRecharge(order.id, paymentId, 'simulated');
      return res.json({ ok: true, simulated: true, ...result, order: toPaymentOrder((await getOrder(order.id))!) });
    }
    await settleAppointmentPayment(order.id, paymentId);
    res.json({ ok: true, simulated: true, order: toPaymentOrder((await getOrder(order.id))!) });
  }),
);

/* ------------------------------------------------------------------ */
/* Webhook                                                             */
/* ------------------------------------------------------------------ */

paymentsRouter.post(
  '/webhook',
  rawBody(),
  handler(async (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body ?? {});
    const signature = String(req.headers['x-razorpay-signature'] ?? '');

    const rejectWebhook = async (
      reason: string,
      order?: Record<string, any> | null,
      meta: Record<string, unknown> = {},
    ) => {
      if (order) {
        await audit(
          order.customerId,
          'payment.webhook.rejected',
          'payment_order',
          order.id,
          { reason, ...meta },
          req.ip,
          order.salonId,
        );
      }
    };

    let payload: Record<string, any> = {};
    try {
      payload = JSON.parse(raw);
    } catch {
      /* handled below once signature verification has failed or body is bad */
    }

    if (!verifyWebhookSignature(raw, signature)) {
      /* Best-effort lookup so rejected attempts tied to a known order are
       * audited with the order's tenant; no money/state changes. */
      let maybeOrder: Record<string, any> | undefined;
      const maybeOrderId = payload?.payload?.payment?.entity?.order_id ?? payload?.payload?.order?.entity?.id;
      if (maybeOrderId) maybeOrder = await getOrderByRazorpayId(String(maybeOrderId));
      await rejectWebhook('invalid_signature', maybeOrder, { eventId: payload?.event_id ?? payload?.id ?? null });
      return res.status(400).json({ error: 'invalid_signature' });
    }

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw badRequest('Malformed webhook payload.');
    }

    const eventId = String(payload.event_id ?? payload.id ?? '');
    const type = String(payload.event ?? 'unknown');
    const paymentEntity = payload.payload?.payment?.entity ?? {};
    const orderEntity = payload.payload?.order?.entity ?? {};
    const orderId: string | undefined = paymentEntity.order_id ?? orderEntity.id;

    if (!eventId) throw badRequest('Webhook is missing an event id.');

    const order = orderId ? await getOrderByRazorpayId(orderId) : undefined;
    if (!order) return res.json({ ok: true, ignored: 'unknown_order' });

    const paymentId = String(paymentEntity.id ?? `pay_wh_${order.id}`);

    if (type === 'payment.captured' || type === 'order.paid') {
      /* Never credit on a mismatched amount or currency: a signed event for a
       * small payment must not settle a larger order. Simulated orders are
       * driven by the server-signed test checkout, so live-only checks apply. */
      if (order.mode !== 'simulated') {
        const paidAmount = Number(paymentEntity.amount ?? orderEntity.amount_due ?? 0);
        const currency = String(paymentEntity.currency ?? orderEntity.currency ?? order.currency ?? 'INR').toUpperCase();
        if (!Number.isFinite(paidAmount) || paidAmount !== order.amount) {
          await rejectWebhook('amount_mismatch', order, { eventId, type, paidAmount });
          return res.status(400).json({ error: 'amount_mismatch' });
        }
        if (currency !== String(order.currency).toUpperCase()) {
          await rejectWebhook('currency_mismatch', order, { eventId, type, currency });
          return res.status(400).json({ error: 'currency_mismatch' });
        }
        if (paymentEntity.status && paymentEntity.status !== 'captured') {
          await rejectWebhook('not_captured', order, { eventId, type, status: paymentEntity.status });
          return res.status(400).json({ error: 'not_captured' });
        }
        if (!paymentEntity.id) {
          await rejectWebhook('missing_payment_id', order, { eventId, type });
          return res.status(400).json({ error: 'missing_payment_id' });
        }
      }
      if (!(await claimEvent(eventId, type, order.id, payload))) {
        return res.json({ ok: true, duplicate: true });
      }
      if (order.purpose === 'wallet_recharge') await applyRecharge(order.id, paymentId, `webhook:${eventId}`);
      else await settleAppointmentPayment(order.id, paymentId);
      return res.json({ ok: true, credited: true });
    }

    if (!(await claimEvent(eventId, type, order.id, payload))) {
      return res.json({ ok: true, duplicate: true });
    }

    if (type === 'payment.failed') {
      await markFailed(order.id, `webhook:${type}`);
      return res.json({ ok: true });
    }

    if (type === 'refund.processed' || type === 'refund.created') {
      const refundEntity = payload.payload?.refund?.entity ?? {};
      const amount = Number(refundEntity.amount ?? 0);
      const providerRefundId = refundEntity.id ? String(refundEntity.id) : null;
      const currency = refundEntity.currency ? String(refundEntity.currency).toUpperCase() : String(order.currency).toUpperCase();
      if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount) || amount > order.amount) {
        await rejectWebhook('refund_amount_invalid', order, { eventId, type, amount, providerRefundId });
        return res.status(400).json({ error: 'refund_amount_invalid' });
      }
      if (currency !== String(order.currency).toUpperCase()) {
        await rejectWebhook('refund_currency_mismatch', order, { eventId, type, currency, providerRefundId });
        return res.status(400).json({ error: 'refund_currency_mismatch' });
      }
      await tx(async () => {
        const now = new Date().toISOString();
        const existing = providerRefundId
          ? await one<Record<string, any>>('SELECT * FROM refunds WHERE providerRefundId = ?', providerRefundId)
          : undefined;
        if (!existing) {
          await run(
            `INSERT INTO refunds (id, paymentOrderId, appointmentId, customerId, salonId, amount, reason, status, actorId, idempotencyKey, providerRefundId, createdAt)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
            crypto.randomUUID(),
            order.id,
            order.purpose === 'appointment' ? order.referenceId : null,
            order.customerId,
            order.salonId,
            amount,
            `razorpay_webhook:${type}`,
            type === 'refund.processed' ? 'processed' : 'pending',
            order.customerId,
            `webhook:${providerRefundId ?? eventId}`,
            providerRefundId,
            now,
          );
        } else if (type === 'refund.processed') {
          await run("UPDATE refunds SET status = 'processed' WHERE id = ?", existing.id);
        } else if (existing.status !== 'processed') {
          await run("UPDATE refunds SET status = 'pending', providerRefundId = COALESCE(providerRefundId, ?) WHERE id = ?", providerRefundId, existing.id);
        }

        if (type === 'refund.processed') {
          const totalRefunded = await refundedAmount(order.id);
          const nextStatus = totalRefunded >= order.amountPaid ? 'refunded' : 'partially_refunded';
          await run('UPDATE payment_orders SET status = ? WHERE id = ?', nextStatus, order.id);
          if (order.purpose === 'appointment' && order.referenceId) {
            const appt = await one<Record<string, any>>('SELECT * FROM appointments WHERE id = ? AND salonId = ?', order.referenceId, order.salonId);
            if (appt) {
              const remainingPaid = Math.max(0, Number(appt.paidAmount) - amount);
              const paymentStatus = remainingPaid <= 0 ? 'refunded' : 'partially_paid';
              await run('UPDATE appointments SET paidAmount = ?, paymentStatus = ?, updatedAt = ? WHERE id = ? AND salonId = ?', remainingPaid, paymentStatus, now, appt.id, appt.salonId);
            }
          }
        }
        await audit(
          order.customerId,
          'payment.refund.webhook',
          'payment_order',
          order.id,
          { amount, eventId, type, providerRefundId },
          req.ip,
          order.salonId,
        );
      });
      return res.json({ ok: true });
    }

    res.json({ ok: true, unhandled: type });
  }),
);

/* ------------------------------------------------------------------ */
/* Config & history                                                    */
/* ------------------------------------------------------------------ */

paymentsRouter.get(
  '/config',
  requireAuth,
  handler(async (_req, res) => {
    res.json({ ...publicConfig(), currency: 'INR', spendingOrder: readSettings(null).spendingOrder });
  }),
);
paymentsRouter.get(
  '/orders',
  requireAuth,
  handler(async (req, res) => {
    const salonId = await scopedSalonId(req.auth!);
    const orders = (
      await all(
        'SELECT * FROM payment_orders WHERE customerId = ? AND salonId = ? ORDER BY createdAt DESC LIMIT 50',
        req.auth!.id,
        salonId,
      )
    ).map((o) => toPaymentOrder(o));
    res.json({ orders });
  }),
);

paymentsRouter.post(
  '/orders/:id/fail',
  requireAuth,
  handler(async (req, res) => {
    const order = await getOrder(req.params.id!);
    if (!order || order.customerId !== req.auth!.id) throw notFound('Payment order not found.');
    await markFailed(order.id, 'cancelled_by_customer');
    res.json({ ok: true });
  }),
);
