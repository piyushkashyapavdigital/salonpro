'use client';
import React from 'react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui';
import { Brand } from '@/components/shell';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
      <Brand />
      <p className="mt-8 font-display text-7xl font-medium leading-none tracking-[-0.04em] text-foreground">404</p>
      <h1 className="mt-3 font-display text-2xl font-medium tracking-[-0.025em] text-foreground">This page is not here.</h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        Check the address, or go back to the sign-in screen.
      </p>
      <Link href="/" className={buttonVariants({ className: 'mt-6' })}>
        Go to sign in
      </Link>
    </div>
  );
}
