'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  ChevronRight,
  Compass,
  CreditCard,
  Edit3,
  LogOut,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TicketPercent,
  Wallet as WalletIcon,
} from 'lucide-react';
import { errorText, useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { customerApi } from '@/lib/api';
import type { ProfileResponse } from '@/lib/engine/types';
import { inr, niceDate } from '@/lib/utils';
import { Alert, Avatar, Button, Card, Field, Input, PageLoading, SectionTitle, Sheet, Switch } from '@/components/ui';
import { PageHead } from '@/components/shell';

export default function ProfilePage() {
  const router = useRouter();
  const { session, signOut, refreshSession, guideOn, setGuide } = useSession();
  const profile = useApi<ProfileResponse>(['customer.profile'], () => customerApi.profile());
  const [editOpen, setEditOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const data = profile.data;
  const pref = data?.preferences;

  const openEdit = () => {
    setName(data?.user.name ?? session?.user.name ?? '');
    setEmail(data?.user.email ?? '');
    setEditOpen(true);
  };

  const saveProfile = async () => {
    if (name.trim().length < 2) {
      setMessage({ tone: 'error', text: 'Enter your name.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await customerApi.updateProfile({ name: name.trim(), email: email.trim() || undefined });
      setEditOpen(false);
      setMessage({ tone: 'success', text: 'Your profile is saved.' });
      await profile.reload();
      await refreshSession();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const togglePref = async (patch: Record<string, boolean>) => {
    try {
      await customerApi.updatePreferences(patch);
      await profile.reload();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(err) });
    }
  };

  if (profile.loading && !data) return <PageLoading />;

  return (
    <div>
      <PageHead
        eyebrow="Profile"
        title="Your details, your choices."
        subtitle="What the salon knows about you, the messages you want, and the switches you control."
      />

      {message ? (
        <div className="mb-5">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="space-y-5">
          <Card className="relative overflow-hidden">
            <div className="flex items-center gap-4">
              <Avatar name={session?.user.name ?? 'You'} size="lg" className="h-16 w-16 text-lg" />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[21px] font-bold tracking-[-0.02em] text-ink">{data?.user.name ?? session?.user.name}</h2>
                <p className="text-sm text-ink-soft">{session?.user.phone}</p>
                {data?.user.createdAt ? (
                  <p className="mt-0.5 text-xs text-ink-faint">Member since {niceDate(data.user.createdAt.slice(0, 10))}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={openEdit}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand transition-colors hover:bg-brand hover:text-white"
                aria-label="Edit profile"
              >
                <Edit3 className="h-4 w-4" />
              </button>
            </div>
            {data?.profile ? (
              <div className="mt-6 grid grid-cols-3 gap-2 border-t border-line-soft pt-5 text-center">
                <Stat label="Visits" value={String(data.profile.totalVisits)} />
                <Stat label="Spent" value={inr(data.profile.totalCompletedSpend)} />
                <Stat label="Average" value={inr(data.profile.averageSpend)} />
              </div>
            ) : null}
          </Card>

          <Card className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                <Compass className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[16px] font-bold text-ink">Guide mode</h2>
                <p className="text-xs text-ink-soft">A step-by-step tour on every screen.</p>
              </div>
              <div className="ml-auto">
                <Switch checked={guideOn} onChange={setGuide} label="Guide mode" />
              </div>
            </div>
            <div className={`rounded-2xl px-4 py-3 text-xs leading-relaxed ${guideOn ? 'bg-sage-soft text-sage' : 'bg-canvas text-ink-soft'}`}>
              {guideOn
                ? 'Guide mode is on. A small tour card appears on each screen with Continue and Done.'
                : 'Turn Guide mode on to see what every button does, screen by screen.'}
            </div>
          </Card>

          <Card className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-sage-soft text-sage">
              <Smartphone className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-ink">Saved on this device</p>
              <p className="text-xs text-ink-soft">Offline workspace · no server needed</p>
            </div>
            <ShieldCheck className="h-4 w-4 text-sage" />
          </Card>
        </div>

        <div className="space-y-5">
          <div>
            <SectionTitle title="Messages & offers" />
            <Card className="divide-y divide-line-soft p-0">
              <ToggleRow
                icon={<MessageCircle className="h-4 w-4" />}
                label="WhatsApp messages"
                hint="Visit reminders and receipts on WhatsApp."
                checked={pref?.whatsappConsent ?? false}
                onChange={(v) => void togglePref({ whatsappConsent: v })}
              />
              <ToggleRow
                icon={<Bell className="h-4 w-4" />}
                label="App notifications"
                hint="Push notifications when the app is closed."
                checked={pref?.pushEnabled ?? false}
                onChange={(v) => void togglePref({ pushEnabled: v })}
              />
              <ToggleRow
                icon={<Sparkles className="h-4 w-4" />}
                label="Offers and promotions"
                hint="Festive offers, loyalty news and win-back discounts."
                checked={pref?.promotionalConsent ?? false}
                onChange={(v) => void togglePref({ promotionalConsent: v })}
              />
            </Card>
            <p className="mt-2 px-1 text-xs text-ink-faint">
              Quiet hours {pref?.quietHoursStart ?? '21:00'} – {pref?.quietHoursEnd ?? '09:00'}: no marketing messages are sent then.
            </p>
          </div>

          <div>
            <SectionTitle title="Shortcuts" />
            <Card className="divide-y divide-line-soft p-0">
              <MenuLink href="/client/offers" icon={<TicketPercent className="h-4 w-4" />} label="Offers and coupons" />
              <MenuLink href="/client/wallet" icon={<WalletIcon className="h-4 w-4" />} label="Wallet and top-ups" />
              <MenuLink href="/client/visits" icon={<CreditCard className="h-4 w-4" />} label="My visits" />
            </Card>
          </div>

          <div>
            <SectionTitle title="Account" />
            <Card>
              <p className="text-xs leading-relaxed text-ink-soft">
                Signed in as <span className="font-bold text-ink">Client</span> · version 2.3.0 · saved on this device.
                Signing out remembers you here, so the next visit opens your workspace straight away.
              </p>
              <Button variant="outline" className="mt-4" onClick={() => setSignOutOpen(true)}>
                <LogOut className="h-4 w-4" /> Sign out
              </Button>
            </Card>
          </div>
        </div>
      </div>

      <Sheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit profile"
        description="The salon sees this name and email."
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button variant="brand" loading={busy} onClick={() => void saveProfile()}>
              Save changes
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Email">
            <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="you@example.com" />
          </Field>
        </div>
      </Sheet>

      <Sheet
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        title="Sign out?"
        description="You will need your mobile number to sign back in. This device will still remember you for next time."
        footer={
          <>
            <Button variant="ghost" onClick={() => setSignOutOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                setSignOutOpen(false);
                await signOut();
                router.replace('/');
              }}
            >
              Sign out
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-soft">Signed in as {session?.user.name} · {session?.user.phone}</p>
      </Sheet>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-bold text-ink-faint">{label}</p>
      <p className="mt-1 text-[17px] font-bold tabular-nums text-ink">{value}</p>
    </div>
  );
}

function ToggleRow({
  icon,
  label,
  hint,
  checked,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-3 px-5 py-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-canvas text-ink-soft">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-ink">{label}</p>
        <p className="text-xs leading-relaxed text-ink-soft">{hint}</p>
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

function MenuLink({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-5 py-4 transition-colors hover:bg-canvas/60">
      <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-brand-soft text-brand">{icon}</span>
      <span className="flex-1 text-sm font-bold text-ink">{label}</span>
      <ChevronRight className="h-4 w-4 text-ink-faint" />
    </Link>
  );
}
