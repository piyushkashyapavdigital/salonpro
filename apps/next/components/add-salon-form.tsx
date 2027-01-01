'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, MapPin, Phone, Scissors, Store, UserRound } from 'lucide-react';
import { errorText, useSession, workspaceHome } from '@/lib/session';
import { Alert, Button, Card, Field, Input } from '@/components/ui';

export function AddSalonForm({ signedIn = false }: { signedIn?: boolean }) {
  const router = useRouter();
  const { session, registerSalon } = useSession();
  const [form, setForm] = useState({
    name: '',
    address: '',
    contact: '',
    branchName: '',
    ownerName: signedIn ? session?.user.name ?? '' : '',
    ownerPhone: signedIn ? session?.user.phone ?? '' : '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ name: string; notice: string } | null>(null);
  const set = (key: keyof typeof form, value: string) => setForm((c) => ({ ...c, [key]: value }));

  useEffect(() => {
    if (signedIn) return;
    const params = new URLSearchParams(window.location.search);
    const name = params.get('name');
    const phone = params.get('phone');
    if (name) setForm((c) => ({ ...c, ownerName: c.ownerName || name }));
    if (phone) setForm((c) => ({ ...c, ownerPhone: c.ownerPhone || phone }));
  }, [signedIn]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const phone = form.ownerPhone.replace(/\D/g, '').slice(-10);
    if (form.name.trim().length < 2) return setError('Enter the salon name.');
    if (form.address.trim().length < 4) return setError('Enter the salon address.');
    if (form.ownerName.trim().length < 2) return setError('Enter the owner name.');
    if (phone.length !== 10) return setError('Enter the owner’s 10 digit mobile number.');
    setBusy(true);
    try {
      const oldId = session?.user.id;
      const res = await registerSalon({
        name: form.name.trim(),
        address: form.address.trim(),
        contact: form.contact.trim() || null,
        ownerName: form.ownerName.trim(),
        ownerPhone: phone,
        branchName: form.branchName.trim() || undefined,
      });
      const stayed = signedIn && oldId && res.user.id === oldId && res.user.phone !== phone;
      if (stayed) {
        setDone({
          name: form.name.trim(),
          notice: `${res.user.name}, you are still signed in to your salon. ${form.ownerName.trim()} can sign in as Salon with ${phone}.`,
        });
        return;
      }
      router.replace(workspaceHome(res.user));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sage-soft text-sage">
          <Check className="h-6 w-6" />
        </span>
        <h2 className="mt-4 text-2xl font-bold tracking-[-0.03em] text-ink">{done.name} is ready</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{done.notice}</p>
        <Button className="mt-6" onClick={() => router.push('/salon')}>
          Back to Today
        </Button>
      </Card>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
      <div className="space-y-5">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <Store className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">The salon</h2>
              <p className="text-xs text-ink-soft">The name and place clients will see.</p>
            </div>
          </div>
          <Field label="Salon name">
            <Input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Glow Studio" />
          </Field>
          <Field label="Address">
            <div className="relative">
              <MapPin className="pointer-events-none absolute left-4 top-4 h-4 w-4 text-ink-faint" />
              <Input value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="12 MG Road, Bengaluru" className="pl-11" />
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone or email (optional)">
              <Input value={form.contact} onChange={(e) => set('contact', e.target.value)} placeholder="080 4567 8900" />
            </Field>
            <Field label="First branch (optional)">
              <Input value={form.branchName} onChange={(e) => set('branchName', e.target.value)} placeholder="Main branch" />
            </Field>
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sage-soft text-sage">
              <UserRound className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-[17px] font-bold tracking-[-0.02em] text-ink">Owner login</h2>
              <p className="text-xs text-ink-soft">
                {signedIn
                  ? 'Use your own number to open the new salon with this login, or another owner’s number to create a login for them.'
                  : 'This person signs in as Salon. No password and no SMS.'}
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Owner name">
              <Input value={form.ownerName} onChange={(e) => set('ownerName', e.target.value)} placeholder="Nisha Rao" />
            </Field>
            <Field label="Owner mobile number" hint="Sign in as Salon with this number.">
              <div className="relative">
                <Phone className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                <Input
                  value={form.ownerPhone}
                  onChange={(e) => set('ownerPhone', e.target.value.replace(/[^\d\s+]/g, ''))}
                  placeholder="98765 43210"
                  inputMode="tel"
                  maxLength={14}
                  className="pl-11 tabular-nums"
                />
              </div>
            </Field>
          </div>
        </Card>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="brand" size="lg" loading={busy}>
            Add salon and continue <ArrowRight className="h-4 w-4" />
          </Button>
          {signedIn ? (
            <Button type="button" variant="ghost" onClick={() => router.back()}>
              Cancel
            </Button>
          ) : (
            <Link href="/" className="inline-flex items-center gap-1.5 px-3 text-sm font-semibold text-ink-soft hover:text-ink">
              <ArrowLeft className="h-4 w-4" /> Back to sign in
            </Link>
          )}
        </div>
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-8 overflow-hidden rounded-[32px] bg-ink text-white shadow-lift">
          <div className="relative h-64">
            <img src="/hero-salon.jpg" alt="" className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-transparent" />
          </div>
          <div className="p-7">
            <p className="text-[11px] font-bold text-[#f3cdd2]">Opens instantly</p>
            <h3 className="mt-2 text-[26px] font-bold leading-tight tracking-[-0.03em]">
              Your salon, your floor, ready in <span className="font-display font-medium">one step.</span>
            </h3>
            <ul className="mt-5 space-y-3 text-sm text-white/75">
              {[
                'First branch opening hours are set for you',
                'Standard wallet top-up offers are ready',
                'Add services and staff right after',
                'Everything is saved on this device',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10">
                    <Check className="h-3 w-3 text-[#f3cdd2]" />
                  </span>
                  {line}
                </li>
              ))}
            </ul>
            <div className="mt-7 flex items-center gap-2 border-t border-white/10 pt-5 text-xs text-white/45">
              <Scissors className="h-3.5 w-3.5" /> SalonPro
            </div>
          </div>
        </div>
      </aside>
    </form>
  );
}
