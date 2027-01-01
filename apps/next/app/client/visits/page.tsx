'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarPlus, Clock, Scissors } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { customerApi } from '@/lib/api';
import type { BookingsResponse } from '@/lib/engine/types';
import { inr, niceDateTime, shortDate, statusLabel, statusTone, time12 } from '@/lib/utils';
import { Badge, Button, Card, EmptyState, PageLoading, Segmented } from '@/components/ui';
import { PageHead } from '@/components/shell';
import type { Appointment } from '@salonpro/shared';

const UPCOMING = ['booked', 'confirmed', 'checked_in', 'in_progress'];

export default function VisitsPage() {
  const [tab, setTab] = useState<'upcoming' | 'history'>('upcoming');
  const bookings = useApi<BookingsResponse>(['customer.bookings'], () => customerApi.bookings());
  const all = bookings.data?.appointments ?? [];
  const upcoming = useMemo(
    () => all.filter((a) => UPCOMING.includes(a.status)).sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime)),
    [all],
  );
  const history = useMemo(
    () => all.filter((a) => !UPCOMING.includes(a.status)).sort((a, b) => (b.date + b.startTime).localeCompare(a.date + a.startTime)),
    [all],
  );
  const rows = tab === 'upcoming' ? upcoming : history;

  if (bookings.loading && !bookings.data) return <PageLoading />;

  return (
    <div>
      <PageHead
        eyebrow="Your visits"
        title="Every chair, remembered."
        subtitle={`${upcoming.length} upcoming · ${history.length} in your history`}
        actions={
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'upcoming', label: `Upcoming (${upcoming.length})` },
              { value: 'history', label: `History (${history.length})` },
            ]}
          />
        }
      />

      {bookings.error ? (
        <div className="mb-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger">
          {bookings.error}{' '}
          <button className="font-bold underline" onClick={() => void bookings.reload()}>
            Try again
          </button>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          icon={<CalendarPlus className="h-5 w-5" />}
          title={tab === 'upcoming' ? 'No upcoming visits' : 'No past visits yet'}
          message={
            tab === 'upcoming'
              ? 'Book a service and it will appear here with the time and stylist.'
              : 'Completed and cancelled visits will appear here.'
          }
          action={
            <Link href="/client/book">
              <Button variant="brand">
                Book a visit <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {rows.map((appointment) => (
            <VisitCard key={appointment.id} appointment={appointment} />
          ))}
        </div>
      )}
    </div>
  );
}

function VisitCard({ appointment }: { appointment: Appointment }) {
  const [weekday, num, month] = shortDate(appointment.date).split(' ');
  return (
    <Link href={`/client/visits/${appointment.id}`}>
      <Card className="group flex h-full items-center gap-4 transition-all hover:-translate-y-0.5 hover:shadow-lift">
        <div className="flex h-[76px] w-[68px] shrink-0 flex-col items-center justify-center rounded-2xl bg-brand-soft text-brand-deep">
          <span className="text-[10px] font-bold">{weekday}</span>
          <span className="text-[24px] font-bold leading-none tabular-nums">{num}</span>
          <span className="mt-0.5 text-[10px] font-semibold uppercase opacity-70">{month}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-[15px] font-bold tracking-[-0.01em] text-ink">
              {appointment.services.map((s) => s.name).join(' + ')}
            </p>
            <Badge tone={statusTone(appointment.status)}>{statusLabel(appointment.status)}</Badge>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-soft">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" /> {time12(appointment.startTime)} – {time12(appointment.endTime)}
            </span>
            {appointment.staffName ? (
              <span className="inline-flex items-center gap-1">
                <Scissors className="h-3.5 w-3.5" /> {appointment.staffName}
              </span>
            ) : null}
          </p>
          <p className="mt-1.5 text-xs text-ink-faint">
            {appointment.paymentStatus === 'paid' ? 'Paid' : `${inr(appointment.paidAmount)} paid`} · {niceDateTime(appointment.createdAt)}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="text-[16px] font-bold tabular-nums text-ink">{inr(appointment.totalAmount)}</span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-canvas text-ink-soft transition-colors group-hover:bg-ink group-hover:text-white">
            <ArrowRight className="h-4 w-4" />
          </span>
        </div>
      </Card>
    </Link>
  );
}
