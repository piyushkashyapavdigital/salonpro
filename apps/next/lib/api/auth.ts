import { api } from './client';
import type * as T from '../engine/types';
import type { Role, SessionUser, Wallet } from '@salonpro/shared';

export const authApi = {
  localLogin: (body: { role: Role; phone: string; name?: string }) =>
    api<T.SessionResponse>('/auth/local-login', { method: 'POST', body }),
  registerSalon: (body: {
    name: string;
    address: string;
    contact?: string | null;
    ownerName: string;
    ownerPhone: string;
    branchName?: string;
    plan?: 'trial' | 'growth' | 'pro';
  }) => api<T.SessionResponse>('/auth/register-salon', { method: 'POST', body }),
  me: () => api<{ user: SessionUser; wallet: Wallet | null }>('/auth/me'),
};
