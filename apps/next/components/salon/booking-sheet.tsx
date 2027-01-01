'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, Clock, UserPlus } from 'lucide-react';
import type { Service } from '@salonpro/shared';
import { adminApi } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import type { AvailabilityResponse } from '@/lib/engine/types';
import { cn, inr, niceDate, time12, todayIso } from '@/lib/utils';
import { Alert, Button, EmptyState, Field, Input, Sheet, Textarea } from '@/components/ui';

type BookingMode = 'walk_in' | 'admin';
type Slot = { startTime: string; endTime: string; staffId: string; staffName: string };

/** Adds a walk-in (today only) or a booked appointment on any day. */
export function BookingSheet({
  open,
  mode,
  onClose,
  branches,
  services,
  onDone,
}: {
  open: boolean;
  mode: BookingMode;
  onClose: () => void;
  branches: { id: string; name: string; status: string }[];
  services: (Service & { active?: boolean })[];
  onDone: (message: string) => Promise<void> | void;
}) {
  const today = todayIso();
  const isAdmin = mode === 'admin';
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState(today);
  const [branchId, setBranchId] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeServices = useMemo(() => services.filter((s) => s.active !== false), [services]);
  const bookingDate = isAdmin ? date || today : today;
  const selectedKey = selected.join(',');

  useEffect(() => {
    if (!open) return;
    setName('');
    setPhone('');
    setDate(today);
    setSelected([]);
    setSlot(null);
    setNotes('');
    setError(null);
    setBusy(false);
    setBranchId(branches.find((b) => b.status === 'active')?.id ?? branches[0]?.id ?? '');
  }, [open, branches, today]);

  const availability = useApi<AvailabilityResponse | null>(
    ['admin.availability', branchId, bookingDate, selectedKey],
    async () => {
      if (!open || !branchId || selected.length === 0 || !bookingDate) return null;
      return adminApi.availability({ branchId, date: bookingDate, serviceIds: selected });
    },
  );

  const chosen = activeServices.filter((s) => selected.includes(s.id));
  const total = chosen.reduce((sum, s) => sum + s.price, 0);

  const toggle = (id: string) => {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
    setSlot(null);
  };

  const submit = async () => {
    if (name.trim().length < 2) {
      setError('Enter the customer name.');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length !== 10) {
      setError('Enter a 10 digit mobile number.');
      return;
    }
    if (!slot || !branchId || (isAdmin && !date)) {
      setError('Pick at least one service and a time slot.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await adminApi.createAppointment({
        branchId,
        serviceIds: selected,
        date: bookingDate,
        startTime: slot.startTime,
        staffId: slot.staffId,
        customerName: name.trim(),
        customerPhone: digits,
        notes: notes.trim() || null,
        paymentPreference: 'pay_at_salon',
        bookingSource: isAdmin ? 'admin' : 'walk_in',
      });
      const when =
        bookingDate === today
          ? `at ${time12(slot.startTime)}`
          : `on ${niceDate(bookingDate)} at ${time12(slot.startTime)}`;
      await onDone(`${isAdmin ? 'Appointment' : 'Walk-in'} added for ${res.appointment.customerName} ${when}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the booking.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isAdmin ? 'Add appointment' : 'Add a walk-in'}
      description={
        isAdmin
          ? 'Pick services, day and a free chair. The appointment appears on the schedule straight away.'
          : 'Today only. Pick the services and a free chair — the visit shows on Today’s line-up straight away.'
      }
      size="lg"
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} disabled={!slot} onClick={() => void submit()}>
            {isAdmin ? <CalendarDays className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}{' '}
            {isAdmin ? 'Add appointment' : 'Add walk-in'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Customer name">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Riya Sharma" />
          </Field>
          <Field label="Mobile number">
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
              inputMode="numeric"
              placeholder="10 digit number"
            />
          </Field>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          An existing customer is matched by number. A new number creates a client record so their visits and wallet
          stay together.
        </p>

        {isAdmin ? (
          <Field label="Date">
            <Input
              type="date"
              min={today}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setSlot(null);
              }}
            />
          </Field>
        ) : null}

        {branches.length > 1 ? (
          <div>
            <p className="mb-1.5 text-xs font-medium text-foreground/80">Branch</p>
            <div className="flex flex-wrap gap-2">
              {branches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setBranchId(b.id);
                    setSlot(null);
                  }}
                  className={cn(
                    'sp-press rounded-full border px-3 py-1.5 text-xs font-medium',
                    branchId === b.id
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-line bg-background text-muted-foreground hover:text-foreground',
                  )}
                >
                  {b.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div>
          <p className="mb-1.5 text-xs font-medium text-foreground/80">Services</p>
          <div className="grid max-h-56 gap-2 overflow-y-auto rounded-xl border border-line bg-muted/40 p-2 sm:grid-cols-2">
            {activeServices.length === 0 ? (
              <p className="col-span-full p-3 text-sm text-muted-foreground">
                No services on the menu yet. Add one from Services first.
              </p>
            ) : (
              activeServices.map((service) => {
                const on = selected.includes(service.id);
                return (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => toggle(service.id)}
                    className={cn(
                      'sp-press flex items-center justify-between gap-2 rounded-[10px] border px-3 py-2.5 text-left text-sm',
                      on
                        ? 'border-primary bg-card ring-1 ring-ring/20'
                        : 'border-line bg-card hover:border-ink/20',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-foreground">{service.name}</span>
                      <span className="block text-[11px] text-muted-foreground">
                        {service.durationMinutes} min · {inr(service.price)}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'flex size-4 shrink-0 items-center justify-center rounded border',
                        on ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
                      )}
                    >
                      {on ? <Check className="h-3 w-3" /> : null}
                    </span>
                  </button>
                );
              })
            )}
          </div>
          {chosen.length > 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {chosen.length} service{chosen.length === 1 ? '' : 's'} · {inr(total)} ·{' '}
              {chosen.reduce((sum, s) => sum + s.durationMinutes, 0)} min
            </p>
          ) : null}
        </div>

        <div>
          <p className="mb-1.5 text-xs font-medium text-foreground/80">
            Free time · {bookingDate === today ? 'today' : niceDate(bookingDate)}
          </p>
          {selected.length === 0 ? (
            <p className="rounded-[10px] bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
              Pick the services first to see free times.
            </p>
          ) : availability.loading ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-14 animate-pulse rounded-[10px] bg-muted" />
              ))}
            </div>
          ) : availability.data?.closed ? (
            <EmptyState
              icon={<CalendarDays className="h-5 w-5" />}
              title="Closed that day"
              message={availability.data.reason ?? 'The salon is closed on this day.'}
            />
          ) : (availability.data?.slots.length ?? 0) === 0 ? (
            <EmptyState
              icon={<Clock className="h-5 w-5" />}
              title="No free slot"
              message="Every chair is taken for this service. Try another day or remove a service."
            />
          ) : (
            <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
              {availability.data!.slots.map((option) => {
                const on = slot?.startTime === option.startTime && slot?.staffId === option.staffId;
                return (
                  <button
                    key={`${option.startTime}-${option.staffId}`}
                    type="button"
                    onClick={() => setSlot(option)}
                    className={cn(
                      'sp-press rounded-[10px] border px-2 py-2.5 text-center',
                      on
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-line bg-card hover:border-ink/25',
                    )}
                  >
                    <span className="block text-sm font-semibold tabular-nums">{time12(option.startTime)}</span>
                    <span
                      className={cn(
                        'block truncate text-[10px]',
                        on ? 'text-primary-foreground/75' : 'text-muted-foreground',
                      )}
                    >
                      {option.staffName}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <Field label="Note (optional)">
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="e.g. prefers less layers, running late by 10 minutes"
          />
        </Field>
      </div>
    </Sheet>
  );
}
