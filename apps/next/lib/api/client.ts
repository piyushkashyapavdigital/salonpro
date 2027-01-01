import { localRequest, localSignOut } from '../engine/local';
import { ApiError } from '../engine/apiError';

export { ApiError };

export const qs = (params: Record<string, string | number | boolean | undefined | null>): string => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return entries.length ? `?${entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&')}` : '';
};

export function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  return localRequest(path, options.method ?? 'GET', options.body) as Promise<T>;
}

export async function signOutLocal(): Promise<void> {
  await localSignOut();
}
