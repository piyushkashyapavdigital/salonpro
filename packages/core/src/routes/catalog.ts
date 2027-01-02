import { Router } from '../lib/router';
import { z } from 'zod';
import { requireAuth, scopedSalonId } from '../auth';
import { all, one, parseJson } from '../db';
import { handler, notFound } from '../lib/http';
import { findSlots, staffForBranch } from '../services/availability';
import { resolveServices, toCoupon, totalDuration, subtotalOf, validateCoupon } from '../services/booking';
import { readSettings } from '../services/settings';
import { getOrderByRazorpayId } from '../services/payments';
import { verifyAttributionToken } from '../services/referral';
import { PAYMENT_MODE, paymentsAvailable } from '../services/payments';

export const catalogRouter = new Router();

/** Public: look up a salon by the join code shown on its QR. No auth needed. */
catalogRouter.get(
  '/lookup/:code',
  handler(async (req, res) => {
    const code = String(req.params.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) throw notFound('That salon code is not valid.');
    const salon = await one<{ id: string; name: string; address: string }>(
      "SELECT id, name, address FROM salons WHERE UPPER(joinCode) = ? AND status = 'active'",
      code,
    );
    if (!salon) throw notFound('That salon code is not valid. Check the code and try again.');
    res.json({ salon: { name: salon.name, address: salon.address } });
  }),
);

catalogRouter.get(
  '/salon',
  requireAuth,
  handler(async (req, res) => {
    const salonId = await scopedSalonId(req.auth!);
    const salon = await one<{ id: string; name: string; address: string; contact: string; currency: string; timezone: string; settings: string }>(
      'SELECT * FROM salons WHERE id = ?',
      salonId,
    );
    if (!salon) throw notFound('Salon not found.');
    res.json({
      salon: {
        ...salon,
        settings: readSettings(salon.settings),
      },
      /* Only what the checkout UI needs — never the integration map. */
      payments: { mode: PAYMENT_MODE, configured: paymentsAvailable() },
    });
  }),
);

catalogRouter.get(
  '/branches',
  requireAuth,
  handler(async (req, res) => {
    const salonId = await scopedSalonId(req.auth!);
    const branches = (
      await all(
        "SELECT * FROM branches WHERE salonId = ? AND status = 'active' ORDER BY name",
        salonId,
      )
    ).map((b) => ({ ...b, openingHours: parseJson(b.openingHours, {}) }));
    res.json({ branches });
  }),
);

catalogRouter.get(
  '/services',
  requireAuth,
  handler(async (req, res) => {
    const salonId = await scopedSalonId(req.auth!);
    const includeInactive = req.query.includeInactive === 'true' && req.auth!.role !== 'customer';
    const services = await all(
      `SELECT * FROM services WHERE salonId = ? ${includeInactive ? '' : 'AND active = 1'} ORDER BY sortOrder, name`,
      salonId,
    );
    const categories = [...new Set(services.map((s) => s.category))];
    res.json({ services: services.map((s) => ({ ...s, active: !!s.active })), categories });
  }),
);

catalogRouter.get(
  '/staff',
  requireAuth,
  handler(async (req, res) => {
    const branchId = z.string().min(1).parse(req.query.branchId);
    const salonId = await scopedSalonId(req.auth!);
    const branch = await one('SELECT id FROM branches WHERE id = ? AND salonId = ?', branchId, salonId);
    if (!branch) throw notFound('Branch not found.');
    const includeInactive = req.query.includeInactive === 'true' && req.auth!.role !== 'customer';
    const staff = await staffForBranch(branchId, includeInactive);
    const rows = [];
    for (const s of staff) {
      const staffRow = await one<{ workingHours: string; salonId: string; branchId: string }>(
        'SELECT workingHours, salonId, branchId FROM staff WHERE id = ? AND salonId = ? AND branchId = ?',
        s.id,
        salonId,
        branchId,
      );
      if (!staffRow) continue;
      rows.push({
        id: s.id,
        name: s.name,
        designation: s.designation,
        branchId: s.branchId,
        status: s.status,
        workingHours: parseJson(staffRow.workingHours, {}),
      });
    }
    res.json({ staff: rows });
  }),
);

