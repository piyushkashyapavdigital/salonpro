'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  Plus,
  Scissors,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { adminApi } from '@/lib/api';
import type {
  AdminAppointmentsResponse,
  AdminBranchesResponse,
  AdminMeResponse,
  AdminServicesResponse,
} from '@/lib/engine/types';
import type { Appointment } from '@salonpro/shared';
import { cn, greeting, inr, niceDate, statusLabel, statusTone, time12, todayIso } from '@/lib/utils';
import { Alert, Badge, Button, buttonVariants, Card, EmptyState, PageLoading } from '@/components/ui';
import { PageHead } from '@/components/shell';
import { AppointmentSheet } from '@/components/appointment-sheet';
import { FocusCard, type FocusAdvance } from '@/components/salon/focus-card';
import { BookingSheet } from '@/components/salon/booking-sheet';

const UPCOMING = ['booked', 'confirmed', 'checked_in'];
type BookingMode = 'walk_in' | 'admin';

export default function SalonTodayPage() {
  const { session } = useSession();
  const today = todayIso();
  const me = useApi<AdminMeResponse>(['admin.me'], () => adminApi.me());
  const appts = useApi<AdminAppointmentsResponse>(
    ['admin.appointments', today],
    () => adminApi.appointments({ date: today }),
  );
  const services = useApi<AdminServicesResponse>(['admin.services'], () => adminApi.services());
  const branches = useApi<AdminBranchesResponse>(['admin.branches'], () => adminApi.branches());

  const [active, setActive] = useState<Appointment | null>(null);
  const [bookingMode, setBookingMode] = useState<BookingMode | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const role = me.data?.user.role ?? session?.user.role ?? 'salon_owner';
  const salonName = me.data?.salon.name ?? 'your salon';
  const firstName = (session?.user.name ?? 'there').split(' ')[0];

  const reloadAll = async () => {
    await appts.reload();
  };

  const list = useMemo(() => appts.data?.appointments ?? [], [appts.data]);
  const inChair = list.filter((a) => a.status === 'in_progress');
  const upcoming = list.filter((a) => UPCOMING.includes(a.status));
  const focus = inChair[0] ?? upcoming[0] ?? null;
  const unpaid = list.filter((a) => a.status === 'completed' && a.paidAmount < a.totalAmount);
  const unconfirmed = upcoming.filter((a) => a.status === 'booked');
  const collectTarget = unpaid[0] ?? null;

  const quickAdvance = async (appointment: Appointment, next: FocusAdvance) => {
    setBusyId(appointment.id);
    setMessage(null);
    setError(null);
    try {
      await adminApi.setAppointmentStatus(appointment.id, { status: next });
      setMessage(
        next === 'confirmed'
          ? `Booking confirmed for ${appointment.customerName}.`
          : next === 'checked_in'
            ? `${appointment.customerName} checked in.`
            : `Service started for ${appointment.customerName}.`,
      );
      await reloadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the visit.');
    } finally {
      setBusyId(null);
    }
  };

  if (me.loading && !me.data) return <PageLoading />;

  return (
    <div>
      <PageHead
        title={`${greeting()}, ${firstName}`}
        subtitle={`${niceDate(today)} at ${salonName}. ${list.length} visit${list.length === 1 ? '' : 's'} on the floor today.`}
        actions={
          <>
            <Link href="/salon/schedule" className={buttonVariants({ variant: 'outline', size: 'md' })}>
              <CalendarDays className="h-4 w-4" /> Schedule
            </Link>
            <Button onClick={() => setBookingMode('walk_in')}>
              <Plus className="h-4 w-4" /> Add walk-in
            </Button>
          </>
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
      {message ? (
        <div className="mb-4">
          <Alert tone="success">{message}</Alert>
        </div>
      ) : null}

      {focus ? (
        <FocusCard
          appointment={focus}
          inChair={focus.status === 'in_progress'}
          role={role}
          busy={busyId === focus.id}
          onAdvance={(next) => void quickAdvance(focus, next)}
          onOpen={() => setActive(focus)}
        />
      ) : (
        <section className="flex flex-col gap-5 rounded-2xl border border-line bg-card p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <p className="font-display text-2xl font-medium tracking-[-0.025em] text-foreground">
              The floor is clear.
            </p>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
              {list.length === 0
                ? 'No visits are booked for today yet. Add a walk-in when someone walks through the door.'
                : 'Every visit for today is closed. Add a walk-in or check the schedule for another day.'}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button onClick={() => setBookingMode('walk_in')}>
              <UserPlus className="h-4 w-4" /> Add walk-in
            </Button>
            <Link href="/salon/schedule" className={buttonVariants({ variant: 'outline', size: 'md' })}>
              Open schedule
            </Link>
          </div>
        </section>
      )}

      <div className="mt-9 grid gap-9 lg:grid-cols-[1.55fr_0.85fr]">
        {/* Today's line-up */}
        <section>
          <div className="mb-3.5 flex items-end justify-between gap-3">
            <h2 className="font-display text-[22px] font-medium leading-none tracking-[-0.025em] text-foreground">
              Today’s line-up
            </h2>
            <span className="text-xs tabular-nums text-muted-foreground">
              {list.length} visit{list.length === 1 ? '' : 's'}
            </span>
          </div>

          {list.length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="h-5 w-5" />}
              title="No visits today"
              message="Bookings from the app and walk-ins you add will show up here in time order."
              action={
                <Button size="sm" onClick={() => setBookingMode('walk_in')}>
                  <UserPlus className="h-3.5 w-3.5" /> Add first walk-in
                </Button>
              }
            />
          ) : (
            <Card padded={false} className="overflow-hidden">
              {list.map((appointment, index) => {
                const closed = ['completed', 'cancelled', 'no_show'].includes(appointment.status);
                return (
                  <button
                    key={appointment.id}
                    type="button"
                    onClick={() => setActive(appointment)}
                    className={cn(
                      'flex w-full items-center gap-4 px-4 py-4 text-left transition-colors duration-150 hover:bg-muted/50 sm:px-5',
                      index > 0 && 'border-t border-line-soft',
                      closed && 'opacity-55',
                    )}
                  >
                    <span className="w-[82px] shrink-0 sm:w-[96px]">
                      <span className="block whitespace-nowrap font-display text-[17px] font-medium leading-none tracking-[-0.02em] tabular-nums text-foreground sm:text-[20px]">
                        {time12(appointment.startTime)}
                      </span>
                      <span className="mt-1 block text-[11px] tabular-nums text-muted-foreground">
                        {appointment.durationMinutes} min
                      </span>
                    </span>
                    <span className="h-9 w-px shrink-0 bg-line-soft" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">
                          {appointment.customerName}
                        </span>
                        <Badge tone={statusTone(appointment.status)}>{statusLabel(appointment.status)}</Badge>
                        {appointment.bookingSource === 'walk_in' ? <Badge tone="outline">Walk-in</Badge> : null}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {appointment.services.map((s) => s.name).join(' + ')}
                        {appointment.staffName ? ` with ${appointment.staffName}` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-semibold tabular-nums text-foreground">
                        {inr(appointment.totalAmount)}
                      </span>
                      <span
                        className={cn(
                          'block text-[11px] font-medium',
                          appointment.paymentStatus === 'paid' ? 'text-sage' : 'text-amber',
                        )}
                      >
                        {appointment.paymentStatus === 'paid' ? 'Paid' : 'Due'}
                      </span>
                    </span>
                    <ChevronRight className="hidden h-4 w-4 shrink-0 text-ink-faint sm:block" />
                  </button>
                );
              })}
            </Card>
          )}
        </section>

        <aside className="space-y-8">
          {/* Needs attention */}
          <section>
            <h2 className="mb-3.5 font-display text-[22px] font-medium leading-none tracking-[-0.025em] text-foreground">
              Needs attention
            </h2>
            {unpaid.length === 0 && unconfirmed.length === 0 ? (
              <Card className="flex items-center gap-3 p-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sage-soft text-sage">
                  <Check className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">Nothing is stuck.</p>
                  <p className="text-xs text-muted-foreground">
                    Every visit is confirmed and every completed visit is paid.
                  </p>
                </div>
              </Card>
            ) : (
              <Card padded={false} className="overflow-hidden">
                {unpaid.map((appointment, index) => (
                  <div
                    key={appointment.id}
                    className={cn('flex items-center gap-3 px-4 py-3.5', index > 0 && 'border-t border-line-soft')}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-soft text-amber">
                      <Wallet className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{appointment.customerName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {inr(appointment.totalAmount - appointment.paidAmount)} due for{' '}
                        {appointment.services.map((s) => s.name).join(', ')}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" className="shrink-0" onClick={() => setActive(appointment)}>
                      Collect
                    </Button>
                  </div>
                ))}
                {unconfirmed.map((appointment, index) => (
                  <div
                    key={appointment.id}
                    className={cn(
                      'flex items-center gap-3 px-4 py-3.5',
                      (index > 0 || unpaid.length > 0) && 'border-t border-line-soft',
                    )}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-ink-soft">
                      <Clock className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{appointment.customerName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {time12(appointment.startTime)} · waiting for confirmation
                      </p>
                    </div>
                    <Button
                      size="sm"
                      className="shrink-0"
                      loading={busyId === appointment.id}
                      onClick={() => void quickAdvance(appointment, 'confirmed')}
                    >
                      Confirm
                    </Button>
                  </div>
                ))}
              </Card>
            )}
          </section>

          {/* Quick actions as one compact list instead of four large tiles */}
          <section>
            <h2 className="mb-3.5 font-display text-[22px] font-medium leading-none tracking-[-0.025em] text-foreground">
              Quick actions
            </h2>
            <Card padded={false} className="overflow-hidden">
              <ActionRow
                icon={<UserPlus className="h-4 w-4" />}
                title="Add walk-in"
                text="Find a free chair for someone at the door."
                onClick={() => setBookingMode('walk_in')}
              />
              <ActionRow
                icon={<CalendarDays className="h-4 w-4" />}
                title="Add appointment"
                text="Book services and a stylist for any day."
                onClick={() => setBookingMode('admin')}
              />
              <ActionRow
                icon={<Scissors className="h-4 w-4" />}
                title="Add a service"
                text="Put a new treatment on the menu."
                href="/salon/services"
              />
              {collectTarget ? (
                <ActionRow
                  icon={<Wallet className="h-4 w-4" />}
                  title="Collect payment"
                  text={`${unpaid.length} completed visit${unpaid.length === 1 ? '' : 's'} awaiting payment.`}
                  onClick={() => setActive(collectTarget)}
                />
              ) : (
                <ActionRow
                  icon={<Wallet className="h-4 w-4" />}
                  title="Payments"
                  text="Payments, refunds and wallet ledger."
                  href="/salon/money"
                />
              )}
            </Card>
          </section>
        </aside>
      </div>

      <AppointmentSheet
        open={active !== null}
        appointment={active}
        role={role}
        onClose={() => setActive(null)}
        onChanged={async (text) => {
          setMessage(text);
          await reloadAll();
        }}
      />

      <BookingSheet
        open={bookingMode !== null}
        mode={bookingMode ?? 'walk_in'}
        onClose={() => setBookingMode(null)}
        branches={branches.data?.branches ?? []}
        services={services.data?.services ?? []}
        onDone={async (text) => {
          setBookingMode(null);
          setMessage(text);
          await reloadAll();
        }}
      />
    </div>
  );
}

function ActionRow({
  icon,
  title,
  text,
  href,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  href?: string;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-ink-soft">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">{title}</span>
        <span className="block text-xs leading-relaxed text-muted-foreground">{text}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint transition-transform duration-150 group-hover:translate-x-0.5" />
    </>
  );
  const cls =
    'group flex w-full items-center gap-3 border-t border-line-soft px-4 py-3.5 text-left transition-colors duration-150 first:border-t-0 hover:bg-muted/50';
  if (href) {
    return (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}
