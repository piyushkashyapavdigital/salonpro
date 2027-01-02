import { test, beforeAll as before, afterAll as after, beforeEach } from 'bun:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { ACCOUNTS, dayFrom, getHarness, moveToToday, type Harness } from './harness';

/*
 * Regression coverage for the security review findings.
 *
 * These tests exercise the real dispatcher over HTTP against the seeded
 * in-memory database, plus a handful of fresh production child processes for
 * the env-gated controls (dev OTP/PIN, payment simulation, webhook secret,
 * minimal health response and misconfiguration fail-closed).
 */

const run = promisify(execFile);
let h: Harness;

before(async () => {
  h = await getHarness();
});
beforeEach(async () => {
  await h.reset();
});
after(async () => {
  await h.close();
});

let phoneSeq = 0;

async function signUp(name = 'Security Tester') {
  phoneSeq += 1;
  const phone = `96${String(30000000 + phoneSeq).padStart(8, '0')}`;
  const request = await h.post<{ devCode: string }>('/auth/otp/request', { phone });
  assert.equal(request.status, 200, JSON.stringify(request.data));
  const verified = await h.post<{ token: string; user: { id: string; role: string } }>('/auth/otp/verify', {
    phone,
    code: request.data.devCode,
    name,
  });
  assert.equal(verified.status, 200, JSON.stringify(verified.data));
  return { token: verified.data.token, id: verified.data.user.id, phone };
}

async function ids() {
  const salonId = await h.db.scalar<string>('SELECT id FROM salons ORDER BY createdAt LIMIT 1');
  const branches = await h.db.all<{ id: string; name: string }>(
    'SELECT id, name FROM branches WHERE salonId = ? ORDER BY name',
    salonId,
  );
  const branch1 = branches[0]!;
  const branch2 = branches[1]!;
  const branch3 = branches[2]!;
  const service = (await h.db.one<{ id: string; price: number }>(
    'SELECT id, price FROM services WHERE salonId = ? AND active = 1 ORDER BY sortOrder LIMIT 1',
    salonId,
  ))!;
  const ownerId = (await h.db.one<{ id: string }>('SELECT id FROM users WHERE phone = ?', ACCOUNTS.owner))!.id;
  const managerId = (await h.db.one<{ id: string }>('SELECT id FROM users WHERE phone = ?', ACCOUNTS.manager))!.id;
  const customer1Id = (await h.db.one<{ id: string }>('SELECT id FROM users WHERE phone = ?', ACCOUNTS.customer1))!.id;
  const customer2Id = (await h.db.one<{ id: string }>('SELECT id FROM users WHERE phone = ?', ACCOUNTS.customer2))!.id;
  const superAdminId = (await h.db.one<{ id: string }>('SELECT id FROM users WHERE phone = ?', ACCOUNTS.superAdmin))!.id;
  const stylistUser = (await h.db.one<{ id: string; staffId: string }>(
    `SELECT u.id, s.id AS staffId FROM staff s JOIN users u ON u.id = s.userId
      WHERE u.phone = ? ORDER BY s."createdAt" LIMIT 1`,
    ACCOUNTS.stylist,
  ))!;
  return {
    salonId,
    branch1,
    branch2,
    branch3,
    service,
    ownerId,
    managerId,
    customer1Id,
    customer2Id,
    superAdminId,
    stylistUser,
  };
}

async function createSecondTenant() {
  const admin = await h.login(ACCOUNTS.superAdmin);
  const phone = `98${String(70000000 + (phoneSeq += 1)).slice(-8)}`;
  const created = await h.post<any>(
    '/platform/salons',
    {
      name: 'Second Tenant Studio',
      address: '42 Cross Road, Bengaluru',
      ownerName: 'Second Owner',
      ownerPhone: phone,
    },
    admin,
  );
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const otp = await h.post<{ devCode: string }>('/auth/otp/request', { phone });
  assert.equal(otp.status, 200, JSON.stringify(otp.data));
  const verified = await h.post<any>('/auth/otp/verify', {
    phone,
    code: otp.data.devCode,
    name: 'Second Owner',
  });
  assert.equal(verified.status, 200, JSON.stringify(verified.data));
  return {
    salonId: created.data.salon.id as string,
    branchId: created.data.branches[0].id as string,
    ownerToken: verified.data.token as string,
    ownerId: verified.data.user.id as string,
    phone,
  };
}

async function prepareBooking(token: string, dayOffset = 4) {
  const branches = await h.get<{ branches: any[] }>('/catalog/branches', token);
  const services = await h.get<{ services: any[] }>('/catalog/services', token);
  const branch = branches.data.branches[0]!;
  const service = services.data.services[0]!;
  const date = dayFrom(dayOffset);
  const availability = await h.get<any>(
    `/catalog/availability?branchId=${branch.id}&date=${date}&serviceIds=${service.id}`,
    token,
  );
  assert.equal(availability.status, 200, JSON.stringify(availability.data));
  assert.ok(availability.data.slots.length > 0, 'expected at least one free slot');
  const slot = availability.data.slots[0]!;
  return {
    branchId: branch.id as string,
    serviceId: service.id as string,
    service,
    date,
    startTime: slot.startTime as string,
    body: {
      branchId: branch.id,
      serviceIds: [service.id],
      date,
      startTime: slot.startTime,
      staffId: slot.staffId,
      paymentPreference: 'pay_at_salon',
    } as Record<string, any>,
  };
}

