/* ------------------------------------------------------------------
 * GENERATED FILE — do not edit here.
 * Source: apps/mobile-shared/src/local.ts
 * Re-run: bash scripts/sync-mobile-shared.sh
 * ------------------------------------------------------------------ */
/**
 * On-phone SalonPro data engine.
 *
 * This is the default mode of the app: every salon, client, booking, wallet and
 * payment lives inside the phone's own storage (AsyncStorage), so the app works
 * with no server and no internet. The server address stays optional — when one
 * is set, `api.ts` sends requests to that server instead.
 *
 * All state is one JSON document. Reads and writes are synchronous in memory and
 * saved after every request, so a crash keeps what was already done.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError } from './apiError';
import {
  addDays,
  ADMIN_ROLES,
  BLOCKING_STATUSES,
  hasPermission,
  isoDate,
  maskPhone,
  minutesToTime,
  newId,
  permissionsForRole,
  timeToMinutes,
  weekdayIndex,
  workspaceForRole,
  type Appointment,
  type Branch,
  type CustomerProfile,
  type OpeningHours,
  type PaymentMethod,
  type Permission,
  type RechargeOffer,
  type Refund,
  type Role,
  type Salon,
  type SalonReview,
  type SalonSettings,
  type Service,
  type ServiceRecord,
  type SessionUser,
  type Staff,
  type Wallet,
  type WalletTransaction,
  type WorkingHours,
} from '../core';
import type {
  AvailabilityResponse,
  AvailabilitySlot,
  Coupon,
  PlatformSalonSummary,
  SessionResponse,
} from './types';

const STORE_KEY = 'salonpro.local.v1';
const STORE_VERSION = 1;

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type LRole = Role;

interface LUser {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  role: LRole;
  status: 'active' | 'invited' | 'deactivated';
  createdAt: string;
  updatedAt: string;
  salonId: string | null;
  branchIds: string[];
}

interface LSalon extends Salon {
  plan: 'trial' | 'growth' | 'pro';
  status: 'active' | 'suspended';
  trialEndsAt: string | null;
  updatedAt: string | null;
}

interface LCustomer {
  customerId: string;
  salonId: string;
  marketingConsent: boolean;
  birthday: string | null;
  whatsappConsent: boolean;
  pushEnabled: boolean;
  promotionalConsent: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  createdAt: string;
}

interface LStaff extends Staff {
  attendance: { date: string; status: string }[];
}

interface LService extends Service {
  sortOrder: number;
}

type LServiceRecord = ServiceRecord & { salonId: string; branchId: string };
type LTransaction = WalletTransaction & { salonId: string };
type LRefund = Refund & { salonId: string };
type LCoupon = Coupon & { salonId: string };

type LOrder = {
  id: string;
  salonId: string;
  customerId: string;
  customerName?: string;
  razorpayOrderId: string;
  paymentId: string | null;
  amount: number;
  amountPaid: number;
  currency: string;
  purpose: 'wallet_recharge' | 'appointment';
  status: 'created' | 'attempted' | 'paid' | 'failed' | 'refunded';
  mode: 'live' | 'test' | 'simulated';
  referenceId: string | null;
  receipt: string | null;
  verifiedAt?: string | null;
  createdAt: string;
  offerId: string | null;
};

interface LNotification {
  id: string;
  salonId: string;
  customerId: string;
  channel: string;
  template: string;
  stage: string | null;
  status: 'pending' | 'sent' | 'failed' | 'skipped' | 'suppressed';
  sentAt: string | null;
  scheduledAt: string;
  body: string;
  errorDetails: string | null;
}

interface LHoliday {
  id: string;
  branchId: string;
  date: string;
  reason: string | null;
}

interface LReferralCode {
  id: string;
  salonId: string;
  customerId: string;
  code: string;
  status: 'active';
  createdAt: string;
}

interface LReminderSettings {
  enabled: boolean;
  stages: string[];
  channels: string[];
  intervals: Record<string, number>;
}

interface LState {
  version: number;
  salons: LSalon[];
  users: LUser[];
  branches: Branch[];
  services: LService[];
  staff: LStaff[];
  customers: LCustomer[];
  wallets: Wallet[];
  transactions: LTransaction[];
  appointments: Appointment[];
  serviceRecords: LServiceRecord[];
  coupons: LCoupon[];
  rechargeOffers: RechargeOffer[];
  orders: LOrder[];
  refunds: LRefund[];
  reviews: SalonReview[];
  notifications: LNotification[];
  referralCodes: LReferralCode[];
  holidays: LHoliday[];
  reminderSettings: Record<string, LReminderSettings>;
  loyalty: Record<string, { points: number; lifetimePoints: number }>;
  sessionUserId: string | null;
}

/* ------------------------------------------------------------------ */
/* Defaults and seed                                                   */
/* ------------------------------------------------------------------ */

const DEFAULT_TEMPLATES: SalonSettings['templates'] = {
  day7: 'Hello {{customer_name}}! It’s time for your next session at {{salon_name}}. Book your preferred time: {{booking_link}}',
  day14: 'Hello {{customer_name}}! We would love to welcome you back to {{salon_name}}. Book here: {{booking_link}}',
  day30: 'Hello {{customer_name}}, we miss you at {{salon_name}}! Book here: {{booking_link}}',
  appointment_confirmation:
    'Hello {{customer_name}}, your appointment at {{salon_name}} is set for {{appointment_date}} at {{appointment_time}}.',
  referral_reward: 'Great news {{customer_name}}! Your referral reward has been credited to your {{salon_name}} wallet.',
  wallet_credit: 'Hello {{customer_name}}, {{amount}} has been added to your {{salon_name}} wallet. Balance: {{balance}}.',
};

function defaultSettings(): SalonSettings {
  return {
    spendingOrder: ['bonus', 'cash'],
    reminderStages: ['day7', 'day14', 'day30'],
    reminderChannels: ['whatsapp', 'push'],
    referral: {
      referrerReward: 5000,
      refereeReward: 5000,
      currency: 'INR',
      maxRewardsPerMonth: 10,
      requireFirstPaidVisit: true,
    },
    bonusExpiryDays: null,
    cashExpiryDays: null,
    slotGranularityMinutes: 15,
    loyaltyEnabled: true,
    loyaltyPointsPerHundred: 1,
    templates: { ...DEFAULT_TEMPLATES },
    googlePlaceId: null,
  };
}

function readSettings(raw: SalonSettings | undefined | null): SalonSettings {
  const base = defaultSettings();
  if (!raw) return base;
  return {
    ...base,
    ...raw,
    referral: { ...base.referral, ...(raw.referral ?? {}) },
    templates: { ...base.templates, ...(raw.templates ?? {}) },
    googlePlaceId: raw.googlePlaceId ?? null,
  };
}

function fullWeekHours(open = '09:00', close = '21:00', closedDays: number[] = []): OpeningHours {
  const hours: OpeningHours = {};
  for (let d = 0; d < 7; d++) {
    hours[d] = { closed: closedDays.includes(d), open, close };
  }
  return hours;
}

function fullWeekWorkingHours(start = '10:00', end = '20:00', offDays: number[] = []): WorkingHours {
  const wh: WorkingHours = {};
  for (let d = 0; d < 7; d++) {
    wh[d] = { off: offDays.includes(d), start, end };
  }
  return wh;
}

const SEED_SERVICES: { name: string; category: string; price: number; durationMinutes: number; imageEmoji: string; description: string }[] = [
  { name: 'Signature Haircut', category: 'Hair', price: 79900, durationMinutes: 45, imageEmoji: '✂️', description: 'Consultation, precision cut, wash and blow-dry finish.' },
  { name: 'Beard Styling & Shave', category: 'Hair', price: 39900, durationMinutes: 30, imageEmoji: '🪒', description: 'Hot towel, line-up, shape and conditioning balm.' },
  { name: 'Hair Spa Ritual', category: 'Hair', price: 159900, durationMinutes: 60, imageEmoji: '💆', description: 'Deep conditioning ritual with scalp massage and steam.' },
  { name: 'Global Hair Colour', category: 'Colour', price: 349900, durationMinutes: 120, imageEmoji: '🎨', description: 'Ammonia-free global colour with post-colour mask.' },
  { name: 'Root Touch-Up', category: 'Colour', price: 179900, durationMinutes: 60, imageEmoji: '🖌️', description: 'Precision root application for grey coverage.' },
  { name: 'Signature Facial', category: 'Skin', price: 189900, durationMinutes: 60, imageEmoji: '✨', description: 'Deep-cleanse, exfoliation, massage and glow mask.' },
  { name: 'Detan & Hydra Glow', category: 'Skin', price: 129900, durationMinutes: 45, imageEmoji: '💧', description: 'De-tan pack with hyaluronic hydration boost.' },
  { name: 'Full Face Waxing', category: 'Waxing', price: 89900, durationMinutes: 30, imageEmoji: '🌸', description: 'Gentle rica wax for face and neck.' },
  { name: 'Full Arms & Legs Wax', category: 'Waxing', price: 149900, durationMinutes: 45, imageEmoji: '🌿', description: 'Rica wax full arms and legs.' },
  { name: 'Luxury Manicure', category: 'Nails', price: 99900, durationMinutes: 45, imageEmoji: '💅', description: 'Soak, scrub, cuticle care, massage and polish.' },
  { name: 'Luxury Pedicure', category: 'Nails', price: 129900, durationMinutes: 60, imageEmoji: '🦶', description: 'Foot soak, callus removal, massage and polish.' },
  { name: 'Bridal Makeup', category: 'Bridal', price: 1499900, durationMinutes: 180, imageEmoji: '👰', description: 'HD bridal makeup with draping and hair styling.' },
  { name: 'Party Makeup', category: 'Bridal', price: 449900, durationMinutes: 90, imageEmoji: '💄', description: 'Evening party look with lashes and hair finish.' },
  { name: 'Head Massage (30 min)', category: 'Spa', price: 59900, durationMinutes: 30, imageEmoji: '🧘', description: 'Relaxing ayurvedic head, neck and shoulder massage.' },
];

const STANDARD_OFFERS = [
  { pay: 50000, bonus: 5000, label: 'Starter' },
  { pay: 100000, bonus: 15000, label: 'Popular' },
  { pay: 200000, bonus: 40000, label: 'Best value' },
];

function seedState(): LState {
  const t = new Date().toISOString();
  const salonId = newId('salon');
  const branchId = newId('branch');
  const ownerId = newId('user');
  const settings = defaultSettings();

  const salon: LSalon = {
    id: salonId,
    name: 'Glow Studio',
    address: '12 MG Road, Bengaluru',
    contact: '080 4567 8900',
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    ownerId,
    settings,
    createdAt: t,
    plan: 'pro',
    status: 'active',
    trialEndsAt: null,
    updatedAt: t,
  };

  const branch: Branch = {
    id: branchId,
    salonId,
    name: 'Main branch',
    address: '12 MG Road, Bengaluru',
    contact: '080 4567 8900',
    status: 'active',
    openingHours: fullWeekHours('10:00', '20:00', [0]),
    timezone: 'Asia/Kolkata',
    createdAt: t,
  };

  const users: LUser[] = [
    {
      id: ownerId,
      name: 'Nisha Rao',
      phone: '9876543210',
      email: null,
      role: 'salon_owner',
      status: 'active',
      createdAt: t,
      updatedAt: t,
      salonId,
      branchIds: [branchId],
    },
  ];

  const staffSeed = [
    { name: 'Rakesh Kumar', designation: 'Senior Stylist', phone: '9000000001', off: 1 },
    { name: 'Farhan Ali', designation: 'Master Barber', phone: '9000000002', off: 2 },
    { name: 'Anita Dsouza', designation: 'Beauty Therapist', phone: '9000000003', off: 3 },
    { name: 'Shreya Kapoor', designation: 'Colour Specialist', phone: '9000000004', off: 4 },
  ];

  const staff: LStaff[] = staffSeed.map((person) => {
    const userId = newId('user');
    users.push({
      id: userId,
      name: person.name,
      phone: person.phone,
      email: null,
      role: 'salon_staff',
      status: 'active',
      createdAt: t,
      updatedAt: t,
      salonId,
      branchIds: [branchId],
    });
    return {
      id: newId('staff'),
      salonId,
      branchId,
      userId,
      name: person.name,
      designation: person.designation,
      workingHours: fullWeekWorkingHours('10:00', '20:00', [person.off]),
      commissionRules: { serviceBps: 0, productBps: 0 },
      status: 'active',
      createdAt: t,
      attendance: [],
    };
  });

  const services: LService[] = SEED_SERVICES.map((item, index) => ({
    id: newId('svc'),
    salonId,
    name: item.name,
    category: item.category,
    description: item.description,
    price: item.price,
    durationMinutes: item.durationMinutes,
    active: true,
    imageEmoji: item.imageEmoji,
    createdAt: t,
    sortOrder: index,
  }));

  const rechargeOffers: RechargeOffer[] = STANDARD_OFFERS.map((offer, index) => ({
    id: newId('offer'),
    salonId,
    payAmount: offer.pay,
    bonusAmount: offer.bonus,
    totalValue: offer.pay + offer.bonus,
    label: offer.label,
    active: true,
    sortOrder: index,
  }));

  const today = isoDate();
  const coupons: LCoupon[] = [
    {
      id: newId('cpn'),
      salonId,
      code: 'WELCOME10',
      type: 'percent',
      value: 10,
      minAmount: 50000,
      maxDiscount: 20000,
      description: '10% off your booking above ₹500',
      active: true,
      startAt: today,
      endAt: addDays(today, 90),
      usedCount: 0,
      usageLimit: null,
    },
    {
      id: newId('cpn'),
      salonId,
      code: 'FLAT100',
      type: 'flat',
      value: 10000,
      minAmount: 59900,
      maxDiscount: null,
      description: '₹100 off your booking above ₹599',
      active: true,
      startAt: today,
      endAt: addDays(today, 90),
      usedCount: 0,
      usageLimit: null,
    },
  ];

  return {
    version: STORE_VERSION,
    salons: [salon],
    users,
    branches: [branch],
    services,
    staff,
    customers: [],
    wallets: [],
    transactions: [],
    appointments: [],
    serviceRecords: [],
    coupons,
    rechargeOffers,
    orders: [],
    refunds: [],
    reviews: [],
    notifications: [],
    referralCodes: [],
    holidays: [],
    reminderSettings: {
      [salonId]: {
        enabled: true,
        stages: ['day7', 'day14', 'day30'],
        channels: ['whatsapp', 'push'],
        intervals: { day7: 7, day14: 14, day30: 30, appointment: 0 },
      },
    },
    loyalty: {},
    sessionUserId: null,
  };
}

/* ------------------------------------------------------------------ */
/* Storage                                                             */
/* ------------------------------------------------------------------ */

let state: LState;
let loading: Promise<void> | null = null;

const nowIso = () => new Date().toISOString();

async function ensureLoaded(): Promise<void> {
  if (state) return;
  if (!loading) {
    loading = (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as LState;
          if (parsed && parsed.version === STORE_VERSION && Array.isArray(parsed.salons)) {
            state = parsed;
            return;
          }
        }
      } catch {
        /* unreadable or old data — start fresh below */
      }
      state = seedState();
      await persist();
    })();
  }
  await loading;
}

async function persist(): Promise<void> {
  try {
    await AsyncStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or unavailable — keep working in memory */
  }
}

function parsePath(fullPath: string): { pathname: string; query: Record<string, string> } {
  const [pathname, search = ''] = fullPath.split('?');
  const query: Record<string, string> = {};
  for (const part of search.split('&')) {
    if (!part) continue;
    const eq = part.indexOf('=');
    const key = eq >= 0 ? part.slice(0, eq) : part;
    const value = eq >= 0 ? part.slice(eq + 1) : '';
    try {
      query[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\+/g, ' '));
    } catch {
      query[key] = value;
    }
  }
  return { pathname: pathname ?? '', query };
}

