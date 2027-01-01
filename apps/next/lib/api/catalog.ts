import { api, qs } from './client';
import type * as T from '../engine/types';
import type { Branch, Service } from '@salonpro/shared';

export const catalogApi = {
  services: () => api<{ services: Service[]; categories: string[] }>('/catalog/services'),
  branches: () => api<{ branches: Branch[] }>('/catalog/branches'),
  validateCoupon: (body: { code: string; amount: number }) =>
    api<{ code: string; discount: number; description: string }>('/catalog/coupons/validate', { method: 'POST', body }),
  availability: (params: { branchId: string; date: string; serviceIds: string[] }) =>
    api<T.AvailabilityResponse>(`/catalog/availability${qs({ ...params, serviceIds: params.serviceIds.join(',') })}`),
};