async function makePaidOrder(token: string, amount = 10000) {
  const order = await h.post<any>(
    '/payments/orders',
    { purpose: 'wallet_recharge', amount, idempotencyKey: `order-${crypto.randomUUID()}` },
    token,
  );
  assert.equal(order.status, 201, JSON.stringify(order.data));
  const paid = await h.post<any>(
    '/payments/simulate',
    { razorpayOrderId: order.data.checkout.orderId, outcome: 'success' },
    token,
  );
  assert.equal(paid.status, 200, JSON.stringify(paid.data));
  return {
    orderId: order.data.order.id as string,
    razorpayOrderId: order.data.checkout.orderId as string,
  };
}

/* ------------------------------------------------------------------ */
/* Tenant isolation                                                    */
/* ------------------------------------------------------------------ */

test('customers and another salon cannot read, cancel or reschedule a booking', async () => {
  const { branch1, branch2, service, branch3 } = await ids();
  const second = await createSecondTenant();
  const c1 = await h.login(ACCOUNTS.customer1);
  const c2 = await h.login(ACCOUNTS.customer2);
  const owner1 = await h.login(ACCOUNTS.owner);

  const booking = await prepareBooking(c1, 4);
  const created = await h.post<any>('/customer/bookings', booking.body, c1);
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const appointmentId = created.data.appointment.id as string;

  const get = await h.get(`/customer/bookings/${appointmentId}`, c2);
  assert.equal(get.status, 403);
  const cancel = await h.post(`/customer/bookings/${appointmentId}/cancel`, { reason: 'not mine' }, c2);
  assert.equal(cancel.status, 403);
  const reschedule = await h.post(
    `/customer/bookings/${appointmentId}/reschedule`,
    { date: dayFrom(5), startTime: '12:00' },
    c2,
  );
  assert.equal(reschedule.status, 403);

  assert.equal((await h.get(`/customer/bookings/${appointmentId}`, second.ownerToken)).status, 403);
  assert.equal(
    (await h.post(`/customer/bookings/${appointmentId}/cancel`, { reason: 'other tenant' }, second.ownerToken)).status,
    403,
  );
  assert.equal((await h.get(`/customer/bookings/${appointmentId}`, owner1)).status, 200);

  /* Foreign branch or a stylist from another branch is rejected. */
  const foreignBranch = await h.post('/customer/bookings', { ...booking.body, branchId: second.branchId }, c1);
  assert.ok(foreignBranch.status >= 400 && foreignBranch.status < 500);

  const branch2Staff = await h.db.one<{ id: string }>(
    'SELECT id FROM staff WHERE salonId = ? AND branchId = ? LIMIT 1',
    (await ids()).salonId,
    branch2.id,
  );
  if (branch2Staff) {
    const foreignStaff = await h.post(
      '/customer/bookings',
      { ...booking.body, branchId: branch1.id, staffId: branch2Staff.id },
      c1,
    );
    assert.ok(foreignStaff.status >= 400 && foreignStaff.status < 500);
  }

  void service;
  void branch3;
});

test('admin customer, users, audit and calendar data stay inside the tenant', async () => {
  const { salonId, branch1, branch3, customer1Id, managerId, superAdminId } = await ids();
  const second = await createSecondTenant();
  const owner1 = await h.login(ACCOUNTS.owner);
  const c1 = await h.login(ACCOUNTS.customer1);

  const booking = await prepareBooking(c1, 4);
  const created = await h.post<any>('/customer/bookings', booking.body, c1);
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const appointmentId = created.data.appointment.id as string;

  /* Another tenant cannot read or mutate this salon's customer. */
  assert.equal((await h.get(`/admin/customers/${customer1Id}`, second.ownerToken)).status, 404);
  assert.equal(
    (await h.post(`/admin/customers/${customer1Id}/consent`, { marketingConsent: true }, second.ownerToken)).status,
    404,
  );
  assert.equal(
    (
      await h.post(
        `/admin/customers/${customer1Id}/wallet/adjust`,
        { amount: 500, balanceType: 'cash', reason: 'cross tenant attempt' },
        second.ownerToken,
      )
    ).status,
    404,
  );

  /* Users directory never includes platform accounts or another tenant. */
  const users1 = await h.get<{ users: any[] }>('/admin/users', owner1);
  assert.equal(users1.status, 200);
  assert.equal(users1.data.users.some((u) => u.phone === ACCOUNTS.superAdmin), false);
  assert.equal(users1.data.users.some((u) => u.phone === ACCOUNTS.customer1), true);
  const users2 = await h.get<{ users: any[] }>('/admin/users', second.ownerToken);
  assert.equal(users2.status, 200);
  assert.equal(users2.data.users.some((u) => u.id === customer1Id), false);
  assert.equal(users2.data.users.some((u) => u.id === (users1.data.users.find((u) => u.phone === ACCOUNTS.owner)?.id)), false);

  /* Audit rows are tenant-scoped via the new salonId column. */
  const audit1 = await h.get<{ logs: any[] }>('/admin/audit', owner1);
  assert.equal(audit1.status, 200);
  assert.ok(audit1.data.logs.some((l) => l.action === 'appointment.create' && l.entityId === appointmentId));
  const audit2 = await h.get<{ logs: any[] }>('/admin/audit', second.ownerToken);
  assert.equal(audit2.status, 200);
  assert.equal(audit2.data.logs.some((l) => l.entityId === appointmentId), false);

  /* Role escalation attempts are refused and leave roles untouched. */
  const promote = await h.patch(`/admin/users/${customer1Id}`, { role: 'super_admin' }, owner1);
  assert.ok(promote.status >= 400 && promote.status < 500);
  assert.equal(await h.db.scalar('SELECT role FROM users WHERE id = ?', customer1Id), 'customer');
  const touchPlatform = await h.patch(`/admin/users/${superAdminId}`, { role: 'salon_staff' }, owner1);
  assert.ok(touchPlatform.status === 403 || touchPlatform.status === 404);
  assert.equal(await h.db.scalar('SELECT role FROM users WHERE id = ?', superAdminId), 'super_admin');
  const crossTenantUser = await h.patch(`/admin/users/${customer1Id}`, { name: 'Hacked Name' }, second.ownerToken);
  assert.equal(crossTenantUser.status, 404);
  assert.equal(await h.db.scalar('SELECT name FROM users WHERE id = ?', customer1Id), 'Aarav Mehta');

  /* Sensitive admin GETs require capabilities. */
  for (const phone of [ACCOUNTS.receptionist, ACCOUNTS.stylist]) {
    const token = await h.login(phone);
    assert.equal((await h.get('/admin/overview', token)).status, 403);
    assert.equal((await h.get('/admin/audit', token)).status, 403);
  }
  assert.equal((await h.get('/admin/overview', owner1)).status, 200);

  /* Platform sessions need an explicit salonId; no first-salon fallback. */
  const platform = await h.login(ACCOUNTS.superAdmin);
  assert.equal((await h.get('/admin/appointments', platform)).status, 400);
  assert.equal((await h.get(`/admin/appointments?salonId=${salonId}`, platform)).status, 200);

  /* Calendar branch filters only expose branches in scope and scoped staff. */
  const manager = await h.login(ACCOUNTS.manager);
  const date = dayFrom(4);
  assert.equal((await h.get(`/admin/appointments/calendar?date=${date}&branchId=${branch3.id}`, manager)).status, 403);
  const calendar = await h.get<any>(
    `/admin/appointments/calendar?date=${date}&branchId=${branch1.id}`,
    manager,
  );
  assert.equal(calendar.status, 200);
  assert.ok(calendar.data.staff.every((s: any) => s.branchId === branch1.id));
  assert.equal(
    (await h.get(`/admin/appointments/calendar?date=${date}&branchId=${branch1.id}`, second.ownerToken)).status,
    403,
  );

  await h.db.run(
    'INSERT INTO holidays (id, branchId, date, reason) VALUES (?,?,?,?)',
    crypto.randomUUID(),
    branch3.id,
    date,
    'Other branch holiday',
  );
  const calendarAgain = await h.get<any>(
    `/admin/appointments/calendar?date=${date}&branchId=${branch1.id}`,
    manager,
  );
  assert.equal(calendarAgain.data.holidays.length, 0);
  void managerId;
});

