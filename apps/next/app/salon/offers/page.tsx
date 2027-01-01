'use client';

import React, { useEffect, useState } from 'react';
import { Gift, Plus, TicketPercent } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { adminApi } from '@/lib/api';
import { errorText } from '@/lib/session';
import type { AdminOffersResponse, Coupon } from '@/lib/engine/types';
import type { RechargeOffer } from '@salonpro/shared';
import { cn, inr, niceDate, plusDays, todayIso } from '@/lib/utils';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageLoading,
  Segmented,
  Sheet,
  Switch,
  Textarea,
} from '@/components/ui';
import { PageHead } from '@/components/shell';

type Tab = 'topups' | 'coupons';
type CouponType = 'percent' | 'flat';

const toRupees = (paise: number) => String(Math.round(paise / 100));

export default function SalonOffersPage() {
  const today = todayIso();
  const offers = useApi<AdminOffersResponse>(['admin.offers'], () => adminApi.offers());
  const [tab, setTab] = useState<Tab>('topups');
  const [offerSheetOpen, setOfferSheetOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<RechargeOffer | null>(null);
  const [couponSheetOpen, setCouponSheetOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const rechargeOffers = offers.data?.rechargeOffers ?? [];
  const coupons = offers.data?.coupons ?? [];

  const toggleOffer = async (offer: RechargeOffer, active: boolean) => {
    setBusyId(offer.id);
    setMessage(null);
    try {
      await adminApi.updateRechargeOffer(offer.id, { active });
      setMessage({ tone: 'success', text: `${offer.label} is now ${active ? 'live' : 'hidden'}.` });
      await offers.reload();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(err) });
    } finally {
      setBusyId(null);
    }
  };

  const toggleCoupon = async (coupon: Coupon, active: boolean) => {
    setBusyId(coupon.id);
    setMessage(null);
    try {
      await adminApi.updateCoupon(coupon.id, { active });
      setMessage({ tone: 'success', text: `${coupon.code} is now ${active ? 'active' : 'paused'}.` });
      await offers.reload();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(err) });
    } finally {
      setBusyId(null);
    }
  };

  const openNew = () => {
    if (tab === 'topups') {
      setEditingOffer(null);
      setOfferSheetOpen(true);
    } else {
      setEditingCoupon(null);
      setCouponSheetOpen(true);
    }
  };

  if (offers.loading && !offers.data) return <PageLoading />;

  return (
    <div>
      <PageHead
        eyebrow="Offers"
        title="Offers and coupons"
        subtitle="Wallet top-up bonuses and booking coupons. Changes apply to the client app immediately."
        actions={
          <Button onClick={openNew}>
            <Plus className="h-4 w-4" /> {tab === 'topups' ? 'New top-up offer' : 'New coupon'}
          </Button>
        }
      />

      {message ? (
        <div className="mb-4">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      ) : null}
      {offers.error ? (
        <div className="mb-4">
          <Alert tone="error">
            {offers.error}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void offers.reload()}>
              Try again
            </button>
          </Alert>
        </div>
      ) : null}

      <div className="mb-5">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'topups', label: `Top-up offers (${rechargeOffers.length})` },
            { value: 'coupons', label: `Coupons (${coupons.length})` },
          ]}
        />
      </div>

      {tab === 'topups' ? (
        rechargeOffers.length === 0 ? (
          <EmptyState
            icon={<Gift className="h-5 w-5" />}
            title="No top-up offers yet"
            message="Add a wallet top-up bonus so clients get extra value when they recharge."
            action={
              <Button
                size="sm"
                onClick={() => {
                  setEditingOffer(null);
                  setOfferSheetOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> New top-up offer
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {rechargeOffers.map((offer) => (
              <Card key={offer.id} className={cn('flex flex-col gap-4', !offer.active && 'opacity-70')}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{offer.label}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Pay {inr(offer.payAmount)} · bonus {inr(offer.bonusAmount)}
                    </p>
                  </div>
                  <Switch
                    checked={offer.active}
                    onChange={(next) => void toggleOffer(offer, next)}
                    label={`${offer.label} active`}
                    disabled={busyId === offer.id}
                  />
                </div>

                <div className="rounded-md border border-border bg-muted/40 px-3 py-2.5">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Wallet credit
                  </p>
                  <p className="mt-0.5 text-2xl font-semibold tracking-[-0.02em] tabular-nums text-foreground">
                    {inr(offer.totalValue)}
                  </p>
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3">
                  <Badge tone={offer.active ? 'sage' : 'neutral'}>{offer.active ? 'Live' : 'Hidden'}</Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingOffer(offer);
                      setOfferSheetOpen(true);
                    }}
                  >
                    Edit
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : coupons.length === 0 ? (
        <EmptyState
          icon={<TicketPercent className="h-5 w-5" />}
          title="No coupons yet"
          message="Create a booking coupon with a code, minimum spend and expiry date."
          action={
            <Button
              size="sm"
              onClick={() => {
                setEditingCoupon(null);
                setCouponSheetOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" /> New coupon
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {coupons.map((coupon) => {
            const expired = coupon.endAt < today;
            const valueLabel =
              coupon.type === 'percent' ? `${coupon.value}% off` : `${inr(coupon.value)} off`;
            return (
              <Card key={coupon.id} className={cn('flex flex-col gap-4', !coupon.active && 'opacity-70')}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="inline-flex rounded-md border border-border bg-muted px-2.5 py-1 font-mono text-xs font-semibold tracking-wider text-foreground">
                      {coupon.code}
                    </span>
                    <p className="mt-2 text-sm font-medium leading-snug text-foreground">
                      {coupon.description}
                    </p>
                  </div>
                  <Switch
                    checked={coupon.active}
                    onChange={(next) => void toggleCoupon(coupon, next)}
                    label={`${coupon.code} active`}
                    disabled={busyId === coupon.id}
                  />
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  <div>
                    <p className="text-muted-foreground">Discount</p>
                    <p className="mt-0.5 font-medium text-foreground">{valueLabel}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Min booking</p>
                    <p className="mt-0.5 font-medium text-foreground">
                      {coupon.minAmount > 0 ? inr(coupon.minAmount) : 'None'}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Max discount</p>
                    <p className="mt-0.5 font-medium text-foreground">
                      {coupon.maxDiscount ? inr(coupon.maxDiscount) : 'No cap'}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Used</p>
                    <p className="mt-0.5 font-medium tabular-nums text-foreground">
                      {coupon.usedCount}
                      {coupon.usageLimit ? ` / ${coupon.usageLimit}` : ''}
                    </p>
                  </div>
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={coupon.active ? (expired ? 'amber' : 'sage') : 'neutral'}>
                      {coupon.active ? (expired ? 'Expired' : 'Live') : 'Paused'}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">Ends {niceDate(coupon.endAt)}</span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingCoupon(coupon);
                      setCouponSheetOpen(true);
                    }}
                  >
                    Edit
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <OfferSheet
        open={offerSheetOpen}
        offer={editingOffer}
        onClose={() => setOfferSheetOpen(false)}
        onSaved={async (text) => {
          setMessage({ tone: 'success', text });
          await offers.reload();
        }}
      />

      <CouponSheet
        open={couponSheetOpen}
        coupon={editingCoupon}
        onClose={() => setCouponSheetOpen(false)}
        onSaved={async (text) => {
          setMessage({ tone: 'success', text });
          await offers.reload();
        }}
      />
    </div>
  );
}

function OfferSheet({
  open,
  offer,
  onClose,
  onSaved,
}: {
  open: boolean;
  offer: RechargeOffer | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
}) {
  const [label, setLabel] = useState('');
  const [pay, setPay] = useState('');
  const [bonus, setBonus] = useState('');
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLabel(offer?.label ?? '');
    setPay(offer ? toRupees(offer.payAmount) : '');
    setBonus(offer ? toRupees(offer.bonusAmount) : '');
    setActive(offer?.active ?? true);
    setError(null);
    setBusy(false);
  }, [open, offer]);

  const payNum = Number(pay) || 0;
  const bonusNum = Number(bonus) || 0;

  const submit = async () => {
    if (!Number.isFinite(payNum) || payNum <= 0) {
      setError('Enter what the customer pays in rupees.');
      return;
    }
    if (!Number.isFinite(bonusNum) || bonusNum < 0) {
      setError('Enter a bonus amount of zero or more.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payload = {
        label: label.trim() || `Pay ₹${payNum} get ₹${payNum + bonusNum}`,
        payAmount: Math.round(payNum * 100),
        bonusAmount: Math.round(bonusNum * 100),
        active,
      };
      if (offer) await adminApi.updateRechargeOffer(offer.id, payload);
      else await adminApi.createRechargeOffer(payload);
      await onSaved(offer ? 'Top-up offer updated.' : 'Top-up offer created.');
      onClose();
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
      title={offer ? 'Edit top-up offer' : 'New top-up offer'}
      description="Clients see this when they recharge their wallet. Bonus is credited alongside the amount they pay."
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            {offer ? 'Save offer' : 'Create offer'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <Field label="Label" hint="Leave blank to use the amount example.">
          <Input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={`Pay ₹${payNum || 0} get ₹${payNum + bonusNum || 0}`}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Customer pays (₹)">
            <Input
              value={pay}
              onChange={(e) => setPay(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
              inputMode="numeric"
              placeholder="e.g. 1000"
            />
          </Field>
          <Field label="Bonus credit (₹)">
            <Input
              value={bonus}
              onChange={(e) => setBonus(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
              inputMode="numeric"
              placeholder="e.g. 150"
            />
          </Field>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-4 py-3">
          <div>
            <p className="text-xs text-muted-foreground">Wallet credit</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
              {inr(Math.round(payNum * 100) + Math.round(bonusNum * 100))}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-xs text-muted-foreground">{active ? 'Live' : 'Hidden'}</span>
            <Switch checked={active} onChange={setActive} label="Offer active" />
          </div>
        </div>
      </div>
    </Sheet>
  );
}

function CouponSheet({
  open,
  coupon,
  onClose,
  onSaved,
}: {
  open: boolean;
  coupon: Coupon | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
}) {
  const [code, setCode] = useState('');
  const [type, setType] = useState<CouponType>('percent');
  const [value, setValue] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxDiscount, setMaxDiscount] = useState('');
  const [description, setDescription] = useState('');
  const [endAt, setEndAt] = useState(plusDays(30));
  const [usageLimit, setUsageLimit] = useState('');
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (coupon) {
      setCode(coupon.code);
      setType(coupon.type);
      setValue(coupon.type === 'percent' ? String(coupon.value) : toRupees(coupon.value));
      setMinAmount(coupon.minAmount ? toRupees(coupon.minAmount) : '');
      setMaxDiscount(coupon.maxDiscount ? toRupees(coupon.maxDiscount) : '');
      setDescription(coupon.description);
      setEndAt(coupon.endAt);
      setUsageLimit(coupon.usageLimit ? String(coupon.usageLimit) : '');
      setActive(coupon.active);
    } else {
      setCode('');
      setType('percent');
      setValue('');
      setMinAmount('');
      setMaxDiscount('');
      setDescription('');
      setEndAt(plusDays(30));
      setUsageLimit('');
      setActive(true);
    }
    setError(null);
    setBusy(false);
  }, [open, coupon]);

  const valueNum = Number(value);
  const minAmountNum = Number(minAmount) || 0;
  const maxDiscountNum = maxDiscount.trim() ? Number(maxDiscount) : null;
  const usageLimitNum = usageLimit.trim() ? Number(usageLimit) : null;

  const submit = async () => {
    const cleanCode = code.trim().toUpperCase();
    if (!coupon && cleanCode.length < 3) {
      setError('Coupon codes need at least 3 characters.');
      return;
    }
    if (!Number.isFinite(valueNum) || valueNum <= 0) {
      setError(type === 'percent' ? 'Enter a discount percent above zero.' : 'Enter a discount amount above zero.');
      return;
    }
    if (type === 'percent' && valueNum > 100) {
      setError('A percent discount cannot be more than 100.');
      return;
    }
    if (!Number.isFinite(minAmountNum) || minAmountNum < 0) {
      setError('Enter a minimum booking amount of zero or more.');
      return;
    }
    if (maxDiscountNum !== null && (!Number.isFinite(maxDiscountNum) || maxDiscountNum <= 0)) {
      setError('Enter a valid maximum discount, or leave it blank for no cap.');
      return;
    }
    if (usageLimitNum !== null && (!Number.isFinite(usageLimitNum) || usageLimitNum < 1)) {
      setError('Total uses must be a whole number above zero.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const valuePaise = type === 'percent' ? Math.round(valueNum) : Math.round(valueNum * 100);
      const payload = {
        description:
          description.trim() ||
          (type === 'percent' ? `${Math.round(valueNum)}% off` : `${inr(valuePaise)} off`),
        value: valuePaise,
        minAmount: Math.round(minAmountNum * 100),
        maxDiscount:
          type === 'percent' && maxDiscountNum !== null ? Math.round(maxDiscountNum * 100) : null,
        endAt: endAt || plusDays(30),
        usageLimit: usageLimitNum,
        active,
      };
      if (coupon) {
        await adminApi.updateCoupon(coupon.id, payload);
      } else {
        await adminApi.createCoupon({
          ...payload,
          code: cleanCode,
          type,
          startAt: todayIso(),
        });
      }
      await onSaved(coupon ? 'Coupon updated.' : 'Coupon created.');
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const valueLabel = type === 'percent' ? 'Discount (%)' : 'Discount (₹)';

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={coupon ? `Edit ${coupon.code}` : 'New coupon'}
      description={
        coupon
          ? 'Update the terms, expiry or usage limit. The code and discount type stay the same.'
          : 'Clients enter this code at booking to get the discount.'
      }
      size="md"
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            {coupon ? 'Save coupon' : 'Create coupon'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        {coupon ? (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2.5">
            <span className="font-mono text-xs font-semibold tracking-wider text-foreground">{coupon.code}</span>
            <Badge tone="outline">{coupon.type === 'percent' ? 'Percent off' : 'Flat off'}</Badge>
            <span className="text-xs text-muted-foreground">Code and type are fixed.</span>
          </div>
        ) : (
          <>
            <Field label="Coupon code">
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16))}
                placeholder="e.g. FESTIVE20"
                className="font-mono tracking-wider uppercase"
              />
            </Field>
            <div>
              <p className="mb-1.5 text-xs font-medium text-foreground/80">Discount type</p>
              <Segmented<CouponType>
                value={type}
                onChange={setType}
                options={[
                  { value: 'percent', label: 'Percent off' },
                  { value: 'flat', label: 'Flat amount' },
                ]}
              />
            </div>
          </>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={valueLabel}>
            <Input
              value={value}
              onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
              inputMode="numeric"
              placeholder={type === 'percent' ? 'e.g. 10' : 'e.g. 100'}
            />
          </Field>
          <Field label="Minimum booking (₹)">
            <Input
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
              inputMode="numeric"
              placeholder="Optional"
            />
          </Field>
          {type === 'percent' ? (
            <Field label="Max discount (₹)">
              <Input
                value={maxDiscount}
                onChange={(e) => setMaxDiscount(e.target.value.replace(/[^\d]/g, '').slice(0, 7))}
                inputMode="numeric"
                placeholder="No cap"
              />
            </Field>
          ) : null}
          <Field label="End date">
            <Input type="date" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
          </Field>
          <Field label="Total uses">
            <Input
              value={usageLimit}
              onChange={(e) => setUsageLimit(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
              inputMode="numeric"
              placeholder="Unlimited"
            />
          </Field>
        </div>

        <Field label="Description shown to clients">
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder={
              type === 'percent' ? 'e.g. 10% off your booking above ₹500' : 'e.g. ₹100 off your booking above ₹599'
            }
          />
        </Field>

        <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-4 py-3">
          <div>
            <p className="text-sm font-medium text-foreground">Coupon active</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Paused coupons cannot be applied at booking.</p>
          </div>
          <Switch checked={active} onChange={setActive} label="Coupon active" />
        </div>
      </div>
    </Sheet>
  );
}
