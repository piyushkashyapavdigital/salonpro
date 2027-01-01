'use client';

import { useCallback } from 'react';
import { useQuery, type QueryKey } from '@tanstack/react-query';
import { errorText } from './session';

export interface ApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * Reads workspace data through the shared query cache.
 *
 * The key is explicit so two screens reading the same record share one
 * request, and so a page can invalidate by prefix after a write.
 * Example: useApi(['salon.appointments', date], () => adminApi.appointments({ date })).
 */
export function useApi<T>(key: QueryKey, loader: () => Promise<T>): ApiState<T> {
  const query = useQuery<T>({ queryKey: key, queryFn: loader });
  const reload = useCallback(async () => {
    await query.refetch();
  }, [query]);

  return {
    data: query.data ?? null,
    loading: query.isPending,
    error: query.error ? errorText(query.error) : null,
    reload,
  };
}