test('staff management cannot link other tenants, mint owners or reassign users', async () => {
  const { branch1, customer1Id, ownerId, stylistUser } = await ids();
  const second = await createSecondTenant();
  const owner1 = await h.login(ACCOUNTS.owner);
  const manager = await h.login(ACCOUNTS.manager);

  const mintOwner = await h.post(
    '/admin/staff',
    { name: 'Sneaky Owner', phone: '9811100011', role: 'salon_owner', branchId: branch1.id },
    owner1,
  );
  assert.equal(mintOwner.status, 400);
  const mintPlatform = await h.post(
    '/admin/staff',
    { name: 'Sneaky Admin', phone: '9811100012', role: 'super_admin', branchId: branch1.id },
    owner1,
  );
  assert.equal(mintPlatform.status, 400);

  const managerOwner = await h.post(
    '/admin/staff',
    { name: 'Manager Owner', phone: '9811100013', role: 'branch_manager', branchId: branch1.id },
    manager,
  );
  assert.equal(managerOwner.status, 403);

  /* Foreign branch cannot be used for create or update. */
  const foreignBranchCreate = await h.post(
    '/admin/staff',
    { name: 'Bad Branch', phone: '9811100014', branchId: second.branchId },
    owner1,
  );
  assert.equal(foreignBranchCreate.status, 400);
  const foreignBranchPatch = await h.patch(
    `/admin/staff/${stylistUser.staffId}`,
    { branchId: second.branchId },
    owner1,
  );
  assert.equal(foreignBranchPatch.status, 400);

  /* A staff record cannot be reassigned to another user account. */
  const reassign = await h.patch(`/admin/staff/${stylistUser.staffId}`, { userId: customer1Id }, owner1);
  assert.equal(reassign.status, 400);

  /* Another tenant cannot use this salon's user/customer in staff records. */
  const stealCustomer = await h.post(
    '/admin/staff',
    { name: 'Steal Customer', phone: '9811100015', branchId: second.branchId, userId: customer1Id },
    second.ownerToken,
  );
  assert.ok(stealCustomer.status >= 400 && stealCustomer.status < 500);
  const stealOwner = await h.post(
    '/admin/staff',
    { name: 'Steal Owner', phone: '9811100016', branchId: second.branchId, userId: ownerId },
    second.ownerToken,
  );
  assert.ok(stealOwner.status >= 400 && stealOwner.status < 500);
  const foreignStaffPatch = await h.patch(`/admin/staff/${stylistUser.staffId}`, { status: 'inactive' }, second.ownerToken);
  assert.equal(foreignStaffPatch.status, 404);

  /* A manager cannot promote a stylist to manager. */
  const promoteStylist = await h.patch(`/admin/staff/${stylistUser.staffId}`, { role: 'branch_manager' }, manager);
  assert.equal(promoteStylist.status, 403);
  assert.equal(await h.db.scalar('SELECT role FROM users WHERE id = ?', stylistUser.id), 'salon_staff');
});

