'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  CalendarDays,
  Home,
  LayoutGrid,
  LogOut,
  Settings,
  Store,
  TicketPercent,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useSession, workspaceHome } from '@/lib/session';
import { adminApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Avatar, Skeleton } from './ui';
import { GuideTour } from './guide';

export type Workspace = 'admin' | 'salon' | 'client';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}

export const SALON_MAIN: NavItem[] = [
  { href: '/salon', label: 'Today', icon: Home, exact: true },
  { href: '/salon/schedule', label: 'Schedule', icon: CalendarDays },
  { href: '/salon/clients', label: 'Clients', icon: Users },
  { href: '/salon/money', label: 'Money', icon: Wallet },
  { href: '/salon/more', label: 'More', icon: LayoutGrid, exact: true },
];

const ADMIN_NAV: NavItem[] = [
  { href: '/admin', label: 'Overview', icon: LayoutGrid, exact: true },
  { href: '/admin/salons', label: 'Salons', icon: Store },
  { href: '/admin/vendors', label: 'Owners', icon: UserRound },
  { href: '/admin/account', label: 'Account', icon: Settings, exact: true },
];

const CLIENT_NAV: NavItem[] = [
  { href: '/client', label: 'Home', icon: Home, exact: true },
  { href: '/client/book', label: 'Book', icon: CalendarDays },
  { href: '/client/visits', label: 'Visits', icon: TicketPercent },
  { href: '/client/wallet', label: 'Wallet', icon: Wallet },
  { href: '/client/profile', label: 'Profile', icon: UserRound },
];

/* Near-imperceptible tab slide: tabs are used many times a day. */
const TAB_MOTION = { duration: 0.18, ease: [0.23, 1, 0.32, 1] as const };

function isActive(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function Brand() {
  return (
    <Link href="/" className="inline-flex items-baseline leading-none" aria-label="SalonPro home">
      <span className="font-display text-[23px] font-semibold leading-none tracking-[-0.04em] text-foreground">
        SalonPro
      </span>
      <span className="ml-px font-display text-[23px] font-semibold leading-none text-brand">.</span>
    </Link>
  );
}

function NavPill({
  item,
  pathname,
  scope,
}: {
  item: NavItem;
  pathname: string;
  scope: string;
}) {
  const active = isActive(pathname, item);
  return (
    <Link
      href={item.href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative inline-flex h-9 items-center rounded-full px-3.5 text-sm transition-colors duration-150',
        active ? 'font-semibold text-canvas' : 'font-medium text-ink-soft hover:bg-secondary hover:text-foreground',
      )}
    >
      {active ? (
        <motion.span
          layoutId={`nav-${scope}`}
          className="absolute inset-0 rounded-full bg-ink"
          transition={TAB_MOTION}
        />
      ) : null}
      <span className="relative z-10 inline-flex items-center gap-1.5">
        <item.icon className="h-4 w-4 shrink-0" strokeWidth={2} />
        {item.label}
      </span>
    </Link>
  );
}