/* ------------------------------------------------------------------ */
/* Common helpers                                                      */
/* ------------------------------------------------------------------ */

const localFlags = {
  razorpayLive: false,
  razorpayWebhook: false,
  whatsapp: false,
  push: false,
  otpDelivery: false,
};

const CAPABILITY_PERMISSIONS: Record<string, Permission> = {
  manageSalon: 'salon.settings.manage',
  manageBranches: 'salon.branch.manage',
  manageServices: 'salon.service.manage',
  manageStaff: 'salon.staff.manage',
  viewStaff: 'salon.staff.read',
  manageAppointments: 'salon.appointment.manage',
  completeService: 'salon.appointment.complete',
  adjustWallet: 'salon.wallet.adjust',
  processRefund: 'salon.payment.refund',
  viewReports: 'salon.report.read',
  viewReviews: 'salon.review.read',
  viewCustomers: 'salon.customer.read',
  manageReferrals: 'salon.referral.manage',
  manageSettings: 'salon.user.manage',
  viewAudit: 'salon.audit.read',
  viewServices: 'salon.service.read',
  viewOffers: 'salon.offer.read',
  viewReminders: 'salon.reminder.read',
  viewReferrals: 'salon.referral.read',
};

function normalizePhone(raw: string): string {
  return raw.replace(/\D/g, '').slice(-10);
}

function firstNamePart(name: string): string {
  return (name.trim().split(/\s+/)[0] ?? 'SALON').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 6) || 'SALON';
}

function findUser(id: string): LUser | undefined {
  return state.users.find((u) => u.id === id);
}

function currentSessionUser(): LUser | null {
  return state.sessionUserId ? findUser(state.sessionUserId) ?? null : null;
}

function requireSession(): LUser {
  const user = currentSessionUser();
  if (!user) throw new ApiError(401, 'unauthorized', 'Please sign in again.');
  if (user.status === 'deactivated') throw new ApiError(403, 'deactivated', 'This account is switched off.');
  return user;
}

function requireCustomer(): LUser {
  const user = requireSession();
  if (user.role !== 'customer') throw new ApiError(403, 'forbidden', 'This action is for client accounts.');
  return user;
}

function requireVendor(): LUser {
  const user = requireSession();
  if (!ADMIN_ROLES.includes(user.role)) throw new ApiError(403, 'forbidden', 'This action is for salon accounts.');
  if (!salonForUser(user)) throw new ApiError(400, 'no_salon', 'No salon yet. Add a salon from the sign-in screen.');
  return user;
}

function requirePlatform(): LUser {
  const user = requireSession();
  if (user.role !== 'super_admin') throw new ApiError(403, 'forbidden', 'Only Admin can do that.');
  return user;
}

function salonForUser(user: LUser): LSalon | null {
  if (user.role === 'super_admin') {
    return state.salons[0] ?? null;
  }
  return state.salons.find((s) => s.id === user.salonId) ?? null;
}

function sessionSalon(): LSalon {
  const user = requireSession();
  const salon = salonForUser(user);
  if (!salon) throw new ApiError(400, 'no_salon', 'No salon found. Add a salon first.');
  return salon;
}

function buildSessionUser(user: LUser): SessionUser {
  const staffRow = state.staff.find((s) => s.userId === user.id && s.salonId === user.salonId);
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    role: user.role,
    salonId: user.role === 'super_admin' ? null : user.salonId,
    branchIds: user.branchIds ?? [],
    staffId: staffRow?.id ?? null,
    permissions: permissionsForRole(user.role),
    workspace: workspaceForRole(user.role),
  };
}

function customerRecord(salonId: string, customerId: string): LCustomer | undefined {
  return state.customers.find((c) => c.salonId === salonId && c.customerId === customerId);
}

function ensureCustomerRecord(salonId: string, customerId: string): LCustomer {
  let record = customerRecord(salonId, customerId);
  if (!record) {
    record = {
      customerId,
      salonId,
      marketingConsent: false,
      birthday: null,
      whatsappConsent: false,
      pushEnabled: false,
      promotionalConsent: false,
      quietHoursStart: '21:00',
      quietHoursEnd: '09:00',
      createdAt: nowIso(),
    };
    state.customers.push(record);
  }
  return record;
}

function ensureWallet(salonId: string, customerId: string): Wallet {
  let wallet = state.wallets.find((w) => w.salonId === salonId && w.customerId === customerId);
  if (!wallet) {
    wallet = {
      id: newId('wal'),
      salonId,
      customerId,
      status: 'active',
      cashBalance: 0,
      bonusBalance: 0,
      totalBalance: 0,
      createdAt: nowIso(),
    };
    state.wallets.push(wallet);
  }
  wallet.totalBalance = wallet.cashBalance + wallet.bonusBalance;
  return wallet;
}

function walletView(salonId: string, customerId: string): Wallet {
  const wallet = ensureWallet(salonId, customerId);
  return { ...wallet, totalBalance: wallet.cashBalance + wallet.bonusBalance };
}

function addTransaction(
  salonId: string,
  customerId: string,
  type: WalletTransaction['type'],
  amount: number,
  balanceType: WalletTransaction['balanceType'],
  reason: string,
  opts: { paymentId?: string | null; referenceId?: string | null; actorId?: string | null } = {},
): LTransaction {
  const wallet = ensureWallet(salonId, customerId);
  const tx: LTransaction = {
    id: newId('tx'),
    salonId,
    walletId: wallet.id,
    customerId,
    type,
    amount,
    balanceType,
    paymentId: opts.paymentId ?? null,
    referenceId: opts.referenceId ?? null,
    idempotencyKey: newId('idem'),
    status: 'posted',
    reason,
    actorId: opts.actorId ?? null,
    createdAt: nowIso(),
  };
  state.transactions.push(tx);
  return tx;
}

function creditWallet(
  salonId: string,
  customerId: string,
  amount: number,
  balanceType: WalletTransaction['balanceType'],
  type: WalletTransaction['type'],
  reason: string,
  opts: { paymentId?: string | null; referenceId?: string | null; actorId?: string | null } = {},
): Wallet {
  if (amount <= 0) return walletView(salonId, customerId);
  const wallet = ensureWallet(salonId, customerId);
  if (balanceType === 'cash') wallet.cashBalance += amount;
  else wallet.bonusBalance += amount;
  wallet.totalBalance = wallet.cashBalance + wallet.bonusBalance;
  addTransaction(salonId, customerId, type, amount, balanceType, reason, opts);
  return walletView(salonId, customerId);
}

function debitWalletFor(
  salonId: string,
  customerId: string,
  amount: number,
  reason: string,
  referenceId?: string | null,
): number {
  if (amount <= 0) return 0;
  const salon = state.salons.find((s) => s.id === salonId);
  const order = readSettings(salon?.settings).spendingOrder;
  const wallet = ensureWallet(salonId, customerId);
  let remaining = amount;
  let debited = 0;
  for (const balanceType of order) {
    if (remaining <= 0) break;
    const available = balanceType === 'cash' ? wallet.cashBalance : wallet.bonusBalance;
    const take = Math.min(available, remaining);
    if (take <= 0) continue;
    if (balanceType === 'cash') wallet.cashBalance -= take;
    else wallet.bonusBalance -= take;
    addTransaction(salonId, customerId, 'spend', -take, balanceType, reason, { referenceId: referenceId ?? null });
    remaining -= take;
    debited += take;
  }
  wallet.totalBalance = wallet.cashBalance + wallet.bonusBalance;
  return debited;
}

function loyaltyFor(customerId: string): { points: number; lifetimePoints: number } {
  return state.loyalty[customerId] ?? { points: 0, lifetimePoints: 0 };
}

function profileFor(salonId: string, customerId: string): CustomerProfile {
  const user = findUser(customerId);
  const record = customerRecord(salonId, customerId);
  const records = state.serviceRecords.filter((r) => r.salonId === salonId && r.customerId === customerId);
  const totalVisits = records.length;
  const totalCompletedSpend = records.reduce((sum, r) => sum + r.finalAmount, 0);
  const lastVisitAt = records.reduce<string | null>((last, r) => (!last || r.completedAt > last ? r.completedAt : last), null);
  const counts: Record<string, number> = {};
  for (const r of records) for (const s of r.services) counts[s.name] = (counts[s.name] ?? 0) + 1;
  const preferredServices = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name);
  const wallet = walletView(salonId, customerId);
  return {
    customerId,
    name: user?.name ?? 'Client',
    phone: user?.phone ?? '',
    lastVisitAt,
    totalVisits,
    totalCompletedSpend,
    averageSpend: totalVisits ? Math.round(totalCompletedSpend / totalVisits) : 0,
    preferredServices,
    marketingConsent: record?.marketingConsent ?? false,
    birthday: record?.birthday ?? null,
    wallet,
    successfulReferrals: 0,
    createdAt: record?.createdAt ?? user?.createdAt ?? nowIso(),
  };
}

function staffUser(staff: LStaff): LUser | undefined {
  return findUser(staff.userId);
}

function staffListForBranch(branchId: string, includeInactive = false): LStaff[] {
  return state.staff.filter((s) => s.branchId === branchId && (includeInactive || s.status === 'active'));
}

function hasHoliday(branchId: string, date: string): LHoliday | undefined {
  return state.holidays.find((h) => h.branchId === branchId && h.date === date);
}

function staffFree(staff: LStaff, date: string, start: number, end: number, excludeAppointmentId?: string): boolean {
  const day = staff.workingHours?.[weekdayIndex(date)];
  if (!day || day.off) return false;
  const windowStart = timeToMinutes(day.start);
  const windowEnd = timeToMinutes(day.end);
  if (start < windowStart || end > windowEnd) return false;
  const busy = state.appointments.some(
    (a) =>
      a.staffId === staff.id &&
      a.date === date &&
      a.id !== excludeAppointmentId &&
      BLOCKING_STATUSES.includes(a.status) &&
      timeToMinutes(a.startTime) < end &&
      start < timeToMinutes(a.endTime),
  );
  return !busy;
}

function pickAvailableStaff(branchId: string, date: string, start: number, end: number, preferred?: string | null): string | null {
  const active = staffListForBranch(branchId);
  if (preferred) {
    const staff = active.find((s) => s.id === preferred);
    return staff && staffFree(staff, date, start, end) ? staff.id : null;
  }
  for (const staff of active) {
    if (staffFree(staff, date, start, end)) return staff.id;
  }
  return null;
}

function findSlots(
  salonId: string,
  branchId: string,
  date: string,
  durationMinutes: number,
  staffId?: string | null,
  excludeAppointmentId?: string,
): AvailabilityResponse {
  const branch = state.branches.find((b) => b.id === branchId && b.salonId === salonId);
  if (!branch) throw new ApiError(404, 'not_found', 'Branch not found.');
  const base: AvailabilityResponse = { date, durationMinutes, slots: [], closed: false, subtotal: 0, services: [] };
  const holiday = hasHoliday(branchId, date);
  if (holiday) return { ...base, closed: true, reason: `Holiday: ${holiday.reason ?? 'Closed'}` };
  const hours = branch.openingHours?.[weekdayIndex(date)];
  if (!hours || hours.closed) return { ...base, closed: true, reason: 'Branch closed on this day' };

  const open = timeToMinutes(hours.open);
  const close = timeToMinutes(hours.close);
  const salon = state.salons.find((s) => s.id === salonId);
  const step = Math.max(5, readSettings(salon?.settings).slotGranularityMinutes || 15);
  const candidates = staffListForBranch(branchId).filter((s) => (staffId ? s.id === staffId : true));
  const slots: AvailabilitySlot[] = [];
  const seen = new Set<string>();
  const now = new Date();
  const today = isoDate(now);
  const nowMinutes = date === today ? now.getHours() * 60 + now.getMinutes() : undefined;

  for (const staff of candidates) {
    const day = staff.workingHours?.[weekdayIndex(date)];
    if (!day || day.off) continue;
    const from = Math.max(open, timeToMinutes(day.start));
    const to = Math.min(close, timeToMinutes(day.end));
    for (let start = from; start + durationMinutes <= to; start += step) {
      if (nowMinutes !== undefined && start < nowMinutes) continue;
      if (!staffFree(staff, date, start, start + durationMinutes, excludeAppointmentId)) continue;
      const end = start + durationMinutes;
      const row: AvailabilitySlot = {
        startTime: minutesToTime(start),
        endTime: minutesToTime(end),
        staffId: staff.id,
        staffName: staffUser(staff)?.name ?? staff.name ?? 'Stylist',
      };
      if (staffId) {
        slots.push(row);
      } else {
        const key = `${start}-${end}`;
        if (seen.has(key)) continue;
        seen.add(key);
        slots.push(row);
      }
    }
  }
  slots.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  return { ...base, slots };
}

function validateCoupon(salonId: string, code: string, amount: number): { coupon: LCoupon; discount: number } {
  const coupon = state.coupons.find((c) => c.salonId === salonId && c.code.toUpperCase() === code.trim().toUpperCase());
  if (!coupon || !coupon.active) throw new ApiError(400, 'coupon_invalid', 'That coupon code is not valid.');
  const today = isoDate();
  if (coupon.startAt && coupon.startAt.slice(0, 10) > today) throw new ApiError(400, 'coupon_invalid', 'That coupon has not started yet.');
  if (coupon.endAt && coupon.endAt.slice(0, 10) < today) throw new ApiError(400, 'coupon_invalid', 'That coupon has expired.');
  if (coupon.minAmount > 0 && amount < coupon.minAmount) {
    throw new ApiError(400, 'coupon_invalid', `That coupon needs a minimum spend of ₹${Math.round(coupon.minAmount / 100)}.`);
  }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    throw new ApiError(400, 'coupon_invalid', 'That coupon has reached its usage limit.');
  }
  // Percent discounts are rounded to whole rupees, the same way the server does.
  const raw = coupon.type === 'percent' ? Math.round((amount * coupon.value) / 10000) * 100 : coupon.value;
  const discount = Math.max(0, Math.min(raw, coupon.maxDiscount ?? raw, amount));
  if (discount <= 0) throw new ApiError(400, 'coupon_invalid', 'That coupon gives no discount on this booking.');
  return { coupon, discount };
}

function activeCoupons(salonId: string): LCoupon[] {
  const today = isoDate();
  return state.coupons.filter(
    (c) =>
      c.salonId === salonId &&
      c.active &&
      (!c.startAt || c.startAt.slice(0, 10) <= today) &&
      (!c.endAt || c.endAt.slice(0, 10) >= today) &&
      (c.usageLimit === null || c.usedCount < c.usageLimit),
  );
}

function publicAppointment(appointment: Appointment): Appointment {
  return appointment;
}