test('catalog, payment status and push endpoints do not cross tenants or users', async () => {
  const { branch1, salonId } = await ids();
  const second = await createSecondTenant();
  const c1 = await h.login(ACCOUNTS.customer1);
  const c2 = await h.login(ACCOUNTS.customer2);
  const owner1 = await h.login(ACCOUNTS.owner);

  assert.equal(
    (await h.get(`/catalog/availability?branchId=${second.branchId}&date=${dayFrom(4)}&serviceIds=x`, c1)).status,
    404,
  );
  assert.equal((await h.get(`/catalog/staff?branchId=${second.branchId}`, c1)).status, 404);
  const staff = await h.get<any>(`/catalog/staff?branchId=${branch1.id}`, c1);
  assert.equal(staff.status, 200);
  assert.ok(staff.data.staff.length > 0);
  assert.ok(staff.data.staff.every((s: any) => !('commissionRules' in s)));

  const order = await h.post<any>(
    '/payments/orders',
    { purpose: 'wallet_recharge', amount: 10000, idempotencyKey: 'status-order-key-1' },
    c1,
  );
  assert.equal(order.status, 201, JSON.stringify(order.data));
  const razorpayOrderId = order.data.checkout.orderId as string;
  assert.equal((await h.get(`/catalog/payment-status/${razorpayOrderId}`)).status, 401);
  assert.equal((await h.get(`/catalog/payment-status/${razorpayOrderId}`, c2)).status, 404);
  assert.equal((await h.get(`/catalog/payment-status/${razorpayOrderId}`, c1)).status, 200);
  assert.equal((await h.get(`/catalog/payment-status/${razorpayOrderId}`, owner1)).status, 200);
  const simulateOther = await h.post('/payments/simulate', { razorpayOrderId }, c2);
  assert.equal(simulateOther.status, 400);

  const endpoint = 'https://push.example.test/subscriptions/security-1';
  const sub1 = await h.post('/customer/push-subscription', { endpoint, keys: { p256dh: 'a', auth: 'b' } }, c1);
  assert.equal(sub1.status, 200);
  const steal = await h.post('/customer/push-subscription', { endpoint, keys: { p256dh: 'c', auth: 'd' } }, c2);
  assert.equal(steal.status, 409);
  const ownerRow = await h.db.one<{ customerId: string }>(
    'SELECT customerId FROM push_subscriptions WHERE endpoint = ?',
    endpoint,
  );
  assert.equal(ownerRow?.customerId, (await ids()).customer1Id);
  assert.equal(
    (await h.post('/customer/push-subscription', { endpoint, keys: { p256dh: 'e', auth: 'f' } }, c1)).status,
    200,
  );

  /* Public referral resolution exposes only display metadata. */
  const code = await h.db.scalar<string>('SELECT code FROM referral_codes WHERE salonId = ? LIMIT 1', salonId);
  const join = await h.get<any>(`/catalog/join/${code}`);
  assert.equal(join.status, 200);
  assert.deepEqual(Object.keys(join.data).sort(), ['code', 'referrerName', 'reward', 'salonName', 'valid']);
  assert.equal(JSON.stringify(join.data).includes(ACCOUNTS.customer1), false);
});

/* ------------------------------------------------------------------ */
/* Refunds                                                             */
/* ------------------------------------------------------------------ */

