'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { RotateCcw } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui';
import { Brand } from '@/components/shell';

/** Route-level error boundary: one calm screen instead of a blank page. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
      <Brand />
      <p className="mt-8 text-sm text-muted-foreground">Something broke on this screen</p>
      <h1 className="mt-1 font-display text-4xl font-medium tracking-[-0.035em] text-foreground">
        The floor is still open.
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        Your saved data is safe. Reload this screen, or go back to the start.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Button onClick={reset}>
          <RotateCcw className="h-4 w-4" /> Try again
        </Button>
        <Link href="/" className={buttonVariants({ variant: 'outline' })}>
          Go to sign in
        </Link>
      </div>
    </div>
  );
}
