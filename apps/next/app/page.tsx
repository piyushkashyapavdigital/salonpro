'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  ChevronRight,
  LockKeyhole,
  Phone,
  Scissors,
  UserRound,
} from 'lucide-react';
import { errorText, isNoSalonError, useSession, workspaceHome, type LoginRole } from '@/lib/session';
import { Alert, Avatar, Badge, Button, Card, Field, Input, Skeleton } from '@/components/ui';
import { Brand } from '@/components/shell';
import { cn } from '@/lib/utils';

const ROLES: { role: LoginRole; label: string; hint: string; icon: typeof UserRound }[] = [
  { role: 'customer', label: 'Client', hint: 'Book visits', icon: UserRound },
  { role: 'salon_owner', label: 'Salon', hint: 'Run the floor', icon: Scissors },
  { role: 'super_admin', label: 'Admin', hint: 'All salons', icon: Building2 },
];

const ROLE_LABEL: Record<LoginRole, string> = {
  customer: 'Client',
  salon_owner: 'Salon',
  super_admin: 'Admin',
};

function workspaceLabel(home: string): string {
  if (home === '/admin') return 'Admin console';
  if (home === '/salon') return 'Salon workspace';
  return 'Client workspace';
}

export default function EntryPage() {
  const router = useRouter();
  const { ready, session, remembered, signIn, signOut, forgetRemembered } = useSession();
  const [role, setRole] = useState<LoginRole>('customer');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needSalon, setNeedSalon] = useState(false);

  useEffect(() => {
    if (remembered && !session) setRole(remembered.role);
  }, [remembered, session]);

  const enter = async (nextRole: LoginRole, nextPhone: string, nextName: string, key: string) => {
    setError(null);
    setNeedSalon(false);
    const clean = nextPhone.replace(/\D/g, '').slice(-10);
    if (clean.length !== 10) {
      setError('Enter a 10 digit mobile number.');
      return;
    }
    setBusy(key);
    try {
      const next = await signIn({ role: nextRole, phone: clean, name: nextName.trim() || undefined });
      router.replace(workspaceHome(next.user));
    } catch (err) {
      if (isNoSalonError(err)) {
        setNeedSalon(true);
        setError('No salon yet. Create your salon to continue.');
      } else {
        setError(errorText(err));
      }
    } finally {
      setBusy(null);
    }
  };

  const rememberedRole = remembered ? ROLES.find((r) => r.role === remembered.role) : null;
  const activeRole = session
    ? session.user.role === 'super_admin'
      ? 'super_admin'
      : session.user.role === 'customer'
        ? 'customer'
        : 'salon_owner'
    : null;

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-5">
        <div className="w-full max-w-sm space-y-4">
          <Skeleton className="h-9 w-36" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-line/80">
        <div className="mx-auto flex h-15 w-full max-w-5xl items-center justify-between px-5 sm:px-8">
          <Brand />
          <span className="hidden text-xs text-muted-foreground sm:inline">Saved on this device</span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-start lg:gap-14">
          <div>
            <p className="text-sm text-muted-foreground">Your workspace</p>
            <h1 className="mt-2 font-display text-5xl font-medium leading-[0.94] tracking-[-0.04em] text-foreground sm:text-[64px]">
              Sign in to<br />SalonPro.
            </h1>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-ink-soft">
              Choose the workspace you work in. No password or SMS — the account is kept on this device.
            </p>

            {session ? (
              <Card className="mt-7">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={session.user.name} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">{session.user.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {activeRole ? ROLE_LABEL[activeRole] : 'Member'} · {session.user.phone}
                      </p>
                    </div>
                  </div>
                  <Badge tone="brand">Signed in</Badge>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button onClick={() => router.push(workspaceHome(session.user))} className="flex-1 sm:flex-none">
                    Open {workspaceLabel(workspaceHome(session.user))}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    loading={busy === 'session-signout'}
                    onClick={async () => {
                      setBusy('session-signout');
                      await signOut();
                      setBusy(null);
                    }}
                  >
                    Sign out
                  </Button>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  This device keeps your account after sign out, so you can return without typing your number again.
                </p>
              </Card>
            ) : remembered && rememberedRole ? (
              <Card className="mt-7">
                <p className="text-xs font-medium text-muted-foreground">Remembered on this device</p>
                <div className="mt-4 flex items-center gap-3">
                  <Avatar name={remembered.name || rememberedRole.label} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-xl font-medium tracking-[-0.02em] text-foreground">
                      {remembered.name || rememberedRole.label}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {rememberedRole.label} workspace · {remembered.phone}
                    </p>
                  </div>
                  <rememberedRole.icon className="h-4 w-4 shrink-0 text-ink-faint" />
                </div>
                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  <Button
                    className="flex-1"
                    loading={busy === 'remembered'}
                    onClick={() => void enter(remembered.role, remembered.phone, remembered.name, 'remembered')}
                  >
                    Continue as {remembered.name || rememberedRole.label}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" onClick={forgetRemembered}>
                    Forget
                  </Button>
                </div>
              </Card>
            ) : null}

            <div className="mt-5 flex items-start gap-2.5 border-l-2 border-brand/30 pl-3.5 text-xs leading-relaxed text-muted-foreground">
              <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Private to this device. Signing out keeps the remembered account here; use Forget to remove it.</span>
            </div>
          </div>

          <Card className="p-5 sm:p-7">
            <h2 className="font-display text-2xl font-medium tracking-[-0.025em] text-foreground">
              {remembered || session ? 'Use another account' : 'Choose a workspace'}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Pick a role, then enter the mobile number linked to it.</p>

            <div className="mt-5">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Workspace</p>
              <div className="grid grid-cols-3 gap-2">
                {ROLES.map((item) => {
                  const Icon = item.icon;
                  const active = role === item.role;
                  return (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => {
                        setRole(item.role);
                        setError(null);
                        setNeedSalon(false);
                      }}
                      className={cn(
                        'sp-press flex flex-col items-start gap-2 rounded-xl border p-3 text-left',
                        active ? 'border-ink bg-card' : 'border-line bg-transparent hover:border-ink/25 hover:bg-card',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-7 items-center justify-center rounded-full',
                          active ? 'bg-ink text-canvas' : 'bg-secondary text-ink-soft',
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-sm font-semibold text-foreground">{item.label}</span>
                      <span className="-mt-1 text-[11px] leading-none text-muted-foreground">{item.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <form
              className="mt-5 space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void enter(role, phone, name, 'form');
              }}
            >
              {error ? (
                <Alert tone="error">
                  {error}
                  {needSalon ? (
                    <Link
                      href={`/add-salon?name=${encodeURIComponent(name)}&phone=${encodeURIComponent(phone.replace(/\D/g, '').slice(-10))}`}
                      className="ml-2 inline-flex items-center gap-1 font-semibold underline"
                    >
                      Create your salon <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : null}
                </Alert>
              ) : null}

              {role !== 'super_admin' ? (
                <Field label="Your name">
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={role === 'customer' ? 'Neha Sharma' : 'Nisha Rao'}
                    autoComplete="name"
                  />
                </Field>
              ) : null}
              <Field label="Mobile number">
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/[^\d\s+]/g, ''))}
                    placeholder="98765 43210"
                    inputMode="tel"
                    maxLength={14}
                    className="pl-9 tabular-nums"
                    autoComplete="tel"
                  />
                </div>
              </Field>
              <Button type="submit" size="lg" className="w-full" loading={busy === 'form'}>
                Continue to {ROLE_LABEL[role]}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
              <Link href="/add-salon" className="font-medium text-foreground hover:underline">
                New salon? Add your salon
              </Link>
              {remembered && !session ? (
                <button type="button" onClick={forgetRemembered} className="text-muted-foreground hover:text-foreground">
                  Forget this device
                </button>
              ) : null}
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