test('refunds are owner-only, capped, idempotent, and never mint arbitrary credit', async () => {
  const { customer1Id, customer2Id } = await ids();
  const owner1 = await h.login(ACCOUNTS.owner);
  const manager = await h.login(ACCOUNTS.manager);
  const receptionist = await h.login(ACCOUNTS.receptionist);
  const c1 = await h.login(ACCOUNTS.customer1);
  const c2 = await h.login(ACCOUNTS.customer2);

  const paid = await makePaidOrder(c1, 10000);
  const bodyBase = {
    paymentOrderId: paid.orderId,
    customerId: customer1Id,
    amount: 6000,
    reason: 'Goodwill refund test',
  };
  for (const token of [manager, receptionist, c1]) {
    const denied = await h.post('/admin/refunds', bodyBase, token);
    assert.ok(denied.status === 403 || denied.status === 401, `expected refusal, got ${denied.status}`);
  }

  /* No real paid order/appointment means no refund. */
  const noTarget = await h.post(
    '/admin/refunds',
    { customerId: customer1Id, amount: 5000, reason: 'No target refund', toWallet: true },
    owner1,
  );
  assert.equal(noTarget.status, 400);
  const missingOrder = await h.post(
    '/admin/refunds',
    { paymentOrderId: 'does-not-exist', customerId: customer1Id, amount: 5000, reason: 'Missing order', toWallet: true },
    owner1,
  );
  assert.equal(missingOrder.status, 404);
  const wrongCustomer = await h.post(
    '/admin/refunds',
    { ...bodyBase, customerId: customer2Id, toWallet: true },
    owner1,
  );
  assert.equal(wrongCustomer.status, 400);
  const noWalletFlag = await h.post('/admin/refunds', bodyBase, owner1);
  assert.equal(noWalletFlag.status, 400);

  const walletBefore = await h.get<any>('/customer/wallet', c1);
  const refund1 = await h.post<any>(
    '/admin/refunds',
    { ...bodyBase, toWallet: true, idempotencyKey: 'security-refund-0001' },
    owner1,
  );
  assert.equal(refund1.status, 200, JSON.stringify(refund1.data));
  assert.equal(refund1.data.refund.status, 'processed');
  assert.equal(refund1.data.refund.amount, 6000);
  const walletAfter1 = await h.get<any>('/customer/wallet', c1);
  assert.equal(walletAfter1.data.wallet.cashBalance, walletBefore.data.wallet.cashBalance + 6000);

  /* Replaying the same key moves no new money. */
  const replay = await h.post<any>(
    '/admin/refunds',
    { ...bodyBase, toWallet: true, idempotencyKey: 'security-refund-0001' },
    owner1,
  );
  assert.equal(replay.status, 200);
  assert.equal(replay.data.refund.id, refund1.data.refund.id);
  const walletAfterReplay = await h.get<any>('/customer/wallet', c1);
  assert.equal(walletAfterReplay.data.wallet.cashBalance, walletAfter1.data.wallet.cashBalance);

  /* The remaining balance is the cap; pending/processed refunds count against it. */
  const tooMuch = await h.post(
    '/admin/refunds',
    { ...bodyBase, amount: 5000, toWallet: true, idempotencyKey: 'security-refund-0002' },
    owner1,
  );
  assert.equal(tooMuch.status, 409);
  const refund2 = await h.post<any>(
    '/admin/refunds',
    { ...bodyBase, amount: 4000, toWallet: true, idempotencyKey: 'security-refund-0003' },
    owner1,
  );
  assert.equal(refund2.status, 200);
  assert.equal(
    await h.db.scalar('SELECT status FROM payment_orders WHERE id = ?', paid.orderId),
    'refunded',
  );
  const walletAfter2 = await h.get<any>('/customer/wallet', c1);
  assert.equal(walletAfter2.data.wallet.cashBalance, walletAfter1.data.wallet.cashBalance + 4000);
  const over = await h.post(
    '/admin/refunds',
    { ...bodyBase, amount: 100, toWallet: true, idempotencyKey: 'security-refund-0004' },
    owner1,
  );
  assert.ok(over.status === 400 || over.status === 409, `fully refunded order must refuse more, got ${over.status}`);

  /* Live orders must go through the provider, never through the wallet. */
  const live = await makePaidOrder(c2, 10000);
  await h.db.run(
    "UPDATE payment_orders SET mode = 'live', paymentId = 'pay_live_security_1' WHERE id = ?",
    live.orderId,
  );
  const wallet2Before = await h.get<any>('/customer/wallet', c2);
  const liveRefund = await h.post<any>(
    '/admin/refunds',
    {
      paymentOrderId: live.orderId,
      customerId: customer2Id,
      amount: 10000,
      reason: 'Live provider refund test',
      toWallet: true,
      idempotencyKey: 'security-refund-live-1',
    },
    owner1,
  );
  assert.equal(liveRefund.status, 200, JSON.stringify(liveRefund.data));
  assert.equal(liveRefund.data.refund.status, 'pending');
  assert.match(liveRefund.data.refund.note, /razorpay_not_configured/i);
  assert.equal(liveRefund.data.refund.walletTransactionId, null);
  const wallet2After = await h.get<any>('/customer/wallet', c2);
  assert.equal(wallet2After.data.wallet.totalBalance, wallet2Before.data.wallet.totalBalance);
  const secondLive = await h.post(
    '/admin/refunds',
    {
      paymentOrderId: live.orderId,
      customerId: customer2Id,
      amount: 100,
      reason: 'Should be reserved by pending refund',
      toWallet: true,
      idempotencyKey: 'security-refund-live-2',
    },
    owner1,
  );
  assert.equal(secondLive.status, 409);

  /* Unpaid appointments cannot be refunded either. */
  const booking = await prepareBooking(c2, 4);
  const created = await h.post<any>('/customer/bookings', booking.body, c2);
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const unpaidRefund = await h.post(
    '/admin/refunds',
    {
      appointmentId: created.data.appointment.id,
      customerId: customer2Id,
      amount: 1000,
      reason: 'Unpaid appointment refund',
      toWallet: true,
    },
    owner1,
  );
  assert.equal(unpaidRefund.status, 400);
});

/* ------------------------------------------------------------------ */
/* Completion payment trust                                            */
/* ------------------------------------------------------------------ */

