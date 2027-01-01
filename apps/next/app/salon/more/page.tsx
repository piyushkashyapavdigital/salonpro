'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BarChart3,
  Bell,
  ChevronRight,
  Compass,
  LogOut,
  Scissors,
  Settings,
  Star,
  Store,
  TicketPercent,
  Users,
  Wallet,
} from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { useSession } from '@/lib/session';
import { adminApi } from '@/lib/api';
import type { AdminMeResponse } from '@/lib/engine/types';
import { Avatar, Button, Card, SectionTitle, Sheet, Switch } from '@/components/ui';
import { cn } from '@/lib/utils';
import { PageHead } from '@/components/shell';

const ROLE_LABEL: Record<string, string> = {
  salon_owner: 'Salon owner',
  branch_manager: 'Branch manager',
  receptionist: 'Front desk',
  salon_staff: 'Stylist',
};

const TOOLS = [
  { href: '/salon/services', label: 'Services', text: 'Menu, prices and duration', icon: Scissors },
  { href: '/salon/staff', label: 'Staff', text: 'Team, roles and attendance', icon: Users },
  { href: '/salon/offers', label: 'Offers', text: 'Coupons and wallet top-ups', icon: TicketPercent },
  { href: '/salon/reviews', label: 'Reviews', text: 'What clients said, privately', icon: Star },
  { href: '/salon/reminders', label: 'Reminders', text: 'Templates and the reminder log', icon: Bell },
  { href: '/salon/insights', label: 'Reports', text: 'Revenue, retention and top services', icon: BarChart3 },
];

const SETUP = [
  { href: '/salon/settings', label: 'Salon settings', text: 'Name, address, contact and policies', icon: Settings },
  { href: '/salon/add-salon', label: 'Add salon', text: 'Open another salon under SalonPro', icon: Store },
  { href: '/salon/money', label: 'Money', text: 'Payments, refunds and wallet ledger', icon: Wallet },
];

export default function SalonMorePage() {
  const router = useRouter();
  const { session, signOut, guideOn, setGuide } = useSession();
  const me = useApi<AdminMeResponse>(['admin.me'], () => adminApi.me());
  const [signOutOpen, setSignOutOpen] = useState(false);

  const user = session?.user;
  const roleLabel = ROLE_LABEL[me.data?.user.role ?? user?.role ?? ''] ?? 'Salon team';

  return (
    <div className="mx-auto max-w-4xl">
      <PageHead
       
        title="Salon tools"
        subtitle="Tools to run the salon, plus the switches for this device."
      />

      <div className="space-y-7">
        <section>
          <SectionTitle title="Everyday tools" />
          <Card padded={false} className="overflow-hidden">
            {TOOLS.map((tool, i) => (
              <Link
                key={tool.href}
                href={tool.href}
                className={cn(
                  'group flex items-center gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-muted/50 sm:px-5',
                  i > 0 && 'border-t border-line-soft',
                )}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-ink-soft">
                  <tool.icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">{tool.label}</span>
                  <span className="block text-xs text-muted-foreground">{tool.text}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint transition-transform duration-150 group-hover:translate-x-0.5" />
              </Link>
            ))}
          </Card>
        </section>

        <section>
          <SectionTitle title="Salon and money" />
          <Card padded={false} className="overflow-hidden">
            {SETUP.map((item, i) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'group flex items-center gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-muted/50 sm:px-5',
                  i > 0 && 'border-t border-line-soft',
                )}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-ink-soft">
                  <item.icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">{item.label}</span>
                  <span className="block text-xs text-muted-foreground">{item.text}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint transition-transform duration-150 group-hover:translate-x-0.5" />
              </Link>
            ))}
          </Card>
        </section>

        <section>
          <SectionTitle title="Learning and account" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-secondary text-ink-soft">
                  <Compass className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-medium text-foreground">Guide mode</h3>
                  <p className="text-xs text-muted-foreground">Small tour card on each screen.</p>
                </div>
                <Switch checked={guideOn} onChange={setGuide} label="Guide mode" />
              </div>
              <div
                className={`rounded-lg px-3.5 py-3 text-xs leading-relaxed ${
                  guideOn ? 'bg-sage-soft text-sage' : 'bg-muted/60 text-muted-foreground'
                }`}
              >
                {guideOn
                  ? 'Guide mode is on. Each screen shows a short card with Continue and Done.'
                  : 'Turn it on when a new team member joins. You can turn it off any time.'}
              </div>
            </Card>

            <Card className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <Avatar name={user?.name ?? 'Salon'} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{user?.name ?? 'Salon user'}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {roleLabel} · {user?.phone}
                  </p>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Signed in on this device. After sign out, this device remembers your account and opens the salon workspace
                straight away — no number needed again.
              </p>
              <Button variant="outline" className="mt-auto" onClick={() => setSignOutOpen(true)}>
                <LogOut className="h-4 w-4" /> Sign out
              </Button>
              <p className="text-center text-[11px] text-muted-foreground">
                SalonPro Web · version 2.3.0 · offline workspace
              </p>
            </Card>
          </div>
        </section>
      </div>

      <Sheet
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        title="Sign out?"
        description="This device will remember you. Next time, the salon workspace opens directly — you only need to sign in again if you use Forget this device."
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
        <p className="text-sm text-muted-foreground">
          {user?.name} · {roleLabel}
          {me.data?.salon.name ? ` · ${me.data.salon.name}` : ''}
        </p>
      </Sheet>
    </div>
  );
}
