'use client';

import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  History,
  ReceiptText,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { adminApi } from '@/lib/api';
import { errorText } from '@/lib/session';
import type { AdminPaymentsResponse, AdminWalletResponse, PaymentOrder } from '@/lib/engine/types';
import { cn, inr, methodLabel, niceDateTime } from '@/lib/utils';
import { Alert, Badge, Button, Card, EmptyState, Field, Input, PageLoading, Segmented, Sheet, StatCard, Textarea } from '@/components/ui';
import { PageHead } from '@/components/shell';

type Tab = 'payments' | 'refunds' | 'wallet';

function purposeLabel(purpose: string) {
  if (purpose === 'appointment') return 'Visit payment';
  if (purpose === 'wallet_recharge') return 'Wallet top-up';
  return purpose.replace(/_/g, ' ');
}

/** Older local orders may carry a method at runtime that the shared type omits. */
function orderPaymentMethod(order: PaymentOrder): string | null {
  return (order as PaymentOrder & { paymentMethod?: string | null }).paymentMethod ?? null;
}

function orderTone(status: string): 'sage' | 'amber' | 'danger' | 'sky' | 'neutral' {
  if (status === 'paid') return 'sage';
  if (status === 'failed') return 'danger';
  if (status === 'refunded') return 'sky';
  if (status === 'created' || status === 'attempted') return 'amber';
  return 'neutral';
}

