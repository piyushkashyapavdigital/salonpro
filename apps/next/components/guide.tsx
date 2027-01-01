'use client';

import React, { useMemo, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ChevronLeft, ChevronRight, Lightbulb, X } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Button } from './ui';

interface GuideStep {
  title: string;
  body: string;
}

const GUIDE: Record<string, GuideStep[]> = {
  '/client': [
    { title: 'Your next visit', body: 'The top card shows your next booking. Tap it to open the visit, move it or cancel it.' },
    { title: 'Book in a few taps', body: 'Pick a branch and service, choose a free time and stylist, add a coupon and pay at the salon or from your wallet.' },
    { title: 'Wallet & offers', body: 'Your purchased money and bonus are kept separate. Top-up offers add bonus value.' },
    { title: 'Bottom bar', body: 'Home, Book, Visits, Wallet and Profile. Tap any tab to switch.' },
  ],
  '/client/book': [
    { title: 'Branch & services', body: 'Pick the branch and one or more services. Each card shows price and duration.' },
    { title: 'Pick a day & time', body: 'Choose a day, then a free slot. Each slot shows the stylist who is free.' },
    { title: 'Coupon & payment', body: 'Apply a coupon, choose Pay at the salon or Use wallet balance, then confirm.' },
  ],
  '/client/visits': [
    { title: 'Upcoming & History', body: 'Switch between Upcoming and History with the tabs at the top.' },
    { title: 'Open a visit', body: 'Tap a visit to see details, move it, cancel it or leave a review.' },
  ],
  '/client/wallet': [
    { title: 'Balance', body: 'The top card shows total balance, purchased value and bonus.' },
    { title: 'Top up', body: 'Pick an offer or enter your own amount from ₹100. No real money moves here.' },
    { title: 'Activity', body: 'Every recharge, spend and refund appears below with its date.' },
  ],
  '/client/profile': [
    { title: 'Your details', body: 'Edit your name and email, check your salon record and message settings.' },
    { title: 'Guide mode', body: 'Turn Guide mode on or off here. The tour appears on every screen while it is on.' },
  ],
  '/salon': [
    { title: 'Next up', body: 'The next customer is at the top. Confirm, check in, start or complete the visit in one tap.' },
    { title: 'Today’s line-up', body: 'Every visit for today in time order. Tap any visit to open it.' },
    { title: 'Needs attention', body: 'Unpaid bills and unconfirmed bookings stay visible until they are handled.' },
    { title: 'Quick actions', body: 'Add a walk-in, book an appointment, add a service, or collect payment.' },
  ],
  '/salon/schedule': [
    { title: 'Day filter', body: 'Choose Today, Tomorrow or a specific day to filter the list.' },
    { title: 'Visit detail', body: 'Tap a visit to confirm, check in, start, complete with payment method, or cancel.' },
  ],
  '/salon/services': [
    { title: 'Your service menu', body: 'Services show price, duration and how many times they were booked.' },
    { title: 'Add or hide', body: 'Add a new service or hide one that is not offered today.' },
  ],
  '/salon/staff': [
    { title: 'Team list', body: 'See each person’s role, branch and status. Search by name, role or phone.' },
    { title: 'Attendance', body: 'Mark present, half day, leave or absent for today from each row.' },
  ],
  '/salon/offers': [
    { title: 'Top-ups & coupons', body: 'Switch between wallet top-up offers and booking coupons.' },
    { title: 'Go live or hide', body: 'Toggle an offer off to hide it from clients, or open it to edit the terms.' },
  ],
  '/salon/reviews': [
    { title: 'Ratings', body: 'See the average, distribution and every written comment.' },
    { title: 'Private & Google', body: '4–5★ reviews can open Google when a Place ID is set. Lower ratings stay private.' },
  ],
  '/salon/reminders': [
    { title: 'Stages & channels', body: 'Turn follow-up stages and channels on or off, and edit timing in days.' },
    { title: 'Templates & log', body: 'Edit message text, run reminders now and review the reminder history.' },
  ],
  '/salon/insights': [
    { title: 'Revenue', body: 'Pick a date range to see net collections, payment mix and top services.' },
    { title: 'Retention', body: 'Repeat clients, inactive counts, popular services and reminder conversions are below.' },
  ],
  '/salon/more': [
    { title: 'Everything else', body: 'Services, staff, offers, reviews, reminders and reports live here.' },
    { title: 'Guide mode', body: 'Turn the tour on or off here. It appears on every screen while it is on.' },
  ],
  '/salon/settings': [
    { title: 'Salon details', body: 'Your name, address and contact. Saved for this device.' },
    { title: 'Guide mode', body: 'Turn the tour on or off. The tour walks through each screen.' },
  ],
  '/salon/clients': [
    { title: 'Find a client', body: 'Search by name or phone, then open a client to see visits, spend and wallet.' },
  ],
  '/salon/money': [
    { title: 'Payments', body: 'Completed visit payments and wallet top-ups are listed here. Tap Refund on a paid order.' },
  ],
  '/admin': [
    { title: 'Platform console', body: 'See every salon on this device: active, suspended and their completed value.' },
    { title: 'Salon list', body: 'Open a salon to see owner, contact details and to suspend or reactivate it.' },
  ],
  '/admin/salons': [
    { title: 'Search & filter', body: 'Search by salon or owner and filter by Active or Suspended.' },
    { title: 'New salon', body: 'Create a salon and its owner login from the New salon button.' },
  ],
  '/admin/vendors': [{ title: 'Owners', body: 'Every salon owner with their salon, team size and clients.' }],
  '/admin/account': [{ title: 'Account', body: 'Your admin profile, guide mode switch and sign out. Sign out remembers this device.' }],
};

