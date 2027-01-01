import { api } from './client';
import type * as T from '../engine/types';
import type { Appointment } from '@salonpro/shared';

export const customerApi = {
  home: () => api<T.HomeResponse>('/customer/home'),
  profile: () => api<T.ProfileResponse>('/customer/profile'),
  updateProfile: (body: { name?: string; email?: string; birthday?: string | null }) =>
    api<{ ok: true }>('/customer/profile', { method: 'PATCH', body }),
  updatePreferences: (body: {
    whatsappConsent?: boolean;
    pushEnabled?: boolean;
    promotionalConsent?: boolean;
  }) => api<{ ok: true }>('/customer/preferences', { method: 'PATCH', body }),
  bookings: () => api<T.BookingsResponse>('/customer/bookings'),
  booking: (id: string) => api<{ appointment: Appointment }>(`/customer/bookings/${id}`),
  book: (body: {
    branchId: string;
    serviceIds: string[];
    date: string;
    startTime: string;
    staffId?: string | null;
    couponCode?: string | null;
    notes?: string | null;
    paymentPreference?: 'wallet' | 'pay_at_salon';
  }) => api<T.BookingResponse>('/customer/bookings', { method: 'POST', body }),
  cancel: (id: string, reason?: string) =>
    api<{ appointment: Appointment }>(`/customer/bookings/${id}/cancel`, { method: 'POST', body: { reason } }),
  reschedule: (id: string, body: { date: string; startTime: string; staffId?: string }) =>
    api<{ appointment: Appointment }>(`/customer/bookings/${id}/reschedule`, { method: 'POST', body }),
  wallet: () => api<T.WalletResponse>('/customer/wallet'),
  offers: () => api<T.OffersResponse>('/customer/offers'),
  reviewLink: (appointmentId: string) =>
    api<T.ReviewLinkResponse>('/customer/reviews/link', { method: 'POST', body: { appointmentId } }),
  submitReview: (body: { appointmentId: string; rating: number; message?: string }) =>
    api<{ ok: true }>('/customer/reviews', { method: 'POST', body }),
};
