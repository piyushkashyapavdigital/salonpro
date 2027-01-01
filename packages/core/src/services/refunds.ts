import crypto from 'node:crypto';
import { audit } from '../auth';
import { one, run, tx } from '../db';
import { badRequest, conflict, notFound } from '../lib/http';
import { env, integrations } from '../env';
import { getOrCreateWallet, postEntry } from './wallet';
import { reverseIfQualifyingCancelled } from './referral';

export interface RefundArgs {
  salonId: string;
  actorId: string;
  customerId: string;
  amount: number;
  reason: string;
  paymentOrderId?: string;
  appointmentId?: string;
  toWallet?: boolean;
  idempotencyKey?: string;
}

const REFUND_IDEMPOTENCY_RE = /^[A-Za-z0-9._:-]{8,80}$/;

async function reservedRefundAmount(paymentOrderId: string): Promise<number> {
  const row = await one<{ total: number }>(
    "SELECT COALESCE(SUM(amount),0) AS total FROM refunds WHERE paymentOrderId = ? AND status IN ('processed','pending')",
    paymentOrderId,
  );
  return Number(row?.total ?? 0);
}

async function reservedAppointmentRefundAmount(appointmentId: string): Promise<number> {
  const row = await one<{ total: number }>(
    "SELECT COALESCE(SUM(amount),0) AS total FROM refunds WHERE appointmentId = ? AND status IN ('processed','pending')",
    appointmentId,
  );
  return Number(row?.total ?? 0);
}

function refundResultFromRow(row: Record<string, any>, note = 'Refund already processed') {
  return {
    refund: {
      id: row.id,
      amount: row.amount,
      status: row.status,
      note,
      walletTransactionId: row.walletTransactionId ?? null,
      providerRefundId: row.providerRefundId ?? null,
    },
  };
}

/**
 * Refund a payment.
 *
 * Rules enforced here:
 *  - A refund must resolve to a real paid payment (or an appointment with a
 *    paid balance) owned by the given customer inside the actor's salon.
 *  - The refundable amount is `amountPaid` minus processed *and* pending
 *    refunds, so a double click or repeated request can never over-refund.
 *  - Live Razorpay payments are refunded to the source through Razorpay and
 *    are never also credited to a wallet. Simulated/cash refunds can only move
 *    to the wallet when explicitly requested (`toWallet: true`).
 *  - Wallet credits use a unique ledger idempotency key per refund row.
 */
