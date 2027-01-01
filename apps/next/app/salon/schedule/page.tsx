'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Search, UserPlus } from 'lucide-react';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { adminApi } from '@/lib/api';
import type { AdminAppointmentsResponse, AdminMeResponse } from '@/lib/engine/types';
import type { Appointment } from '@salonpro/shared';
import { cn, inr, niceDate, plusDays, shortDate, statusLabel, statusTone, time12, todayIso } from '@/lib/utils';
import { Alert, Badge, Card, EmptyState, Input, PageLoading, Segmented } from '@/components/ui';
import { PageHead } from '@/components/shell';
import { AppointmentSheet } from '@/components/appointment-sheet';

type Filter = 'all' | 'open' | 'done' | 'closed';

export default function SalonSchedulePage() {
  const { session } = useSession();
  const [date, setDate] = useState(todayIso());
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<Appointment | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const me = useApi<AdminMeResponse>(['admin.me'], () => adminApi.me());
  const appts = useApi<AdminAppointmentsResponse>(['admin.appointments', date], () => adminApi.appointments({ date }));
  const role = me.data?.user.role ?? session?.user.role ?? 'salon_owner';
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => plusDays(i - 1)), []);

  const list = appts.data?.appointments ?? [];
  const rows = list.filter((a) => {
    if (filter === 'open' && !['booked', 'confirmed', 'checked_in', 'in_progress'].includes(a.status)) return false;
    if (filter === 'done' && a.status !== 'completed') return false;
    if (filter === 'closed' && !['cancelled', 'no_show'].includes(a.status)) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      const hay = `${a.customerName} ${a.customerPhone} ${a.services.map((s) => s.name).join(' ')} ${a.staffName ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const openCount = list.filter((a) => ['booked', 'confirmed', 'checked_in', 'in_progress'].includes(a.status)).length;
  const doneCount = list.filter((a) => a.status === 'completed').length;
  const closedCount = list.filter((a) => ['cancelled', 'no_show'].includes(a.status)).length;

  if (appts.loading && !appts.data && !me.data) return <PageLoading />;

  return (
    <div>
      <PageHead
        eyebrow="Schedule"
        title={date === todayIso() ? 'Today, hour by hour.' : niceDate(date)}
        subtitle={`${list.length} visit${list.length === 1 ? '' : 's'} · ${openCount} open · ${doneCount} completed. Tap any visit to confirm, check in, start, complete or move it.`}
        actions={
          <Link href="/salon" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
            Back to Today
          </Link>
        }
      />

      {message ? (
        <div className="mb-4">
          <Alert tone="success">{message}</Alert>
        </div>
      ) : null}

      {/* Day rail */}
      <div className="relative mb-4">
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-2">
          {days.map((day) => {
            const activeDay = day === date;
            const [weekday, num, month] = shortDate(day).split(' ');
            return (
              <button
                key={day}
                type="button"
                onClick={() => setDate(day)}
                className={cn(
                  'flex w-[72px] shrink-0 flex-col items-center rounded-2xl border px-2 py-3 transition-all',
                  activeDay
                    ? 'border-brand bg-brand text-white shadow-[0_12px_24px_-16px_rgba(156,58,80,0.9)]'
                    : 'border-line bg-white hover:border-brand/30',
                )}
              >
                <span className={cn('text-[10px] font-bold', activeDay ? 'text-white/70' : 'text-ink-faint')}>
                  {day === todayIso() ? 'Today' : weekday}
                </span>
                <span className="mt-1 text-[22px] font-bold leading-none tabular-nums">{num}</span>
                <span className={cn('mt-1 text-[10px] font-semibold', activeDay ? 'text-white/70' : 'text-ink-faint')}>{month}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setDate(plusDays(-1))}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink-soft hover:text-ink"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Day before
          </button>
          <button
            type="button"
            onClick={() => setDate(todayIso())}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink-soft hover:text-ink"
          >
            <CalendarDays className="h-3.5 w-3.5" /> Jump to today
          </button>
          <button
            type="button"
            onClick={() => setDate(plusDays(1))}
            className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink-soft hover:text-ink"
          >
            Day after <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: `All (${list.length})` },
            { value: 'open', label: `Open (${openCount})` },
            { value: 'done', label: `Completed (${doneCount})` },
            { value: 'closed', label: `Cancelled (${closedCount})` },
          ]}
        />
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, number or service"
            className="h-11 pl-10"
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title={list.length === 0 ? 'Nothing on this day' : 'No visits match this view'}
          message={
            list.length === 0
              ? 'App bookings and walk-ins for this day appear here. Pick another day or go back to Today to add a walk-in.'
              : 'Try another filter or clear the search.'
          }
          action={
            <Link href="/salon" className="text-sm font-bold text-brand hover:underline">
              Back to Today
            </Link>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {rows.map((appointment) => {
            const closed = ['completed', 'cancelled', 'no_show'].includes(appointment.status);
            const bar =
              appointment.status === 'in_progress' || appointment.status === 'checked_in'
                ? 'bg-brand'
                : appointment.status === 'completed'
                  ? 'bg-sage'
                  : appointment.status === 'cancelled' || appointment.status === 'no_show'
                    ? 'bg-danger'
                    : 'bg-amber';
            return (
              <button
                key={appointment.id}
                type="button"
                onClick={() => setActive(appointment)}
                className={cn(
                  'flex w-full items-center gap-4 overflow-hidden rounded-3xl border border-line/80 bg-surface px-4 py-4 text-left shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lift sm:px-5',
                  closed && 'opacity-70',
                )}
              >
                <span className={cn('h-12 w-1.5 shrink-0 rounded-full', bar)} />
                <span className="w-[64px] shrink-0">
                  <span className="block text-[15px] font-bold tabular-nums text-ink">{time12(appointment.startTime)}</span>
                  <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-ink-faint">
                    <Clock className="h-3 w-3" /> {appointment.durationMinutes}m
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-[15px] font-bold tracking-[-0.01em] text-ink">{appointment.customerName}</span>
                    <Badge tone={statusTone(appointment.status)}>{statusLabel(appointment.status)}</Badge>
                  </span>
                  <span className="mt-0.5 block truncate text-[13px] text-ink-soft">
                    {appointment.services.map((s) => s.name).join(' + ')}
                    {appointment.staffName ? ` · ${appointment.staffName}` : ''}
                    {' · '}
                    {time12(appointment.startTime)}–{time12(appointment.endTime)}
                  </span>
                </span>
                <span className="hidden shrink-0 text-right sm:block">
                  <span className="block text-sm font-bold tabular-nums text-ink">{inr(appointment.totalAmount)}</span>
                  <span className={cn('block text-[11px] font-semibold', appointment.paymentStatus === 'paid' ? 'text-sage' : 'text-amber')}>
                    {appointment.paymentStatus === 'paid' ? 'Paid' : 'Due'}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint" />
              </button>
            );
          })}
        </div>
      )}

      <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-ink-faint">
        <UserPlus className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Walk-ins can be added from Today. To move a visit, open it and use the same visit sheet — cancel and rebook only if a move is not possible.
      </p>

      <AppointmentSheet
        open={active !== null}
        appointment={active}
        role={role}
        onClose={() => setActive(null)}
        onChanged={async (text) => {
          setMessage(text);
          await appts.reload();
        }}
      />
    </div>
  );
}
