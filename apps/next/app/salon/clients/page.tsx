'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Search, Users, Wallet } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { adminApi } from '@/lib/api';
import type { AdminCustomersResponse } from '@/lib/engine/types';
import { inr, niceDate } from '@/lib/utils';
import { Avatar, Card, EmptyState, Input, PageLoading } from '@/components/ui';
import { PageHead } from '@/components/shell';

export default function SalonClientsPage() {
  const [search, setSearch] = useState('');
  const customers = useApi<AdminCustomersResponse>(['admin.customers', search], () => adminApi.customers({ search: search.trim() || undefined, limit: 100 }));
  const rows = customers.data?.customers ?? [];

  return (
    <div>
      <PageHead
        eyebrow="Clients"
        title="The people in your chairs."
        subtitle="Search by name or mobile number. Open a client to see visits, wallet and spending — and to adjust the wallet when needed."
      />

      <div className="relative mb-5 max-w-md">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or mobile number" className="pl-10" />
      </div>

      {customers.loading && !customers.data ? (
        <PageLoading />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title={search.trim() ? 'No client matches that search' : 'No clients yet'}
          message={
            search.trim()
              ? 'Check the spelling or try the mobile number. A client is created when they book or when you add a walk-in.'
              : 'Clients appear here after their first booking, walk-in or wallet top-up.'
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((customer) => (
            <Link key={customer.customerId} href={`/salon/clients/${customer.customerId}`} className="group">
              <Card className="flex h-full flex-col gap-4 transition-all hover:-translate-y-0.5 hover:shadow-lift">
                <div className="flex items-start gap-3">
                  <Avatar name={customer.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold tracking-[-0.01em] text-ink">{customer.name}</p>
                    <p className="text-xs text-ink-soft">{customer.phone}</p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5" />
                </div>
                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-canvas px-3 py-2.5 text-center">
                  <div>
                    <p className="text-[10px] font-bold text-ink-faint">Visits</p>
                    <p className="text-sm font-bold tabular-nums text-ink">{customer.totalVisits}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-ink-faint">Spent</p>
                    <p className="text-sm font-bold tabular-nums text-ink">{inr(customer.totalCompletedSpend)}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-ink-faint">Wallet</p>
                    <p className="text-sm font-bold tabular-nums text-ink">{inr(customer.wallet?.totalBalance ?? 0)}</p>
                  </div>
                </div>
                <p className="mt-auto flex items-center gap-2 text-xs text-ink-faint">
                  <Wallet className="h-3.5 w-3.5" />
                  {customer.lastVisitAt ? `Last visit ${niceDate(customer.lastVisitAt.slice(0, 10))}` : 'No completed visit yet'}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