function createAppointment(opts: {
  salonId: string;
  branchId: string;
  customer: LUser;
  serviceIds: string[];
  date: string;
  startTime: string;
  staffId?: string | null;
  couponCode?: string | null;
  notes?: string | null;
  paymentPreference: 'wallet' | 'online' | 'pay_at_salon' | 'cash' | 'upi_card';
  bookingSource: Appointment['bookingSource'];
  createdBy: string | null;
}): { appointment: Appointment; paymentPreference: 'wallet' | 'online' | 'pay_at_salon'; walletDebit: number; wallet: Wallet | null } {
  const branch = state.branches.find((b) => b.id === opts.branchId && b.salonId === opts.salonId);
  if (!branch) throw new ApiError(404, 'not_found', 'Branch not found.');
  const services = opts.serviceIds
    .map((id) => state.services.find((s) => s.id === id && s.salonId === opts.salonId))
    .filter((s): s is LService => Boolean(s));
  if (!services.length) throw new ApiError(400, 'no_services', 'Choose at least one service.');

  const duration = services.reduce((sum, s) => sum + s.durationMinutes, 0);
  const start = timeToMinutes(opts.startTime);
  const end = start + duration;
  if (!Number.isFinite(start) || start < 0 || start >= 24 * 60) throw new ApiError(400, 'bad_time', 'Pick a valid start time.');

  let staffId: string | null = opts.staffId ?? null;
  if (staffId) {
    const staff = state.staff.find((s) => s.id === staffId && s.branchId === opts.branchId && s.status === 'active');
    if (!staff || !staffFree(staff, opts.date, start, end)) {
      throw new ApiError(409, 'slot_taken', 'That time is no longer free. Pick another slot.');
    }
  } else {
    staffId = pickAvailableStaff(opts.branchId, opts.date, start, end, null);
  }
  const staffRow = staffId ? state.staff.find((s) => s.id === staffId) : null;

  const subtotal = services.reduce((sum, s) => sum + s.price, 0);
  let discount = 0;
  let couponCode: string | null = null;
  if (opts.couponCode && opts.couponCode.trim()) {
    const applied = validateCoupon(opts.salonId, opts.couponCode, subtotal);
    discount = applied.discount;
    couponCode = applied.coupon.code;
    applied.coupon.usedCount += 1;
  }
  const totalAmount = Math.max(0, subtotal - discount);

  let paidAmount = 0;
  let paymentStatus: Appointment['paymentStatus'] = 'unpaid';
  let paymentMethod: PaymentMethod | null = null;
  let walletDebit = 0;
  if (opts.paymentPreference === 'wallet') {
    walletDebit = debitWalletFor(opts.salonId, opts.customer.id, totalAmount, 'Booking payment');
    paidAmount = walletDebit;
    if (paidAmount >= totalAmount) {
      paymentStatus = 'paid';
      paymentMethod = 'wallet';
    } else if (paidAmount > 0) {
      paymentStatus = 'partially_paid';
      paymentMethod = 'wallet';
    }
  }
  ensureCustomerRecord(opts.salonId, opts.customer.id);
  ensureWallet(opts.salonId, opts.customer.id);

  const t = nowIso();
  const appointment: Appointment = {
    id: newId('apt'),
    salonId: opts.salonId,
    branchId: opts.branchId,
    customerId: opts.customer.id,
    customerName: opts.customer.name,
    customerPhone: opts.customer.phone,
    staffId,
    staffName: staffRow ? staffUser(staffRow)?.name ?? staffRow.name ?? 'Stylist' : null,
    services: services.map((s) => ({ serviceId: s.id, name: s.name, price: s.price, durationMinutes: s.durationMinutes })),
    date: opts.date,
    startTime: opts.startTime,
    endTime: minutesToTime(end),
    durationMinutes: duration,
    status: 'booked',
    bookingSource: opts.bookingSource,
    referralId: null,
    couponCode,
    subtotal,
    discount,
    totalAmount,
    paidAmount,
    paymentStatus,
    paymentMethod,
    notes: opts.notes ?? null,
    createdBy: opts.createdBy,
    createdAt: t,
    updatedAt: t,
  };
  state.appointments.push(appointment);
  const wallet = ensureWallet(opts.salonId, opts.customer.id);
  return {
    appointment,
    paymentPreference: opts.paymentPreference === 'online' ? 'online' : opts.paymentPreference === 'wallet' ? 'wallet' : 'pay_at_salon',
    walletDebit,
    wallet: { ...wallet, totalBalance: wallet.cashBalance + wallet.bonusBalance },
  };
}

function refundWalletPayment(appointment: Appointment, reason: string): void {
  if (appointment.paymentMethod === 'wallet' && appointment.paidAmount > 0) {
    creditWallet(appointment.salonId, appointment.customerId, appointment.paidAmount, 'cash', 'refund', reason, {
      referenceId: appointment.id,
    });
    appointment.paymentStatus = 'refunded';
    appointment.paidAmount = 0;
  }
}

function insertSalon(opts: {
  name: string;
  address: string;
  contact: string | null;
  ownerName: string;
  ownerPhone: string;
  branchName?: string;
  plan: 'trial' | 'growth' | 'pro';
  existingOwner?: LUser | null;
}): { salon: LSalon; branch: Branch; owner: LUser } {
  const t = nowIso();
  const salonId = newId('salon');
  const branchId = newId('branch');
  let owner = opts.existingOwner ?? null;
  if (!owner) {
    owner = {
      id: newId('user'),
      name: opts.ownerName,
      phone: opts.ownerPhone,
      email: null,
      role: 'salon_owner',
      status: 'active',
      createdAt: t,
      updatedAt: t,
      salonId,
      branchIds: [branchId],
    };
    state.users.push(owner);
  } else {
    owner.name = opts.ownerName || owner.name;
    owner.role = 'salon_owner';
    owner.status = 'active';
    owner.salonId = salonId;
    owner.branchIds = [branchId];
    owner.updatedAt = t;
  }

  const salon: LSalon = {
    id: salonId,
    name: opts.name,
    address: opts.address,
    contact: opts.contact,
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    ownerId: owner.id,
    settings: defaultSettings(),
    createdAt: t,
    plan: opts.plan,
    status: 'active',
    trialEndsAt: null,
    updatedAt: t,
  };
  const branch: Branch = {
    id: branchId,
    salonId,
    name: opts.branchName?.trim() || `${opts.name} — Main branch`,
    address: opts.address,
    contact: opts.contact,
    status: 'active',
    openingHours: fullWeekHours('10:00', '20:00', [0]),
    timezone: 'Asia/Kolkata',
    createdAt: t,
  };
  state.salons.push(salon);
  state.branches.push(branch);
  state.rechargeOffers.push(
    ...STANDARD_OFFERS.map((offer, index) => ({
      id: newId('offer'),
      salonId,
      payAmount: offer.pay,
      bonusAmount: offer.bonus,
      totalValue: offer.pay + offer.bonus,
      label: offer.label,
      active: true,
      sortOrder: index,
    })),
  );
  state.reminderSettings[salonId] = {
    enabled: true,
    stages: ['day7', 'day14', 'day30'],
    channels: ['whatsapp', 'push'],
    intervals: { day7: 7, day14: 14, day30: 30, appointment: 0 },
  };
  return { salon, branch, owner };
}

function platformSummary(salon: LSalon): PlatformSalonSummary {
  const owner = findUser(salon.ownerId);
  const branchCount = state.branches.filter((b) => b.salonId === salon.id).length;
  const staffCount = state.staff.filter((s) => s.salonId === salon.id && s.status === 'active').length;
  const customerCount = state.customers.filter((c) => c.salonId === salon.id).length;
  const appointmentCount = state.appointments.filter((a) => a.salonId === salon.id).length;
  const completedValue = state.serviceRecords.filter((r) => r.salonId === salon.id).reduce((sum, r) => sum + r.finalAmount, 0);
  return {
    id: salon.id,
    name: salon.name,
    address: salon.address,
    contact: salon.contact,
    timezone: salon.timezone,
    currency: salon.currency,
    status: salon.status,
    plan: salon.plan,
    trialEndsAt: salon.trialEndsAt,
    createdAt: salon.createdAt,
    updatedAt: salon.updatedAt,
    owner: owner
      ? { id: owner.id, name: owner.name, phone: owner.phone, email: owner.email, status: owner.status }
      : null,
    branchCount,
    staffCount,
    customerCount,
    appointmentCount,
    completedValue,
  };
}

function platformDetail(salon: LSalon) {
  const branches = state.branches
    .filter((b) => b.salonId === salon.id)
    .map((b) => ({ id: b.id, name: b.name, address: b.address, contact: b.contact, status: b.status, createdAt: b.createdAt }));
  return {
    salon: { ...platformSummary(salon), settings: readSettings(salon.settings) },
    branches,
    recentAudit: [] as unknown[],
  };
}

function topCustomersFor(salonId: string, opts: { from?: string; to?: string; limit?: number } = {}) {
  const rows = state.customers
    .filter((c) => c.salonId === salonId)
    .map((c) => {
      const user = findUser(c.customerId);
      const records = state.serviceRecords.filter(
        (r) =>
          r.salonId === salonId &&
          r.customerId === c.customerId &&
          (!opts.from || r.completedAt.slice(0, 10) >= opts.from) &&
          (!opts.to || r.completedAt.slice(0, 10) <= opts.to),
      );
      const totalSpend = records.reduce((sum, r) => sum + r.finalAmount, 0);
      const visits = records.length;
      const lastVisitAt = records.reduce<string | null>((last, r) => (!last || r.completedAt > last ? r.completedAt : last), null);
      const wallet = walletView(salonId, c.customerId);
      return {
        customerId: c.customerId,
        name: user?.name ?? 'Client',
        phoneMasked: maskPhone(user?.phone ?? ''),
        totalSpend,
        visits,
        averageSpend: visits ? Math.round(totalSpend / visits) : 0,
        lastVisitAt,
        walletBalance: wallet.totalBalance,
        referrals: 0,
      };
    })
    .filter((row) => row.visits > 0)
    .sort((a, b) => b.totalSpend - a.totalSpend);
  return rows.slice(0, opts.limit ?? 20);
}

function reminderStats() {
  return { byStatus: [] as { status: string; count: number }[], byStage: [] as { stage: string; count: number }[], conversions: [] as { stage: string; sent: number; booked: number }[] };
}

function referralStats() {
  return {
    total: 0,
    registered: 0,
    qualified: 0,
    rewarded: 0,
    reversed: 0,
    rewardExpense: 0,
    topReferrers: [] as { customerId: string; name: string; qualified: number; invited: number }[],
    recent: [] as unknown[],
    config: defaultSettings().referral,
  };
}

function customerProfileList(salonId: string): CustomerProfile[] {
  return state.customers.filter((c) => c.salonId === salonId).map((c) => profileFor(salonId, c.customerId));
}