test('completion derives paid amounts from ledger and verified orders, never staff-selected online cash', async () => {
  const c2 = await h.login(ACCOUNTS.customer2);
  const owner = await h.login(ACCOUNTS.owner);

  const booking = await prepareBooking(c2, 4);
  const created = await h.post<any>('/customer/bookings', booking.body, c2);
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const appointmentId = created.data.appointment.id as string;
  await moveToToday(h, appointmentId);

  for (const status of ['confirmed', 'checked_in', 'in_progress']) {
    const res = await h.post(`/admin/appointments/${appointmentId}/status`, { status }, owner);
    assert.equal(res.status, 200, JSON.stringify(res.data));
  }
  for (const method of ['online', 'upi_card']) {
    const forged = await h.post(
      `/admin/appointments/${appointmentId}/status`,
      { status: 'completed', paymentMethod: method },
      owner,
    );
    assert.equal(forged.status, 400, `${method} without a verified payment must be refused`);
  }
  assert.equal(
    await h.db.scalar('SELECT status FROM appointments WHERE id = ?', appointmentId),
    'in_progress',
  );
  assert.equal(
    await h.db.scalar('SELECT COUNT(*) FROM service_records WHERE appointmentId = ?', appointmentId),
    0,
  );

  const cash = await h.post<any>(
    `/admin/appointments/${appointmentId}/status`,
    { status: 'completed', paymentMethod: 'cash' },
    owner,
  );
  assert.equal(cash.status, 200, JSON.stringify(cash.data));
  assert.equal(cash.data.appointment.status, 'completed');
  assert.equal(cash.data.appointment.paymentStatus, 'paid');
  assert.equal(cash.data.appointment.paidAmount, booking.service.price);
  const record = await h.db.one<any>(
    'SELECT paymentMethod, cashAmount, totalPaid FROM (SELECT paymentMethod, cashAmount, (walletAmount + onlineAmount + cashAmount) AS totalPaid FROM service_records WHERE appointmentId = ?) t',
    appointmentId,
  );
  assert.equal(record.paymentMethod, 'cash');
  assert.equal(record.cashAmount, booking.service.price);

  /* A real verified appointment payment is accepted without counter cash. */
  const second = await prepareBooking(c2, 5);
  const secondBooking = await h.post<any>('/customer/bookings', second.body, c2);
  assert.equal(secondBooking.status, 201, JSON.stringify(secondBooking.data));
  const secondId = secondBooking.data.appointment.id as string;
  await moveToToday(h, secondId);
  const order = await h.post<any>(
    '/payments/orders',
    { purpose: 'appointment', appointmentId: secondId, idempotencyKey: 'appt-order-key-1' },
    c2,
  );
  assert.equal(order.status, 201, JSON.stringify(order.data));
  const paid = await h.post(
    '/payments/simulate',
    { razorpayOrderId: order.data.checkout.orderId, outcome: 'success' },
    c2,
  );
  assert.equal(paid.status, 200, JSON.stringify(paid.data));
  for (const status of ['confirmed', 'checked_in', 'in_progress']) {
    const res = await h.post(`/admin/appointments/${secondId}/status`, { status }, owner);
    assert.equal(res.status, 200, JSON.stringify(res.data));
  }
  const complete = await h.post<any>(`/admin/appointments/${secondId}/status`, { status: 'completed' }, owner);
  assert.equal(complete.status, 200, JSON.stringify(complete.data));
  assert.equal(complete.data.appointment.paymentStatus, 'paid');
  assert.equal(complete.data.appointment.paidAmount, second.service.price);
  const onlineRecord = await h.db.one<any>(
    'SELECT paymentMethod, onlineAmount FROM service_records WHERE appointmentId = ?',
    secondId,
  );
  assert.equal(onlineRecord.paymentMethod, 'online');
  assert.equal(onlineRecord.onlineAmount, second.service.price);
});

/* ------------------------------------------------------------------ */
/* Idempotency isolation                                               */
/* ------------------------------------------------------------------ */

test('idempotency keys are scoped per customer and bound to the request fingerprint', async () => {
  const c1 = await h.login(ACCOUNTS.customer1);
  const c2 = await h.login(ACCOUNTS.customer2);

  const b1 = await prepareBooking(c1, 4);
  const b2 = await prepareBooking(c2, 5);
  const req1 = { ...b1.body, idempotencyKey: 'shared-booking-key-1' };
  const req2 = { ...b2.body, idempotencyKey: 'shared-booking-key-1' };
  const first = await h.post<any>('/customer/bookings', req1, c1);
  const second = await h.post<any>('/customer/bookings', req2, c2);
  assert.equal(first.status, 201, JSON.stringify(first.data));
  assert.equal(second.status, 201, JSON.stringify(second.data));
  assert.notEqual(first.data.appointment.id, second.data.appointment.id);
  assert.equal(first.data.appointment.customerId, (await ids()).customer1Id);
  assert.equal(second.data.appointment.customerId, (await ids()).customer2Id);

  const replay = await h.post<any>('/customer/bookings', req1, c1);
  assert.equal(replay.status, 201);
  assert.equal(replay.data.appointment.id, first.data.appointment.id);

  const differentBooking = await h.post(
    '/customer/bookings',
    { ...b1.body, date: dayFrom(7), idempotencyKey: 'shared-booking-key-1' },
    c1,
  );
  assert.equal(differentBooking.status, 409);

  const orderReq = { purpose: 'wallet_recharge', amount: 10000, idempotencyKey: 'shared-order-key-1' };
  const o1 = await h.post<any>('/payments/orders', orderReq, c1);
  const o2 = await h.post<any>('/payments/orders', orderReq, c2);
  assert.equal(o1.status, 201, JSON.stringify(o1.data));
  assert.equal(o2.status, 201, JSON.stringify(o2.data));
  assert.notEqual(o1.data.order.id, o2.data.order.id);
  assert.equal(o1.data.order.customerId, (await ids()).customer1Id);
  assert.equal(o2.data.order.customerId, (await ids()).customer2Id);

  const orderReplay = await h.post<any>('/payments/orders', orderReq, c1);
  assert.equal(orderReplay.status, 201);
  assert.equal(orderReplay.data.order.id, o1.data.order.id);

  const orderConflict = await h.post(
    '/payments/orders',
    { ...orderReq, amount: 15000 },
    c1,
  );
  assert.equal(orderConflict.status, 409);
});

/* ------------------------------------------------------------------ */
/* Reviews, consent, password, IP spoofing, browser hardening          */
/* ------------------------------------------------------------------ */

