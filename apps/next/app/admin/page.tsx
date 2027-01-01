'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Plus,
  Store,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { platformApi } from '@/lib/api';
import type { PlatformOverviewResponse } from '@/lib/engine/types';
import { inr, relative, statusLabel, statusTone } from '@/lib/utils';
import { Alert, Badge, Button, Card, EmptyState, PageLoading, StatCard } from '@/components/ui';
import { PageHead } from '@/components/shell';

export default function AdminOverviewPage() {
  const overview = useApi<PlatformOverviewResponse>(['platform.overview'], () => platformApi.overview());

  if (overview.loading && !overview.data) return <PageLoading />;

  const metrics = overview.data?.metrics;
  const salons = overview.data?.recentSalons ?? [];
  const audit = overview.data?.recentAudit ?? [];

  return (
    <div>
      <PageHead
        title="Platform"
        subtitle="Every salon on this device: status, ownership and completed value."
        actions={
          <>
            <Link href="/admin/salons">
              <Button variant="outline">
                <Store className="h-4 w-4" /> Salons
              </Button>
            </Link>
            <Link href="/admin/salons?new=1">
              <Button>
                <Plus className="h-4 w-4" /> New salon
              </Button>
            </Link>
          </>
        }
      />

      {overview.error ? (
        <div className="mb-4">
          <Alert tone="error">
            {overview.error}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void overview.reload()}>
              Try again
            </button>
          </Alert>
        </div>
      ) : null}

      {/* One panel with hairline dividers, not four identical cards */}
      <Card padded={false} className="grid overflow-hidden sm:grid-cols-2 xl:grid-cols-4">
        <div className="p-5 sm:p-6 xl:border-l xl:first:border-l-0">
          <StatCard
            label="Salons"
            value={String(metrics?.salons ?? 0)}
            sub={`${metrics?.activeSalons ?? 0} active · ${metrics?.suspendedSalons ?? 0} suspended`}
            icon={<Store className="h-4 w-4" />}
          />
        </div>
        <div className="border-t border-line p-5 sm:border-l sm:border-t-0 sm:p-6">
          <StatCard
            label="Owners"
            value={String(metrics?.vendors ?? 0)}
            sub="Salon owner accounts"
            icon={<UserRound className="h-4 w-4" />}
          />
        </div>
        <div className="border-t border-line p-5 sm:p-6 xl:border-l xl:border-t-0">
          <StatCard
            label="Clients"
            value={String(metrics?.clients ?? 0)}
            sub="Across all salons"
            icon={<Users className="h-4 w-4" />}
          />
        </div>
        <div className="border-t border-line p-5 sm:border-l sm:p-6 xl:border-t-0">
          <StatCard
            label="Completed value"
            value={inr(metrics?.completedValue ?? 0)}
            sub={`${metrics?.appointments ?? 0} appointments · ${metrics?.todayAppointments ?? 0} today`}
            icon={<Wallet className="h-4 w-4" />}
          />
        </div>
      </Card>

      <div className="mt-9 grid gap-9 lg:grid-cols-[1.4fr_0.8fr]">
        <section>
          <div className="mb-3.5 flex items-end justify-between gap-3">
            <h2 className="font-display text-[22px] font-medium leading-none tracking-[-0.025em] text-foreground">
              Newest salons
            </h2>
            <Link
              href="/admin/salons"
              className="inline-flex items-center gap-1 text-xs font-medium text-ink-soft hover:text-foreground"
            >
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {salons.length === 0 ? (
            <EmptyState
              icon={<Store className="h-5 w-5" />}
              title="No salons yet"
              message="Create the first salon and its owner login from the New salon button."
              action={
                <Link href="/admin/salons?new=1">
                  <Button size="sm">
                    <Plus className="h-3.5 w-3.5" /> New salon
                  </Button>
                </Link>
              }
            />
          ) : (
            <Card padded={false} className="overflow-hidden">
              {salons.map((salon, index) => (
                <Link
                  key={salon.id}
                  href={`/admin/salons?open=${salon.id}`}
                  className={`flex items-center gap-4 px-4 py-4 transition-colors duration-150 hover:bg-muted/50 sm:px-5 ${
                    index > 0 ? 'border-t border-line-soft' : ''
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-semibold text-foreground">{salon.name}</span>
                      <Badge tone={statusTone(salon.status)}>{statusLabel(salon.status)}</Badge>
                      <Badge tone="outline" className="capitalize">
                        {salon.plan}
                      </Badge>
                    </span>
                    <span className="mt-1 block truncate text-xs text-muted-foreground">
                      {salon.owner ? `${salon.owner.name} · ${salon.owner.phone}` : 'Owner not set'}
                      {salon.address ? ` · ${salon.address}` : ''}
                    </span>
                  </span>
                  <span className="hidden text-right sm:block">
                    <span className="block text-sm font-semibold tabular-nums text-foreground">
                      {inr(salon.completedValue)}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {salon.staffCount} staff · {salon.customerCount} clients
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint" />
                </Link>
              ))}
            </Card>
          )}
        </section>

        <aside className="space-y-8">
          <section>
            <h2 className="mb-3.5 font-display text-[22px] font-medium leading-none tracking-[-0.025em] text-foreground">
              Operations
            </h2>
            <Card padded={false} className="overflow-hidden">
              {[
                { href: '/admin/salons', label: 'All salons', text: 'Search, suspend or change a plan.', icon: Store },
                { href: '/admin/vendors', label: 'Salon owners', text: 'Owner accounts and their salons.', icon: UserRound },
                { href: '/admin/account', label: 'Admin account', text: 'Device, guide mode and sign out.', icon: UserRound },
              ].map((item, index) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-muted/50 ${
                    index > 0 ? 'border-t border-line-soft' : ''
                  }`}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-ink-soft">
                    <item.icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground">{item.label}</span>
                    <span className="block text-xs text-muted-foreground">{item.text}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint" />
                </Link>
              ))}
            </Card>
          </section>

          <section>
            <h2 className="mb-3.5 font-display text-[22px] font-medium leading-none tracking-[-0.025em] text-foreground">
              Recent activity
            </h2>
            {audit.length === 0 ? (
              <p className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" />
                No changes yet. Status and plan updates appear here.
              </p>
            ) : (
              <Card padded={false} className="overflow-hidden">
                {audit.slice(0, 8).map((entry, index) => (
                  <div key={entry.id} className={`px-4 py-3.5 ${index > 0 ? 'border-t border-line-soft' : ''}`}>
                    <p className="text-sm font-medium text-foreground">{entry.action}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {entry.actorName ?? 'System'} · {entry.entityType} · {relative(entry.timestamp)}
                    </p>
                  </div>
                ))}
              </Card>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
