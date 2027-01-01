'use client';

import React from 'react';
import { ArrowRight, Check, Play, UserCheck, Wallet } from 'lucide-react';
import type { Appointment } from '@salonpro/shared';
import { cn, inr, statusLabel, statusTone, time12 } from '@/lib/utils';
import { Badge, Button } from '@/components/ui';

export type FocusAdvance = 'confirmed' | 'checked_in' | 'in_progress';

/** The one bold element on Today: who is in the chair, or who is next. */
export function FocusCard({
  appointment,
  inChair,
  role,
  busy,
  onAdvance,
  onOpen,
}: {
  appointment: Appointment;
  inChair: boolean;
  role: string;
  busy: boolean;
  onAdvance: (next: FocusAdvance) => void;
  onOpen: () => void;
}) {
  const canManage = role !== 'salon_staff';
  const due = Math.max(0, appointment.totalAmount - appointment.paidAmount);

  const nextAction =
    appointment.status === 'booked' && canManage
      ? { label: 'Confirm booking', next: 'confirmed' as const, icon: <Check className="h-4 w-4" /> }
      : appointment.status === 'confirmed' && canManage
        ? { label: 'Check in', next: 'checked_in' as const, icon: <UserCheck className="h-4 w-4" /> }
        : appointment.status === 'checked_in'
          ? { label: 'Start service', next: 'in_progress' as const, icon: <Play className="h-4 w-4" /> }
          : null;

  return (
    <section className="relative overflow-hidden rounded-2xl bg-ink p-6 text-canvas sm:p-9">
      <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full border border-canvas/10" />
      <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full border border-canvas/10" />

      <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-canvas/10 px-3 py-1 text-xs font-medium text-canvas/85">
              <span className={cn('size-1.5 rounded-full', inChair ? 'bg-[#7fd8a8]' : 'bg-[#f0c36a]')} />
              {inChair ? 'In the chair now' : 'Next up'}
            </span>
            <Badge tone={statusTone(appointment.status)}>{statusLabel(appointment.status)}</Badge>
            {appointment.bookingSource === 'walk_in' ? (
              <span className="rounded-full border border-canvas/20 px-2.5 py-0.5 text-[11px] font-semibold text-canvas/75">
                Walk-in
              </span>
            ) : null}
          </div>

          <p className="mt-6 font-display text-[64px] font-medium leading-[0.9] tracking-[-0.04em] tabular-nums sm:text-[88px]">
            {time12(appointment.startTime)}
          </p>
          <p className="mt-3 text-sm text-canvas/60">
            until {time12(appointment.endTime)} · {appointment.durationMinutes} min
          </p>

          <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-xl font-semibold tracking-[-0.01em] sm:text-2xl">{appointment.customerName}</h2>
            {appointment.paymentStatus === 'paid' ? (
              <span className="inline-flex items-center gap-1 text-sm text-canvas/60">
                <Wallet className="h-3.5 w-3.5" /> paid
              </span>
            ) : due > 0 ? (
              <span className="text-sm text-canvas/60">{inr(due)} to collect</span>
            ) : null}
          </div>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-canvas/70">
            {appointment.services.map((s) => s.name).join(' + ')}
            {appointment.staffName ? ` with ${appointment.staffName}` : ' · stylist not assigned'}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {nextAction ? (
            <Button
              size="lg"
              loading={busy}
              className="bg-canvas text-ink hover:bg-canvas/90"
              onClick={() => onAdvance(nextAction.next)}
            >
              {nextAction.icon} {nextAction.label}
            </Button>
          ) : (
            <Button size="lg" className="bg-canvas text-ink hover:bg-canvas/90" onClick={onOpen}>
              {inChair ? 'Complete visit' : 'Open visit'} <ArrowRight className="h-4 w-4" />
            </Button>
          )}
          <Button
            variant="outline"
            size="lg"
            className="border-canvas/20 bg-transparent text-canvas hover:border-canvas/40 hover:bg-canvas/10 hover:text-canvas"
            onClick={onOpen}
          >
            View details
          </Button>
        </div>
      </div>
    </section>
  );
}