test('consent defaults off for new customers and public reviews label unverified submissions', async () => {
  const { salonId, customer1Id } = await ids();
  const fresh = await signUp('Consent Default');
  const profile = await h.get<any>('/customer/profile', fresh.token);
  assert.equal(profile.status, 200);
  assert.equal(profile.data.profile.marketingConsent, false);
  assert.equal(profile.data.preferences.whatsappConsent, false);
  assert.equal(profile.data.preferences.pushEnabled, false);
  assert.equal(profile.data.preferences.promotionalConsent, false);
  assert.equal(
    await h.db.scalar('SELECT marketingConsent FROM customer_profiles WHERE customerId = ?', fresh.id),
    0,
  );

  const review = await h.post<any>(`/public/reviews/${salonId}`, {
    rating: 5,
    message: 'No token review',
  });
  assert.equal(review.status, 201, JSON.stringify(review.data));
  assert.equal(review.data.verified, false);
  assert.equal(review.data.moderation, 'unverified');
  assert.equal(review.data.review.verified, false);
  assert.equal(review.data.review.moderation, 'unverified');
  assert.equal(review.data.review.customerId, null);

  const badToken = await h.post(`/public/reviews/${salonId}`, { rating: 5, token: 'forged.token' });
  assert.equal(badToken.status, 401);

  const owner = await h.login(ACCOUNTS.owner);
  const list = await h.get<any>('/admin/reviews', owner);
  assert.equal(list.status, 200);
  assert.equal(list.data.reviews[0].moderation, 'unverified');
  assert.equal(list.data.reviews[0].verified, false);

  const page = await h.get<any>(`/public/reviews/${salonId}`);
  assert.equal(page.status, 200);
  assert.equal('contact' in page.data.salon, false);
  assert.equal('owner' in page.data, false);
  void customer1Id;
});

test('password changes require current password or a fresh OTP; spoofed XFF cannot bypass IP limits', async () => {
  const fresh = await signUp('Password Tester');
  const noProof = await h.post('/auth/password', { next: 'new-password-123' }, fresh.token);
  assert.equal(noProof.status, 400);
  assert.equal(
    ((await h.db.one<{ passwordHash: string | null }>('SELECT passwordHash FROM users WHERE id = ?', fresh.id))?.passwordHash ?? null),
    null,
  );

  const otp = await h.post<{ devCode: string }>('/auth/otp/request', { phone: fresh.phone });
  assert.equal(otp.status, 200);
  const wrongCode = String((Number(otp.data.devCode) + 1) % 1_000_000).padStart(6, '0');
  const wrong = await h.post('/auth/password', { next: 'new-password-123', code: wrongCode }, fresh.token);
  assert.equal(wrong.status, 400);
  assert.equal(
    ((await h.db.one<{ passwordHash: string | null }>('SELECT passwordHash FROM users WHERE id = ?', fresh.id))?.passwordHash ?? null),
    null,
  );
  const changed = await h.post<any>(
    '/auth/password',
    { next: 'new-password-123', code: otp.data.devCode },
    fresh.token,
  );
  assert.equal(changed.status, 200, JSON.stringify(changed.data));
  assert.match(
    String((await h.db.one<{ passwordHash: string | null }>('SELECT passwordHash FROM users WHERE id = ?', fresh.id))?.passwordHash),
    /^scrypt\$/,
  );
  assert.equal((await h.get('/auth/me', fresh.token)).status, 401, 'old sessions are revoked');
  assert.equal((await h.get('/auth/me', changed.data.token)).status, 200);

  const demo = await h.login(ACCOUNTS.customer1);
  assert.equal((await h.post('/auth/password', { next: 'new-password-123' }, demo)).status, 401);
  assert.equal(
    (await h.post('/auth/password', { next: 'new-password-123', current: 'wrong-current' }, demo)).status,
    401,
  );

  /* X-Forwarded-For is ignored when no trusted proxy is configured. */
  const ipReq = await h.request<{ ok: boolean }>('POST', '/auth/otp/request', {
    body: { phone: '9800999111' },
    headers: { 'x-forwarded-for': '203.0.113.77' },
  });
  assert.equal(ipReq.status, 200);
  const attempts = await h.db.all<{ key: string }>(
    "SELECT key FROM auth_attempts WHERE kind = 'otp_request'",
  );
  const ipKey = attempts.find((a) => a.key.startsWith('otp-ip:'))?.key;
  assert.ok(ipKey, 'the IP bucket is recorded');
  assert.equal(ipKey!.includes('203.0.113.77'), false, 'the spoofed header must not become the client IP');
  for (let i = 0; i < 35; i++) {
    await h.db.run(
      'INSERT INTO auth_attempts (id, key, kind, createdAt) VALUES (?,?,?,?)',
      crypto.randomUUID(),
      ipKey,
      'otp_request',
      new Date().toISOString(),
    );
  }
  const blocked = await h.request('POST', '/auth/otp/request', {
    body: { phone: '9800999112' },
    headers: { 'x-forwarded-for': '203.0.113.88' },
  });
  assert.equal(blocked.status, 429);
});

