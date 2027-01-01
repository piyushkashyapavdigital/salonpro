'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CalendarDays, Check, Clock, MapPin, MoveRight, Scissors, Star, X } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { catalogApi, customerApi } from '@/lib/api';
import type { AvailabilityResponse, ReviewLinkResponse } from '@/lib/engine/types';
import { cn, inr, methodLabel, niceDate, plusDays, shortDate, statusLabel, statusTone, time12, todayIso } from '@/lib/utils';
import { Alert, Badge, Button, Card, EmptyState, Field, Loading, PageLoading, Sheet, Textarea } from '@/components/ui';
import { PageHead } from '@/components/shell';
import type { Appointment } from '@salonpro/shared';

export default function VisitDetailPage() {
  const params = useParams<{ id: string }>();
  const id = String(params.id ?? '');
  const router = useRouter();
  const visit = useApi(['customer.booking', id], () => customerApi.booking(id));
  const appointment = visit.data?.appointment;
  const canChange = appointment ? ['booked', 'confirmed'].includes(appointment.status) : false;

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const reviewInfo = useApi<ReviewLinkResponse | null>(['customer.reviewLink', appointment?.status, id], async () => (appointment?.status === 'completed' ? customerApi.reviewLink(id) : null));
  const [rating, setRating] = useState(0);
  const [note, setNote] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const alreadyReviewed = reviewed || Boolean(reviewInfo.data?.alreadyReviewed);

  const cancelVisit = async () => {
    setBusy(true);
    setError(null);
    try {
      await customerApi.cancel(id, 'Cancelled from the app');
      setMessage('Cancelled. You can book again any time.');
      setCancelOpen(false);
      await visit.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel the visit.');
    } finally {
      setBusy(false);
    }
  };

  const submitReview = async () => {
    if (rating < 1) return;
    setReviewBusy(true);
    setError(null);
    try {
      await customerApi.submitReview({ appointmentId: id, rating, message: note.trim() || undefined });
      setReviewed(true);
      setMessage('Thank you! Your review is saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the review.');
    } finally {
      setReviewBusy(false);
    }
  };

  if (visit.loading && !appointment) return <PageLoading />;
  if (!appointment) {
    return (
      <div>
        <BackLink />
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title="Visit not found"
          message={visit.error ?? 'This visit could not be loaded.'}
          action={
            <Button variant="brand" onClick={() => void visit.reload()}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const due = Math.max(0, appointment.totalAmount - appointment.paidAmount);

  return (
    <div className="mx-auto max-w-4xl">
      <BackLink />
      <PageHead
        eyebrow="Visit details"
        title={niceDate(appointment.date)}
        subtitle={`${time12(appointment.startTime)} – ${time12(appointment.endTime)} · ${appointment.durationMinutes} min`}
        actions={<Badge tone={statusTone(appointment.status)}>{statusLabel(appointment.status)}</Badge>}
      />

      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        {message ? <Alert tone="success">{message}</Alert> : null}

        <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr]">
          <Card className="space-y-5">
            <div className="space-y-3">
              {appointment.services.map((service) => (
                <div key={service.serviceId} className="flex items-start justify-between gap-4">
                  <span className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-brand-soft text-brand">
                      <Scissors className="h-4 w-4" />
                    </span>
                    <span className="text-[15px] font-semibold text-ink">{service.name}</span>
                  </span>
                  <span className="font-semibold tabular-nums text-ink">{inr(service.price)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-2 border-t border-line-soft pt-4 text-sm">
              <Line label="Services" value={inr(appointment.subtotal)} />
              {appointment.discount > 0 ? <Line label={`Discount${appointment.couponCode ? ` · ${appointment.couponCode}` : ''}`} value={`− ${inr(appointment.discount)}`} /> : null}
              <Line label="Total" value={inr(appointment.totalAmount)} strong />
              <Line
                label="Payment"
                value={
                  appointment.paymentStatus === 'paid'
                    ? `Paid (${methodLabel(appointment.paymentMethod)})`
                    : `${inr(appointment.paidAmount)} paid · ${inr(due)} due`
                }
              />
            </div>

            {canChange ? (
              <div className="flex flex-wrap gap-2 border-t border-line-soft pt-4">
                <Button variant="secondary" onClick={() => setMoveOpen(true)}>
                  <MoveRight className="h-4 w-4" /> Move this visit
                </Button>
                <Button variant="danger" onClick={() => setCancelOpen(true)}>
                  <X className="h-4 w-4" /> Cancel visit
                </Button>
              </div>
            ) : (
              <p className="border-t border-line-soft pt-4 text-xs leading-relaxed text-ink-faint">
                A visit can be moved or cancelled while it is booked or confirmed. Contact the salon for anything else.
              </p>
            )}
          </Card>

          <div className="space-y-4">
            <Card className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-ink">
                <MapPin className="h-4 w-4 text-brand" /> Appointment
              </div>
              <Line label="Stylist" value={appointment.staffName ?? 'To be assigned'} />
              {appointment.couponCode ? <Line label="Coupon" value={appointment.couponCode} /> : null}
              <Line label="Booking reference" value={appointment.id.slice(0, 8).toUpperCase()} />
              {appointment.notes ? <Line label="Your note" value={appointment.notes} /> : null}
            </Card>

            <Card className="flex items-center gap-3 bg-ink text-white">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-[#f3cdd2]">
                <Clock className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[11px] font-bold text-white/45">Arrive a little early</p>
                <p className="text-sm font-semibold text-white/90">Relax, your stylist is ready for you.</p>
              </div>
            </Card>
          </div>
        </div>

        {appointment.status === 'completed' ? (
          <Card className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                <Star className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-[18px] font-bold tracking-[-0.02em] text-ink">How was your visit?</h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                  Your review is linked to this visit. Only the salon team can see it — it is never shown to other customers.
                </p>
              </div>
            </div>
            {reviewInfo.loading && !reviewInfo.data ? (
              <Loading label="Checking your review…" />
            ) : alreadyReviewed ? (
              <Alert tone="success">
                <span className="inline-flex items-center gap-2">
                  <Check className="h-4 w-4" /> You already reviewed this visit. Thank you for the feedback.
                </span>
              </Alert>
            ) : (
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-[13px] font-semibold text-ink-soft">Tap a star rating</p>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`${star} star${star === 1 ? '' : 's'}`}
                        className="rounded-full p-1 transition-transform hover:scale-110"
                      >
                        <Star
                          className={cn('h-8 w-8', star <= rating ? 'fill-amber text-amber' : 'text-line')}
                          strokeWidth={1.8}
                        />
                      </button>
                    ))}
                    {rating > 0 ? <span className="ml-2 text-sm font-bold text-ink">{rating} of 5 stars</span> : null}
                  </div>
                </div>
                <Field label="Your note (optional)">
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Tell the salon about your visit" />
                </Field>
                <div className="flex items-center gap-3">
                  <Button variant="brand" loading={reviewBusy} disabled={rating < 1} onClick={() => void submitReview()}>
                    Save review
                  </Button>
                  {rating < 1 ? <span className="text-xs text-ink-faint">Pick 1 to 5 stars first.</span> : null}
                </div>
              </div>
            )}
          </Card>
        ) : null}
      </div>

      <MoveSheet
        open={moveOpen}
        appointment={appointment}
        onClose={() => setMoveOpen(false)}
        onDone={async (text) => {
          setMoveOpen(false);
          setMessage(text);
          await visit.reload();
        }}
        onError={(text) => setError(text)}
      />

      <Sheet
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this visit?"
        description={
          appointment.paymentStatus === 'paid' || appointment.paidAmount > 0
            ? 'Any wallet amount is returned to your wallet. The slot is released for other customers.'
            : 'The slot is released for other customers.'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelOpen(false)}>
              Keep it
            </Button>
            <Button variant="danger" loading={busy} onClick={() => void cancelVisit()}>
              Cancel visit
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-ink-soft">
          {appointment.services.map((s) => s.name).join(', ')} on {shortDate(appointment.date)} at {time12(appointment.startTime)}.
        </p>
      </Sheet>
    </div>
  );
}

function BackLink() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.back()}
      className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft hover:text-ink"
    >
      <ArrowLeft className="h-3.5 w-3.5" /> Back
    </button>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="text-ink-soft">{label}</span>
      <span className={cn('text-right text-ink', strong ? 'text-base font-bold' : 'font-semibold')}>{value}</span>
    </div>
  );
}

function MoveSheet({
  open,
  appointment,
  onClose,
  onDone,
  onError,
}: {
  open: boolean;
  appointment: Appointment;
  onClose: () => void;
  onDone: (message: string) => Promise<void> | void;
  onError: (message: string) => void;
}) {
  const [date, setDate] = useState(todayIso());
  const [slot, setSlot] = useState<{ startTime: string; endTime: string; staffId: string; staffName: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => plusDays(i)), []);
  const availability = useApi<AvailabilityResponse | null>(['catalog.availability', open, date, appointment.id], async () => {
      if (!open) return null;
      return catalogApi.availability({
        branchId: appointment.branchId,
        date,
        serviceIds: appointment.services.map((s) => s.serviceId),
      });
    });

  useEffect(() => {
    if (open) setSlot(null);
  }, [date, open]);

  const save = async () => {
    if (!slot) return;
    setBusy(true);
    try {
      await customerApi.reschedule(appointment.id, { date, startTime: slot.startTime, staffId: slot.staffId });
      await onDone(`Moved to ${shortDate(date)} at ${time12(slot.startTime)}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not move the visit.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Move this visit"
      description="Choose a new day and a free time. The old slot is released."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Never mind
          </Button>
          <Button variant="brand" disabled={!slot} loading={busy} onClick={() => void save()}>
            Move visit
          </Button>
        </>
      }
    >
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
        {days.map((day) => {
          const active = day === date;
          const [weekday, num, month] = shortDate(day).split(' ');
          return (
            <button
              key={day}
              type="button"
              onClick={() => setDate(day)}
              className={cn(
                'flex w-[64px] shrink-0 flex-col items-center rounded-2xl border px-2 py-2.5',
                active ? 'border-brand bg-brand text-white' : 'border-line bg-white',
              )}
            >
              <span className={cn('text-[10px] font-bold uppercase', active ? 'text-white/70' : 'text-ink-faint')}>{weekday}</span>
              <span className="text-xl font-bold leading-tight tabular-nums">{num}</span>
              <span className={cn('text-[10px]', active ? 'text-white/70' : 'text-ink-faint')}>{month}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-4">
        {availability.loading ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-2xl bg-canvas-deep/60" />
            ))}
          </div>
        ) : availability.data?.closed ? (
          <EmptyState icon={<CalendarDays className="h-5 w-5" />} title="Closed that day" message={availability.data.reason ?? 'Pick another day.'} />
        ) : (availability.data?.slots.length ?? 0) === 0 ? (
          <EmptyState icon={<Clock className="h-5 w-5" />} title="No free slots" message="Nothing is free that day — try another." />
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
                    'rounded-2xl border px-2 py-2.5 text-center',
                    active ? 'border-brand bg-brand text-white' : 'border-line bg-white hover:border-brand/40',
                  )}
                >
                  <span className="block text-[13px] font-bold tabular-nums">{time12(option.startTime)}</span>
                  <span className={cn('block truncate text-[10px]', active ? 'text-white/75' : 'text-ink-faint')}>{option.staffName}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Sheet>
  );
}