export default function SalonMoneyPage() {
  const [tab, setTab] = useState<Tab>('payments');
  const payments = useApi<AdminPaymentsResponse>(['admin.payments'], () => adminApi.payments());
  const wallet = useApi<AdminWalletResponse | null>(['admin.wallet', tab], async () => (tab === 'wallet' ? adminApi.wallet() : null));
  const [refundOrder, setRefundOrder] = useState<PaymentOrder | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const data = payments.data;
  const summary = data?.summary;

  if (payments.loading && !data) return <PageLoading />;

  return (
    <div>
      <PageHead
        eyebrow="Money"
        title="Every rupee, accounted for."
        subtitle="Visit payments, wallet top-ups and refunds. Completed visits appear here as soon as the team marks them paid."
        actions={<Segmented value={tab} onChange={setTab} options={[{ value: 'payments', label: 'Payments' }, { value: 'refunds', label: 'Refunds' }, { value: 'wallet', label: 'Wallet' }]} />}
      />

      {message ? (
        <div className="mb-4">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      ) : null}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Collected" value={inr(summary?.collected ?? 0)} sub="Paid orders" icon={<Banknote className="h-5 w-5" />} tone="sage" />
        <StatCard label="Pending" value={inr(summary?.pending ?? 0)} sub="Created, not paid yet" icon={<History className="h-5 w-5" />} tone="amber" />
        <StatCard label="Failed" value={inr(summary?.failed ?? 0)} sub="Not collected" icon={<CreditCard className="h-5 w-5" />} tone="brand" />
        <StatCard label="Refunded" value={inr(summary?.refunded ?? 0)} sub="Sent to customer wallet" icon={<RotateCcw className="h-5 w-5" />} tone="neutral" />
      </div>

      {tab === 'payments' ? (
        (data?.orders.length ?? 0) === 0 ? (
          <EmptyState
            icon={<ReceiptText className="h-5 w-5" />}
            title="No payments yet"
            message="Complete a visit or top up a wallet from the client side and the order shows here."
          />
        ) : (
          <Card padded={false} className="overflow-hidden">
            {data!.orders.map((order, i) => (
              <div key={order.id} className={cn('flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5', i > 0 && 'border-t border-line-soft')}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                  {order.purpose === 'appointment' ? <Banknote className="h-4 w-4" /> : <Wallet className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-ink">{purposeLabel(order.purpose)}</p>
                    <Badge tone={orderTone(order.status)}>{order.status}</Badge>
                    <span className="text-[11px] font-semibold text-ink-faint">{order.mode}</span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-soft">
                    {order.customerName ?? 'Client'}
                    {order.paymentId ? ` · ${order.paymentId}` : ''}
                    {order.createdAt ? ` · ${niceDateTime(order.createdAt)}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
                  <p className="text-[15px] font-bold tabular-nums text-ink">{inr(order.amountPaid || order.amount)}</p>
                  {order.status === 'paid' ? (
                    <Button variant="outline" size="sm" onClick={() => setRefundOrder(order)}>
                      <RotateCcw className="h-3.5 w-3.5" /> Refund
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </Card>
        )
      ) : null}

      {tab === 'refunds' ? (
        (data?.refunds.length ?? 0) === 0 ? (
          <EmptyState
            icon={<RotateCcw className="h-5 w-5" />}
            title="No refunds yet"
            message="Refunds you issue from a paid order appear here. They are credited to the customer wallet."
          />
        ) : (
          <Card padded={false} className="overflow-hidden">
            {data!.refunds.map((refund, i) => (
              <div key={refund.id} className={cn('flex items-center gap-3 px-4 py-4 sm:px-5', i > 0 && 'border-t border-line-soft')}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-soft text-sky">
                  <RotateCcw className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-ink">{refund.customerName ?? 'Client'}</p>
                    <Badge tone="sky">{refund.status}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-soft">{refund.reason ?? 'No reason given'}</p>
                  <p className="text-xs text-ink-faint">{niceDateTime(refund.createdAt)} · credited to wallet</p>
                </div>
                <p className="text-[15px] font-bold tabular-nums text-ink">{inr(refund.amount)}</p>
              </div>
            ))}
          </Card>
        )
      ) : null}

      {tab === 'wallet' ? (
        wallet.loading && !wallet.data ? (
          <PageLoading />
        ) : (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <StatCard label="Customer cash held" value={inr(wallet.data?.liabilities.cash ?? 0)} sub="Purchased balance across wallets" tone="sage" icon={<Wallet className="h-5 w-5" />} />
              <StatCard label="Bonus held" value={inr(wallet.data?.liabilities.bonus ?? 0)} sub="Promotional balance" tone="amber" icon={<Wallet className="h-5 w-5" />} />
              <StatCard label="Total liability" value={inr(wallet.data?.liabilities.total ?? 0)} sub="Owed to customers in services" tone="brand" icon={<Wallet className="h-5 w-5" />} />
            </div>
            {(wallet.data?.transactions.length ?? 0) === 0 ? (
              <EmptyState icon={<Wallet className="h-5 w-5" />} title="No wallet activity yet" message="Top-ups, visit payments and refunds appear in this ledger." />
            ) : (
              <Card padded={false} className="overflow-hidden">
                {wallet.data!.transactions.map((tx, i) => (
                  <div key={tx.id} className={cn('flex items-center gap-3 px-4 py-3.5 sm:px-5', i > 0 && 'border-t border-line-soft')}>
                    <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', tx.amount >= 0 ? 'bg-sage-soft text-sage' : 'bg-brand-soft text-brand')}>
                      {tx.amount >= 0 ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-ink">{tx.customerName ?? 'Client'}</p>
                      <p className="truncate text-xs text-ink-faint">
                        {tx.type.replace(/_/g, ' ')} · {tx.balanceType} · {tx.reason ?? ''}
                      </p>
                    </div>
                    <p className={cn('shrink-0 text-sm font-bold tabular-nums', tx.amount >= 0 ? 'text-sage' : 'text-ink')}>
                      {tx.amount >= 0 ? '+' : '−'}
                      {inr(Math.abs(tx.amount))}
                    </p>
                  </div>
                ))}
              </Card>
            )}
          </div>
        )
      ) : null}

      <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-ink-faint">
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Payment mode: {data?.mode ?? 'simulated'}. No real money moves on this device — every line is a recorded movement in the local ledger.
      </p>

      <RefundSheet
        order={refundOrder}
        onClose={() => setRefundOrder(null)}
        onDone={async (text) => {
          setRefundOrder(null);
          setMessage({ tone: 'success', text });
          await payments.reload();
          if (tab === 'wallet') await wallet.reload();
        }}
      />
    </div>
  );
}

function RefundSheet({
  order,
  onClose,
  onDone,
}: {
  order: PaymentOrder | null;
  onClose: () => void;
  onDone: (message: string) => Promise<void> | void;
}) {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (!order) return;
    setAmount(String(Math.round((order.amountPaid || order.amount) / 100)));
    setReason('');
    setError(null);
    setBusy(false);
  }, [order]);

  const submit = async () => {
    if (!order) return;
    const rupees = Number(amount);
    if (!Number.isFinite(rupees) || rupees <= 0) return setError('Enter a refund amount.');
    if (reason.trim().length < 3) return setError('Write a short reason for the refund.');
    if (rupees > Math.round((order.amountPaid || order.amount) / 100)) return setError('Refund cannot be more than the amount paid.');
    setBusy(true);
    setError(null);
    try {
      await adminApi.refunds({
        customerId: order.customerId,
        amount: Math.round(rupees * 100),
        reason: reason.trim(),
        paymentOrderId: order.id,
      });
      await onDone(`${inr(Math.round(rupees * 100))} refunded to ${order.customerName ?? 'the customer'}’s wallet.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={order !== null}
      onClose={onClose}
      title="Refund to wallet"
      description="The amount is credited to the customer’s wallet as purchased balance. It is not sent back to a card or bank."
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="brand" loading={busy} onClick={() => void submit()}>
            <RotateCcw className="h-4 w-4" /> Refund {order ? inr(Math.round((Number(amount) || 0) * 100)) : ''}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        {order ? (
          <div className="rounded-2xl bg-canvas px-4 py-3 text-sm">
            <p className="font-bold text-ink">{order.customerName ?? 'Client'}</p>
            <p className="text-xs text-ink-soft">
              {purposeLabel(order.purpose)} · paid {inr(order.amountPaid || order.amount)}
              {orderPaymentMethod(order) ? ` via ${methodLabel(orderPaymentMethod(order))}` : ''}
            </p>
          </div>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Refund amount (₹)">
            <Input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 7))} inputMode="numeric" />
          </Field>
          <Field label="Reason">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Service not completed" />
          </Field>
        </div>
        <Field label="Note">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="Shown in the refunds list" />
        </Field>
      </div>
    </Sheet>
  );
}
