'use client';

import React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn, initials } from '@/lib/utils';
import { Button as ShadcnButton } from '@/components/ui/button';
import { Card as ShadcnCard } from '@/components/ui/card';
import { Input as ShadcnInput } from '@/components/ui/input';
import { Textarea as ShadcnTextarea } from '@/components/ui/textarea';
import { Label as ShadcnLabel } from '@/components/ui/label';
import { Badge as ShadcnBadge } from '@/components/ui/badge';
import { Avatar as ShadcnAvatar, AvatarFallback } from '@/components/ui/avatar';
import { Switch as ShadcnSwitch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Sheet as ShadcnSheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

/* ------------------------------- Button ------------------------------- */

export const buttonVariants = cva(
  'sp-press inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-brand-deep',
        brand: 'bg-primary text-primary-foreground hover:bg-brand-deep',
        outline: 'border border-line bg-card text-foreground hover:border-ink/25 hover:bg-secondary/70',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/70',
        ghost: 'text-ink-soft hover:bg-secondary hover:text-foreground',
        soft: 'bg-muted text-foreground hover:bg-muted/70',
        danger: 'bg-danger-soft text-danger hover:bg-destructive hover:text-destructive-foreground',
        sage: 'bg-sage text-white hover:bg-sage/90',
      },
      size: {
        sm: 'h-8 px-3.5 text-xs',
        md: 'h-10 px-4.5 text-sm',
        lg: 'h-11 px-6 text-sm',
        icon: 'h-10 w-10 p-0',
      },
    },
    defaultVariants: { variant: 'default', size: 'md' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export function Button({ className, variant, size, loading, children, disabled, ...props }: ButtonProps) {
  return (
    <ShadcnButton
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {children}
    </ShadcnButton>
  );
}

/* -------------------------------- Card -------------------------------- */

export function Card({
  className,
  padded = true,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { padded?: boolean }) {
  return (
    <ShadcnCard
      className={cn(
        'rounded-xl border border-line/80 bg-card py-0 shadow-card',
        padded && 'p-5 sm:p-6',
        className,
      )}
      {...props}
    >
      {children}
    </ShadcnCard>
  );
}

export function SectionTitle({
  title,
  action,
  className,
}: {
  title: string;
  /** Kept for callers, not rendered: labels above headings are visual noise. */
  eyebrow?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-3.5 flex items-end justify-between gap-3', className)}>
      <h2 className="font-display text-[22px] font-medium leading-none tracking-[-0.025em] text-foreground">
        {title}
      </h2>
      {action}
    </div>
  );
}

/* -------------------------------- Badge ------------------------------- */

const badgeTones = {
  neutral: 'bg-secondary text-ink-soft',
  brand: 'bg-brand-soft text-brand-deep',
  sage: 'bg-sage-soft text-sage',
  amber: 'bg-amber-soft text-amber',
  danger: 'bg-danger-soft text-danger',
  sky: 'bg-sky-soft text-sky',
  outline: 'border border-line bg-transparent text-ink-faint',
} as const;

export type BadgeTone = keyof typeof badgeTones;

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <ShadcnBadge
      variant="outline"
      className={cn(
        'rounded-full border-transparent px-2.5 py-0.5 text-[11px] font-semibold tracking-normal',
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </ShadcnBadge>
  );
}

/* -------------------------------- Inputs ------------------------------ */

export function Label({ className, ...props }: React.ComponentProps<typeof ShadcnLabel>) {
  return <ShadcnLabel className={cn('mb-1.5 flex text-xs font-semibold text-ink-soft', className)} {...props} />;
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <ShadcnInput
        ref={ref}
        className={cn(
          'h-11 rounded-[10px] border-input bg-card px-3.5 text-sm shadow-none transition-colors duration-150 hover:border-ink/20',
          className,
        )}
        {...props}
      />
    );
  },
);

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return (
      <ShadcnTextarea
        ref={ref}
        className={cn(
          'min-h-20 rounded-[10px] border-input bg-card px-3.5 py-2.5 text-sm shadow-none transition-colors duration-150 hover:border-ink/20',
          className,
        )}
        {...props}
      />
    );
  },
);

