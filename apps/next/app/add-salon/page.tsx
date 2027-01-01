'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { AddSalonForm } from '@/components/add-salon-form';
import { Brand } from '@/components/shell';

export default function PublicAddSalonPage() {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line/70 bg-canvas/85">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <Brand />
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> Sign in
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <p className="text-[11px] font-bold text-brand">New salon</p>
        <h1 className="mt-1 text-[32px] font-bold leading-tight tracking-[-0.035em] text-ink sm:text-[40px]">
          Set up your <span className="font-display font-medium text-brand">salon.</span>
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft sm:text-[15px]">
          Create your salon and sign in as its owner. Everything stays in this browser.
        </p>
        <div className="mt-8">
          <AddSalonForm />
        </div>
      </main>
    </div>
  );
}
