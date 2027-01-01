import { api, qs } from './client';
import type * as T from '../engine/types';

export const platformApi = {
  overview: () => api<T.PlatformOverviewResponse>('/platform/overview'),
  salons: (params: { status?: string; q?: string } = {}) => api<T.PlatformSalonsResponse>(`/platform/salons${qs(params)}`),
  salon: (id: string) => api<T.PlatformSalonDetailResponse>(`/platform/salons/${encodeURIComponent(id)}`),
  createSalon: (body: T.PlatformCreateSalonInput) =>
    api<T.PlatformSalonDetailResponse>('/platform/salons', { method: 'POST', body }),
  updateSalon: (id: string, body: { status?: 'active' | 'suspended'; plan?: 'trial' | 'growth' | 'pro'; name?: string }) =>
    api<T.PlatformSalonDetailResponse>(`/platform/salons/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  vendors: (params: { q?: string } = {}) => api<T.PlatformVendorsResponse>(`/platform/vendors${qs(params)}`),
};