function stepsFor(pathname: string): GuideStep[] {
  const keys = Object.keys(GUIDE).sort((a, b) => b.length - a.length);
  const key = keys.find((k) => pathname === k || pathname.startsWith(`${k}/`));
  return key ? GUIDE[key]! : [{ title: 'This screen', body: 'Tap a card or row to open it. Use the navigation to move between areas.' }];
}

export function GuideTour() {
  const pathname = usePathname();
  const { guideOn, setGuide } = useSession();
  const steps = useMemo(() => stepsFor(pathname), [pathname]);
  const [index, setIndex] = useState(0);
  const [closedFor, setClosedFor] = useState<string | null>(null);

  if (!guideOn || closedFor === pathname) return null;
  const step = steps[Math.min(index, steps.length - 1)]!;
  const last = index >= steps.length - 1;

  return (
    <aside className="pointer-events-none fixed inset-x-3 bottom-24 z-40 flex justify-center sm:inset-x-auto sm:bottom-6 sm:right-6 sm:justify-end">
      <div className="pointer-events-auto w-full max-w-sm rounded-2xl border border-line bg-card p-4 shadow-lift">
        <div className="flex items-start gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
            <Lightbulb className="h-4 w-4" />
          </span>
          <div key={`${pathname}-${index}`} className="animate-rise min-w-0 flex-1">
            <p className="text-[11px] font-medium tabular-nums text-muted-foreground">
              Guide · {index + 1} of {steps.length}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-foreground">{step.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{step.body}</p>
          </div>
          <button
            type="button"
            onClick={() => setClosedFor(pathname)}
            className="sp-press flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
            aria-label="Hide guide for this screen"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setGuide(false)}
            className="text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            Turn guide off
          </button>
          <div className="flex items-center gap-1.5">
            {steps.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all duration-200 ${i === index ? 'w-4 bg-primary' : 'w-1.5 bg-line'}`}
              />
            ))}
            {index > 0 ? (
              <Button size="sm" variant="ghost" onClick={() => setIndex((i) => i - 1)} className="ml-1 h-8 px-2.5">
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="brand"
              className="h-8 px-3.5"
              onClick={() => {
                if (last) setClosedFor(pathname);
                else setIndex((i) => i + 1);
              }}
            >
              {last ? 'Done' : 'Continue'}
              {!last ? <ChevronRight className="h-3.5 w-3.5" /> : null}
            </Button>
          </div>
        </div>
      </div>
    </aside>
  );
}
