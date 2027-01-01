'use client';

import React, { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Gift, Plus, Sparkles, Wallet as WalletIcon } from 'lucide-react';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { customerApi, paymentsApi } from '@/lib/api';
import type { WalletResponse } from '@/lib/engine/types';
import { inr, inrShort, niceDateTime, plusDays } from '@/lib/utils';
import { Alert, Button, Card, EmptyState, Field, Input, PageLoading, SectionTitle } from '@/components/ui';
import { PageHead } from '@/components/shell';

export default function WalletPage() {
  const { refreshSession } = useSession();
  const wallet = useApi<WalletResponse>(['customer.wallet'], () => customerApi.wallet());
  const offers = useApi(['customer.offers'], () => customerApi.offers());
  const [busy, setBusy] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const [message, setMessage] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);

  const data = wallet.data;
  const balance = data?.wallet;

  const topUp = async (params: { key: string; amount: number; bonus: number; label: string; offerId?: string }) => {
    setBusy(params.key);
    setMessage(null);
    try {
      const order = await paymentsApi.createOrder({
        purpose: 'wallet_recharge',
        amount: params.amount,
        ...(params.offerId ? { offerId: params.offerId } : {}),
      });
      await paymentsApi.payLocal(order);
      const total = params.amount + params.bonus;
      setMessage({
        tone: 'success',
        text:
          params.bonus > 0
            ? `Added ${inr(total)} — ${inr(params.amount)} paid + ${inr(params.bonus)} bonus (${params.label}). Saved on this device.`
            : `Added ${inr(total)} to your wallet (${params.label}). Saved on this device.`,
      });
      await wallet.reload();
      await refreshSession();
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : 'Top-up failed.' });
    } finally {
      setBusy(null);
    }
  };

  const topUpCustom = () => {
    const rupees = Number(custom.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(rupees) || rupees < 100) {
      setMessage({ tone: 'error', text: 'Enter an amount of ₹100 or more.' });
      return;
    }
    void topUp({ key: 'custom', amount: Math.round(rupees * 100), bonus: 0, label: 'Custom top-up' });
  };

  if (wallet.loading && !data) return <PageLoading />;

  const offerList = data?.offers?.length ? data.offers : offers.data?.rechargeOffers ?? [];

  return (
    <div>
      <PageHead
        eyebrow="Salon wallet"
        title="Your balance, clear as day."
        subtitle="Purchased money and bonus live side by side. Bonus is spendable on services, not refundable as cash."
      />

      <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-5">
          <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-brand-deep via-brand to-[#b8586d] p-7 text-white shadow-lift">
            <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10" />
            <div className="absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-black/10" />
            <div className="relative">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold text-white/70">Total balance</p>
                <WalletIcon className="h-5 w-5 text-white/70" />
              </div>
              <p className="mt-3 text-[46px] font-bold leading-none tracking-[-0.04em] tabular-nums">{inr(balance?.totalBalance ?? 0)}</p>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
                  <p className="text-[10px] font-bold text-white/60">Purchased</p>
                  <p className="mt-1 text-lg font-bold tabular-nums">{inr(balance?.cashBalance ?? 0)}</p>
                </div>
                <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
                  <p className="text-[10px] font-bold text-white/60">Bonus</p>
                  <p className="mt-1 text-lg font-bold tabular-nums">{inr(balance?.bonusBalance ?? 0)}</p>
                </div>
              </div>
              <p className="mt-5 text-xs text-white/60">
                {data?.bonusExpiryDays ? `Bonus expires after ${data.bonusExpiryDays} days. Purchased value never expires.` : 'Purchased value never expires.'}
              </p>
            </div>
          </div>

          {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}

          <Card className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-sage-soft text-sage">
                <Plus className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[16px] font-bold text-ink">Add your own amount</h2>
                <p className="text-xs text-ink-soft">Top up any amount from ₹100.</p>
              </div>
            </div>
            <div className="flex items-end gap-2">
              <Field label="Amount (₹)" className="flex-1">
                <Input
                  value={custom}
                  onChange={(e) => setCustom(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
                  inputMode="numeric"
                  placeholder="500"
                />
              </Field>
              <Button variant="brand" className="mb-[1px]" loading={busy === 'custom'} disabled={busy !== null && busy !== 'custom'} onClick={topUpCustom}>
                Add money
              </Button>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <div>
            <SectionTitle eyebrow="More value" title="Top-up offers" />
            {offerList.length === 0 ? (
              <EmptyState icon={<Gift className="h-5 w-5" />} title="No offers right now" message="This salon has not published a top-up offer." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {offerList.map((offer) => (
                  <Card key={offer.id} className="flex flex-col justify-between gap-4 border-brand/15 bg-gradient-to-br from-brand-tint to-white p-5">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-1 text-[10px] font-bold text-brand">
                        <Sparkles className="h-3 w-3" /> {offer.bonusAmount >= 10000 ? 'Best value' : 'Bonus'}
                      </span>
                      <p className="mt-3 text-[19px] font-bold leading-tight tracking-[-0.02em] text-ink">{offer.label}</p>
                      <p className="mt-1 text-sm text-ink-soft">
                        Pay <span className="font-bold text-ink">{inr(offer.payAmount)}</span> · get {inr(offer.bonusAmount)} bonus
                      </p>
                      <p className="mt-1 text-xs text-ink-faint">Worth {inr(offer.totalValue)} in your wallet</p>
                    </div>
                    <Button
                      variant="brand"
                      loading={busy === offer.id}
                      disabled={busy !== null && busy !== offer.id}
                      onClick={() =>
                        void topUp({
                          key: offer.id,
                          amount: offer.payAmount,
                          bonus: offer.bonusAmount,
                          label: offer.label,
                          offerId: offer.id,
                        })
                      }
                    >
                      Pay {inr(offer.payAmount)}
                    </Button>
                  </Card>
                ))}
              </div>
            )}
          </div>

          <div>
            <SectionTitle eyebrow="Statement" title="Recent activity" />
            {(data?.transactions.length ?? 0) === 0 ? (
              <EmptyState icon={<WalletIcon className="h-5 w-5" />} title="No wallet activity yet" message="Recharges, salon payments and rewards appear here." />
            ) : (
              <Card padded={false} className="overflow-hidden">
                {data!.transactions.map((tx, i) => (
                  <div key={tx.id} className={`flex items-center gap-3 px-5 py-4 ${i > 0 ? 'border-t border-line-soft' : ''}`}>
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                        tx.amount >= 0 ? 'bg-sage-soft text-sage' : 'bg-brand-soft text-brand'
                      }`}
                    >
                      {tx.amount >= 0 ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-ink">{tx.reason ?? tx.type.replace(/_/g, ' ')}</p>
                      <p className="text-xs text-ink-faint">
                        {niceDateTime(tx.createdAt)} · {tx.balanceType === 'bonus' ? 'bonus' : 'purchased'}
                      </p>
                    </div>
                    <p className={`text-[15px] font-bold tabular-nums ${tx.amount >= 0 ? 'text-sage' : 'text-ink'}`}>
                      {tx.amount >= 0 ? '+' : '−'}
                      {inr(Math.abs(tx.amount))}
                    </p>
                  </div>
                ))}
              </Card>
            )}
          </div>
        </div>
      </div>

      <p className="mt-6 text-xs leading-relaxed text-ink-faint">
        No real money moves on this device. Balances are worked out from the wallet records saved here — every line above is a recorded movement.{' '}
        Next bonus expiry check: {plusDays(30).slice(0, 10)}.
      </p>
    </div>
  );
}