/** Availability for a set of services on a date, for one stylist or "any". */
catalogRouter.get(
  '/availability',
  requireAuth,
  handler(async (req, res) => {
    const query = z
      .object({
        branchId: z.string().min(1),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        serviceIds: z.string().min(1),
        staffId: z.string().optional(),
      })
      .parse(req.query);

    const salonId = await scopedSalonId(req.auth!);
    const branch = await one('SELECT id FROM branches WHERE id = ? AND salonId = ?', query.branchId, salonId);
    if (!branch) throw notFound('Branch not found.');
    if (query.staffId) {
      const staff = await one<{ id: string }>(
        "SELECT id FROM staff WHERE id = ? AND salonId = ? AND branchId = ? AND status = 'active'",
        query.staffId,
        salonId,
        query.branchId,
      );
      if (!staff) throw notFound('Staff member not found at this branch.');
    }
    const serviceIds = query.serviceIds.split(',').filter(Boolean);
    const services = await resolveServices(salonId, query.branchId, serviceIds);
    const settings = readSettings(
      (await one<{ settings: string }>('SELECT settings FROM salons WHERE id = ?', salonId))?.settings,
    );

    const today = new Date().toISOString().slice(0, 10);
    const nowMinutes =
      query.date === today ? new Date().getHours() * 60 + new Date().getMinutes() : undefined;

    const result = await findSlots({
      branchId: query.branchId,
      date: query.date,
      durationMinutes: totalDuration(services),
      staffId: query.staffId ?? null,
      stepMinutes: settings.slotGranularityMinutes,
      nowMinutes,
    });
    res.json({
      ...result,
      subtotal: subtotalOf(services),
      services,
    });
  }),
);

catalogRouter.get(
  '/coupons',
  requireAuth,
  handler(async (req, res) => {
    const salonId = await scopedSalonId(req.auth!);
    const now = new Date().toISOString();
    const rows = await all(
      'SELECT * FROM coupons WHERE salonId = ? AND active = 1 AND endAt >= ? ORDER BY minAmount',
      salonId,
      now,
    );
    res.json({ coupons: rows.map(toCoupon) });
  }),
);

catalogRouter.post(
  '/coupons/validate',
  requireAuth,
  handler(async (req, res) => {
    const body = z.object({ code: z.string().min(1), amount: z.number().int().nonnegative() }).parse(req.body);
    const salonId = await scopedSalonId(req.auth!);
    const { coupon, discount } = await validateCoupon(salonId, body.code, body.amount);
    res.json({
      ok: true,
      code: coupon.code,
      discount,
      description: coupon.description,
      type: coupon.type,
      value: coupon.value,
    });
  }),
);

catalogRouter.get(
  '/recharge-offers',
  requireAuth,
  handler(async (req, res) => {
    const salonId = await scopedSalonId(req.auth!);
    const offers = (
      await all(
        'SELECT * FROM recharge_offers WHERE salonId = ? AND active = 1 ORDER BY sortOrder',
        salonId,
      )
    ).map((o) => ({ ...o, totalValue: o.payAmount + o.bonusAmount }));
    res.json({ offers });
  }),
);

/** Public: resolve a referral link so the app can prefill the code. */
catalogRouter.get(
  '/join/:code',
  handler(async (req, res) => {
    const code = String(req.params.code ?? '').toUpperCase();
    const row = await one<{ code: string; customerId: string; salonId: string; status: string }>(
      'SELECT code, customerId, salonId, status FROM referral_codes WHERE code = ?',
      code,
    );
    if (!row || row.status !== 'active') throw notFound('That referral link is no longer valid.');
    const referrer = await one<{ name: string }>('SELECT name FROM users WHERE id = ?', row.customerId);
    const salon = await one<{ name: string }>('SELECT name FROM salons WHERE id = ?', row.salonId);
    res.json({
      valid: true,
      code: row.code,
      referrerName: (referrer?.name ?? 'A friend').split(' ')[0],
      salonName: salon?.name ?? 'SalonPro',
      reward: 'You get \u20b950 in wallet credit after your first completed visit. Your friend gets \u20b950 too.',
    });
  }),
);

/** Public: a limited view of the customer flow that needs no login. */
catalogRouter.get(
  '/referral-info',
  handler(async (req, res) => {
    const token = String(req.query.token ?? '');
    const verified = token ? verifyAttributionToken(token) : null;
    res.json({ valid: Boolean(verified) });
  }),
);

catalogRouter.get(
  '/payment-status/:razorpayOrderId',
  requireAuth,
  handler(async (req, res) => {
    const order = await getOrderByRazorpayId(req.params.razorpayOrderId!);
    if (!order) throw notFound('Payment order not found.');
    const auth = req.auth!;
    const isOwner = order.customerId === auth.id;
    const isSalonStaff =
      auth.role !== 'customer' &&
      (auth.role === 'super_admin' ||
        (auth.salonId === order.salonId &&
          (auth.permissions.includes('salon.payment.read') || auth.permissions.includes('salon.payment.collect'))));
    if (!isOwner && !isSalonStaff) throw notFound('Payment order not found.');
    res.json({ status: order.status, amountPaid: order.amountPaid, mode: order.mode });
  }),
);

catalogRouter.get(
  '/cities',
  handler(async (_req, res) => {
    res.json({ cities: ['Bengaluru'] });
  }),
);
