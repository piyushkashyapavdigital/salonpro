'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  CalendarX2,
  Check,
  CheckCircle2,
  Clock,
  Play,
  Scissors,
  UserCheck,
  UserX,
  Wallet as WalletIcon,
} from 'lucide-react';
import type { Appointment } from '@salonpro/shared';
import { adminApi } from '@/lib/api';
import { errorText } from '@/lib/session';
import { cn, inr, methodLabel, niceDate, statusLabel, statusTone, time12 } from '@/lib/utils';
import { Alert, Badge, Button, Sheet } from './ui';

type PayMethod = 'cash' | 'upi_card' | 'wallet';
type Mode = 'main' | 'pay' | 'cancel';

/**
 * One appointment, one place. Used by Today and Schedule so the floor team
 * gets the same next-step actions everywhere.
 */
export function AppointmentSheet({
  open,
  appointment,
  role,
  onClose,
  onChanged,
}: {
  open: boolean;
  appointment: Appointment | null;
  role: string;
  onClose: () => void;
  onChanged: (message: string) => void | Promise<void>;
}) {
  const [mode, setMode] = useState<Mode>('main');
  const [payMethod, setPayMethod] = useState<PayMethod>('cash');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode('main');
      setError(null);
      setBusy(false);
    }
  }, [open, appointment?.id]);

  if (!appointment) return null;

  const isStaff = role === 'salon_staff';
  const canManage = !isStaff;
  const status = appointment.status;
  const due = Math.max(0, appointment.totalAmount - appointment.paidAmount);
  const paid = appointment.paymentStatus === 'paid';

  const run = async (work: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      await onChanged(message);
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const setStatus = (next: string, message: string, paymentMethod?: PayMethod) =>
    run(
      () =>
        adminApi.setAppointmentStatus(appointment.id, {
          status: next,
          ...(paymentMethod ? { paymentMethod } : {}),
        }),
      message,
    );

  /* Primary next step for this status. */
  let primary: { label: string; icon: React.ReactNode; onClick: () => void } | null = null;
  if (status === 'booked' && canManage) {
    primary = {
      label: 'Confirm booking',
      icon: <Check className="h-4 w-4" />,
      onClick: () => void setStatus('confirmed', 'Booking confirmed.'),
    };
  } else if (status === 'confirmed' && canManage) {
    primary = {
      label: 'Check in',
      icon: <UserCheck className="h-4 w-4" />,
      onClick: () => void setStatus('checked_in', `${appointment.customerName} checked in.`),
    };
  } else if (status === 'checked_in') {
    primary = {
      label: 'Start service',
      icon: <Play className="h-4 w-4" />,
      onClick: () => void setStatus('in_progress', 'Service started.'),
    };
  } else if (status === 'in_progress') {
    if (paid) {
      primary = {
        label: 'Complete visit',
        icon: <CheckCircle2 className="h-4 w-4" />,
        onClick: () => void setStatus('completed', 'Visit completed.'),
      };
    } else {
      primary = {
        label: 'Complete & collect',
        icon: <CheckCircle2 className="h-4 w-4" />,
        onClick: () => {
          setPayMethod('cash');
          setError(null);
          setMode('pay');
        },
      };
    }
  } else if (status === 'completed' && due > 0) {
    primary = {
      label: `Collect ${inr(due)}`,
      icon: <Banknote className="h-4 w-4" />,
      onClick: () => {
        setPayMethod('cash');
        setError(null);
        setMode('pay');
      },
    };
  }

  const title = mode === 'pay' ? 'Collect payment' : mode === 'cancel' ? 'Cancel this visit?' : 'Visit details';
  const description =
    mode === 'pay'
      ? 'Choose how the customer is paying. The visit is marked completed and the sale is recorded.'
      : mode === 'cancel'
        ? 'The slot is released. Any wallet amount already taken goes back to the customer wallet.'
        : undefined;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        mode === 'main' ? (
          <>
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
            {primary ? (
              <Button variant="brand" loading={busy} onClick={primary.onClick}>
                {primary.icon} {primary.label}
              </Button>
            ) : null}
          </>
        ) : mode === 'pay' ? (
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setMode('main')}>
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
            <Button
              variant="brand"
              loading={busy}
              onClick={() =>
                void setStatus(
                  'completed',
                  paid
                    ? 'Payment collected. Visit completed.'
                    : `${inr(due)} collected by ${methodLabel(payMethod)}. Visit completed.`,
                  payMethod,
                )
              }
            >
              <CheckCircle2 className="h-4 w-4" /> {due > 0 ? `Collect ${inr(due)}` : 'Complete visit'}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setMode('main')}>
              <ArrowLeft className="h-4 w-4" /> Keep visit
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={() =>
                run(
                  () =>
                    adminApi.setAppointmentStatus(appointment.id, {
                      status: 'cancelled',
                      reason: 'Cancelled by salon',
                    }),
                  'Visit cancelled.',
                )
              }
            >
              Cancel visit
            </Button>
          </>
        )
      }
    >
      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {mode === 'main' ? (
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">
                {niceDate(appointment.date)}
              </p>
              <h4 className="mt-1 font-display text-2xl font-medium leading-tight tracking-[-0.025em] text-foreground">
                {appointment.customerName}
              </h4>
              <p className="mt-0.5 text-sm text-muted-foreground">{appointment.customerPhone}</p>
            </div>
            <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/50 px-3.5 py-2.5 text-sm">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <Clock className="h-4 w-4 text-muted-foreground" /> {time12(appointment.startTime)} –{' '}
              {time12(appointment.endTime)}
            </span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">{appointment.durationMinutes} min</span>
            {appointment.staffName ? (
              <>
                <span className="text-muted-foreground">·</span>
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <Scissors className="h-3.5 w-3.5" /> {appointment.staffName}
                </span>
              </>
            ) : null}
          </div>

          <div className="space-y-2.5">
            {appointment.services.map((service) => (
              <div key={service.serviceId} className="flex items-start justify-between gap-3 text-sm">
                <span className="text-foreground">{service.name}</span>
                <span className="font-medium tabular-nums text-foreground">{inr(service.price)}</span>
              </div>
            ))}
          </div>

          <div className="space-y-2 rounded-lg border border-border p-3.5 text-sm">
            {appointment.discount > 0 ? (
              <div className="flex justify-between">
                <span className="text-muted-foreground">
                  Discount{appointment.couponCode ? ` · ${appointment.couponCode}` : ''}
                </span>
                <span className="font-medium text-foreground">− {inr(appointment.discount)}</span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total</span>
              <span className="text-base font-semibold tabular-nums text-foreground">
                {inr(appointment.totalAmount)}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-muted-foreground">Payment</span>
              <span className={cn('text-right font-medium', due > 0 ? 'text-amber' : 'text-sage')}>
                {paid
                  ? `Paid · ${methodLabel(appointment.paymentMethod)}`
                  : `${inr(appointment.paidAmount)} paid · ${inr(due)} due`}
              </span>
            </div>
            {appointment.notes ? (
              <div className="border-t border-border pt-2">
                <p className="text-[11px] font-medium text-muted-foreground">
                  Note from customer
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{appointment.notes}</p>
              </div>
            ) : null}
          </div>

          {status === 'cancelled' || status === 'no_show' ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              This visit is closed. It still counts in the customer history and reports.
            </p>
          ) : canManage ? (
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              {['booked', 'confirmed', 'checked_in'].includes(status) ? (
                <Button variant="outline" size="sm" loading={busy} onClick={() => setMode('cancel')}>
                  <CalendarX2 className="h-3.5 w-3.5" /> Cancel visit
                </Button>
              ) : null}
              {['booked', 'confirmed'].includes(status) ? (
                <Button
                  variant="outline"
                  size="sm"
                  loading={busy}
                  onClick={() => void run(() => adminApi.markNoShow(appointment.id), 'Marked as no-show.')}
                >
                  <UserX className="h-3.5 w-3.5" /> No-show
                </Button>
              ) : null}
              {status === 'booked' ? (
                <Button
                  variant="ghost"
                  size="sm"
                  loading={busy}
                  onClick={() => void setStatus('confirmed', 'Booking confirmed.')}
                >
                  Confirm now
                </Button>
              ) : null}
            </div>
          ) : (
            <p className="border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
              Stylists can start and complete their own visits. Ask the front desk to cancel or change a booking.
            </p>
          )}
        </div>
      ) : null}

      {mode === 'pay' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-4 py-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Amount due
              </p>
              <p className="mt-1 font-display text-3xl font-medium leading-tight tracking-[-0.02em] tabular-nums text-foreground">
                {inr(due)}
              </p>
            </div>
            <p className="text-right text-xs text-muted-foreground">
              {appointment.customerName}
              <span className="mt-0.5 block">{appointment.services.map((s) => s.name).join(', ')}</span>
            </p>
          </div>
          <PayChoice
            active={payMethod === 'cash'}
            onClick={() => setPayMethod('cash')}
            icon={<Banknote className="h-4 w-4" />}
            title="Cash"
            sub="Collected at the desk."
          />
          <PayChoice
            active={payMethod === 'upi_card'}
            onClick={() => setPayMethod('upi_card')}
            icon={<CheckCircle2 className="h-4 w-4" />}
            title="UPI or card"
            sub="Paid on the salon's QR or card machine."
          />
          <PayChoice
            active={payMethod === 'wallet'}
            onClick={() => setPayMethod('wallet')}
            icon={<WalletIcon className="h-4 w-4" />}
            title="Customer wallet"
            sub="Needs enough balance. If it is short, the engine stops and tells you the exact amount — nothing is changed."
          />
        </div>
      ) : null}

      {mode === 'cancel' ? (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">{appointment.customerName}</span> ·{' '}
            {appointment.services.map((s) => s.name).join(', ')} on {niceDate(appointment.date)} at{' '}
            {time12(appointment.startTime)}.
          </p>
          {appointment.paidAmount > 0 ? (
            <Alert tone="info">
              {inr(appointment.paidAmount)} already paid is returned to the customer wallet.
            </Alert>
          ) : (
            <Alert tone="warning">Nothing has been paid yet, so no refund is needed.</Alert>
          )}
        </div>
      ) : null}
    </Sheet>
  );
}

function PayChoice({
  active,
  onClick,
  icon,
  title,
  sub,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  sub: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-start gap-3 rounded-[10px] border p-3.5 text-left transition-colors',
        active ? 'border-primary ring-2 ring-ring/20' : 'border-border bg-card hover:border-foreground/20',
      )}
    >
      <span
        className={cn(
          'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md',
          active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-foreground">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{sub}</span>
      </span>
      <span
        className={cn(
          'mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border',
          active ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
        )}
      >
        {active ? <Check className="h-3 w-3" /> : null}
      </span>
    </button>
  );
}
