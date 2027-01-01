import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { addDays, formatDateLong, formatMoney, formatTime12, isoDate } from '@salonpro/shared';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function inr(paise: number): string {
  return formatMoney(paise ?? 0);
}

export function inrShort(paise: number): string {
  const rupees = (paise ?? 0) / 100;
  if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(rupees % 100000 === 0 ? 0 : 1)}L`;
  if (rupees >= 1000) return `₹${(rupees / 1000).toFixed(rupees % 1000 === 0 ? 0 : 1)}k`;
  return `₹${Math.round(rupees).toLocaleString('en-IN')}`;
}

export function niceDate(iso: string): string {
  try {
    return formatDateLong(iso);
  } catch {
    return iso;
  }
}

export function shortDate(iso: string): string {
  try {
    return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return iso;
  }
}

export function dayNumber(iso: string): string {
  return iso.slice(8, 10);
}

export function monthShort(iso: string): string {
  try {
    return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { month: 'short' });
  } catch {
    return '';
  }
}

export function time12(hhmm: string): string {
  try {
    return formatTime12(hhmm);
  } catch {
    return hhmm;
  }
}

export function niceDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function todayIso(): string {
  return isoDate();
}

export function plusDays(days: number, from?: string): string {
  return addDays(from ?? isoDate(), days);
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  return (parts[0]![0]! + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function relative(iso: string | null | undefined): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export const STATUS_LABEL: Record<string, string> = {
  booked: 'Booked',
  confirmed: 'Confirmed',
  checked_in: 'Checked in',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No show',
  pending: 'Pending',
  paid: 'Paid',
  unpaid: 'Unpaid',
  partially_paid: 'Part paid',
  failed: 'Failed',
  refunded: 'Refunded',
  created: 'Created',
  posted: 'Posted',
  active: 'Active',
  suspended: 'Suspended',
  sent: 'Sent',
  skipped: 'Skipped',
  suppressed: 'Suppressed',
};

export function statusLabel(status: string): string {
  return STATUS_LABEL[status] ?? status.replace(/_/g, ' ');
}

export function statusTone(status: string): 'sage' | 'amber' | 'danger' | 'sky' | 'neutral' {
  if (['completed', 'paid', 'posted', 'active', 'sent'].includes(status)) return 'sage';
  if (['booked', 'pending', 'unpaid', 'partially_paid', 'checked_in', 'in_progress'].includes(status)) return 'amber';
  if (['cancelled', 'no_show', 'failed', 'suspended', 'no_salon'].includes(status)) return 'danger';
  if (['confirmed', 'refunded', 'created'].includes(status)) return 'sky';
  return 'neutral';
}

export function methodLabel(method: string | null | undefined): string {
  if (!method) return '—';
  return method.replace(/_/g, ' ');
}
