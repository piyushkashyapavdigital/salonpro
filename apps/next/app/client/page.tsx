'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Clock,
  Gift,
  MapPin,
  Scissors,
  TicketPercent,
  Wallet,
} from 'lucide-react';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { api, customerApi } from '@/lib/api';
import { inr, statusLabel, statusTone, time12, greeting, cn } from '@/lib/utils';
import { Alert, Badge, buttonVariants, Card, EmptyState, PageLoading } from '@/components/ui';
import type { Appointment } from '@salonpro/shared';
import type { HomeResponse } from '@/lib/engine/types';

export default function ClientHomePage() {
  const { session } = useSession();
  const home = useApi<HomeResponse>(['customer.home'], () => customerApi.home());
  const salon = useApi<{ salon: { name: string; address: string } }>(['catalog.salon'], () => api('/catalog/salon'));
  const [category, setCategory] = useState('All');

  const data = home.data;
  const popular = data?.popular ?? [];
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(popular.map((s) => s.category).filter(Boolean)))],
    [popular],
  );
  const visible = category === 'All' ? popular : popular.filter((s) => s.category === category);
  const next = data?.upcoming?.[0] as Appointment | undefined;
  const wallet = data?.wallet;
  const firstName = (session?.user.name ?? 'there').split(' ')[0];

  if (home.loading && !data) return <PageLoading />;

  return (
    <div className="space-y-10">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{greeting()}</p>
          <h1 className="mt-1 font-display text-[44px] font-medium leading-[0.95] tracking-[-0.035em] text-foreground sm:text-[56px]">
            {firstName}.
          </h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <MapPin className="h-3.5 w-3.5 text-brand" /> {salon.data?.salon.name ?? 'Your salon'}
            </span>
            {salon.data?.salon.address ? <span className="text-muted-foreground">{salon.data.salon.address}</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/client/wallet" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            <Wallet className="h-4 w-4" /> {inr(wallet?.totalBalance ?? 0)}
          </Link>
          <Link href="/client/book" className={buttonVariants({ size: 'lg' })}>
            Book a visit <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      {home.error ? (
        <Alert tone="error">
          {home.error}{' '}
          <button className="font-semibold underline" onClick={() => void home.reload()}>
            Try again
          </button>
        </Alert>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1.5fr_0.8fr]">
        {/* Next visit: the bold element of the client home */}
        {next ? (
          <section className="relative overflow-hidden rounded-2xl bg-ink p-6 text-canvas sm:p-8">
            <div className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full border border-canvas/10" />
            <div className="relative flex h-full flex-col justify-between gap-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-2 rounded-full bg-canvas/10 px-3 py-1 text-xs font-medium text-canvas/85">
                    <span className="size-1.5 rounded-full bg-[#7fd8a8]" /> Next visit
                  </p>
                  <p className="mt-6 font-display text-[64px] font-medium leading-[0.88] tracking-[-0.04em] tabular-nums sm:text-[80px]">
                    {next.date.slice(8, 10)}
                  </p>
                  <p className="mt-2 text-sm text-canvas/60">
                    {new Date(`${next.date}T00:00:00`).toLocaleDateString('en-IN', {
                      weekday: 'long',
                      month: 'long',
                    })}{' '}
                    · {time12(next.startTime)} – {time12(next.endTime)}
                  </p>
                </div>
                <Badge tone={statusTone(next.status)}>{statusLabel(next.status)}</Badge>
              </div>

              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <p className="text-lg font-semibold leading-snug tracking-[-0.01em] sm:text-xl">
                    {next.services.map((s) => s.name).join(' + ')}
                  </p>
                  <p className="mt-1 text-sm text-canvas/65">
                    {next.staffName ? `with ${next.staffName}` : 'Stylist assigned at the salon'} ·{' '}
                    {next.paymentStatus === 'paid' ? 'Paid' : `${inr(next.totalAmount)} at the salon`}
                  </p>
                </div>
                <Link
                  href={`/client/visits/${next.id}`}
                  className={buttonVariants({ size: 'lg', className: 'bg-canvas text-ink hover:bg-canvas/90' })}
                >
                  Open visit <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </section>
        ) : (
          <Card className="flex flex-col justify-between gap-6 sm:p-8">
            <div>
              <span className="flex size-10 items-center justify-center rounded-full bg-brand-soft text-brand">
                <CalendarDays className="h-5 w-5" />
              </span>
              <h2 className="mt-4 font-display text-3xl font-medium tracking-[-0.03em] text-foreground">
                Nothing booked yet.
              </h2>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
                Pick a service and a time that suits you — it takes a few taps.
              </p>
            </div>
            <div>
              <Link href="/client/book" className={buttonVariants({ size: 'lg' })}>
                Book a visit <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </Card>
        )}

        {/* Wallet */}
        <Card className="flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-muted-foreground">Salon wallet</p>
              <Link
                href="/client/wallet"
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-soft hover:text-foreground"
              >
                Top up <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <p className="mt-4 font-display text-[40px] font-medium leading-none tracking-[-0.035em] tabular-nums text-foreground">
              {inr(wallet?.totalBalance ?? 0)}
            </p>
            <div className="mt-5 grid grid-cols-2 divide-x divide-line border-t border-line pt-4">
              <div className="pr-4">
                <p className="text-xs text-muted-foreground">Purchased</p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
                  {inr(wallet?.cashBalance ?? 0)}
                </p>
              </div>
              <div className="pl-4">
                <p className="text-xs text-muted-foreground">Bonus</p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
                  {inr(wallet?.bonusBalance ?? 0)}
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className="tabular-nums">{data?.loyalty.points ?? 0} loyalty points</span>
            <Link href="/client/offers" className="inline-flex items-center gap-1 font-medium text-ink-soft hover:text-foreground">
              <TicketPercent className="h-3.5 w-3.5" /> Offers
            </Link>
          </div>
        </Card>
      </div>

      {/* Popular services */}
      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-[26px] font-medium leading-none tracking-[-0.03em] text-foreground">
            Popular right now
          </h2>
          <Link
            href="/client/book"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-soft hover:text-foreground"
          >
            Full menu <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={cn(
                'sp-press shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold',
                category === item
                  ? 'border-ink bg-ink text-canvas'
                  : 'border-line bg-card text-ink-soft hover:border-ink/25 hover:text-foreground',
              )}
            >
              {item}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon={<Scissors className="h-5 w-5" />}
            title="No services yet"
            message="The salon is still setting up the menu. Check back soon."
          />
        ) : (
          <Card padded={false} className="grid overflow-hidden sm:grid-cols-2">
            {visible.map((service, index) => (
              <Link
                key={service.id}
                href={`/client/book?service=${service.id}`}
                className={cn(
                  'group flex items-center gap-4 px-5 py-4 transition-colors duration-150 hover:bg-muted/50',
                  index > 0 && 'border-t border-line-soft',
                  index % 2 === 1 && 'sm:border-l sm:border-line-soft',
                  index === 1 && 'sm:border-t-0',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-foreground">{service.name}</span>
                  <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{service.category || 'Service'}</span>
                    <span className="text-line">/</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3 w-3" /> {service.durationMinutes} min
                    </span>
                    {service.bookings ? (
                      <>
                        <span className="text-line">/</span>
                        <span className="tabular-nums">{service.bookings} booked</span>
                      </>
                    ) : null}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-sm font-semibold tabular-nums text-foreground">{inr(service.price)}</span>
                  <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                    Book <ArrowRight className="h-3 w-3" />
                  </span>
                </span>
              </Link>
            ))}
          </Card>
        )}
      </section>

      {/* Offers */}
      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <h2 className="font-display text-[26px] font-medium leading-none tracking-[-0.03em] text-foreground">
            Offers for you
          </h2>
          <Link
            href="/client/offers"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-soft hover:text-foreground"
          >
            All offers <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {data?.offers?.length ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {data.offers.slice(0, 4).map((coupon) => (
              <Card key={coupon.id} className="flex items-start justify-between gap-4 p-5">
                <div className="min-w-0">
                  <p className="font-display text-xl font-medium leading-none tracking-[-0.02em] text-foreground">
                    {coupon.type === 'percent' ? `${coupon.value}% off` : `${inr(coupon.value)} off`}
                  </p>
                  <p className="mt-2 text-sm leading-snug text-foreground">{coupon.description}</p>
                  {coupon.minAmount ? (
                    <p className="mt-1 text-xs text-muted-foreground">Above {inr(coupon.minAmount)}</p>
                  ) : null}
                </div>
                <span className="shrink-0 rounded-[10px] border border-dashed border-brand/40 bg-brand-tint px-3 py-1.5 text-xs font-bold tracking-wider text-brand-deep">
                  {coupon.code}
                </span>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Gift className="h-5 w-5" />}
            title="No offers today"
            message="Your salon has no active coupons right now."
          />
        )}
      </section>
    </div>
  );
}

