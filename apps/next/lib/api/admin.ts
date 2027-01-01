import { api, qs } from './client';
import type * as T from '../engine/types';
import type { Appointment, Coupon, RechargeOffer, Service, Staff, Wallet, WalletTransaction } from '@salonpro/shared';

export const adminApi = {
  me: () => api<T.AdminMeResponse>('/admin/me'),
  overview: (date?: string) => api<T.AdminOverviewResponse>(`/admin/overview${qs({ date })}`),
  appointments: (params: { date?: string; from?: string; to?: string; status?: string } = {}) =>
    api<T.AdminAppointmentsResponse>(`/admin/appointments${qs(params)}`),
  appointment: (id: string) => api<{ appointment: Appointment }>(`/admin/appointments/${id}`),
  availability: (params: { branchId: string; date: string; serviceIds: string[] }) =>
    api<T.AvailabilityResponse>(`/admin/availability${qs({ ...params, serviceIds: params.serviceIds.join(',') })}`),
  createAppointment: (body: {
    branchId: string;
    serviceIds: string[];
    date: string;
    startTime: string;
    staffId?: string | null;
    customerId?: string;
    customerName?: string;
    customerPhone?: string;
    notes?: string | null;
    paymentPreference?: 'wallet' | 'pay_at_salon' | 'cash';
    bookingSource?: 'app' | 'walk_in' | 'admin';
  }) => api<T.BookingResponse>('/admin/appointments', { method: 'POST', body }),
  setAppointmentStatus: (
    id: string,
    body: { status: string; reason?: string; paymentMethod?: 'wallet' | 'online' | 'pay_at_salon' | 'cash' | 'upi_card' },
  ) => api<{ appointment: Appointment }>(`/admin/appointments/${id}/status`, { method: 'POST', body }),
  markNoShow: (id: string) => api<{ appointment: Appointment }>(`/admin/appointments/${id}/no-show`, { method: 'POST', body: {} }),
  customers: (params: { search?: string; limit?: number } = {}) =>
    api<T.AdminCustomersResponse>(`/admin/customers${qs(params)}`),
  customer: (id: string) =>
    api<{
      profile: T.CustomerProfile;
      wallet: Wallet | null;
      appointments: Appointment[];
      transactions: WalletTransaction[];
      loyalty: { points: number; lifetimePoints: number } | null;
    }>(`/admin/customers/${id}`),
  adjustWallet: (id: string, body: { amount: number; balanceType: 'cash' | 'bonus'; reason: string }) =>
    api<{ transaction: WalletTransaction; wallet: Wallet }>(`/admin/customers/${id}/wallet/adjust`, { method: 'POST', body }),
  staff: () => api<T.AdminStaffResponse>('/admin/staff'),
  createStaff: (body: Record<string, unknown>) => api<{ staff: Staff }>('/admin/staff', { method: 'POST', body }),
  updateStaff: (id: string, body: Record<string, unknown>) => api<{ staff: Staff }>(`/admin/staff/${id}`, { method: 'PATCH', body }),
  markAttendance: (id: string, body: { date: string; status: 'present' | 'absent' | 'leave' | 'half_day' }) =>
    api<{ ok: true }>(`/admin/staff/${id}/attendance`, { method: 'POST', body }),
  services: () => api<T.AdminServicesResponse>('/admin/services'),
  createService: (body: Record<string, unknown>) => api<{ service: Service }>('/admin/services', { method: 'POST', body }),
  updateService: (id: string, body: Record<string, unknown>) =>
    api<{ service: Service }>(`/admin/services/${id}`, { method: 'PATCH', body }),
  branches: () => api<T.AdminBranchesResponse>('/admin/branches'),
  settings: () => api<T.AdminSettingsResponse>('/admin/settings'),
  updateSettings: (body: Record<string, unknown>) => api<{ ok: true }>('/admin/settings', { method: 'PATCH', body }),
  reviews: () => api<T.AdminReviewsResponse>('/admin/reviews'),
  offers: () => api<T.AdminOffersResponse>('/admin/offers'),
  createRechargeOffer: (body: Record<string, unknown>) =>
    api<{ offer: RechargeOffer }>('/admin/offers/recharge', { method: 'POST', body }),
  updateRechargeOffer: (id: string, body: Record<string, unknown>) =>
    api<{ offer: RechargeOffer }>(`/admin/offers/recharge/${id}`, { method: 'PATCH', body }),
  createCoupon: (body: Record<string, unknown>) => api<{ coupon: Coupon }>('/admin/coupons', { method: 'POST', body }),
  updateCoupon: (id: string, body: Record<string, unknown>) =>
    api<{ coupon: Coupon }>(`/admin/coupons/${id}`, { method: 'PATCH', body }),
  payments: () => api<T.AdminPaymentsResponse>('/admin/payments?limit=200'),
  wallet: () => api<T.AdminWalletResponse>('/admin/wallet?limit=100'),
  reminders: () => api<T.AdminRemindersResponse>('/admin/reminders'),
  runReminders: () => api<{ ok: true; result: unknown }>('/admin/reminders/run', { method: 'POST' }),
  updateReminderSettings: (body: Record<string, unknown>) =>
    api<{ ok: true }>('/admin/reminders/settings', { method: 'PATCH', body }),
  updateReminderTemplates: (body: Record<string, string>) =>
    api<{ ok: true }>('/admin/reminders/templates', { method: 'PATCH', body }),
  revenueReport: (params: { from: string; to: string }) =>
    api<T.RevenueReportResponse>(`/admin/reports/revenue${qs(params)}`),
  retentionReport: () => api<T.RetentionReportResponse>('/admin/reports/retention'),
  refunds: (body: { customerId: string; amount: number; reason: string; paymentOrderId?: string }) =>
    api<{ ok: true }>('/admin/refunds', { method: 'POST', body }),
};
