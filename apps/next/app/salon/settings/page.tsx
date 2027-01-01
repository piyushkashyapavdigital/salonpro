'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2, Compass, Globe2, MapPin, Phone, Save, ShieldCheck, Smartphone, Store } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { useSession } from '@/lib/session';
import { adminApi } from '@/lib/api';
import { errorText } from '@/lib/session';
import type { AdminMeResponse, AdminSettingsResponse } from '@/lib/engine/types';
import { Alert, Badge, Button, Card, Field, Input, PageLoading, SectionTitle, Switch } from '@/components/ui';
import { PageHead } from '@/components/shell';

export default function SalonSettingsPage() {
  const { guideOn, setGuide } = useSession();
  const settings = useApi<AdminSettingsResponse>(['admin.settings'], () => adminApi.settings());
  const me = useApi<AdminMeResponse>(['admin.me'], () => adminApi.me());
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const salon = settings.data?.salon;
  /* The engine stores plan/status on the salon row even though the shared
     Salon type omits them; read them defensively for the summary card. */
  const salonMeta = salon as (NonNullable<typeof salon> & { plan?: string; status?: string }) | undefined;
  const isOwner = (me.data?.user.role ?? '') === 'salon_owner';

  useEffect(() => {
    if (!salon) return;
    setName(salon.name ?? '');
    setAddress(salon.address ?? '');
    setContact(salon.contact ?? '');
  }, [salon?.name, salon?.address, salon?.contact]);

  const save = async () => {
    if (name.trim().length < 2) return setMessage({ tone: 'error', text: 'Enter the salon name.' });
    if (address.trim().length < 4) return setMessage({ tone: 'error', text: 'Enter the salon address.' });
    setBusy(true);
    setMessage(null);
    try {
      await adminApi.updateSettings({ name: name.trim(), address: address.trim(), contact: contact.trim() || null });
      setMessage({ tone: 'success', text: 'Salon details are saved.' });
      await settings.reload();
      await me.reload();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  if (settings.loading && !salon) return <PageLoading />;

  const integrations = settings.data?.integrations;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHead
        eyebrow="Settings"
        title="The salon, as clients see it."
        subtitle="Name, address and contact number come from here. Only the salon owner can change them."
      />

      {message ? (
        <div className="mb-4">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      ) : null}
      {!isOwner && me.data ? (
        <div className="mb-4">
          <Alert tone="info">Signed in as {me.data.user.role.replace(/_/g, ' ')}. Ask the salon owner to change these details.</Alert>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <Card className="space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <Store className="h-[18px] w-[18px]" />
            </span>
            <div>
              <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">Salon details</h2>
              <p className="text-xs text-ink-soft">Shown on the client home and the booking screen.</p>
            </div>
          </div>
          <Field label="Salon name">
            <Input value={name} onChange={(e) => setName(e.target.value)} disabled={!isOwner} />
          </Field>
          <Field label="Address">
            <Input value={address} onChange={(e) => setAddress(e.target.value)} disabled={!isOwner} />
          </Field>
          <Field label="Contact number">
            <Input value={contact} onChange={(e) => setContact(e.target.value)} disabled={!isOwner} placeholder="e.g. 080 4123 4567" />
          </Field>
          {isOwner ? (
            <Button variant="brand" loading={busy} onClick={() => void save()}>
              <Save className="h-4 w-4" /> Save details
            </Button>
          ) : null}
        </Card>

        <div className="space-y-5">
          <Card className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-canvas text-ink-soft">
                <Building2 className="h-[18px] w-[18px]" />
              </span>
              <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">Plan and location</h2>
            </div>
            <Row icon={<Badge tone="brand" className="capitalize">{salonMeta?.plan ?? 'trial'}</Badge>} label="Plan" />
            <Row icon={<Badge tone={salonMeta?.status === 'active' ? 'sage' : 'amber'} className="capitalize">{salonMeta?.status ?? 'active'}</Badge>} label="Status" />
            <Row icon={<Globe2 className="h-4 w-4 text-ink-faint" />} label="Timezone" value={salon?.timezone ?? 'Asia/Kolkata'} />
            <Row icon={<MapPin className="h-4 w-4 text-ink-faint" />} label="Currency" value={salon?.currency ?? 'INR'} />
            <Row icon={<Phone className="h-4 w-4 text-ink-faint" />} label="Contact" value={salon?.contact ?? 'Not set'} />
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sage-soft text-sage">
                <ShieldCheck className="h-[18px] w-[18px]" />
              </span>
              <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">Connections</h2>
            </div>
            <p className="text-xs leading-relaxed text-ink-soft">
              This workspace is offline. Everything is saved on this device and nothing is sent to customers.
            </p>
            <div className="space-y-2">
              <ConnectionRow label="Payments" value={settings.data?.payments.mode === 'live' ? 'Live' : 'Simulated — no real money'} ok={false} />
              <ConnectionRow label="Razorpay live" value={integrations?.razorpayLive ? 'Connected' : 'Not connected'} ok={Boolean(integrations?.razorpayLive)} />
              <ConnectionRow label="WhatsApp reminders" value={integrations?.whatsapp ? 'Connected' : 'Not connected'} ok={Boolean(integrations?.whatsapp)} />
              <ConnectionRow label="Push notifications" value={integrations?.push ? 'Connected' : 'Not connected'} ok={Boolean(integrations?.push)} />
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Card>
          <SectionTitle title="Guide mode" />
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <Compass className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-ink">Show the tour card on each screen</p>
              <p className="text-xs text-ink-soft">Useful for new team members. Turn it off when everyone knows the flow.</p>
            </div>
            <Switch checked={guideOn} onChange={setGuide} label="Guide mode" />
          </div>
        </Card>
        <Card className="flex flex-col justify-between gap-3 bg-canvas">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-ink-soft">
              <Smartphone className="h-[18px] w-[18px]" />
            </span>
            <div>
              <p className="text-sm font-bold text-ink">Offline data engine</p>
              <p className="text-xs leading-relaxed text-ink-soft">
                Bookings, wallet, coupons and refunds run on the same rules as the mobile app, saved in this browser.
              </p>
            </div>
          </div>
          <Link href="/salon/add-salon" className="text-[13px] font-bold text-brand hover:underline">
            Add another salon under this account →
          </Link>
        </Card>
      </div>

      <p className="mt-5 text-xs text-ink-faint">Refund policy: {settings.data?.refundPolicy ?? 'Wallet refunds are reviewed by the salon.'}</p>
    </div>
  );
}

function Row({ icon, label, value }: { icon?: React.ReactNode; label: string; value?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line-soft pt-2.5 text-sm first:border-t-0 first:pt-0">
      <span className="inline-flex items-center gap-2 text-ink-soft">
        {icon}
        {label}
      </span>
      {value ? <span className="font-semibold text-ink">{value}</span> : null}
    </div>
  );
}

function ConnectionRow({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-canvas px-3.5 py-2.5 text-sm">
      <span className="text-ink-soft">{label}</span>
      <span className={`text-xs font-bold ${ok ? 'text-sage' : 'text-ink-faint'}`}>{value}</span>
    </div>
  );
}