test('API CORS is an allow-list and security headers are present', async () => {
  const evil = await h.request('OPTIONS', '/health', { headers: { origin: 'https://evil.example' } });
  assert.equal(evil.status, 204);
  assert.equal(evil.headers.get('access-control-allow-origin'), null);
  assert.match(String(evil.headers.get('vary')), /Origin/i);
  assert.equal(evil.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(evil.headers.get('x-frame-options'), 'DENY');
  assert.ok(evil.headers.get('referrer-policy'));
  assert.ok(evil.headers.get('permissions-policy'));

  const local = await h.request('GET', '/health', { headers: { origin: 'http://localhost:5173' } });
  assert.equal(local.status, 200);
  assert.equal(local.headers.get('access-control-allow-origin'), 'http://localhost:5173');

  const malformed = await h.request('POST', '/auth/otp/request', {
    raw: '{not json',
    headers: { 'content-type': 'application/json' },
  });
  assert.equal(malformed.status, 400);
  assert.equal(malformed.data.error, 'bad_request');
  assert.equal(JSON.stringify(malformed.data).includes('SyntaxError'), false);
});

/* ------------------------------------------------------------------ */
/* Production fail-closed checks                                       */
/* ------------------------------------------------------------------ */

async function runProductionChild(extraEnv: Record<string, string>) {
  const apiRoot = path.resolve(import.meta.dirname, '..');
  const pin = JSON.stringify(extraEnv.DEV_LOGIN_PIN ?? '1234');
  const script = `
      const { migrate } = await import('${apiRoot}/src/db.ts');
      const { dispatch } = await import('${apiRoot}/src/server.ts');
      const { env } = await import('${apiRoot}/src/env.ts');
      async function call(method, url, payload, headers = {}) {
        const out = await dispatch({
          method,
          url,
          headers: { 'content-type': 'application/json', ...headers },
          body: payload === undefined ? undefined : Buffer.from(JSON.stringify(payload)),
        });
        const text = Buffer.from(out.body).toString('utf8');
        return { status: out.status, body: text ? JSON.parse(text) : null };
      }
      await migrate();
      const result = {};
      result.env = {
        allowPaymentSimulation: env.allowPaymentSimulation,
        allowDevOtp: env.allowDevOtp,
        devLoginPin: env.devLoginPin,
        sessionSecret: env.sessionSecret,
        razorpayLive: !!(env.razorpayKeyId && env.razorpayKeySecret && env.razorpayWebhookSecret),
      };
      result.health = await call('GET', '/api/health');
      result.otp = await call('POST', '/api/auth/otp/request', { phone: '9700011123' });
      result.webhook = await call('POST', '/api/payments/webhook', { event: 'payment.captured' }, { 'x-razorpay-signature': 'deadbeef' });
      result.devLoginDefaultPin = await call('POST', '/api/auth/dev-login', { pin: '1234' });
      result.devLoginSuperAdmin = await call('POST', '/api/auth/dev-login', { pin: ${pin}, role: 'super_admin' });
      result.devLoginOwnerPhone = await call('POST', '/api/auth/dev-login', { pin: ${pin}, phone: '9800000001' });
      process.stdout.write(JSON.stringify(result));
    `;
  const { stdout } = await run(process.execPath, ['--eval', script], {
    cwd: apiRoot,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DATABASE_URL: 'pglite:memory:',
      SERVE_STATIC: 'false',
      SESSION_SECRET: '',
      OTP_PROVIDER_CONFIGURED: '',
      OTP_RATE_LIMIT_PER_HOUR: '100000',
      OTP_MAX_ATTEMPTS: '100000',
      WHATSAPP_ACCESS_TOKEN: '',
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      RAZORPAY_WEBHOOK_SECRET: '',
      ALLOW_DEV_OTP: '',
      ALLOW_PAYMENT_SIMULATION: '',
      DEV_LOGIN_PIN: '',
      TRUST_PROXY: '',
      ...extraEnv,
    },
    timeout: 120_000,
  });
  return JSON.parse(stdout.trim().split('\n').pop()!);
}

test('production hides diagnostics, omits enumeration flags and disables bypasses', async () => {
  const result = await runProductionChild({
    ALLOW_DEV_OTP: 'true',
    ALLOW_PAYMENT_SIMULATION: 'true',
    DEV_LOGIN_PIN: '1234',
  });
  assert.deepEqual(result.health, { status: 200, body: { ok: true } });
  assert.equal(result.otp.status, 200);
  assert.match(String(result.otp.body.devCode), /^\d{6}$/);
  assert.equal('isNewUser' in result.otp.body, false, 'production must not enumerate accounts');
  assert.equal(result.webhook.status, 400);
  assert.equal(result.webhook.body.error, 'invalid_signature');
  assert.equal(result.devLoginDefaultPin.status, 403);
  assert.equal(result.env.allowPaymentSimulation, false);
  assert.equal(result.env.devLoginPin, '', 'default/weak PIN is disabled in production');
  assert.notEqual(result.env.sessionSecret, 'dev-session-secret-change-me');
  assert.ok(result.env.sessionSecret.length >= 32);
});

test('production developer login requires a strong explicit PIN and refuses privileged roles', async () => {
  const result = await runProductionChild({
    ALLOW_DEV_OTP: 'true',
    DEV_LOGIN_PIN: 'strong6',
  });
  assert.equal(result.env.devLoginPin, 'strong6');
  assert.equal(result.devLoginDefaultPin.status, 401);
  assert.equal(result.devLoginSuperAdmin.status, 403);
  assert.ok(
    result.devLoginOwnerPhone.status === 403 || result.devLoginOwnerPhone.status === 404,
    `owner account must not open via dev login (got ${result.devLoginOwnerPhone.status})`,
  );
});

test('production refuses partial Razorpay configuration at startup', async () => {
  const apiRoot = path.resolve(import.meta.dirname, '..');
  const script = `
      try {
        await import('${apiRoot}/src/env.ts');
        process.stdout.write(JSON.stringify({ error: null }));
      } catch (err) {
        process.stdout.write(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
    `;
  const { stdout } = await run(process.execPath, ['--eval', script], {
    cwd: apiRoot,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      DATABASE_URL: 'pglite:memory:',
      SESSION_SECRET: 'prod-test-secret-value',
      RAZORPAY_KEY_ID: 'rzp_live_partial',
      RAZORPAY_KEY_SECRET: '',
      RAZORPAY_WEBHOOK_SECRET: '',
      ALLOW_DEV_OTP: '',
      ALLOW_PAYMENT_SIMULATION: '',
    },
    timeout: 120_000,
  });
  const result = JSON.parse(stdout.trim().split('\n').pop()!);
  assert.match(String(result.error), /Razorpay is misconfigured/i);
});
