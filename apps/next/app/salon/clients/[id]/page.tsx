'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, CalendarDays, Plus, Wallet } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { adminApi } from '@/lib/api';
import { errorText } from '@/lib/session';
import type { Appointment, Wallet as WalletType, WalletTransaction } from '@salonpro/shared';
import type { CustomerProfile } from '@/lib/engine/types';
import { cn, inr, niceDate, niceDateTime, shortDate, statusLabel, statusTone, time12 } from '@/lib/utils';
import { Alert, Avatar, Badge, Button, Card, EmptyState, Field, Input, PageLoading, SectionTitle, Sheet } from '@/components/ui';

interface DetailResponse {
  profile: CustomerProfile;
  wallet: WalletType | null;
  appointments: Appointment[];
  transactions: WalletTransaction[];
  loyalty: { points: number; lifetimePoints: number } | null;
}

export default function SalonClientDetailPage() {
  const params = useParams<{ id: string }>();
  const id = String(params.id ?? '');
  const router = useRouter();
  const detail = useApi<DetailResponse>(['admin.customer', id], () => adminApi.customer(id));
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const data = detail.data;

  if (detail.loading && !data) return <PageLoading />;
  if (!data) {
    return (
      <div>
        <BackLink />
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title="Client not found"
          message={detail.error ?? 'This client could not be loaded.'}
          action={
            <Button variant="brand" onClick={() => void detail.reload()}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const { profile, wallet, appointments, transactions, loyalty } = data;
  const upcoming = appointments.filter((a) => ['booked', 'confirmed', 'checked_in', 'in_progress'].includes(a.status));

  return (
    <div>
      <BackLink />

      {message ? (
        <div className="mb-4">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      ) : null}

      <Card className="relative mb-5 flex flex-col gap-5 overflow-hidden sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <Avatar name={profile.name} size="lg" className="h-16 w-16 text-lg" />
          <div className="min-w-0">
            <h1 className="truncate text-[26px] font-bold leading-tight tracking-[-0.03em] text-ink">{profile.name}</h1>
            <p className="text-sm text-ink-soft">{profile.phone}</p>
            <p className="mt-0.5 text-xs text-ink-faint">
              Client since {niceDate(profile.createdAt.slice(0, 10))} · {profile.marketingConsent ? 'accepts offers' : 'no marketing'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setAdjustOpen(true)}>
            <Wallet className="h-4 w-4" /> Adjust wallet
          </Button>
        </div>
      </Card>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat label="Completed visits" value={String(profile.totalVisits)} />
        <MiniStat label="Total spend" value={inr(profile.totalCompletedSpend)} />
        <MiniStat label="Average spend" value={inr(profile.averageSpend)} />
        <MiniStat
          label="Wallet balance"
          value={inr(wallet?.totalBalance ?? 0)}
          sub={`${inr(wallet?.cashBalance ?? 0)} purchased · ${inr(wallet?.bonusBalance ?? 0)} bonus`}
        />
      </div>

      {loyalty && loyalty.points > 0 ? (
        <p className="mb-5 text-xs text-ink-soft">
          Loyalty: <span className="font-bold text-ink">{loyalty.points} points</span> ({loyalty.lifetimePoints} earned in total).
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <section>
          <SectionTitle eyebrow="History" title="Visits" action={<span className="text-xs text-ink-faint">{upcoming.length} upcoming</span>} />
          {appointments.length === 0 ? (
            <EmptyState icon={<CalendarDays className="h-5 w-5" />} title="No visits yet" message="Their first booking or walk-in will show here." />
          ) : (
            <Card padded={false} className="overflow-hidden">
              {appointments.map((appointment, i) => {
                const [, num, month] = shortDate(appointment.date).split(' ');
                return (
                  <div key={appointment.id} className={cn('flex items-center gap-3 px-4 py-3.5 sm:px-5', i > 0 && 'border-t border-line-soft')}>
                    <span className="flex h-12 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-canvas text-ink">
                      <span className="text-[15px] font-bold leading-none tabular-nums">{num}</span>
                      <span className="mt-0.5 text-[9px] font-bold text-ink-faint">{month}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-bold text-ink">{appointment.services.map((s) => s.name).join(' + ')}</p>
                        <Badge tone={statusTone(appointment.status)}>{statusLabel(appointment.status)}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-soft">
                        {time12(appointment.startTime)}
                        {appointment.staffName ? ` · ${appointment.staffName}` : ''} ·{' '}
                        {appointment.paymentStatus === 'paid' ? 'Paid' : `${inr(appointment.paidAmount)} paid`}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-ink">{inr(appointment.totalAmount)}</span>
                  </div>
                );
              })}
            </Card>
          )}
        </section>

        <section>
          <SectionTitle eyebrow="Ledger" title="Wallet activity" />
          {transactions.length === 0 ? (
            <EmptyState icon={<Wallet className="h-5 w-5" />} title="No wallet activity" message="Top-ups, visit payments and adjustments appear here." />
          ) : (
            <Card padded={false} className="overflow-hidden">
              {transactions.map((tx, i) => (
                <div key={tx.id} className={cn('flex items-center gap-3 px-4 py-3.5', i > 0 && 'border-t border-line-soft')}>
                  <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', tx.amount >= 0 ? 'bg-sage-soft text-sage' : 'bg-brand-soft text-brand')}>
                    {tx.amount >= 0 ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-ink">{tx.reason ?? tx.type.replace(/_/g, ' ')}</p>
                    <p className="text-xs text-ink-faint">
                      {niceDateTime(tx.createdAt)} · {tx.balanceType}
                    </p>
                  </div>
                  <span className={cn('shrink-0 text-sm font-bold tabular-nums', tx.amount >= 0 ? 'text-sage' : 'text-ink')}>
                    {tx.amount >= 0 ? '+' : '−'}
                    {inr(Math.abs(tx.amount))}
                  </span>
                </div>
              ))}
            </Card>
          )}
        </section>
      </div>

      <AdjustWalletSheet
        open={adjustOpen}
        customerId={profile.customerId}
        customerName={profile.name}
        onClose={() => setAdjustOpen(false)}
        onDone={async (text) => {
          setAdjustOpen(false);
          setMessage({ tone: 'success', text });
          await detail.reload();
        }}
      />
    </div>
  );
}

function BackLink() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.push('/salon/clients')}
      className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-soft hover:text-ink"
    >
      <ArrowLeft className="h-3.5 w-3.5" /> All clients
    </button>
  );
}

function MiniStat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="p-4">
      <p className="text-[11px] font-bold text-ink-faint">{label}</p>
      <p className="mt-1.5 text-[22px] font-bold leading-none tracking-[-0.02em] tabular-nums text-ink">{value}</p>
      {sub ? <p className="mt-1.5 text-[11px] text-ink-faint">{sub}</p> : null}
    </Card>
  );
}

function AdjustWalletSheet({
  open,
  customerId,
  customerName,
  onClose,
  onDone,
}: {
  open: boolean;
  customerId: string;
  customerName: string;
  onClose: () => void;
  onDone: (message: string) => Promise<void> | void;
}) {
  const [direction, setDirection] = React.useState<'credit' | 'debit'>('credit');
  const [amount, setAmount] = React.useState('');
  const [balanceType, setBalanceType] = React.useState<'cash' | 'bonus'>('cash');
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setDirection('credit');
    setAmount('');
    setBalanceType('cash');
    setReason('');
    setError(null);
    setBusy(false);
  }, [open]);

  const submit = async () => {
    const rupees = Number(amount);
    if (!Number.isFinite(rupees) || rupees <= 0) return setError('Enter an amount in rupees.');
    if (reason.trim().length < 3) return setError('Write a short reason. It goes into the wallet ledger.');
    setBusy(true);
    setError(null);
    try {
      const signed = direction === 'credit' ? Math.round(rupees * 100) : -Math.round(rupees * 100);
      await adminApi.adjustWallet(customerId, { amount: signed, balanceType, reason: reason.trim() });
      await onDone(
        `${direction === 'credit' ? 'Added' : 'Took'} ${inr(Math.round(rupees * 100))} ${direction === 'credit' ? 'to' : 'from'} ${customerName}’s ${balanceType} balance.`,
      );
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Adjust wallet"
      description="Use this for goodwill credit or to correct a mistake. Every change is recorded in the wallet ledger."
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="brand" loading={busy} onClick={() => void submit()}>
            {direction === 'credit' ? 'Add to wallet' : 'Take from wallet'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <div className="grid grid-cols-2 gap-2">
          {(['credit', 'debit'] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => setDirection(dir)}
              className={cn(
                'flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold',
                direction === dir ? 'border-brand bg-brand-tint/70 text-brand-deep' : 'border-line bg-white text-ink-soft',
              )}
            >
              <Plus className={cn('h-4 w-4', dir === 'debit' && 'rotate-45')} />
              {dir === 'credit' ? 'Add money' : 'Take money'}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Amount (₹)">
            <Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 7))} inputMode="numeric" placeholder="500" />
          </Field>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold text-ink-soft">Balance</p>
            <div className="grid grid-cols-2 gap-2">
              {(['cash', 'bonus'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setBalanceType(type)}
                  className={cn(
                    'rounded-2xl border px-3 py-3 text-sm font-semibold capitalize',
                    balanceType === type ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-soft',
                  )}
                >
                  {type === 'cash' ? 'Purchased' : 'Bonus'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <Field label="Reason" hint="Shown to the client in their wallet activity.">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Goodwill for a delayed appointment" />
        </Field>
      </div>
    </Sheet>
  );
}