/** Top bar used by the salon and admin workspaces. One flat row of tabs. */
function WorkspaceTopBar({ workspace }: { workspace: 'admin' | 'salon' }) {
  const pathname = usePathname();
  const router = useRouter();
  const { session, signOut } = useSession();
  const [salonName, setSalonName] = useState('');

  useEffect(() => {
    if (workspace !== 'salon') return;
    let cancelled = false;
    adminApi
      .me()
      .then((res) => {
        if (!cancelled) setSalonName(res.salon.name);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [workspace, pathname]);

  const user = session?.user;
  const items = workspace === 'admin' ? ADMIN_NAV : SALON_MAIN;

  return (
    <header className="sticky top-0 z-30 hidden border-b border-line/80 bg-background/88 backdrop-blur-md md:block">
      <div className="mx-auto flex h-15 w-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-4">
          <Brand />
          {workspace === 'salon' && salonName ? (
            <span className="hidden max-w-[180px] truncate border-l border-line pl-4 text-xs text-muted-foreground xl:inline">
              {salonName}
            </span>
          ) : null}
        </div>

        <nav
          className="hidden items-center gap-0.5 md:flex"
          aria-label={workspace === 'admin' ? 'Platform' : 'Salon'}
        >
          {items.map((item) => (
            <NavPill key={item.href} item={item} pathname={pathname} scope={`top-${workspace}`} />
          ))}
        </nav>

        <div className="flex items-center gap-1.5">
          <span className="hidden text-right lg:block">
            <span className="block max-w-[140px] truncate text-sm font-semibold leading-tight text-foreground">
              {user?.name ?? 'Salon user'}
            </span>
            <span className="block text-xs tabular-nums text-muted-foreground">{user?.phone}</span>
          </span>
          <Link
            href={workspace === 'admin' ? '/admin/account' : '/salon/more'}
            aria-label="Account"
            className="ml-1 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25"
          >
            <Avatar name={user?.name ?? 'S'} size="sm" />
          </Link>
          <button
            type="button"
            aria-label="Sign out"
            title="Sign out"
            onClick={async () => {
              await signOut();
              router.replace('/');
            }}
            className="sp-press flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}

function MobileTop({ workspace }: { workspace: Workspace }) {
  const { session } = useSession();
  const user = session?.user;
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line/80 bg-background/88 px-4 backdrop-blur-md md:hidden">
      <Brand />
      <Link
        href={workspace === 'admin' ? '/admin/account' : workspace === 'salon' ? '/salon/more' : '/client/profile'}
        aria-label="Account"
      >
        <Avatar name={user?.name ?? 'S'} size="sm" />
      </Link>
    </header>
  );
}

function MobileTabs({ workspace }: { workspace: Workspace }) {
  const pathname = usePathname();
  const items = workspace === 'admin' ? ADMIN_NAV : workspace === 'salon' ? SALON_MAIN : CLIENT_NAV;
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line/80 bg-background/92 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-1.5 backdrop-blur-md md:hidden">
      <div className={cn('mx-auto grid max-w-lg', items.length === 4 ? 'grid-cols-4' : 'grid-cols-5')}>
        {items.map((item) => {
          const active = isActive(pathname, item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center gap-0.5 py-1 text-[10px] font-semibold transition-colors duration-150',
                active ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              <span className="relative flex h-7 w-10 items-center justify-center rounded-full">
                {active ? (
                  <motion.span
                    layoutId={`tab-${workspace}`}
                    className="absolute inset-0 rounded-full bg-brand-soft"
                    transition={TAB_MOTION}
                  />
                ) : null}
                <Icon
                  className={cn('relative z-10 h-[18px] w-[18px]', active && 'text-brand-deep')}
                  strokeWidth={active ? 2.2 : 2}
                />
              </span>
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** Client top bar: brand, the five client tabs, account chip. */
function ClientTopBar() {
  const pathname = usePathname();
  const { session, signOut } = useSession();
  const router = useRouter();
  return (
    <header className="sticky top-0 z-30 hidden border-b border-line/80 bg-background/88 backdrop-blur-md md:block">
      <div className="mx-auto flex h-15 w-full max-w-6xl items-center justify-between gap-4 px-8">
        <Brand />
        <nav className="flex items-center gap-0.5" aria-label="Client">
          {CLIENT_NAV.map((item) => (
            <NavPill key={item.href} item={item} pathname={pathname} scope="top-client" />
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <span className="hidden text-right xl:block">
            <span className="block max-w-[140px] truncate text-sm font-semibold leading-tight text-foreground">
              {session?.user.name}
            </span>
            <span className="block text-xs tabular-nums text-muted-foreground">{session?.user.phone}</span>
          </span>
          <button
            type="button"
            aria-label="Sign out"
            title="Sign out"
            onClick={async () => {
              await signOut();
              router.replace('/');
            }}
            className="sp-press ml-1 flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <LogOut className="h-4 w-4" />
          </button>
          <Link href="/client/profile" aria-label="Profile">
            <Avatar name={session?.user.name ?? 'You'} size="sm" />
          </Link>
        </div>
      </div>
    </header>
  );
}

/** Guards a workspace page: the right role, plus one root for each workspace. */
export function WorkspaceShell({
  workspace,
  children,
  wide = false,
}: {
  workspace: Workspace;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const { ready, session } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    if (!session) {
      router.replace('/');
      return;
    }
    const ws =
      session.user.role === 'super_admin'
        ? 'admin'
        : session.user.role === 'customer'
          ? 'client'
          : 'salon';
    if (ws !== workspace) {
      router.replace(workspaceHome(session.user));
    }
  }, [ready, session, workspace, router]);

  if (!ready || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="w-56 space-y-3">
          <Skeleton className="mx-auto h-10 w-10 rounded-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="mx-auto h-4 w-2/3" />
        </div>
      </div>
    );
  }

  const allowed =
    workspace === 'admin'
      ? session.user.role === 'super_admin'
      : workspace === 'client'
        ? session.user.role === 'customer'
        : session.user.role !== 'super_admin' && session.user.role !== 'customer';
  if (!allowed) return null;

  return (
    <div className="min-h-screen bg-background">
      {workspace === 'client' ? (
        <>
          <ClientTopBar />
          <MobileTop workspace="client" />
        </>
      ) : (
        <>
          <WorkspaceTopBar workspace={workspace} />
          <MobileTop workspace={workspace} />
        </>
      )}
      <main
        className={cn(
          'mx-auto w-full px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-16 lg:pt-10',
          wide ? 'max-w-[1400px]' : 'max-w-[1200px]',
        )}
      >
        {children}
      </main>
      <MobileTabs workspace={workspace} />
      <GuideTour />
    </div>
  );
}

/** Page heading used across workspaces. */
export function PageHead({
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-[38px] font-medium leading-[1.02] tracking-[-0.035em] text-foreground sm:text-[46px]">
          {title}
        </h1>
        {subtitle ? <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export { CalendarDays, LayoutGrid, TicketPercent, Wallet };