export function Field({
  label,
  hint,
  className,
  children,
}: {
  label?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      {label ? <Label>{label}</Label> : null}
      {children}
      {hint ? <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/* ------------------------------- Avatar ------------------------------- */

export function Avatar({
  name,
  size = 'md',
  className,
}: {
  name: string | null | undefined;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const sizes = {
    sm: 'size-8 text-[11px]',
    md: 'size-10 text-xs',
    lg: 'size-12 text-sm',
  };
  return (
    <ShadcnAvatar className={cn('shrink-0', sizes[size], className)}>
      <AvatarFallback className="bg-brand-soft text-sm font-semibold text-brand">{initials(name)}</AvatarFallback>
    </ShadcnAvatar>
  );
}

/* ------------------------------- Switch ------------------------------- */

export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <ShadcnSwitch
      checked={checked}
      onCheckedChange={(next) => onChange(next)}
      aria-label={label}
      disabled={disabled}
    />
  );
}

/* ------------------------------ Segmented ----------------------------- */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <Tabs
      value={value}
      onValueChange={(next) => onChange(next as T)}
      className={cn('inline-flex w-auto flex-row data-[orientation=horizontal]:flex-col', className)}
    >
      <TabsList className="h-9 rounded-full bg-secondary p-1">
        {options.map((option) => (
          <TabsTrigger
            key={option.value}
            value={option.value}
            className="rounded-full px-3.5 text-xs font-medium data-[state=active]:bg-card data-[state=active]:shadow-none"
          >
            {option.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

/* -------------------------------- Sheet ------------------------------- */

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  const widths = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl' };
  return (
    <ShadcnSheet open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <SheetContent
        side="right"
        className={cn('flex w-full flex-col gap-0 bg-background p-0', widths[size])}
      >
        <SheetHeader className="space-y-1 border-b border-line px-6 py-5 pr-12 text-left">
          <SheetTitle className="font-display text-2xl font-medium tracking-[-0.02em] text-foreground">
            {title}
          </SheetTitle>
          {description ? (
            <SheetDescription className="text-sm leading-relaxed text-muted-foreground">{description}</SheetDescription>
          ) : null}
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer ? (
          <SheetFooter className="flex-row flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{footer}</SheetFooter>
        ) : null}
      </SheetContent>
    </ShadcnSheet>
  );
}

/* ------------------------------- Feedback ----------------------------- */

export function Alert({
  tone = 'info',
  children,
  className,
}: {
  tone?: 'info' | 'success' | 'error' | 'warning';
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    info: 'border-sky/20 bg-sky-soft text-sky',
    success: 'border-sage/20 bg-sage-soft text-sage',
    error: 'border-danger/20 bg-danger-soft text-danger',
    warning: 'border-amber/20 bg-amber-soft text-amber',
  };
  return (
    <div
      role="status"
      className={cn('animate-rise rounded-[10px] border px-4 py-3 text-sm font-medium', tones[tone], className)}
    >
      {children}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  message?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-card/60 px-6 py-10 text-center',
        className,
      )}
    >
      {icon ? (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-brand-soft text-brand">{icon}</div>
      ) : null}
      <p className="text-base font-semibold text-foreground">{title}</p>
      {message ? <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">{message}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-[10px] bg-muted', className)} />;
}

export function Loading({ label = 'Loading…', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex items-center justify-center gap-2.5 py-8 text-sm text-muted-foreground', className)}>
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

export function PageLoading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-10 w-56" />
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <Skeleton className="h-56" />
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  icon,
  className,
}: {
  label: string;
  value: string;
  sub?: string;
  icon?: React.ReactNode;
  tone?: 'neutral' | 'brand' | 'sage' | 'amber';
  className?: string;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {icon ? <span className="text-ink-faint [&_svg]:h-3.5 [&_svg]:w-3.5">{icon}</span> : null}
        {label}
      </p>
      <p className="mt-2 truncate font-display text-[34px] font-medium leading-none tracking-[-0.03em] text-foreground tabular-nums">
        {value}
      </p>
      {sub ? <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{sub}</p> : null}
    </div>
  );
}