function ensureReferralCode(salonId: string, customerId: string): LReferralCode {
  let record = state.referralCodes.find((r) => r.salonId === salonId && r.customerId === customerId);
  if (!record) {
    const user = findUser(customerId);
    const base = firstNamePart(user?.name ?? 'FRIEND');
    let code = `${base}${user?.phone?.slice(-4) ?? '0000'}`;
    while (state.referralCodes.some((r) => r.salonId === salonId && r.code === code)) {
      code = `${base}${Math.floor(1000 + Math.random() * 9000)}`;
    }
    record = { id: newId('ref'), salonId, customerId, code, status: 'active', createdAt: nowIso() };
    state.referralCodes.push(record);
  }
  return record;
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

const LOGIN_ROLES: Role[] = ['super_admin', 'salon_owner', 'customer'];
const STAFF_ROLES: Role[] = ['branch_manager', 'receptionist', 'salon_staff'];

function handleLocalLogin(body: any): SessionResponse {
  const role = body?.role as Role;
  if (!LOGIN_ROLES.includes(role)) throw new ApiError(400, 'bad_role', 'Choose Admin, Salon or Client.');
  const phone = normalizePhone(String(body?.phone ?? ''));
  if (phone.length !== 10) throw new ApiError(400, 'bad_phone', 'Enter a 10 digit mobile number.');
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const fallbackName = role === 'super_admin' ? 'Admin' : role === 'salon_owner' ? 'Salon Owner' : 'Client';
  const defaultSalon = state.salons[0] ?? null;
  const t = nowIso();

  let user = state.users.find((u) => u.phone === phone);
  let isNewUser = false;

  if (!user) {
    isNewUser = true;
    user = {
      id: newId('user'),
      name: name || fallbackName,
      phone,
      email: null,
      role,
      status: 'active',
      createdAt: t,
      updatedAt: t,
      // A new salon owner has no salon yet: the sign-in screen sends them to Add salon.
      salonId: role === 'customer' ? defaultSalon?.id ?? null : null,
      branchIds: [],
    };
    state.users.push(user);
  } else {
    const current = user;
    if (current.status === 'deactivated') throw new ApiError(403, 'deactivated', 'This account is switched off.');
    // The name on the sign-in form is only used for new accounts. Signing in
    // never renames an existing owner, staff member or client.
    // A staff member (stylist, receptionist, manager) keeps the role the owner
    // gave them. Choosing Salon on the sign-in screen signs them in to the
    // salon team workspace; it must never turn them into the salon owner.
    const targetRole: Role = STAFF_ROLES.includes(current.role) ? current.role : role;
    if (current.role !== targetRole) {
      const hadSalon = state.salons.some((s) => s.id === current.salonId && s.ownerId === current.id);
      current.role = targetRole;
      current.updatedAt = t;
      if (targetRole === 'salon_owner' && !hadSalon) current.salonId = null;
    }
    if (current.role === 'super_admin') {
      current.salonId = null;
    } else if (current.salonId === null) {
      // Stays null for salon owners until they add a salon.
      if (current.role === 'customer') current.salonId = defaultSalon?.id ?? null;
    } else if (!state.salons.some((s) => s.id === current.salonId)) {
      current.salonId = current.role === 'customer' ? defaultSalon?.id ?? null : null;
    }
  }

  const account = user as LUser;
  if (account.role !== 'customer' && account.role !== 'super_admin' && account.salonId) {
    account.branchIds = state.branches.filter((b) => b.salonId === account.salonId).map((b) => b.id);
  }
  if (account.role === 'customer' && account.salonId) {
    ensureCustomerRecord(account.salonId, account.id);
    ensureWallet(account.salonId, account.id);
  }

  const salon = account.salonId ? state.salons.find((s) => s.id === account.salonId) : null;
  if (salon && salon.status === 'suspended' && account.role !== 'super_admin') {
    throw new ApiError(403, 'suspended', 'This salon is suspended. Contact the admin.');
  }
  if (account.role === 'customer' && !account.salonId) {
    throw new ApiError(400, 'no_salon', 'No salon yet. Add a salon first.');
  }
  if (account.role === 'salon_owner' && !account.salonId) {
    throw new ApiError(409, 'no_salon', 'No salon yet. Tap "Add your salon" to create one.');
  }

  state.sessionUserId = account.id;
  return {
    token: `local:${account.id}`,
    user: buildSessionUser(account),
    wallet: account.role === 'customer' && account.salonId ? walletView(account.salonId, account.id) : null,
    isNewUser,
  };
}

function handleRegisterSalon(body: any): SessionResponse {
  const session = currentSessionUser();
  const name = String(body?.name ?? '').trim();
  const address = String(body?.address ?? '').trim();
  const contact = body?.contact ? String(body.contact).trim() : null;
  const ownerName = String(body?.ownerName ?? '').trim();
  const ownerPhone = normalizePhone(String(body?.ownerPhone ?? ''));
  const plan: 'trial' | 'growth' | 'pro' = ['trial', 'growth', 'pro'].includes(body?.plan) ? body.plan : 'trial';
  if (name.length < 2) throw new ApiError(400, 'bad_name', 'Enter the salon name.');
  if (address.length < 4) throw new ApiError(400, 'bad_address', 'Enter the salon address.');
  if (ownerName.length < 2) throw new ApiError(400, 'bad_owner', 'Enter the owner name.');
  if (ownerPhone.length !== 10) throw new ApiError(400, 'bad_phone', 'Enter the owner’s 10 digit mobile number.');

  let existingOwner = state.users.find((u) => u.phone === ownerPhone) ?? null;
  const addingToCurrentOwner = Boolean(session && session.role === 'salon_owner' && session.phone === ownerPhone);
  if (existingOwner && !addingToCurrentOwner) {
    if (existingOwner.role !== 'salon_owner') {
      throw new ApiError(409, 'phone_in_use', 'That mobile number already belongs to a client or staff account. Use a different number.');
    }
    // An owner account with no salon yet (for example, created when a Salon
    // sign-in had no salon and sent the person to Add salon) can be reused.
    const alreadyOwnsSalon = state.salons.some((s) => s.ownerId === existingOwner!.id);
    if (alreadyOwnsSalon) {
      throw new ApiError(
        409,
        'phone_in_use',
        'That mobile number already has a salon login. Use a different number, or sign in as Salon and add a salon from More.',
      );
    }
  }
  if (!existingOwner && addingToCurrentOwner) existingOwner = session;

  const before = Boolean(existingOwner);
  const created = insertSalon({
    name,
    address,
    contact,
    ownerName,
    ownerPhone,
    branchName: body?.branchName,
    plan,
    existingOwner,
  });
  // A signed-in owner who adds a salon for someone else stays signed in to
  // their own salon. Only the owner whose number was used gets the new salon.
  const stayInOwnSalon = Boolean(session && session.role === 'salon_owner' && session.phone !== ownerPhone);
  const active = stayInOwnSalon ? session! : created.owner;
  state.sessionUserId = active.id;
  return {
    token: `local:${active.id}`,
    user: buildSessionUser(active),
    wallet: null,
    isNewUser: !before,
    notice: stayInOwnSalon
      ? `${created.salon.name} is ready. ${created.owner.name} can sign in as Salon with ${ownerPhone}.`
      : 'Salon added on this phone.',
  };
}

/* ------------------------------------------------------------------ */
/* Customer handlers                                                   */
/* ------------------------------------------------------------------ */

function homeResponse(salonId: string, user: LUser) {
  const profile = profileFor(salonId, user.id);
  const wallet = walletView(salonId, user.id);
  const today = isoDate();
  const referrals = ensureReferralCode(salonId, user.id);
  const homeAppointments = state.appointments.filter(
    (a) => a.salonId === salonId && a.customerId === user.id && a.date >= today && BLOCKING_STATUSES.includes(a.status),
  );
  const upcoming = [...homeAppointments].sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  const counts: Record<string, number> = {};
  for (const appointment of state.appointments) {
    if (appointment.salonId !== salonId) continue;
    for (const service of appointment.services) counts[service.serviceId] = (counts[service.serviceId] ?? 0) + 1;
  }
  const popular = state.services
    .filter((s) => s.salonId === salonId && s.active)
    .map((s) => ({ ...s, bookings: counts[s.id] ?? 0 }))
    .sort((a, b) => b.bookings - a.bookings)
    .slice(0, 6);
  const orders = state.orders
    .filter((o) => o.salonId === salonId && o.customerId === user.id)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    .slice(0, 5);
  const month = today.slice(0, 7);
  const visitsThisMonth = state.serviceRecords.filter(
    (r) => r.salonId === salonId && r.customerId === user.id && r.completedAt.slice(0, 7) === month,
  ).length;
  const settings = readSettings(state.salons.find((s) => s.id === salonId)?.settings);
  return {
    profile,
    wallet,
    loyalty: loyaltyFor(user.id),
    loyaltyEnabled: settings.loyaltyEnabled,
    upcoming,
    popular,
    offers: activeCoupons(salonId),
    referral: { code: referrals.code, rewardsEarned: 0 },
    recentPayments: orders,
    visitsThisMonth,
    birthdayReward: false,
  };
}

function walletResponse(salonId: string, user: LUser) {
  const salon = state.salons.find((s) => s.id === salonId);
  const settings = readSettings(salon?.settings);
  const transactions = [...state.transactions]
    .filter((t) => t.salonId === salonId && t.customerId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    wallet: walletView(salonId, user.id),
    transactions,
    offers: state.rechargeOffers.filter((o) => o.salonId === salonId && o.active).sort((a, b) => a.sortOrder - b.sortOrder),
    spendingOrder: settings.spendingOrder,
    bonusExpiryDays: settings.bonusExpiryDays,
    terms: [
      'Bonus value is spent before purchased value unless the salon has configured otherwise.',
      'Purchased value never expires.',
      'Bonus value can be spent on services but is not refunded as cash.',
    ],
  };
}

function offersResponse(salonId: string, user: LUser) {
  return {
    coupons: activeCoupons(salonId),
    rechargeOffers: state.rechargeOffers.filter((o) => o.salonId === salonId && o.active).sort((a, b) => a.sortOrder - b.sortOrder),
    loyalty: loyaltyFor(user.id),
  };
}

function referralsResponse(salonId: string, user: LUser) {
  const code = ensureReferralCode(salonId, user.id);
  const config = readSettings(state.salons.find((s) => s.id === salonId)?.settings).referral;
  return {
    code: code.code,
    link: `https://salonpro.app/join/${code.code}`,
    totalInvitations: 0,
    registered: 0,
    qualified: 0,
    pendingRewards: 0,
    creditedRewards: 0,
    currency: 'INR',
    referrals: [],
    leaderboard: [],
    config,
    rules: [
      `Share your code with a friend.`,
      `They enter it when they join the salon.`,
      `You get ₹${Math.round(config.referrerReward / 100)} and they get ₹${Math.round(config.refereeReward / 100)} in wallet credit after their first paid visit.`,
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Payments                                                            */
/* ------------------------------------------------------------------ */

function paymentConfig(salonId: string) {
  const settings = readSettings(state.salons.find((s) => s.id === salonId)?.settings);
  return {
    provider: 'local',
    mode: 'simulated',
    keyId: '',
    configured: true,
    webhookConfigured: false,
    simulationAllowed: true,
    currency: 'INR',
    spendingOrder: settings.spendingOrder,
  };
}

function createOrder(salonId: string, user: LUser, body: any) {
  const amountInput = Math.round(Number(body?.amount ?? 0));
  if (!Number.isFinite(amountInput) || amountInput <= 0) throw new ApiError(400, 'bad_amount', 'Enter a valid amount.');
  let amount = amountInput;
  let offer: RechargeOffer | null = null;
  if (body?.offerId) {
    offer = state.rechargeOffers.find((o) => o.id === body.offerId && o.salonId === salonId && o.active) ?? null;
    if (!offer) throw new ApiError(400, 'offer_unavailable', 'That top-up offer is no longer available.');
    amount = offer.payAmount;
  }
  const purpose: 'wallet_recharge' | 'appointment' = body?.purpose === 'appointment' ? 'appointment' : 'wallet_recharge';
  if (purpose === 'wallet_recharge' && !offer && amount < 10000) {
    throw new ApiError(400, 'bad_amount', 'Minimum top-up is ₹100.');
  }
  const t = nowIso();
  const orderId = newId('order');
  const order: LOrder = {
    id: newId('ord'),
    salonId,
    customerId: user.id,
    customerName: user.name,
    razorpayOrderId: `local_order_${orderId}`,
    paymentId: null,
    amount,
    amountPaid: 0,
    currency: 'INR',
    purpose,
    status: 'created',
    mode: 'simulated',
    referenceId: null,
    receipt: null,
    createdAt: t,
    offerId: offer?.id ?? null,
  };
  state.orders.push(order);
  const salon = state.salons.find((s) => s.id === salonId);
  return {
    order,
    checkout: {
      provider: 'local',
      mode: 'simulated',
      keyId: '',
      orderId: order.razorpayOrderId,
      amount,
      currency: 'INR',
      name: salon?.name ?? 'SalonPro',
      description: 'Wallet top-up',
      prefill: { name: user.name, contact: user.phone },
      simulatedSignature: 'local-simulated-signature',
      simulatedPaymentId: `local_pay_${order.id}`,
    },
    ...(offer
      ? { offer: { payAmount: offer.payAmount, bonusAmount: offer.bonusAmount, totalValue: offer.totalValue, label: offer.label } }
      : {}),
  };
}

function markOrderPaid(order: LOrder, paymentId?: string): { ok: true; status: string; wallet: Wallet | null } {
  if (order.status === 'paid') {
    return { ok: true, status: 'paid', wallet: walletView(order.salonId, order.customerId) };
  }
  const t = nowIso();
  order.status = 'paid';
  order.paymentId = paymentId ?? order.paymentId ?? `local_pay_${order.id}`;
  order.amountPaid = order.amount;
  order.verifiedAt = t;
  if (order.purpose === 'wallet_recharge') {
    const user = findUser(order.customerId);
    const wallet = creditWallet(order.salonId, order.customerId, order.amount, 'cash', 'recharge', 'Wallet top-up', {
      paymentId: order.paymentId,
      referenceId: order.id,
    });
    const offer = order.offerId ? state.rechargeOffers.find((o) => o.id === order.offerId) : null;
    if (offer && offer.bonusAmount > 0) {
      creditWallet(order.salonId, order.customerId, offer.bonusAmount, 'bonus', 'recharge', `Top-up bonus (${offer.label})`, {
        paymentId: order.paymentId,
        referenceId: order.id,
      });
    }
    if (user) ensureCustomerRecord(order.salonId, user.id);
    return { ok: true, status: 'paid', wallet: walletView(order.salonId, order.customerId) };
  }
  return { ok: true, status: 'paid', wallet: walletView(order.salonId, order.customerId) };
}

/* ------------------------------------------------------------------ */
/* Admin helpers                                                       */
/* ------------------------------------------------------------------ */

function adminOverview(salonId: string, date: string) {
  const salon = state.salons.find((s) => s.id === salonId)!;
  const settings = readSettings(salon.settings);
  const today = date || isoDate();
  const appointments = state.appointments.filter((a) => a.salonId === salonId);
  const onDay = appointments.filter((a) => a.date === today);
  const records = state.serviceRecords.filter((r) => r.salonId === salonId);
  const recordsOnDay = records.filter((r) => r.completedAt.slice(0, 10) === today);
  const customersOnDay = new Set(recordsOnDay.map((r) => r.customerId));
  const newCustomers = state.customers.filter((c) => c.salonId === salonId && c.createdAt.slice(0, 10) === today).length;
  const revenueCollected = recordsOnDay.reduce((sum, r) => sum + r.finalAmount, 0);
  const walletPayments = recordsOnDay.reduce((sum, r) => sum + r.walletAmount, 0);
  const trend = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(today, -(6 - index));
    const dayRecords = records.filter((r) => r.completedAt.slice(0, 10) === day);
    return {
      date: day,
      revenue: dayRecords.reduce((sum, r) => sum + r.finalAmount, 0),
      visits: new Set(dayRecords.map((r) => r.customerId)).size,
      appointments: appointments.filter((a) => a.date === day).length,
    };
  });
  const upcomingToday = onDay
    .filter((a) => BLOCKING_STATUSES.includes(a.status))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const refStats = referralStats();
  refStats.config = settings.referral;
  return {
    overview: {
      date: today,
      customersVisited: customersOnDay.size,
      newCustomers,
      returningCustomers: Math.max(0, customersOnDay.size - newCustomers),
      appointmentsBooked: onDay.length,
      completed: onDay.filter((a) => a.status === 'completed').length,
      cancelled: onDay.filter((a) => a.status === 'cancelled').length,
      pending: onDay.filter((a) => BLOCKING_STATUSES.includes(a.status)).length,
      walkIns: onDay.filter((a) => a.bookingSource === 'walk_in').length,
      online: onDay.filter((a) => a.paymentMethod === 'online').length,
      revenueCollected,
      walletPayments,
      directPayments: revenueCollected - walletPayments,
      newRegistrations: newCustomers,
    },
    settings,
    payments: { mode: 'simulated' },
    upcomingToday,
    referralStats: refStats,
    reminderStats: reminderStats(),
    topCustomers: topCustomersFor(salonId, { limit: 5 }),
    trend,
  };
}

function orderSummary(salonId: string) {
  const orders = state.orders.filter((o) => o.salonId === salonId);
  const refunds = state.refunds.filter((r) => r.salonId === salonId);
  return {
    collected: orders.filter((o) => o.status === 'paid').reduce((sum, o) => sum + o.amountPaid, 0),
    pending: orders.filter((o) => ['created', 'attempted'].includes(o.status)).length,
    failed: orders.filter((o) => o.status === 'failed').length,
    refunded: refunds.reduce((sum, r) => sum + r.amount, 0),
  };
}

function walletLedger(salonId: string) {
  const transactions = [...state.transactions]
    .filter((t) => t.salonId === salonId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((t) => ({ ...t, customerName: findUser(t.customerId)?.name ?? 'Client' }));
  const wallets = state.wallets.filter((w) => w.salonId === salonId);
  const liabilities = {
    cash: wallets.reduce((sum, w) => sum + w.cashBalance, 0),
    bonus: wallets.reduce((sum, w) => sum + w.bonusBalance, 0),
    total: wallets.reduce((sum, w) => sum + w.cashBalance + w.bonusBalance, 0),
  };
  const recentRecharges = state.orders
    .filter((o) => o.salonId === salonId && o.purpose === 'wallet_recharge')
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    .slice(0, 20)
    .map((o) => ({ ...o, customerName: findUser(o.customerId)?.name ?? 'Client' }));
  return { transactions, liabilities, recentRecharges };
}

function reviewsResponse(salonId: string, limit: number) {
  const rows = state.reviews
    .filter((r) => r.salonId === salonId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const reviews = rows.slice(0, limit);
  const total = rows.length;
  const average = total ? rows.reduce((sum, r) => sum + r.rating, 0) / total : 0;
  const count = (stars: number) => rows.filter((r) => r.rating === stars).length;
  return {
    reviews,
    stats: {
      total,
      average,
      fiveStar: count(5),
      fourStar: count(4),
      threeStar: count(3),
      twoStar: count(2),
      oneStar: count(1),
      positive: rows.filter((r) => r.rating >= 4).length,
      privateFeedback: rows.filter((r) => r.rating <= 3).length,
      googleRedirected: rows.filter((r) => r.googleRedirected).length,
    },
  };
}

function revenueReport(salonId: string, from: string, to: string, branchFilter?: string) {
  const records = state.serviceRecords.filter(
    (r) =>
      r.salonId === salonId &&
      r.completedAt.slice(0, 10) >= from &&
      r.completedAt.slice(0, 10) <= to &&
      (!branchFilter || r.branchId === branchFilter),
  );
  const refunds = state.refunds.filter(
    (r) => r.salonId === salonId && r.createdAt.slice(0, 10) >= from && r.createdAt.slice(0, 10) <= to,
  );
  const refundTotal = refunds.reduce((sum, r) => sum + r.amount, 0);
  const gross = records.reduce((sum, r) => sum + r.grossAmount, 0);
  const discounts = records.reduce((sum, r) => sum + r.discount, 0);
  const finalTotal = records.reduce((sum, r) => sum + r.finalAmount, 0);
  const walletCashCollected = records.reduce((sum, r) => sum + r.walletAmount, 0);
  const directCollected = finalTotal - walletCashCollected;
  const bonusGranted = state.transactions
    .filter(
      (t) =>
        t.salonId === salonId &&
        t.balanceType === 'bonus' &&
        t.amount > 0 &&
        t.createdAt.slice(0, 10) >= from &&
        t.createdAt.slice(0, 10) <= to,
    )
    .reduce((sum, t) => sum + t.amount, 0);
  const outstanding = state.appointments
    .filter(
      (a) =>
        a.salonId === salonId &&
        a.date >= from &&
        a.date <= to &&
        (!branchFilter || a.branchId === branchFilter),
    )
    .reduce((sum, a) => sum + Math.max(0, a.totalAmount - a.paidAmount), 0);
  const byServiceMap: Record<string, { serviceId: string; name: string; revenue: number; count: number }> = {};
  for (const r of records) {
    for (const s of r.services) {
      const entry = byServiceMap[s.serviceId] ?? { serviceId: s.serviceId, name: s.name, revenue: 0, count: 0 };
      entry.revenue += s.price;
      entry.count += 1;
      byServiceMap[s.serviceId] = entry;
    }
  }
  const byMethodMap: Record<string, { method: string; amount: number; count: number }> = {};
  for (const r of records) {
    const method = r.paymentMethod ?? 'cash';
    const entry = byMethodMap[method] ?? { method, amount: 0, count: 0 };
    entry.amount += r.finalAmount;
    entry.count += 1;
    byMethodMap[method] = entry;
  }
  const series: { date: string; net: number; gross: number }[] = [];
  let cursor = from;
  let guard = 0;
  while (cursor <= to && guard < 400) {
    const dayRecords = records.filter((r) => r.completedAt.slice(0, 10) === cursor);
    series.push({
      date: cursor,
      net: dayRecords.reduce((sum, r) => sum + r.finalAmount, 0),
      gross: dayRecords.reduce((sum, r) => sum + r.grossAmount, 0),
    });
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  const wallets = state.wallets.filter((w) => w.salonId === salonId);
  return {
    from,
    to,
    grossServiceSales: gross,
    discounts,
    refunds: refundTotal,
    netCollected: finalTotal - refundTotal,
    outstanding,
    walletCashCollected,
    walletBonusGranted: bonusGranted,
    directCollected,
    referralRewardExpense: 0,
    cashLiability: wallets.reduce((sum, w) => sum + w.cashBalance, 0),
    bonusLiability: wallets.reduce((sum, w) => sum + w.bonusBalance, 0),
    byService: Object.values(byServiceMap).sort((a, b) => b.revenue - a.revenue),
    byMethod: Object.values(byMethodMap).sort((a, b) => b.amount - a.amount),
    series,
  };
}

function retentionReport(salonId: string) {
  const records = state.serviceRecords.filter((r) => r.salonId === salonId);
  const byCustomer: Record<string, LServiceRecord[]> = {};
  for (const r of records) {
    byCustomer[r.customerId] = [...(byCustomer[r.customerId] ?? []), r];
  }
  const customers = Object.values(byCustomer);
  const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  const lastVisit = (rows: LServiceRecord[]) => rows.reduce((last, r) => (r.completedAt > last ? r.completedAt : last), rows[0]?.completedAt ?? '');
  const inactive30 = customers.filter((rows) => daysSince(lastVisit(rows)) >= 30).length;
  const inactive60 = customers.filter((rows) => daysSince(lastVisit(rows)) >= 60).length;
  const inactive90 = customers.filter((rows) => daysSince(lastVisit(rows)) >= 90).length;
  const repeat = customers.filter((rows) => rows.length >= 2).length;
  const serviceCounts: Record<string, number> = {};
  for (const r of records) for (const s of r.services) serviceCounts[s.name] = (serviceCounts[s.name] ?? 0) + 1;
  const popularServices = Object.entries(serviceCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, count]) => ({ name, count }));
  const totalSpend = records.reduce((sum, r) => sum + r.finalAmount, 0);
  return {
    inactive30,
    inactive60,
    inactive90,
    popularServices,
    repeatCustomerPercent: customers.length ? (repeat / customers.length) * 100 : 0,
    averageSpend: records.length ? Math.round(totalSpend / records.length) : 0,
    referralAcquisition: 0,
    reminderConversions: [] as { stage: string; sent: number; booked: number; conversion: number }[],
  };
}

/* ------------------------------------------------------------------ */
/* Route dispatch                                                      */
/* ------------------------------------------------------------------ */

function route(method: string, pathname: string, query: Record<string, string>, body: any): unknown {
  const normalized = pathname.replace(/\/+$/, '') || '/';

  const match = (pattern: string): string[] | null => {
    const source = pattern
      .split('/')
      .map((part) => (part.startsWith(':') ? '([^/]+)' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      .join('/');
    const result = normalized.match(new RegExp(`^${source}$`));
    if (!result) return null;
    return result.slice(1).map((value) => {
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    });
  };

  /* ---------------- Auth ---------------- */
  if (method === 'POST' && match('/auth/local-login')) return handleLocalLogin(body);
  if (method === 'POST' && match('/auth/register-salon')) return handleRegisterSalon(body);
  if (method === 'POST' && match('/auth/logout')) {
    state.sessionUserId = null;
    return { ok: true };
  }
  if (method === 'POST' && match('/auth/logout-all')) {
    state.sessionUserId = null;
    return { ok: true };
  }
  if (method === 'GET' && match('/auth/me')) {
    const user = requireSession();
    const salonId = user.salonId ?? state.salons[0]?.id ?? null;
    return {
      user: buildSessionUser(user),
      wallet: user.role === 'customer' && salonId ? walletView(salonId, user.id) : null,
    };
  }
  if (method === 'GET' && match('/auth/dev-mode')) return { enabled: false };
  if (method === 'POST' && match('/auth/dev-login')) throw new ApiError(403, 'dev_off', 'Developer sign-in is off.');
  if (method === 'POST' && match('/auth/invite')) throw new ApiError(400, 'not_supported', 'Add staff from Salon → Staff instead.');
  if (method === 'POST' && match('/auth/password')) return { ok: true };

  /* ---------------- Health ---------------- */
  if (method === 'GET' && match('/health')) {
    return { ok: true, time: nowIso(), nodeEnv: 'local', integrations: localFlags };
  }

  /* ---------------- Catalog ---------------- */
  if (method === 'GET' && match('/catalog/salon')) {
    const user = requireSession();
    const salon = salonForUser(user);
    if (!salon) throw new ApiError(404, 'not_found', 'No salon yet.');
    return { salon: { ...salon, settings: readSettings(salon.settings) }, integrations: localFlags, payments: { mode: 'simulated' } };
  }
  if (method === 'GET' && match('/catalog/branches')) {
    const salon = sessionSalon();
    return { branches: state.branches.filter((b) => b.salonId === salon.id && b.status === 'active') };
  }
  if (method === 'GET' && match('/catalog/cities')) {
    const cities = Array.from(new Set(state.salons.map((s) => s.address.split(',').slice(-1)[0]?.trim()).filter(Boolean)));
    return { cities: cities.length ? cities : ['Bengaluru'] };
  }
  if (method === 'GET' && match('/catalog/services')) {
    const salon = sessionSalon();
    const services = state.services
      .filter((s) => s.salonId === salon.id && s.active)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    return { services, categories: Array.from(new Set(services.map((s) => s.category))).sort() };
  }
  if (method === 'GET' && match('/catalog/staff')) {
    const salon = sessionSalon();
    const rows = state.staff
      .filter((s) => s.salonId === salon.id && s.status === 'active' && (!query.branchId || s.branchId === query.branchId))
      .map((s) => ({ ...s, name: staffUser(s)?.name ?? s.name ?? 'Stylist' }));
    return { staff: rows };
  }
  if (method === 'GET' && match('/catalog/recharge-offers')) {
    const salon = sessionSalon();
    return {
      offers: state.rechargeOffers.filter((o) => o.salonId === salon.id && o.active).sort((a, b) => a.sortOrder - b.sortOrder),
    };
  }
  if (method === 'GET' && match('/catalog/coupons')) {
    const salon = sessionSalon();
    return { coupons: activeCoupons(salon.id) };
  }
  if (method === 'GET' && match('/catalog/coupons/validate')) {
    const salon = sessionSalon();
    const amount = Number(query.amount ?? 0);
    const { coupon, discount } = validateCoupon(salon.id, query.code ?? '', amount);
    return { code: coupon.code, discount, description: coupon.description };
  }
  if (method === 'POST' && match('/catalog/coupons/validate')) {
    const salon = sessionSalon();
    const { coupon, discount } = validateCoupon(salon.id, String(body?.code ?? ''), Number(body?.amount ?? 0));
    return { code: coupon.code, discount, description: coupon.description };
  }
  if (method === 'GET' && match('/catalog/join/:code')) {
    const [code] = match('/catalog/join/:code')!;
    const record = state.referralCodes.find((r) => r.code.toUpperCase() === code!.toUpperCase());
    if (!record) return { valid: false, message: 'That referral code is not active.' };
    const referrer = findUser(record.customerId);
    const salon = state.salons.find((s) => s.id === record.salonId);
    return {
      valid: true,
      salonName: salon?.name,
      referrerName: referrer?.name,
      reward: readSettings(salon?.settings).referral.refereeReward,
      message: 'Use this code when you join.',
    };
  }
  if (method === 'GET' && match('/catalog/payment-status/:id')) {
    const [orderKey] = match('/catalog/payment-status/:id')!;
    const order = state.orders.find((o) => o.razorpayOrderId === orderKey || o.id === orderKey);
    if (!order) throw new ApiError(404, 'not_found', 'Payment not found.');
    return { status: order.status, amount: order.amount, purpose: order.purpose };
  }
  if (method === 'GET' && match('/catalog/availability')) {
    const salon = sessionSalon();
    const ids = (query.serviceIds ?? '').split(',').filter(Boolean);
    const services = state.services.filter((s) => s.salonId === salon.id && ids.includes(s.id));
    const duration = services.reduce((sum, s) => sum + s.durationMinutes, 0) || 30;
    const slots = findSlots(salon.id, query.branchId ?? '', query.date ?? isoDate(), duration, query.staffId ?? null);
    return {
      ...slots,
      subtotal: services.reduce((sum, s) => sum + s.price, 0),
      services: services.map((s) => ({ serviceId: s.id, name: s.name, price: s.price, durationMinutes: s.durationMinutes })),
    };
  }

  /* ---------------- Customer ---------------- */
  if (method === 'GET' && match('/customer/home')) {
    const user = requireCustomer();
    const salon = sessionSalon();
    return homeResponse(salon.id, user);
  }
  if (method === 'GET' && match('/customer/profile')) {
    const user = requireCustomer();
    const salon = sessionSalon();
    const record = ensureCustomerRecord(salon.id, user.id);
    return {
      user: { id: user.id, name: user.name, phone: user.phone, email: user.email, createdAt: user.createdAt },
      profile: profileFor(salon.id, user.id),
      preferences: {
        customerId: user.id,
        whatsappConsent: record.whatsappConsent,
        pushEnabled: record.pushEnabled,
        promotionalConsent: record.promotionalConsent,
        quietHoursStart: record.quietHoursStart,
        quietHoursEnd: record.quietHoursEnd,
      },
    };
  }
  if (method === 'PATCH' && match('/customer/profile')) {
    const user = requireCustomer();
    const salon = sessionSalon();
    const record = ensureCustomerRecord(salon.id, user.id);
    if (body?.name !== undefined) {
      const name = String(body.name).trim();
      if (name.length < 2) throw new ApiError(400, 'bad_name', 'Enter your name.');
      user.name = name;
    }
    if (body?.email !== undefined) user.email = body.email ? String(body.email).trim() : null;
    if (body?.birthday !== undefined) record.birthday = body.birthday ? String(body.birthday) : null;
    user.updatedAt = nowIso();
    return { ok: true, profile: profileFor(salon.id, user.id) };
  }
  if (method === 'PATCH' && match('/customer/preferences')) {
    const user = requireCustomer();
    const salon = sessionSalon();
    const record = ensureCustomerRecord(salon.id, user.id);
    if (body?.whatsappConsent !== undefined) record.whatsappConsent = Boolean(body.whatsappConsent);
    if (body?.pushEnabled !== undefined) record.pushEnabled = Boolean(body.pushEnabled);
    if (body?.promotionalConsent !== undefined) record.promotionalConsent = Boolean(body.promotionalConsent);
    if (body?.quietHoursStart !== undefined) record.quietHoursStart = String(body.quietHoursStart);
    if (body?.quietHoursEnd !== undefined) record.quietHoursEnd = String(body.quietHoursEnd);
    return { ok: true };
  }
  if (method === 'GET' && match('/customer/bookings')) {
    const user = requireCustomer();
    const salon = sessionSalon();
    const rows = state.appointments
      .filter((a) => a.salonId === salon.id && a.customerId === user.id)
      .filter((a) => (query.status ? a.status === query.status : true))
      .sort((a, b) => (b.date + b.startTime).localeCompare(a.date + a.startTime));
    return { appointments: rows.map(publicAppointment) };
  }
  if (method === 'POST' && match('/customer/bookings')) {
    const user = requireCustomer();
    const salon = sessionSalon();
    const preference = body?.paymentPreference === 'wallet' ? 'wallet' : body?.paymentPreference === 'online' ? 'online' : 'pay_at_salon';
    return createAppointment({
      salonId: salon.id,
      branchId: String(body?.branchId ?? ''),
      customer: user,
      serviceIds: Array.isArray(body?.serviceIds) ? body.serviceIds.map(String) : [],
      date: String(body?.date ?? ''),
      startTime: String(body?.startTime ?? ''),
      staffId: body?.staffId ? String(body.staffId) : null,
      couponCode: body?.couponCode ? String(body.couponCode) : null,
      notes: body?.notes ? String(body.notes) : null,
      paymentPreference: preference,
      bookingSource: 'app',
      createdBy: user.id,
    });
  }
  if (method === 'GET' && match('/customer/bookings/:id')) {
    const [id] = match('/customer/bookings/:id')!;
    const user = requireCustomer();
    const salon = sessionSalon();
    const appointment = state.appointments.find((a) => a.id === id && a.salonId === salon.id && a.customerId === user.id);
    if (!appointment) throw new ApiError(404, 'not_found', 'Visit not found.');
    return { appointment: publicAppointment(appointment) };
  }
  if (method === 'POST' && match('/customer/bookings/:id/cancel')) {
    const [id] = match('/customer/bookings/:id/cancel')!;
    const user = requireCustomer();
    const salon = sessionSalon();
    const appointment = state.appointments.find((a) => a.id === id && a.salonId === salon.id && a.customerId === user.id);
    if (!appointment) throw new ApiError(404, 'not_found', 'Visit not found.');
    if (!['booked', 'confirmed'].includes(appointment.status)) {
      throw new ApiError(400, 'not_cancellable', 'This visit can no longer be cancelled.');
    }
    appointment.status = 'cancelled';
    appointment.notes = body?.reason ? `${appointment.notes ?? ''}${appointment.notes ? ' · ' : ''}${String(body.reason)}` : appointment.notes;
    appointment.updatedAt = nowIso();
    refundWalletPayment(appointment, 'Cancelled visit refund');
    return { appointment: publicAppointment(appointment) };
  }
  if (method === 'POST' && match('/customer/bookings/:id/reschedule')) {
    const [id] = match('/customer/bookings/:id/reschedule')!;
    const user = requireCustomer();
    const salon = sessionSalon();
    const appointment = state.appointments.find((a) => a.id === id && a.salonId === salon.id && a.customerId === user.id);
    if (!appointment) throw new ApiError(404, 'not_found', 'Visit not found.');
    if (!['booked', 'confirmed'].includes(appointment.status)) {
      throw new ApiError(400, 'not_cancellable', 'This visit can no longer be moved.');
    }
    const date = String(body?.date ?? appointment.date);
    const startTime = String(body?.startTime ?? appointment.startTime);
    const staffId = body?.staffId ? String(body.staffId) : appointment.staffId;
    const start = timeToMinutes(startTime);
    const end = start + appointment.durationMinutes;
    const staff = staffId ? state.staff.find((s) => s.id === staffId && s.branchId === appointment.branchId && s.status === 'active') : null;
    if (staff && !staffFree(staff, date, start, end, appointment.id)) {
      throw new ApiError(409, 'slot_taken', 'That time is not free. Pick another slot.');
    }
    appointment.date = date;
    appointment.startTime = startTime;
    appointment.endTime = minutesToTime(end);
    appointment.staffId = staff?.id ?? null;
    appointment.staffName = staff ? staffUser(staff)?.name ?? staff.name ?? 'Stylist' : null;
    appointment.updatedAt = nowIso();
    return { appointment: publicAppointment(appointment) };
  }
  if (method === 'GET' && match('/customer/wallet')) {
    const user = requireCustomer();
    return walletResponse(sessionSalon().id, user);
  }
  if (method === 'GET' && match('/customer/wallet/receipt/:id')) {
    const [txId] = match('/customer/wallet/receipt/:id')!;
    const user = requireCustomer();
    const tx = state.transactions.find((t) => t.id === txId && t.customerId === user.id);
    if (!tx) throw new ApiError(404, 'not_found', 'Transaction not found.');
    return {
      receipt: `SalonPro wallet receipt\nType: ${tx.type}\nAmount: ₹${(Math.abs(tx.amount) / 100).toFixed(2)}\nBalance: ${tx.balanceType}\nDate: ${tx.createdAt}\nReference: ${tx.id}`,
      transactionId: tx.id,
    };
  }
  if (method === 'GET' && match('/customer/offers')) {
    const user = requireCustomer();
    return offersResponse(sessionSalon().id, user);
  }
  if (method === 'GET' && match('/customer/notifications')) {
    const user = requireCustomer();
    const salon = sessionSalon();
    const notifications = state.notifications
      .filter((n) => n.salonId === salon.id && n.customerId === user.id)
      .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt));
    return { notifications };
  }
  if (method === 'POST' && match('/customer/notifications/:id/retry')) {
    requireCustomer();
    return { ok: true };
  }
  if (method === 'GET' && match('/customer/referrals')) {
    const user = requireCustomer();
    return referralsResponse(sessionSalon().id, user);
  }
  if (method === 'POST' && match('/customer/reviews/link')) {
    const user = requireCustomer();
    const salon = sessionSalon();
    const appointmentId = body?.appointmentId ? String(body.appointmentId) : '';
    const appointment = state.appointments.find((a) => a.id === appointmentId && a.customerId === user.id);
    const alreadyReviewed = Boolean(state.reviews.find((r) => r.salonId === salon.id && r.appointmentId === appointmentId && r.customerId === user.id));
    return {
      alreadyReviewed,
      salonId: salon.id,
      appointmentId,
      visitDate: appointment?.date ?? '',
      token: null,
      path: null,
      expiresAt: null,
    };
  }
  if (method === 'POST' && match('/customer/reviews')) {
    const user = requireCustomer();
    const salon = sessionSalon();
    const appointmentId = String(body?.appointmentId ?? '');
    const appointment = state.appointments.find((a) => a.id === appointmentId && a.customerId === user.id && a.salonId === salon.id);
    if (!appointment) throw new ApiError(404, 'not_found', 'Visit not found.');
    if (appointment.status !== 'completed') throw new ApiError(400, 'not_completed', 'Only a completed visit can be reviewed.');
    if (state.reviews.some((r) => r.appointmentId === appointmentId && r.customerId === user.id)) {
      throw new ApiError(409, 'already_reviewed', 'You already reviewed this visit.');
    }
    const rating = Math.max(1, Math.min(5, Math.round(Number(body?.rating ?? 5))));
    const review: SalonReview = {
      id: newId('rev'),
      salonId: salon.id,
      rating,
      message: String(body?.message ?? '').trim(),
      customerId: user.id,
      appointmentId,
      customerName: user.name,
      customerPhone: user.phone,
      googleRedirected: false,
      source: 'app',
      createdAt: nowIso(),
    };
    state.reviews.push(review);
    return { ok: true, review };
  }
  if (method === 'POST' && match('/customer/push-subscription')) {
    requireCustomer();
    return { ok: true, mode: 'local' };
  }
  if (method === 'POST' && match('/customer/account-deletion')) {
    requireCustomer();
    return { ok: true, message: 'Your deletion request is saved on this phone. The salon will contact you before anything is removed.' };
  }

  /* ---------------- Payments ---------------- */
  if (method === 'GET' && match('/payments/config')) {
    const salon = state.salons[0];
    return paymentConfig(salon?.id ?? '');
  }
  if (method === 'POST' && match('/payments/orders')) {
    const user = requireSession();
    const salon = sessionSalon();
    return createOrder(salon.id, user, body);
  }
  if (method === 'POST' && match('/payments/verify')) {
    requireSession();
    const order = state.orders.find(
      (o) => o.razorpayOrderId === String(body?.razorpayOrderId ?? '') || o.id === String(body?.razorpayOrderId ?? ''),
    );
    if (!order) throw new ApiError(404, 'not_found', 'Payment order not found.');
    return markOrderPaid(order, String(body?.razorpayPaymentId ?? '') || undefined);
  }
  if (method === 'POST' && match('/payments/simulate')) {
    requireSession();
    const order = state.orders.find(
      (o) => o.razorpayOrderId === String(body?.razorpayOrderId ?? '') || o.id === String(body?.razorpayOrderId ?? ''),
    );
    if (!order) throw new ApiError(404, 'not_found', 'Payment order not found.');
    if (body?.outcome === 'failure') {
      order.status = 'failed';
      return { ok: true, status: 'failed', notice: 'Simulated payment marked as failed on this phone.' };
    }
    const result = markOrderPaid(order);
    return { ...result, notice: 'Simulated payment recorded on this phone.' };
  }
  if (method === 'POST' && match('/payments/orders/:id/fail')) {
    const [id] = match('/payments/orders/:id/fail')!;
    requireSession();
    const order = state.orders.find((o) => o.id === id || o.razorpayOrderId === id);
    if (order) order.status = 'failed';
    return { ok: true };
  }

  /* ---------------- Admin ---------------- */
  if (method === 'GET' && match('/admin/me')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const branches = state.branches
      .filter((b) => b.salonId === salon.id && (user.branchIds.length === 0 || user.branchIds.includes(b.id)))
      .map((b) => ({ id: b.id, name: b.name, status: b.status }));
    const capabilities = Object.fromEntries(
      Object.entries(CAPABILITY_PERMISSIONS).map(([key, permission]) => [key, hasPermission(user.role, permission)]),
    );
    return { user: buildSessionUser(user), salon: { ...salon, settings: readSettings(salon.settings) }, branches, capabilities };
  }
  if (method === 'GET' && match('/admin/overview')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    return adminOverview(salon.id, query.date ?? '');
  }
  if (method === 'GET' && match('/admin/appointments/calendar')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const date = query.date ?? isoDate();
    const branch = query.branchId
      ? state.branches.find((b) => b.id === query.branchId && b.salonId === salon.id)
      : state.branches.find((b) => b.salonId === salon.id);
    const appointments = state.appointments
      .filter((a) => a.salonId === salon.id && a.date === date && (!query.branchId || a.branchId === query.branchId))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const holidays = branch
      ? state.holidays.filter((h) => h.branchId === branch.id && h.date === date).map((h) => ({ id: h.id, date: h.date, reason: h.reason }))
      : [];
    return { date, staff: [], appointments, openingHours: branch?.openingHours ?? fullWeekHours(), holidays };
  }
  if (method === 'GET' && match('/admin/appointments')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const rows = state.appointments
      .filter((a) => a.salonId === salon.id)
      .filter((a) => (query.date ? a.date === query.date : true))
      .filter((a) => (query.from ? a.date >= query.from : true))
      .filter((a) => (query.to ? a.date <= query.to : true))
      .filter((a) => (query.status ? a.status === query.status : true))
      .filter((a) => (query.branchId ? a.branchId === query.branchId : true))
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
    return { appointments: rows };
  }
  if (method === 'POST' && match('/admin/appointments')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const branchId = String(body?.branchId ?? '');
    let customer: LUser | undefined = body?.customerId ? findUser(String(body.customerId)) : undefined;
    if (!customer) {
      const phone = normalizePhone(String(body?.customerPhone ?? ''));
      if (phone.length !== 10) throw new ApiError(400, 'bad_phone', 'Enter a 10 digit customer mobile number.');
      const name = String(body?.customerName ?? '').trim() || 'Client';
      customer = state.users.find((u) => u.phone === phone && u.role === 'customer');
      if (!customer) {
        const t = nowIso();
        customer = {
          id: newId('user'),
          name,
          phone,
          email: null,
          role: 'customer',
          status: 'active',
          createdAt: t,
          updatedAt: t,
          salonId: salon.id,
          branchIds: [],
        };
        state.users.push(customer);
      }
      ensureCustomerRecord(salon.id, customer.id);
      ensureWallet(salon.id, customer.id);
    }
    const preference = body?.paymentPreference === 'wallet' ? 'wallet' : body?.paymentPreference === 'cash' ? 'cash' : 'pay_at_salon';
    return createAppointment({
      salonId: salon.id,
      branchId,
      customer,
      serviceIds: Array.isArray(body?.serviceIds) ? body.serviceIds.map(String) : [],
      date: String(body?.date ?? isoDate()),
      startTime: String(body?.startTime ?? ''),
      staffId: body?.staffId ? String(body.staffId) : null,
      couponCode: body?.couponCode ? String(body.couponCode) : null,
      notes: body?.notes ? String(body.notes) : null,
      paymentPreference: preference,
      bookingSource: body?.bookingSource === 'walk_in' ? 'walk_in' : body?.bookingSource === 'admin' ? 'admin' : 'walk_in',
      createdBy: user.id,
    });
  }
  if (method === 'POST' && match('/admin/appointments/:id/status')) {
    const [id] = match('/admin/appointments/:id/status')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const appointment = state.appointments.find((a) => a.id === id && a.salonId === salon.id);
    if (!appointment) throw new ApiError(404, 'not_found', 'Appointment not found.');
    const status = String(body?.status ?? '');
    if (!['booked', 'confirmed', 'checked_in', 'in_progress', 'completed', 'cancelled', 'no_show'].includes(status)) {
      throw new ApiError(400, 'bad_status', 'That is not a valid status.');
    }
    if (user.role === 'salon_staff' && !['in_progress', 'completed'].includes(status)) {
      throw new ApiError(403, 'forbidden', 'Stylists can only start or complete appointments.');
    }
    const paidAlready = appointment.paymentStatus === 'paid';
    const requestedMethod = ['cash', 'upi_card', 'wallet', 'pay_at_salon'].includes(String(body?.paymentMethod))
      ? (body.paymentMethod as PaymentMethod)
      : appointment.paymentMethod ?? 'cash';
    const method: PaymentMethod = paidAlready && appointment.paymentMethod ? appointment.paymentMethod : requestedMethod;
    const due = Math.max(0, appointment.totalAmount - appointment.paidAmount);
    // Check the wallet before anything changes, so a failed payment leaves the
    // visit exactly as it was.
    if (status === 'completed' && !paidAlready && method === 'wallet' && due > 0) {
      const wallet = ensureWallet(salon.id, appointment.customerId);
      const available = wallet.cashBalance + wallet.bonusBalance;
      if (available < due) {
        throw new ApiError(
          400,
          'insufficient_wallet',
          `Not enough wallet balance. ₹${Math.round(available / 100)} available, ₹${Math.round(due / 100)} due. Choose cash or UPI/card, or ask the customer to top up.`,
        );
      }
    }
    appointment.status = status as Appointment['status'];
    appointment.updatedAt = nowIso();
    if (status === 'completed') {
      if (!paidAlready) {
        if (method === 'wallet') {
          const paidNow = debitWalletFor(salon.id, appointment.customerId, due, 'Visit payment', appointment.id);
          appointment.paidAmount += paidNow;
          appointment.paymentMethod = 'wallet';
          appointment.paymentStatus = appointment.paidAmount >= appointment.totalAmount ? 'paid' : 'partially_paid';
        } else {
          appointment.paidAmount = appointment.totalAmount;
          appointment.paymentMethod = method;
          appointment.paymentStatus = 'paid';
        }
      }
      const t = nowIso();
      if (!state.serviceRecords.some((r) => r.appointmentId === appointment.id)) {
        const record: LServiceRecord = {
          id: newId('srec'),
          salonId: salon.id,
          branchId: appointment.branchId,
          appointmentId: appointment.id,
          customerId: appointment.customerId,
          staffId: appointment.staffId,
          services: appointment.services,
          grossAmount: appointment.subtotal,
          discount: appointment.discount,
          finalAmount: appointment.totalAmount,
          paymentMethod: appointment.paymentMethod ?? 'cash',
          walletAmount: appointment.paymentMethod === 'wallet' ? appointment.paidAmount : 0,
          onlineAmount: 0,
          cashAmount: appointment.paymentMethod === 'wallet' ? 0 : appointment.paidAmount,
          completedAt: t,
          createdAt: t,
        };
        state.serviceRecords.push(record);
        const settings = readSettings(salon.settings);
        if (settings.loyaltyEnabled && appointment.totalAmount > 0) {
          const earned = Math.floor(appointment.totalAmount / 10000) * Math.max(0, settings.loyaltyPointsPerHundred);
          if (earned > 0) {
            const loyalty = loyaltyFor(appointment.customerId);
            state.loyalty[appointment.customerId] = {
              points: loyalty.points + earned,
              lifetimePoints: loyalty.lifetimePoints + earned,
            };
          }
        }
      }
      // Record the completed sale as a payment so Money shows what was collected.
      if (!state.orders.some((o) => o.purpose === 'appointment' && o.referenceId === appointment.id)) {
        state.orders.push({
          id: newId('ord'),
          salonId: salon.id,
          customerId: appointment.customerId,
          customerName: appointment.customerName,
          razorpayOrderId: `local_order_${appointment.id}`,
          paymentId: `local_pay_${appointment.id}`,
          amount: appointment.totalAmount,
          amountPaid: appointment.paidAmount,
          currency: 'INR',
          purpose: 'appointment',
          status: appointment.paidAmount >= appointment.totalAmount ? 'paid' : 'failed',
          mode: 'simulated',
          referenceId: appointment.id,
          receipt: null,
          verifiedAt: t,
          createdAt: t,
          offerId: null,
        });
      }
    }
    if (status === 'cancelled') refundWalletPayment(appointment, 'Cancelled visit refund');
    return { appointment: publicAppointment(appointment) };
  }
  if (method === 'POST' && match('/admin/appointments/:id/no-show')) {
    const [id] = match('/admin/appointments/:id/no-show')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const appointment = state.appointments.find((a) => a.id === id && a.salonId === salon.id);
    if (!appointment) throw new ApiError(404, 'not_found', 'Appointment not found.');
    appointment.status = 'no_show';
    appointment.updatedAt = nowIso();
    return { appointment: publicAppointment(appointment) };
  }
  if (method === 'GET' && match('/admin/appointments/:id')) {
    const [id] = match('/admin/appointments/:id')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const appointment = state.appointments.find((a) => a.id === id && a.salonId === salon.id);
    if (!appointment) throw new ApiError(404, 'not_found', 'Appointment not found.');
    return { appointment: publicAppointment(appointment), timeline: [] };
  }
  if (method === 'GET' && match('/admin/availability')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const ids = (query.serviceIds ?? '').split(',').filter(Boolean);
    const services = state.services.filter((s) => s.salonId === salon.id && ids.includes(s.id));
    const duration = services.reduce((sum, s) => sum + s.durationMinutes, 0) || 30;
    return findSlots(salon.id, query.branchId ?? '', query.date ?? isoDate(), duration, query.staffId ?? null);
  }
  if (method === 'GET' && match('/admin/customers/top')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    return {
      customers: topCustomersFor(salon.id, {
        from: query.from,
        to: query.to,
        limit: query.limit ? Number(query.limit) : 20,
      }),
    };
  }
  if (method === 'GET' && match('/admin/customers')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const search = (query.search ?? '').trim().toLowerCase();
    const limit = query.limit ? Number(query.limit) : 100;
    const rows = customerProfileList(salon.id)
      .filter((c) => !search || c.name.toLowerCase().includes(search) || c.phone.includes(search))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, limit);
    return { customers: rows };
  }
  if (method === 'POST' && match('/admin/customers/:id/consent')) {
    const [id] = match('/admin/customers/:id/consent')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const record = ensureCustomerRecord(salon.id, id!);
    record.marketingConsent = Boolean(body?.marketingConsent);
    return { ok: true };
  }
  if (method === 'POST' && match('/admin/customers/:id/wallet/adjust')) {
    const [id] = match('/admin/customers/:id/wallet/adjust')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const amount = Math.round(Number(body?.amount ?? 0));
    const balanceType: 'cash' | 'bonus' = body?.balanceType === 'bonus' ? 'bonus' : 'cash';
    const reason = String(body?.reason ?? '').trim();
    if (!Number.isFinite(amount) || amount === 0) throw new ApiError(400, 'bad_amount', 'Enter an amount.');
    if (reason.length < 3) throw new ApiError(400, 'bad_reason', 'Write a short reason.');
    if (amount > 0) {
      creditWallet(salon.id, id!, amount, balanceType, 'adjustment', reason, { actorId: user.id });
    } else {
      const wallet = ensureWallet(salon.id, id!);
      const balance = balanceType === 'cash' ? wallet.cashBalance : wallet.bonusBalance;
      if (balance < -amount) throw new ApiError(400, 'insufficient', `Not enough ${balanceType} balance to debit.`);
      if (balanceType === 'cash') wallet.cashBalance += amount;
      else wallet.bonusBalance += amount;
      wallet.totalBalance = wallet.cashBalance + wallet.bonusBalance;
      addTransaction(salon.id, id!, 'adjustment', amount, balanceType, reason, { actorId: user.id });
    }
    const transaction = [...state.transactions].filter((t) => t.customerId === id).slice(-1)[0];
    return { transaction, wallet: walletView(salon.id, id!) };
  }
  if (method === 'GET' && match('/admin/customers/:id')) {
    const [id] = match('/admin/customers/:id')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const record = customerRecord(salon.id, id!);
    if (!record) throw new ApiError(404, 'not_found', 'Customer not found.');
    const wallet = walletView(salon.id, id!);
    const transactions = state.transactions
      .filter((t) => t.salonId === salon.id && t.customerId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const appointments = state.appointments
      .filter((a) => a.salonId === salon.id && a.customerId === id)
      .sort((a, b) => (b.date + b.startTime).localeCompare(a.date + a.startTime));
    const notifications = state.notifications.filter((n) => n.salonId === salon.id && n.customerId === id);
    return {
      profile: profileFor(salon.id, id!),
      wallet,
      appointments,
      transactions,
      rewards: [],
      referrals: [],
      notifications,
      loyalty: loyaltyFor(id!),
    };
  }
  if (method === 'POST' && match('/admin/customers/:id/consent')) return { ok: true };
  if (method === 'GET' && match('/admin/staff')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const rows = state.staff
      .filter((s) => s.salonId === salon.id && (user.role !== 'salon_staff' || s.userId === user.id))
      .map((s) => {
        const u = staffUser(s);
        const branch = state.branches.find((b) => b.id === s.branchId);
        return {
          ...s,
          name: u?.name ?? s.name ?? 'Staff',
          phone: u?.phone ?? '',
          email: u?.email ?? null,
          userStatus: u?.status ?? 'active',
          branchName: branch?.name ?? null,
          attendance: s.attendance ?? [],
        };
      });
    return { staff: rows };
  }
  if (method === 'POST' && match('/admin/staff')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const name = String(body?.name ?? '').trim();
    const phone = normalizePhone(String(body?.phone ?? ''));
    const role: Role = ['salon_owner', 'branch_manager', 'receptionist', 'salon_staff'].includes(body?.role)
      ? body.role
      : 'salon_staff';
    if (name.length < 2) throw new ApiError(400, 'bad_name', 'Enter the staff member’s name.');
    if (phone.length !== 10) throw new ApiError(400, 'bad_phone', 'Enter a 10 digit mobile number.');
    const branchId = body?.branchId ? String(body.branchId) : state.branches.find((b) => b.salonId === salon.id)?.id ?? '';
    const t = nowIso();
    let staffUserRow = state.users.find((u) => u.phone === phone);
    if (!staffUserRow) {
      staffUserRow = {
        id: newId('user'),
        name,
        phone,
        email: null,
        role,
        status: 'active',
        createdAt: t,
        updatedAt: t,
        salonId: salon.id,
        branchIds: branchId ? [branchId] : [],
      };
      state.users.push(staffUserRow);
    } else {
      staffUserRow.name = name || staffUserRow.name;
      staffUserRow.role = role;
      staffUserRow.salonId = salon.id;
      if (branchId) staffUserRow.branchIds = [branchId];
      staffUserRow.status = 'active';
      staffUserRow.updatedAt = t;
    }
    let staffRow = state.staff.find((s) => s.userId === staffUserRow!.id && s.salonId === salon.id);
    if (!staffRow) {
      staffRow = {
        id: newId('staff'),
        salonId: salon.id,
        branchId,
        userId: staffUserRow.id,
        name,
        designation: String(body?.designation ?? 'Stylist'),
        workingHours: fullWeekWorkingHours('10:00', '20:00', []),
        commissionRules: { serviceBps: 0, productBps: 0 },
        status: 'active',
        createdAt: t,
        attendance: [],
      };
      state.staff.push(staffRow);
    }
    return { staff: staffRow };
  }
  if (method === 'POST' && match('/admin/staff/:id/attendance')) {
    const [id] = match('/admin/staff/:id/attendance')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const staffRow = state.staff.find((s) => s.id === id && s.salonId === salon.id);
    if (!staffRow) throw new ApiError(404, 'not_found', 'Staff member not found.');
    const date = String(body?.date ?? isoDate());
    const status = String(body?.status ?? 'present');
    staffRow.attendance = [...(staffRow.attendance ?? []).filter((a) => a.date !== date), { date, status }];
    return { ok: true };
  }
  if (method === 'PATCH' && match('/admin/staff/:id')) {
    const [id] = match('/admin/staff/:id')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const staffRow = state.staff.find((s) => s.id === id && s.salonId === salon.id);
    if (!staffRow) throw new ApiError(404, 'not_found', 'Staff member not found.');
    if (body?.designation !== undefined) staffRow.designation = String(body.designation);
    if (body?.status !== undefined) staffRow.status = body.status === 'inactive' ? 'inactive' : 'active';
    if (body?.branchId !== undefined) staffRow.branchId = String(body.branchId);
    return { staff: staffRow };
  }
  if (method === 'GET' && match('/admin/services')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const services = state.services
      .filter((s) => s.salonId === salon.id)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      .map((s) => {
        const rows = state.serviceRecords.filter((r) => r.salonId === salon.id && r.services.some((x) => x.serviceId === s.id));
        const revenue = rows.reduce((sum, r) => sum + r.finalAmount, 0);
        return { ...s, completions: rows.length, revenue };
      });
    return { services };
  }
  if (method === 'POST' && match('/admin/services')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const name = String(body?.name ?? '').trim();
    const category = String(body?.category ?? '').trim();
    const price = Math.round(Number(body?.price ?? 0));
    const durationMinutes = Math.round(Number(body?.durationMinutes ?? 0));
    if (name.length < 2) throw new ApiError(400, 'bad_name', 'Give the service a name.');
    if (category.length < 2) throw new ApiError(400, 'bad_category', 'Give it a category.');
    if (!Number.isFinite(price) || price <= 0) throw new ApiError(400, 'bad_price', 'Enter the price.');
    if (!Number.isFinite(durationMinutes) || durationMinutes < 5) throw new ApiError(400, 'bad_duration', 'Duration must be at least 5 minutes.');
    const service: LService = {
      id: newId('svc'),
      salonId: salon.id,
      name,
      category,
      description: String(body?.description ?? ''),
      price,
      durationMinutes,
      active: body?.active !== false,
      imageEmoji: String(body?.imageEmoji ?? '✂️'),
      createdAt: nowIso(),
      sortOrder: state.services.filter((s) => s.salonId === salon.id).length,
    };
    state.services.push(service);
    return { service };
  }
  if (method === 'PATCH' && match('/admin/services/:id')) {
    const [id] = match('/admin/services/:id')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const service = state.services.find((s) => s.id === id && s.salonId === salon.id);
    if (!service) throw new ApiError(404, 'not_found', 'Service not found.');
    if (body?.name !== undefined) service.name = String(body.name).trim();
    if (body?.category !== undefined) service.category = String(body.category).trim();
    if (body?.description !== undefined) service.description = String(body.description);
    if (body?.price !== undefined) service.price = Math.round(Number(body.price));
    if (body?.durationMinutes !== undefined) service.durationMinutes = Math.round(Number(body.durationMinutes));
    if (body?.imageEmoji !== undefined) service.imageEmoji = String(body.imageEmoji);
    if (body?.active !== undefined) service.active = Boolean(body.active);
    return { service };
  }
  if (method === 'GET' && match('/admin/branches')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const branches = state.branches
      .filter((b) => b.salonId === salon.id)
      .map((b) => {
        const staffCount = state.staff.filter((s) => s.branchId === b.id && s.status === 'active').length;
        const records = state.serviceRecords.filter((r) => r.branchId === b.id);
        const appts = state.appointments.filter((a) => a.branchId === b.id);
        return {
          ...b,
          staffCount,
          revenue: records.reduce((sum, r) => sum + r.finalAmount, 0),
          customers: new Set(records.map((r) => r.customerId)).size,
          appointments: appts.length,
          holidays: state.holidays.filter((h) => h.branchId === b.id).map((h) => ({ id: h.id, date: h.date, reason: h.reason })),
        };
      });
    return { branches };
  }
  if (method === 'POST' && match('/admin/branches')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const name = String(body?.name ?? '').trim();
    const address = String(body?.address ?? '').trim();
    if (name.length < 2 || address.length < 4) throw new ApiError(400, 'bad_branch', 'A branch needs a name and an address.');
    const hours = fullWeekHours('10:00', '21:00', [0]);
    const branch: Branch = {
      id: newId('branch'),
      salonId: salon.id,
      name,
      address,
      contact: body?.contact ? String(body.contact).trim() : null,
      status: 'active',
      openingHours: body?.openingHours ?? hours,
      timezone: 'Asia/Kolkata',
      createdAt: nowIso(),
    };
    state.branches.push(branch);
    const owner = findUser(salon.ownerId);
    if (owner && !owner.branchIds.includes(branch.id)) owner.branchIds = [...owner.branchIds, branch.id];
    return { branch };
  }
  if (method === 'POST' && match('/admin/branches/:id/holidays')) {
    const [id] = match('/admin/branches/:id/holidays')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const branch = state.branches.find((b) => b.id === id && b.salonId === salon.id);
    if (!branch) throw new ApiError(404, 'not_found', 'Branch not found.');
    const date = String(body?.date ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ApiError(400, 'bad_date', 'Write the date as 2026-08-26.');
    state.holidays = state.holidays.filter((h) => !(h.branchId === branch.id && h.date === date));
    state.holidays.push({ id: newId('hol'), branchId: branch.id, date, reason: body?.reason ? String(body.reason) : 'Salon holiday' });
    return { ok: true };
  }
  if (method === 'PATCH' && match('/admin/branches/:id')) {
    const [id] = match('/admin/branches/:id')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const branch = state.branches.find((b) => b.id === id && b.salonId === salon.id);
    if (!branch) throw new ApiError(404, 'not_found', 'Branch not found.');
    if (body?.name !== undefined) branch.name = String(body.name).trim();
    if (body?.address !== undefined) branch.address = String(body.address).trim();
    if (body?.contact !== undefined) branch.contact = body.contact ? String(body.contact) : null;
    if (body?.status !== undefined) branch.status = body.status === 'inactive' ? 'inactive' : 'active';
    if (body?.openingHours !== undefined) branch.openingHours = body.openingHours;
    return { branch };
  }
  if (method === 'GET' && match('/admin/settings')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    return {
      salon: { ...salon, settings: readSettings(salon.settings) },
      integrations: localFlags,
      payments: { mode: 'simulated' },
      refundPolicy:
        'Wallet-funded cancellations are refunded to the wallet in full. Online payments are refunded after owner approval. Promotional bonus is never refunded as cash.',
    };
  }
  if (method === 'PATCH' && match('/admin/settings')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    if (!hasPermission(user.role, 'salon.settings.manage')) {
      throw new ApiError(403, 'forbidden', 'Only the salon owner can change settings.');
    }
    if (body?.name !== undefined) salon.name = String(body.name).trim();
    if (body?.address !== undefined) salon.address = String(body.address).trim();
    if (body?.contact !== undefined) salon.contact = body.contact ? String(body.contact) : null;
    const settings = readSettings(salon.settings);
    if (Array.isArray(body?.spendingOrder) && body.spendingOrder.length) {
      settings.spendingOrder = body.spendingOrder.filter((x: string) => x === 'bonus' || x === 'cash');
    }
    if (body?.bonusExpiryDays !== undefined) settings.bonusExpiryDays = body.bonusExpiryDays === null ? null : Number(body.bonusExpiryDays);
    if (body?.slotGranularityMinutes !== undefined) settings.slotGranularityMinutes = Number(body.slotGranularityMinutes);
    if (body?.loyaltyEnabled !== undefined) settings.loyaltyEnabled = Boolean(body.loyaltyEnabled);
    if (body?.loyaltyPointsPerHundred !== undefined) settings.loyaltyPointsPerHundred = Number(body.loyaltyPointsPerHundred);
    if (body?.googlePlaceId !== undefined) settings.googlePlaceId = body.googlePlaceId ? String(body.googlePlaceId).trim() : null;
    salon.settings = settings;
    salon.updatedAt = nowIso();
    return { ok: true, salon: { ...salon, settings } };
  }
  if (method === 'GET' && match('/admin/reviews')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    return reviewsResponse(salon.id, query.limit ? Number(query.limit) : 200);
  }
  if (method === 'GET' && match('/admin/offers')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    return {
      rechargeOffers: state.rechargeOffers.filter((o) => o.salonId === salon.id).sort((a, b) => a.sortOrder - b.sortOrder),
      coupons: state.coupons.filter((c) => c.salonId === salon.id).sort((a, b) => a.code.localeCompare(b.code)),
    };
  }
  if (method === 'POST' && match('/admin/offers/recharge')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const payAmount = Math.round(Number(body?.payAmount ?? 0));
    const bonusAmount = Math.max(0, Math.round(Number(body?.bonusAmount ?? 0)));
    if (!Number.isFinite(payAmount) || payAmount <= 0) throw new ApiError(400, 'bad_amount', 'Enter what the customer pays.');
    const offer: RechargeOffer = {
      id: newId('offer'),
      salonId: salon.id,
      payAmount,
      bonusAmount,
      totalValue: payAmount + bonusAmount,
      label: String(body?.label ?? '').trim() || `Pay ₹${Math.round(payAmount / 100)} get ₹${Math.round((payAmount + bonusAmount) / 100)}`,
      active: body?.active !== false,
      sortOrder: state.rechargeOffers.filter((o) => o.salonId === salon.id).length,
    };
    state.rechargeOffers.push(offer);
    return { offer };
  }
  if (method === 'PATCH' && match('/admin/offers/recharge/:id')) {
    const [id] = match('/admin/offers/recharge/:id')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const offer = state.rechargeOffers.find((o) => o.id === id && o.salonId === salon.id);
    if (!offer) throw new ApiError(404, 'not_found', 'Offer not found.');
    if (body?.payAmount !== undefined) offer.payAmount = Math.round(Number(body.payAmount));
    if (body?.bonusAmount !== undefined) offer.bonusAmount = Math.round(Number(body.bonusAmount));
    if (body?.label !== undefined) offer.label = String(body.label);
    if (body?.active !== undefined) offer.active = Boolean(body.active);
    offer.totalValue = offer.payAmount + offer.bonusAmount;
    return { offer };
  }
  if (method === 'POST' && match('/admin/coupons')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const code = String(body?.code ?? '').trim().toUpperCase();
    if (code.length < 3) throw new ApiError(400, 'bad_code', 'Coupon codes need at least 3 characters.');
    if (state.coupons.some((c) => c.salonId === salon.id && c.code.toUpperCase() === code)) {
      throw new ApiError(409, 'duplicate', 'That coupon code already exists.');
    }
    const type: 'percent' | 'flat' = body?.type === 'flat' ? 'flat' : 'percent';
    const value = Math.round(Number(body?.value ?? 0));
    if (!Number.isFinite(value) || value <= 0) throw new ApiError(400, 'bad_value', 'Enter the discount value.');
    const coupon: LCoupon = {
      id: newId('cpn'),
      salonId: salon.id,
      code,
      type,
      value,
      minAmount: Math.max(0, Math.round(Number(body?.minAmount ?? 0))),
      maxDiscount: body?.maxDiscount ? Math.round(Number(body.maxDiscount)) : null,
      description: String(body?.description ?? `${type === 'percent' ? `${value}% off` : `₹${Math.round(value / 100)} off`}`),
      active: body?.active !== false,
      startAt: String(body?.startAt ?? isoDate()),
      endAt: String(body?.endAt ?? addDays(isoDate(), 30)),
      usedCount: 0,
      usageLimit: body?.usageLimit ? Math.round(Number(body.usageLimit)) : null,
    };
    state.coupons.push(coupon);
    return { coupon };
  }
  if (method === 'PATCH' && match('/admin/coupons/:id')) {
    const [id] = match('/admin/coupons/:id')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const coupon = state.coupons.find((c) => c.id === id && c.salonId === salon.id);
    if (!coupon) throw new ApiError(404, 'not_found', 'Coupon not found.');
    if (body?.active !== undefined) coupon.active = Boolean(body.active);
    if (body?.description !== undefined) coupon.description = String(body.description);
    if (body?.value !== undefined) coupon.value = Math.round(Number(body.value));
    if (body?.minAmount !== undefined) coupon.minAmount = Math.round(Number(body.minAmount));
    if (body?.maxDiscount !== undefined) coupon.maxDiscount = body.maxDiscount ? Math.round(Number(body.maxDiscount)) : null;
    if (body?.endAt !== undefined) coupon.endAt = String(body.endAt);
    if (body?.usageLimit !== undefined) coupon.usageLimit = body.usageLimit ? Math.round(Number(body.usageLimit)) : null;
    return { coupon };
  }
  if (method === 'GET' && match('/admin/referrals')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const stats = referralStats();
    stats.config = readSettings(salon.settings).referral;
    return { ...stats, mode: 'local' };
  }
  if (method === 'PATCH' && match('/admin/referrals/config')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const settings = readSettings(salon.settings);
    const next = { ...settings.referral };
    if (body?.referrerReward !== undefined) next.referrerReward = Math.max(0, Math.round(Number(body.referrerReward)));
    if (body?.refereeReward !== undefined) next.refereeReward = Math.max(0, Math.round(Number(body.refereeReward)));
    if (body?.maxRewardsPerMonth !== undefined) next.maxRewardsPerMonth = Math.max(0, Math.round(Number(body.maxRewardsPerMonth)));
    if (body?.requireFirstPaidVisit !== undefined) next.requireFirstPaidVisit = Boolean(body.requireFirstPaidVisit);
    salon.settings = { ...settings, referral: next };
    return { config: next };
  }
  if (method === 'POST' && match('/admin/refunds')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const customerId = String(body?.customerId ?? '');
    const amount = Math.round(Number(body?.amount ?? 0));
    const reason = String(body?.reason ?? '').trim();
    if (!customerRecord(salon.id, customerId)) throw new ApiError(404, 'not_found', 'Customer not found.');
    if (!Number.isFinite(amount) || amount <= 0) throw new ApiError(400, 'bad_amount', 'Enter a refund amount.');
    if (reason.length < 3) throw new ApiError(400, 'bad_reason', 'Write a reason.');
    const wallet = creditWallet(salon.id, customerId, amount, 'cash', 'refund', reason, {
      referenceId: body?.paymentOrderId ? String(body.paymentOrderId) : null,
      actorId: user.id,
    });
    const tx = state.transactions[state.transactions.length - 1];
    const refund: LRefund = {
      id: newId('ref'),
      salonId: salon.id,
      paymentOrderId: body?.paymentOrderId ? String(body.paymentOrderId) : '',
      appointmentId: body?.appointmentId ? String(body.appointmentId) : null,
      customerId,
      amount,
      reason,
      status: 'processed',
      actorId: user.id,
      walletTransactionId: tx?.id ?? null,
      createdAt: nowIso(),
    };
    state.refunds.push(refund);
    return {
      refund: { ...refund, customerName: findUser(customerId)?.name ?? 'Client' },
      wallet,
      status: 'processed',
      note: 'Refund credited to the customer wallet',
    };
  }
  if (method === 'GET' && match('/admin/reminders')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const settings = state.reminderSettings[salon.id] ?? {
      enabled: true,
      stages: ['day7', 'day14', 'day30'],
      channels: ['whatsapp', 'push'],
      intervals: { day7: 7, day14: 14, day30: 30, appointment: 0 },
    };
    const notifications = state.notifications
      .filter((n) => n.salonId === salon.id)
      .sort((a, b) => b.scheduledAt.localeCompare(a.scheduledAt))
      .map((n) => ({ ...n, customerName: findUser(n.customerId)?.name ?? 'Client' }));
    return {
      settings,
      templates: readSettings(salon.settings).templates,
      notifications,
      stats: reminderStats(),
      mode: 'local',
      integrations: localFlags,
    };
  }
  if (method === 'PATCH' && match('/admin/reminders/settings')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const current = state.reminderSettings[salon.id] ?? {
      enabled: true,
      stages: ['day7', 'day14', 'day30'],
      channels: ['whatsapp', 'push'],
      intervals: { day7: 7, day14: 14, day30: 30, appointment: 0 },
    };
    const next: LReminderSettings = {
      enabled: body?.enabled !== undefined ? Boolean(body.enabled) : current.enabled,
      stages: Array.isArray(body?.stages) ? body.stages.map(String) : current.stages,
      channels: Array.isArray(body?.channels) ? body.channels.map(String) : current.channels,
      intervals: body?.intervals && typeof body.intervals === 'object' ? body.intervals : current.intervals,
    };
    state.reminderSettings[salon.id] = next;
    return { ok: true, settings: next };
  }
  if (method === 'PATCH' && match('/admin/reminders/templates')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const settings = readSettings(salon.settings);
    salon.settings = { ...settings, templates: { ...settings.templates, ...(body ?? {}) } };
    return { ok: true };
  }
  if (method === 'POST' && match('/admin/reminders/run')) {
    requireVendor();
    return { ok: true, result: { queued: 0, delivered: 0, note: 'No messaging provider is connected on this phone. Nothing was sent.' } };
  }
  if (method === 'POST' && match('/admin/reminders/:id/retry')) {
    requireVendor();
    return { ok: true };
  }
  if (method === 'GET' && match('/admin/payments')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const orders = [...state.orders]
      .filter((o) => o.salonId === salon.id)
      .filter((o) => (query.status ? o.status === query.status : true))
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      .slice(0, query.limit ? Number(query.limit) : 200)
      .map((o) => ({ ...o, customerName: findUser(o.customerId)?.name ?? 'Client' }));
    const refunds = [...state.refunds]
      .filter((r) => r.salonId === salon.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => ({ ...r, customerName: findUser(r.customerId)?.name ?? 'Client' }));
    return { orders, refunds, mode: 'simulated', summary: orderSummary(salon.id) };
  }
  if (method === 'GET' && match('/admin/wallet')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const ledger = walletLedger(salon.id);
    const transactions = ledger.transactions
      .filter((t) => (query.customerId ? t.customerId === query.customerId : true))
      .filter((t) => (query.type ? t.type === query.type : true))
      .filter((t) => (query.balanceType ? t.balanceType === query.balanceType : true))
      .slice(0, query.limit ? Number(query.limit) : 300);
    return { transactions, liabilities: ledger.liabilities, recentRecharges: ledger.recentRecharges };
  }
  if (method === 'GET' && match('/admin/audit')) return { logs: [] };
  if (method === 'GET' && match('/admin/users')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const related = state.users.filter(
      (u) =>
        u.id === salon.ownerId ||
        (u.salonId === salon.id) ||
        state.staff.some((s) => s.userId === u.id && s.salonId === salon.id),
    );
    const unique = Array.from(new Map(related.map((u) => [u.id, u])).values());
    const rows = unique
      .sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name))
      .map((u) => ({
        id: u.id,
        name: u.name,
        phone: u.phone,
        email: u.email,
        role: u.role,
        status: u.status,
        createdAt: u.createdAt,
        branchNames:
          (u.branchIds ?? [])
            .map((bid) => state.branches.find((b) => b.id === bid)?.name)
            .filter(Boolean)
            .join(', ') || 'all branches',
        activeSessions: u.id === state.sessionUserId ? 1 : 0,
      }));
    return { users: rows };
  }
  if (method === 'PATCH' && match('/admin/users/:id')) {
    const [id] = match('/admin/users/:id')!;
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const target = findUser(id!);
    if (!target) throw new ApiError(404, 'not_found', 'User not found.');
    if (body?.status !== undefined) target.status = body.status === 'active' ? 'active' : 'deactivated';
    if (body?.role !== undefined && ['salon_owner', 'branch_manager', 'receptionist', 'salon_staff', 'customer'].includes(body.role)) {
      target.role = body.role as Role;
      if (target.role !== 'customer') target.salonId = salon.id;
      if (target.role === 'salon_staff' && !state.staff.some((s) => s.userId === target.id && s.salonId === salon.id)) {
        const branchId = state.branches.find((b) => b.salonId === salon.id)?.id ?? '';
        state.staff.push({
          id: newId('staff'),
          salonId: salon.id,
          branchId,
          userId: target.id,
          name: target.name,
          designation: 'Stylist',
          workingHours: fullWeekWorkingHours('10:00', '20:00', []),
          commissionRules: { serviceBps: 0, productBps: 0 },
          status: 'active',
          createdAt: nowIso(),
          attendance: [],
        });
      }
      if (target.role === 'customer') {
        target.salonId = salon.id;
        ensureCustomerRecord(salon.id, target.id);
        ensureWallet(salon.id, target.id);
      }
    }
    if (Array.isArray(body?.branchIds)) target.branchIds = body.branchIds.map(String);
    target.updatedAt = nowIso();
    return { user: target };
  }
  if (method === 'GET' && match('/admin/reports/revenue')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    const from = query.from ?? addDays(isoDate(), -30);
    const to = query.to ?? isoDate();
    return { report: revenueReport(salon.id, from, to, query.branchId) };
  }
  if (method === 'GET' && match('/admin/reports/retention')) {
    const user = requireVendor();
    const salon = salonForUser(user)!;
    return { report: retentionReport(salon.id) };
  }

  /* ---------------- Platform ---------------- */
  if (method === 'GET' && match('/platform/overview')) {
    requirePlatform();
    const appointments = state.appointments;
    const today = isoDate();
    return {
      metrics: {
        salons: state.salons.length,
        activeSalons: state.salons.filter((s) => s.status === 'active').length,
        suspendedSalons: state.salons.filter((s) => s.status === 'suspended').length,
        vendors: state.users.filter((u) => u.role === 'salon_owner').length,
        clients: state.users.filter((u) => u.role === 'customer').length,
        appointments: appointments.length,
        todayAppointments: appointments.filter((a) => a.date === today).length,
        completedValue: state.serviceRecords.reduce((sum, r) => sum + r.finalAmount, 0),
      },
      recentSalons: [...state.salons].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5).map(platformSummary),
      recentAudit: [],
    };
  }
  if (method === 'GET' && match('/platform/salons')) {
    requirePlatform();
    const search = (query.q ?? '').trim().toLowerCase();
    const status = query.status;
    const rows = state.salons
      .filter((s) => (status === 'active' || status === 'suspended' ? s.status === status : true))
      .map(platformSummary)
      .filter(
        (s) =>
          !search ||
          s.name.toLowerCase().includes(search) ||
          (s.owner?.name.toLowerCase().includes(search) ?? false) ||
          (s.owner?.phone.includes(search) ?? false),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { salons: rows };
  }
  if (method === 'POST' && match('/platform/salons')) {
    requirePlatform();
    const name = String(body?.name ?? '').trim();
    const address = String(body?.address ?? '').trim();
    const ownerName = String(body?.ownerName ?? '').trim();
    const ownerPhone = normalizePhone(String(body?.ownerPhone ?? ''));
    if (name.length < 2) throw new ApiError(400, 'bad_name', 'Enter the salon name.');
    if (address.length < 4) throw new ApiError(400, 'bad_address', 'Enter the salon address.');
    if (ownerName.length < 2) throw new ApiError(400, 'bad_owner', 'Enter the owner name.');
    if (ownerPhone.length !== 10) throw new ApiError(400, 'bad_phone', 'Enter the owner’s 10 digit mobile number.');
    const existing = state.users.find((u) => u.phone === ownerPhone);
    if (existing) {
      throw new ApiError(
        409,
        'phone_in_use',
        existing.role === 'salon_owner'
          ? 'That mobile number already belongs to a salon owner.'
          : 'That mobile number already belongs to another account. Use a different number for the owner.',
      );
    }
    const created = insertSalon({
      name,
      address,
      contact: body?.contact ? String(body.contact).trim() : null,
      ownerName,
      ownerPhone,
      branchName: body?.branchName,
      plan: ['trial', 'growth', 'pro'].includes(body?.plan) ? body.plan : 'trial',
      existingOwner: null,
    });
    return platformDetail(created.salon);
  }
  if (method === 'GET' && match('/platform/salons/:id')) {
    const [id] = match('/platform/salons/:id')!;
    requirePlatform();
    const salon = state.salons.find((s) => s.id === id);
    if (!salon) throw new ApiError(404, 'not_found', 'Salon not found.');
    return platformDetail(salon);
  }
  if (method === 'PATCH' && match('/platform/salons/:id')) {
    const [id] = match('/platform/salons/:id')!;
    requirePlatform();
    const salon = state.salons.find((s) => s.id === id);
    if (!salon) throw new ApiError(404, 'not_found', 'Salon not found.');
    if (body?.name !== undefined) salon.name = String(body.name).trim();
    if (body?.address !== undefined) salon.address = String(body.address).trim();
    if (body?.contact !== undefined) salon.contact = body.contact ? String(body.contact) : null;
    if (body?.status === 'active' || body?.status === 'suspended') salon.status = body.status;
    if (['trial', 'growth', 'pro'].includes(body?.plan)) salon.plan = body.plan;
    salon.updatedAt = nowIso();
    return platformDetail(salon);
  }
  if (method === 'GET' && match('/platform/vendors')) {
    requirePlatform();
    const search = (query.q ?? '').trim().toLowerCase();
    const vendors = state.users
      .filter((u) => u.role === 'salon_owner')
      .map((u) => {
        const salon = state.salons.find((s) => s.id === u.salonId) ?? state.salons.find((s) => s.ownerId === u.id) ?? null;
        return {
          id: u.id,
          name: u.name,
          phone: u.phone,
          email: u.email,
          userStatus: u.status,
          createdAt: u.createdAt,
          salonId: salon?.id ?? null,
          salonName: salon?.name ?? null,
          salonStatus: salon?.status ?? null,
          plan: salon?.plan ?? null,
          staffCount: salon ? state.staff.filter((s) => s.salonId === salon.id && s.status === 'active').length : 0,
          customerCount: salon ? state.customers.filter((c) => c.salonId === salon.id).length : 0,
        };
      })
      .filter((v) => !search || v.name.toLowerCase().includes(search) || v.phone.includes(search) || (v.salonName ?? '').toLowerCase().includes(search))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { vendors };
  }
  if (method === 'GET' && match('/platform/audit')) {
    requirePlatform();
    return { audit: [] };
  }

  throw new ApiError(404, 'not_found', `Local mode does not handle ${method} ${normalized}`);
}

/* ------------------------------------------------------------------ */
/* Public entry                                                        */
/* ------------------------------------------------------------------ */

export async function localRequest(fullPath: string, method: string, body?: unknown): Promise<unknown> {
  await ensureLoaded();
  const { pathname, query } = parsePath(fullPath);
  const result = route((method || 'GET').toUpperCase(), pathname, query, body);
  await persist();
  return result;
}

export async function localSignOut(): Promise<void> {
  await ensureLoaded();
  state.sessionUserId = null;
  await persist();
}
