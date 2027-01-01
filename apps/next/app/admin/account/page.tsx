'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Compass, LayoutGrid, LogOut, ShieldCheck } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Avatar, Badge, Button, Card, SectionTitle, Sheet, Switch } from '@/components/ui';
import { PageHead } from '@/components/shell';

const ROLE_LABEL: Record<string, string> = {
  super_admin: 'Platform admin',
  salon_owner: 'Salon owner',
  branch_manager: 'Branch manager',
  receptionist: 'Front desk',
  salon_staff: 'Stylist',
  customer: 'Client',
};

export default function AdminAccountPage() {
  const router = useRouter();
  const { session, remembered, guideOn, setGuide, signOut } = useSession();
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const user = session?.user;
  const roleLabel = ROLE_LABEL[user?.role ?? ''] ?? 'Admin';

  return (
    <div className="mx-auto max-w-3xl">
      <PageHead
        eyebrow="Account"
        title="Admin account"
        subtitle="This admin session is stored on this device. Signing out keeps the remembered account so you can return without typing the number again."
      />

      <div className="space-y-6">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={user?.name ?? 'Admin'} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-foreground">{user?.name ?? 'Admin'}</p>
                <p className="truncate text-sm text-muted-foreground">{user?.phone}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Badge tone="brand">{roleLabel}</Badge>
                  <Badge tone="outline">Platform console</Badge>
                </div>
              </div>
            </div>
            <ShieldCheck className="h-5 w-5 shrink-0 text-muted-foreground" />
          </div>

          <div className="mt-5 grid gap-2 rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Remembered account</span>
              <span className="font-medium text-foreground">{remembered?.phone ?? user?.phone ?? '—'}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Workspace</span>
              <span className="font-medium text-foreground">Admin console</span>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/">
              <Button variant="outline">
                <LayoutGrid className="h-4 w-4" /> Workspace chooser
              </Button>
            </Link>
            <Button variant="danger" onClick={() => setSignOutOpen(true)}>
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
        </Card>

        <section>
          <SectionTitle eyebrow="On this device" title="Guide and data" />
          <Card className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <Compass className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">Guide mode</p>
              <p className="text-xs text-muted-foreground">Show a short tour card on each console screen.</p>
            </div>
            <Switch checked={guideOn} onChange={setGuide} label="Guide mode" />
          </Card>
          <p className="mt-3 px-1 text-xs leading-relaxed text-muted-foreground">
            Salons, owners, appointments and client data live in this browser’s local data engine. Nothing is sent to a
            server from this device.
          </p>
        </section>
      </div>

      <Sheet
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        title="Sign out of the admin console?"
        description="This device remembers the admin account. From the sign-in screen you can continue with one tap — no number needed again."
        footer={
          <>
            <Button variant="ghost" disabled={busy} onClick={() => setSignOutOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={async () => {
                setBusy(true);
                await signOut();
                setBusy(false);
                router.replace('/');
              }}
            >
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          {user?.name} · {roleLabel} · {user?.phone}
        </p>
      </Sheet>
    </div>
  );
}
