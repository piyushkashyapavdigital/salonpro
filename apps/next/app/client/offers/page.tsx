'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Gift, Sparkles, Star, TicketPercent } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { customerApi } from '@/lib/api';
import type { OffersResponse } from '@/lib/engine/types';
import { inr } from '@/lib/utils';
import { Button, Card, EmptyState, PageLoading, SectionTitle } from '@/components/ui';
import { PageHead } from '@/components/shell';

export default function ClientOffersPage() {
  const offers = useApi<OffersResponse>(['customer.offers'], () => customerApi.offers());
  const data = offers.data;

  if (offers.loading && !data) return <PageLoading />;

  return (
    <div>
      <PageHead
        eyebrow="Offers"
        title="A little extra, just for you."
        subtitle="Use a coupon when you book, or top up your wallet with bonus credit."
        actions={
          <Link href="/client" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        }
      />

      <div className="space-y-8">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="flex items-center gap-3 bg-gradient-to-br from-amber-soft to-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-amber">
              <Star className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-bold text-ink-faint">Loyalty</p>
              <p className="text-[19px] font-bold tabular-nums text-ink">{data?.loyalty.points ?? 0} points</p>
              <p className="text-xs text-ink-soft">{data?.loyalty.lifetimePoints ?? 0} earned since you joined</p>
            </div>
          </Card>
          <Card className="flex items-center gap-3 sm:col-span-2">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <TicketPercent className="h-5 w-5" />
            </span>
            <p className="text-sm leading-relaxed text-ink-soft">
              Apply a coupon on the last step of booking. The discount is checked when you book and rounded to whole rupees.
            </p>
          </Card>
        </div>

        <section>
          <SectionTitle eyebrow="Coupons" title="Money off your next visit" />
          {(data?.coupons.length ?? 0) === 0 ? (
            <EmptyState icon={<TicketPercent className="h-5 w-5" />} title="No coupons right now" message="New offers appear here when the salon publishes them." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {data!.coupons.map((coupon) => (
                <Card key={coupon.id} className="relative overflow-hidden p-0">
                  <div className="flex items-stretch">
                    <div className="flex w-28 shrink-0 flex-col items-center justify-center bg-gradient-to-br from-brand to-brand-deep p-4 text-center text-white">
                      <span className="text-[28px] font-bold leading-none tracking-[-0.03em]">
                        {coupon.type === 'percent' ? `${coupon.value}%` : inr(coupon.value)}
                      </span>
                      <span className="mt-1 text-[10px] font-bold text-white/70">off</span>
                    </div>
                    <div className="flex-1 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[15px] font-bold leading-snug text-ink">{coupon.description}</p>
                          {coupon.minAmount ? (
                            <p className="mt-1 text-xs text-ink-faint">Minimum spend {inr(coupon.minAmount)}</p>
                          ) : null}
                          {coupon.endAt ? (
                            <p className="mt-0.5 text-xs text-ink-faint">Valid until {coupon.endAt.slice(0, 10)}</p>
                          ) : null}
                        </div>
                        <span className="shrink-0 rounded-xl border border-dashed border-brand/40 bg-brand-tint px-3 py-2 font-mono text-[13px] font-bold tracking-wider text-brand-deep">
                          {coupon.code}
                        </span>
                      </div>
                      <Link href="/client/book" className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-bold text-brand hover:underline">
                        Book and apply <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        <section>
          <SectionTitle
            eyebrow="Wallet"
            title="Top-up offers"
            action={
              <Link href="/client/wallet" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand hover:underline">
                Open wallet <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          {(data?.rechargeOffers.length ?? 0) === 0 ? (
            <EmptyState icon={<Gift className="h-5 w-5" />} title="No top-up offers right now" message="The salon has no bonus offers at the moment." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">
              {data!.rechargeOffers.map((offer) => (
                <Card key={offer.id} className="border-brand/15 bg-gradient-to-br from-brand-tint to-white">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-[10px] font-bold text-brand">
                    <Sparkles className="h-3 w-3" /> Bonus
                  </span>
                  <h3 className="mt-3 text-[17px] font-bold tracking-[-0.02em] text-ink">{offer.label}</h3>
                  <p className="mt-1 text-sm text-ink-soft">
                    Pay <span className="font-bold text-ink">{inr(offer.payAmount)}</span> · get {inr(offer.bonusAmount)} bonus
                  </p>
                  <p className="mt-1 text-xs text-ink-faint">Worth {inr(offer.totalValue)} in your wallet</p>
                  <Link href="/client/wallet" className="mt-4 block">
                    <Button variant="brand" className="w-full">
                      Top up {inr(offer.payAmount)}
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