export async function refundPayment(args: RefundArgs) {
  if (!Number.isFinite(args.amount) || !Number.isInteger(args.amount) || args.amount <= 0) {
    throw badRequest('Refund amount must be a positive whole number of paise.');
  }
  const rawKey = args.idempotencyKey ?? null;
  if (rawKey !== null && !REFUND_IDEMPOTENCY_RE.test(rawKey)) {
    throw badRequest('Idempotency keys must be 8-80 characters of letters, digits, dot, underscore, colon or hyphen.');
  }
  const scopedKey = rawKey ? `${args.salonId}:refund:${rawKey}` : null;
  if (scopedKey) {
    const existing = await one<Record<string, any>>('SELECT * FROM refunds WHERE idempotencyKey = ?', scopedKey);
    if (existing) return refundResultFromRow(existing, 'Refund replay — no new money moved');
  }

  let order: Record<string, any> | null = null;
  let appointment: Record<string, any> | null = null;
  let appointmentId: string | null = args.appointmentId ?? null;

  if (args.appointmentId) {
    appointment = (await one<Record<string, any>>(
      'SELECT * FROM appointments WHERE id = ? AND salonId = ?',
      args.appointmentId,
      args.salonId,
    )) ?? null;
    if (!appointment) throw notFound('That appointment does not belong to this salon.');
    if (appointment.customerId !== args.customerId) {
      throw badRequest('That appointment does not belong to this customer.');
    }
  }

  if (args.paymentOrderId) {
    order = (await one<Record<string, any>>(
      'SELECT * FROM payment_orders WHERE id = ? AND salonId = ?',
      args.paymentOrderId,
      args.salonId,
    )) ?? null;
    if (!order) throw notFound('That payment does not belong to this salon.');
    if (order.customerId !== args.customerId) {
      throw badRequest('That payment does not belong to this customer.');
    }
    if (order.purpose === 'appointment') {
      if (appointmentId && order.referenceId !== appointmentId) {
        throw badRequest('That payment is for a different appointment.');
      }
      if (!appointmentId && order.referenceId) appointmentId = order.referenceId;
    } else if (appointmentId) {
      throw badRequest('A wallet recharge cannot be linked to an appointment refund.');
    }
    if (!order.referenceId && appointmentId) {
      /* A paid appointment must be validated in this salon/customer even when
       * the order has no appointment reference. */
      appointment = (await one<Record<string, any>>(
        'SELECT * FROM appointments WHERE id = ? AND salonId = ? AND customerId = ?',
        appointmentId,
        args.salonId,
        args.customerId,
      )) ?? null;
      if (!appointment) throw badRequest('That appointment does not belong to this customer.');
    }
  } else {
    if (!appointment) {
      if (!args.appointmentId) throw badRequest('Choose the paid payment or appointment to refund.');
      throw notFound('That appointment does not belong to this salon.');
    }
    /* Only appointment-linked paid orders can be chosen without a paymentOrderId. */
    order = (await one<Record<string, any>>(
      "SELECT * FROM payment_orders WHERE referenceId = ? AND salonId = ? AND customerId = ? AND purpose = 'appointment' AND status IN ('paid','partially_refunded') ORDER BY createdAt DESC LIMIT 1",
      appointment.id,
      args.salonId,
      args.customerId,
    )) ?? null;
  }

  if (order) {
    if (!['paid', 'partially_refunded'].includes(String(order.status))) {
      throw badRequest('Only a paid payment can be refunded.');
    }
    if (Number(order.amountPaid) <= 0) throw badRequest('That payment has no paid amount to refund.');
  } else if (appointment) {
    if (appointment.paymentStatus !== 'paid' && appointment.paymentStatus !== 'partially_paid') {
      throw badRequest('That appointment has no paid amount to refund.');
    }
    if (Number(appointment.paidAmount) <= 0) throw badRequest('That appointment has no paid amount to refund.');
  } else {
    throw badRequest('Choose the paid payment or appointment to refund.');
  }

  if (appointmentId && !appointment) {
    appointment = (await one<Record<string, any>>(
      'SELECT * FROM appointments WHERE id = ? AND salonId = ? AND customerId = ?',
      appointmentId,
      args.salonId,
      args.customerId,
    )) ?? null;
    if (!appointment) throw badRequest('That appointment does not belong to this customer.');
  }

  const refundable = order
    ? Number(order.amountPaid) - (await reservedRefundAmount(order.id))
    : Number(appointment!.paidAmount) - (await reservedAppointmentRefundAmount(appointment!.id));
  if (args.amount > refundable) {
    throw conflict(`You can refund at most \u20b9${(Math.max(0, refundable) / 100).toFixed(2)} on that payment.`);
  }

  const isLiveProviderRefund = Boolean(order && order.mode !== 'simulated' && order.status !== 'failed');
  if (!isLiveProviderRefund && args.toWallet !== true) {
    throw badRequest('Wallet refunds must be explicitly requested with toWallet: true. Live payments are refunded to the original payment method.');
  }

  let providerRefundId: string | null = null;
  let status: 'processed' | 'pending' | 'failed' = 'processed';
  let note = 'Wallet credit issued';

  if (isLiveProviderRefund) {
    if (!integrations.razorpayLive) {
      status = 'pending';
      note = 'razorpay_not_configured — recorded as pending, no money moved';
    } else if (!order!.paymentId) {
      status = 'failed';
      note = 'missing_provider_payment_id';
    } else {
      try {
        const res = await fetch(`https://api.razorpay.com/v1/payments/${order!.paymentId}/refund`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Basic ${Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString('base64')}`,
          },
          body: JSON.stringify({ amount: args.amount, notes: { reason: args.reason }, speed: 'normal' }),
        });
        if (!res.ok) {
          status = 'failed';
          note = `razorpay_refund_failed_${res.status}`;
        } else {
          const data = (await res.json()) as { id?: string; status?: string };
          providerRefundId = data.id ?? null;
          status = data.status === 'failed' ? 'failed' : 'processed';
          note = `Razorpay refund ${providerRefundId ?? ''}`.trim();
        }
      } catch (err) {
        status = 'failed';
        note = `razorpay_error:${(err as Error).message}`;
      }
    }
  }

  return tx(async () => {
    if (scopedKey) {
      const replay = await one<Record<string, any>>('SELECT * FROM refunds WHERE idempotencyKey = ?', scopedKey);
      if (replay) return refundResultFromRow(replay, 'Refund replay — no new money moved');
    }

    /* Re-check the capacity inside the transaction to close the race window. */
    const currentOrder = order
      ? await one<Record<string, any>>('SELECT * FROM payment_orders WHERE id = ? AND salonId = ?', order.id, args.salonId)
      : null;
    if (currentOrder) {
      const capacity = Number(currentOrder.amountPaid) - (await reservedRefundAmount(currentOrder.id));
      if (args.amount > capacity) {
        throw conflict(`You can refund at most \u20b9${(Math.max(0, capacity) / 100).toFixed(2)} on that payment.`);
      }
    } else if (appointment) {
      const currentAppt = await one<Record<string, any>>(
        'SELECT * FROM appointments WHERE id = ? AND salonId = ? AND customerId = ?',
        appointment.id,
        args.salonId,
        args.customerId,
      );
      if (!currentAppt) throw notFound('That appointment does not belong to this salon.');
      const capacity = Number(currentAppt.paidAmount) - (await reservedAppointmentRefundAmount(currentAppt.id));
      if (args.amount > capacity) {
        throw conflict(`You can refund at most \u20b9${(Math.max(0, capacity) / 100).toFixed(2)} on that appointment.`);
      }
    }

    const refundId = crypto.randomUUID();
    const now = new Date().toISOString();
    let walletTransactionId: string | null = null;

    const creditWallet = status === 'processed' && !isLiveProviderRefund;
    if (creditWallet) {
      const wallet = await getOrCreateWallet(args.salonId, args.customerId);
      const entry = await postEntry({
        walletId: wallet.id,
        customerId: args.customerId,
        salonId: args.salonId,
        type: 'refund',
        amount: args.amount,
        balanceType: 'cash',
        idempotencyKey: `refund_${refundId}`,
        referenceId: order?.paymentId ?? order?.id ?? appointmentId ?? null,
        reason: args.reason,
        actorId: args.actorId,
      });
      walletTransactionId = entry.id;
    }

    await run(
      `INSERT INTO refunds (id, paymentOrderId, appointmentId, customerId, salonId, amount, reason, status, actorId, walletTransactionId, idempotencyKey, providerRefundId, createdAt)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      refundId,
      order?.id ?? null,
      appointmentId,
      args.customerId,
      args.salonId,
      args.amount,
      args.reason,
      status,
      args.actorId,
      walletTransactionId,
      scopedKey ?? `refund_${refundId}`,
      providerRefundId,
      now,
    );

    if (order && status === 'processed') {
      const totalRefunded = await reservedRefundAmount(order.id);
      const nextStatus = totalRefunded >= Number(order.amountPaid) ? 'refunded' : 'partially_refunded';
      await run('UPDATE payment_orders SET status = ? WHERE id = ? AND salonId = ?', nextStatus, order.id, args.salonId);
    }

    if (appointmentId && status === 'processed') {
      const appt = await one<Record<string, any>>(
        'SELECT * FROM appointments WHERE id = ? AND salonId = ?',
        appointmentId,
        args.salonId,
      );
      if (appt) {
        const nextPaid = Math.max(0, Number(appt.paidAmount) - args.amount);
        const nextPaymentStatus = nextPaid <= 0 ? 'refunded' : 'partially_paid';
        await run(
          'UPDATE appointments SET paymentStatus = ?, paidAmount = ?, updatedAt = ? WHERE id = ? AND salonId = ?',
          nextPaymentStatus,
          nextPaid,
          now,
          appt.id,
          appt.salonId,
        );
      }
      await reverseIfQualifyingCancelled(appointmentId);
    }

    await audit(
      args.actorId,
      'payment.refund',
      order ? 'payment_order' : 'appointment',
      order?.id ?? appointmentId ?? refundId,
      {
        amount: args.amount,
        reason: args.reason,
        status,
        toWallet: creditWallet,
        providerRefundId,
      },
      undefined,
      args.salonId,
    );

    return {
      refund: {
        id: refundId,
        amount: args.amount,
        status,
        note,
        walletTransactionId,
        providerRefundId,
      },
    };
  });
}

export async function refundedAmount(paymentOrderId: string): Promise<number> {
  const row = await one<{ total: number }>(
    "SELECT COALESCE(SUM(amount),0) AS total FROM refunds WHERE paymentOrderId = ? AND status = 'processed'",
    paymentOrderId,
  );
  return Number(row?.total ?? 0);
}
