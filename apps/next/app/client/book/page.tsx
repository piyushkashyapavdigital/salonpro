'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  Sparkles,
  TicketPercent,
  UserRound,
} from 'lucide-react';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { catalogApi, customerApi } from '@/lib/api';
import type { AvailabilityResponse } from '@/lib/engine/types';
import { cn, inr, plusDays, shortDate, time12, todayIso } from '@/lib/utils';
import {
  Alert,
  Button,
  buttonVariants,
  Card,
  EmptyState,
  Field,
  Input,
  PageLoading,
  Textarea,
} from '@/components/ui';
import type { Appointment, Service } from '@salonpro/shared';

type Step = 1 | 2 | 3;

export default function BookPage() {
  const { session, refreshSession } = useSession();
  const [step, setStep] = useState<Step>(1);
  const catalog = useApi(['catalog.services'], () => catalogApi.services());
  const branches = useApi(['catalog.branches'], () => catalogApi.branches());

  const [selected, setSelected] = useState<string[]>([]);
  const [branchId, setBranchId] = useState<string>('');
  const [date, setDate] = useState(todayIso());
  const [slot, setSlot] = useState<{ startTime: string; endTime: string; staffId: string; staffName: string } | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState<{ code: string; discount: number; description: string } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [preference, setPreference] = useState<'pay_at_salon' | 'wallet'>('pay_at_salon');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booked, setBooked] = useState<Appointment | null>(null);

  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => plusDays(i)), []);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('service');
    if (id) setSelected([id]);
  }, []);

  useEffect(() => {
    const active = branches.data?.branches.find((b) => b.status === 'active') ?? branches.data?.branches[0];
    if (active && !branchId) setBranchId(active.id);
  }, [branches.data, branchId]);

  const branchOptions = useMemo(() => {
    const list = branches.data?.branches ?? [];
    const active = list.filter((b) => b.status === 'active');
    return active.length > 0 ? active : list;
  }, [branches.data]);
  const branchName = branchOptions.find((b) => b.id === branchId)?.name ?? '';

  const allServices = catalog.data?.services ?? [];
  const chosen = useMemo(() => allServices.filter((s) => selected.includes(s.id)), [allServices, selected]);
  const grouped = useMemo(() => {
    const map = new Map<string, Service[]>();
    for (const service of allServices) {
      const key = service.category || 'Services';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(service);
    }
    return Array.from(map.entries());
  }, [allServices]);

  const subtotal = chosen.reduce((sum, s) => sum + s.price, 0);
  const discount = coupon?.discount ?? 0;
  const total = Math.max(0, subtotal - discount);
  const walletBalance = session?.wallet?.totalBalance ?? 0;

  const availability = useApi<AvailabilityResponse | null>(['catalog.availability', step, branchId, date, chosen.map((s) => s.id).join(',')], async () => {
      if (step !== 2 || !branchId || chosen.length === 0) return null;
      return catalogApi.availability({ branchId, date, serviceIds: chosen.map((s) => s.id) });
    });

  const toggle = (id: string) => {
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
    setSlot(null);
    setCoupon(null);
    setCouponError(null);
  };

  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
    setCouponBusy(true);
    setCouponError(null);
    try {
      const res = await catalogApi.validateCoupon({ code, amount: subtotal });
      setCoupon(res);
    } catch (err) {
      setCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'That coupon code is not valid.');
    } finally {
      setCouponBusy(false);
    }
  };

  const confirm = async () => {
    if (!slot) return;
    setBusy(true);
    setError(null);
    try {
      const res = await customerApi.book({
        branchId,
        serviceIds: chosen.map((s) => s.id),
        date,
        startTime: slot.startTime,
        staffId: slot.staffId,
        couponCode: coupon?.code ?? null,
        notes: notes.trim() || null,
        paymentPreference: preference,
      });
      setBooked(res.appointment);
      await refreshSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The booking could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  if (booked) {
    return (
      <div className="mx-auto max-w-xl py-6">
        <Card padded={false} className="overflow-hidden">
          <div className="border-b border-border px-6 pb-7 pt-8 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-sage-soft text-sage">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <p className="mt-4 text-xs font-medium text-sage">You are booked</p>
            <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-foreground">
              See you on {shortDate(booked.date)}.
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {time12(booked.startTime)} – {time12(booked.endTime)} with {booked.staffName ?? 'your stylist'}
            </p>
          </div>
          <div className="space-y-3 px-6 py-6">
            <Row label="Services" value={booked.services.map((s) => s.name).join(', ')} />
            <Row label="Total" value={inr(booked.totalAmount)} strong />
            {booked.discount > 0 ? <Row label="You saved" value={inr(booked.discount)} /> : null}
            <Row
              label="Payment"
              value={
                booked.paymentStatus === 'paid'
                  ? `Paid from wallet · ${inr(booked.paidAmount)}`
                  : booked.paidAmount > 0
                    ? `${inr(booked.paidAmount)} from wallet · ${inr(booked.totalAmount - booked.paidAmount)} at the salon`
                    : 'Pay at the salon'
              }
            />
            <div className="flex flex-wrap gap-2 pt-3">
              <Link
                href={`/client/visits/${booked.id}`}
                className={cn(buttonVariants({ size: 'md' }), 'flex-1')}
              >
                View visit <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/client" className={buttonVariants({ variant: 'outline', size: 'md' })}>
                Home
              </Link>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (catalog.loading && !catalog.data) return <PageLoading />;

  const canLeaveStep1 = chosen.length > 0 && Boolean(branchId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            href="/client"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Home
          </Link>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">
            Book a visit
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick a branch and services, choose a time, then confirm.
          </p>
        </div>
        <div className="flex w-fit items-center gap-1 rounded-lg border border-border bg-card p-1 shadow-xs">
          {[
            { n: 1 as Step, label: 'Services' },
            { n: 2 as Step, label: 'Day & time' },
            { n: 3 as Step, label: 'Review' },
          ].map((item) => (
            <button
              key={item.n}
              type="button"
              disabled={item.n > step && (!canLeaveStep1 || (item.n === 3 && !slot))}
              onClick={() => setStep(item.n)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40',
                step === item.n
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <span
                className={cn(
                  'flex h-4 w-4 items-center justify-center rounded-sm text-[10px] font-semibold',
                  step === item.n
                    ? 'bg-primary-foreground/20 text-primary-foreground'
                    : item.n < step
                      ? 'bg-sage text-white'
                      : 'bg-muted text-muted-foreground',
                )}
              >
                {item.n < step ? <Check className="h-2.5 w-2.5" /> : item.n}
              </span>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error ? <Alert tone="error">{error}</Alert> : null}
      {catalog.error || branches.error ? (
        <Alert tone="error">{catalog.error ?? branches.error}</Alert>
      ) : null}

      {step === 1 ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6">
            <section>
              <div className="mb-2 flex items-center justify-between gap-3">
                <h2 className="text-xs font-medium text-muted-foreground">
                  Branch
                </h2>
                {branchOptions.length <= 1 && branchName ? (
                  <span className="text-xs text-muted-foreground">Single location</span>
                ) : null}
              </div>
              {branches.loading && !branches.data ? (
                <div className="flex gap-2">
                  <div className="h-9 w-32 animate-pulse rounded-md bg-muted" />
                  <div className="h-9 w-32 animate-pulse rounded-md bg-muted" />
                </div>
              ) : branchOptions.length <= 1 ? (
                <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span className="font-medium text-foreground">{branchName || 'No branch configured'}</span>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {branchOptions.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setBranchId(b.id);
                        setSlot(null);
                      }}
                      className={cn(
                        'rounded-md border px-3.5 py-2 text-sm transition-colors',
                        branchId === b.id
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-card text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {b.name}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {chosen.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
                <span>
                  {chosen.length} service{chosen.length === 1 ? '' : 's'} selected
                </span>
                <span className="font-medium text-foreground">
                  {inr(subtotal)} · {chosen.reduce((sum, s) => sum + s.durationMinutes, 0)} min
                </span>
              </div>
            ) : null}

            {grouped.map(([category, items]) => (
              <section key={category}>
                <h2 className="mb-2.5 text-xs font-medium text-muted-foreground">
                  {category}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {items
                    .filter((s) => s.active !== false)
                    .map((service) => {
                      const active = selected.includes(service.id);
                      return (
                        <button
                          key={service.id}
                          type="button"
                          onClick={() => toggle(service.id)}
                          className={cn(
                            'flex items-start gap-3 rounded-lg border bg-card p-4 text-left transition-colors',
                            active
                              ? 'border-primary ring-2 ring-ring/20'
                              : 'border-border hover:border-foreground/20',
                          )}
                        >
                          <span
                            className={cn(
                              'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border transition-colors',
                              active
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-input bg-background',
                            )}
                          >
                            {active ? <Check className="h-3 w-3" /> : null}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium leading-snug text-foreground">
                              {service.name}
                            </span>
                            <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                              <Clock className="h-3.5 w-3.5" /> {service.durationMinutes} min
                              <span className="font-medium tabular-nums text-foreground">
                                {inr(service.price)}
                              </span>
                            </span>
                          </span>
                        </button>
                      );
                    })}
                </div>
              </section>
            ))}
          </div>

          <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
            <SummaryCard
              branchName={branchName}
              chosen={chosen}
              subtotal={subtotal}
              discount={0}
              total={subtotal}
              action={
                <Button
                  size="lg"
                  className="w-full"
                  disabled={!canLeaveStep1}
                  onClick={() => setStep(2)}
                >
                  Choose day & time <ArrowRight className="h-4 w-4" />
                </Button>
              }
              hint={
                chosen.length === 0
                  ? 'Pick at least one service to continue.'
                  : !branchId
                    ? 'Choose a branch to continue.'
                    : undefined
              }
            />
          </aside>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-border bg-card px-3.5 py-3 text-sm">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <MapPin className="h-4 w-4 text-muted-foreground" /> {branchName || 'Branch'}
              </span>
              <span className="text-muted-foreground">{chosen.map((s) => s.name).join(', ')}</span>
            </div>

            <div>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold tracking-[-0.01em] text-foreground">Pick a day</h2>
                <span className="text-xs text-muted-foreground">Next 14 days</span>
              </div>
              <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
                {days.map((day) => {
                  const active = day === date;
                  const [weekday, num, month] = shortDate(day).split(' ');
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => {
                        setDate(day);
                        setSlot(null);
                      }}
                      className={cn(
                        'flex w-[72px] shrink-0 flex-col items-center rounded-lg border px-2 py-3 transition-colors',
                        active
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-card hover:border-foreground/25',
                      )}
                    >
                      <span
                        className={cn(
                          'text-[10px] font-medium',
                          active ? 'text-primary-foreground/70' : 'text-muted-foreground',
                        )}
                      >
                        {weekday}
                      </span>
                      <span className="mt-1 text-xl font-semibold leading-none tabular-nums">{num}</span>
                      <span
                        className={cn(
                          'mt-1 text-[10px] font-medium',
                          active ? 'text-primary-foreground/70' : 'text-muted-foreground',
                        )}
                      >
                        {month}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold tracking-[-0.01em] text-foreground">
                  Pick a time & stylist
                </h2>
                {availability.data && !availability.data.closed ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <UserRound className="h-3.5 w-3.5" /> {availability.data.durationMinutes} min
                  </span>
                ) : null}
              </div>
              {availability.loading ? (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="h-14 animate-pulse rounded-md bg-muted" />
                  ))}
                </div>
              ) : availability.data?.closed ? (
                <EmptyState
                  icon={<CalendarDays className="h-5 w-5" />}
                  title="Closed that day"
                  message={availability.data.reason ?? 'Pick another day.'}
                />
              ) : (availability.data?.slots.length ?? 0) === 0 ? (
                <EmptyState
                  icon={<Clock className="h-5 w-5" />}
                  title="No free slots"
                  message="Nothing is free on this day. Try the next day."
                />
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {availability.data!.slots.map((option) => {
                    const active = slot?.startTime === option.startTime && slot?.staffId === option.staffId;
                    return (
                      <button
                        key={`${option.startTime}-${option.staffId}`}
                        type="button"
                        onClick={() => setSlot(option)}
                        className={cn(
                          'rounded-md border px-2 py-2.5 text-center transition-colors',
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-card hover:border-foreground/25',
                        )}
                      >
                        <span className="block text-sm font-semibold tabular-nums">
                          {time12(option.startTime)}
                        </span>
                        <span
                          className={cn(
                            'mt-0.5 block truncate text-[10px]',
                            active ? 'text-primary-foreground/75' : 'text-muted-foreground',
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

            <div className="flex items-center justify-between gap-2">
              <Button variant="ghost" onClick={() => setStep(1)}>
                <ArrowLeft className="h-4 w-4" /> Services
              </Button>
              <Button disabled={!slot} onClick={() => setStep(3)}>
                Review booking <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
            <SummaryCard
              branchName={branchName}
              chosen={chosen}
              subtotal={subtotal}
              discount={0}
              total={subtotal}
              slot={slot ? `${shortDate(date)} · ${time12(slot.startTime)} · ${slot.staffName}` : null}
              hint={!slot ? 'Pick a time slot to continue.' : undefined}
            />
          </aside>
        </div>
      ) : null}

      {step === 3 && slot ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            <Card className="flex items-center gap-3 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
                <CalendarDays className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Your slot</p>
                <p className="text-sm font-medium text-foreground">
                  {shortDate(date)} · {time12(slot.startTime)} – {time12(slot.endTime)}
                </p>
                <p className="text-xs text-muted-foreground">
                  with {slot.staffName}
                  {branchName ? ` · ${branchName}` : ''}
                </p>
              </div>
            </Card>

            <Card className="space-y-4">
              <div className="flex items-center gap-2">
                <TicketPercent className="h-4 w-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold text-foreground">Coupon</h2>
              </div>
              {coupon ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-sage/25 bg-sage-soft/60 px-3.5 py-3 text-sage">
                  <div>
                    <p className="text-sm font-medium">{coupon.code} applied</p>
                    <p className="text-xs opacity-80">{coupon.description}</p>
                  </div>
                  <button
                    type="button"
                    className="text-xs font-medium underline"
                    onClick={() => {
                      setCoupon(null);
                      setCouponInput('');
                    }}
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <Input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="WELCOME10"
                      className=""
                    />
                    <Button variant="secondary" onClick={() => void applyCoupon()} loading={couponBusy} className="shrink-0">
                      Apply
                    </Button>
                  </div>
                  {couponError ? <p className="text-xs font-medium text-danger">{couponError}</p> : null}
                </>
              )}
            </Card>

            <Card className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">How would you like to pay?</h2>
              <PayOption
                active={preference === 'pay_at_salon'}
                onClick={() => setPreference('pay_at_salon')}
                title="Pay at the salon"
                sub="Settle the bill when you arrive — cash, UPI or card."
              />
              <PayOption
                active={preference === 'wallet'}
                onClick={() => setPreference('wallet')}
                title="Use wallet balance"
                sub={
                  walletBalance <= 0
                    ? `${inr(0)} available — top up first or pay at the salon`
                    : walletBalance >= total
                      ? `${inr(walletBalance)} available · covers this booking`
                      : `${inr(walletBalance)} available · part payment, rest at the salon`
                }
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Online card payment is not available offline. The wallet is charged when you confirm the booking. The rest,
                if any, is collected at the salon.
              </p>
            </Card>

            <Card>
              <Field label="Anything the salon should know?">
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  placeholder="Allergies, preferred stylist, occasion…"
                />
              </Field>
            </Card>
          </div>

          <aside className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
            <SummaryCard
              branchName={branchName}
              chosen={chosen}
              subtotal={subtotal}
              discount={discount}
              total={total}
              couponCode={coupon?.code}
              slot={`${shortDate(date)} · ${time12(slot.startTime)} · ${slot.staffName}`}
              action={
                <Button size="lg" className="w-full" loading={busy} onClick={() => void confirm()}>
                  Confirm booking <Check className="h-4 w-4" />
                </Button>
              }
              hint={
                preference === 'wallet' && walletBalance < total && walletBalance > 0
                  ? `${inr(Math.min(walletBalance, total))} will be taken from your wallet now.`
                  : undefined
              }
              back={
                <Button variant="ghost" className="w-full" onClick={() => setStep(2)}>
                  <ArrowLeft className="h-4 w-4" /> Day & time
                </Button>
              }
            />
          </aside>

          {/* Concise mobile summary and confirm action */}
          <div className="space-y-3 rounded-lg border border-border bg-card p-4 lg:hidden">
            <div className="flex items-start justify-between gap-3 text-sm">
              <span className="text-muted-foreground">
                {chosen.length} service{chosen.length === 1 ? '' : 's'} · {shortDate(date)} at{' '}
                {time12(slot.startTime)}
              </span>
              <span className="shrink-0 font-semibold tabular-nums text-foreground">{inr(total)}</span>
            </div>
            {discount > 0 ? (
              <p className="text-xs text-sage">
                Coupon {coupon?.code} saved {inr(discount)}
              </p>
            ) : null}
            <Button className="w-full" size="lg" loading={busy} onClick={() => void confirm()}>
              Confirm booking <Check className="h-4 w-4" />
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setStep(2)}>
              <ArrowLeft className="h-4 w-4" /> Day & time
            </Button>
          </div>
        </div>
      ) : null}

      {/* Concise mobile summaries for the earlier steps */}
      {step === 1 ? (
        <div className="space-y-3 rounded-lg border border-border bg-card p-4 lg:hidden">
          <div className="flex items-start justify-between gap-3 text-sm">
            <span className="text-muted-foreground">
              {chosen.length} service{chosen.length === 1 ? '' : 's'} · {branchName || 'No branch'}
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-foreground">{inr(subtotal)}</span>
          </div>
          <Button className="w-full" disabled={!canLeaveStep1} onClick={() => setStep(2)}>
            Choose day & time <ArrowRight className="h-4 w-4" />
          </Button>
          {!canLeaveStep1 ? (
            <p className="text-xs text-muted-foreground">
              {chosen.length === 0 ? 'Pick at least one service to continue.' : 'Choose a branch to continue.'}
            </p>
          ) : null}
        </div>
      ) : null}
      {step === 2 ? (
        <div className="space-y-3 rounded-lg border border-border bg-card p-4 lg:hidden">
          <div className="flex items-start justify-between gap-3 text-sm">
            <span className="text-muted-foreground">
              {slot
                ? `${shortDate(date)} · ${time12(slot.startTime)} · ${slot.staffName}`
                : 'Pick a time slot'}
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-foreground">{inr(subtotal)}</span>
          </div>
          <Button className="w-full" disabled={!slot} onClick={() => setStep(3)}>
            Review booking <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn(
          'text-right text-foreground',
          strong ? 'text-base font-semibold' : 'font-medium',
        )}
      >
        {value}
      </span>
    </div>
  );
}

function PayOption({
  active,
  onClick,
  title,
  sub,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  sub: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-start gap-3 rounded-lg border p-3.5 text-left transition-colors',
        active ? 'border-primary ring-2 ring-ring/20' : 'border-border bg-card hover:border-foreground/20',
      )}
    >
      <span
        className={cn(
          'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border',
          active ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
        )}
      >
        {active ? <Check className="h-3 w-3" /> : null}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{sub}</span>
      </span>
    </button>
  );
}

function SummaryCard({
  branchName,
  chosen,
  subtotal,
  discount,
  total,
  couponCode,
  slot,
  action,
  back,
  hint,
}: {
  branchName?: string;
  chosen: Service[];
  subtotal: number;
  discount: number;
  total: number;
  couponCode?: string;
  slot?: string | null;
  action?: React.ReactNode;
  back?: React.ReactNode;
  hint?: string;
}) {
  return (
    <Card className="space-y-4">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold text-foreground">Your booking</h2>
      </div>
      {chosen.length === 0 ? (
        <p className="text-sm text-muted-foreground">No services picked yet.</p>
      ) : (
        <div className="space-y-3">
          {chosen.map((service) => (
            <div key={service.id} className="flex items-start justify-between gap-3 text-sm">
              <span className="text-foreground">
                {service.name}
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {service.durationMinutes} min
                </span>
              </span>
              <span className="font-medium tabular-nums text-foreground">{inr(service.price)}</span>
            </div>
          ))}
        </div>
      )}
      {branchName || slot ? (
        <div className="space-y-2.5 rounded-lg bg-muted/50 px-3.5 py-3 text-sm">
          {branchName ? (
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">
                Branch
              </p>
              <p className="mt-0.5 font-medium text-foreground">{branchName}</p>
            </div>
          ) : null}
          {slot ? (
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">
                Time
              </p>
              <p className="mt-0.5 font-medium text-foreground">{slot}</p>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="space-y-1.5 border-t border-border pt-4 text-sm">
        <Row label="Services" value={inr(subtotal)} />
        {discount > 0 ? <Row label={`Coupon ${couponCode ?? ''}`} value={`− ${inr(discount)}`} /> : null}
        <div className="border-t border-border pt-2">
          <Row label="Total" value={inr(total)} strong />
        </div>
      </div>
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {action}
      {back}
    </Card>
  );
}
