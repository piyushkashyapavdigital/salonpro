import React from 'react';
import { Skeleton } from '@/components/ui';

export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-4 px-4 py-10 sm:px-6 lg:px-8">
      <Skeleton className="h-11 w-56" />
      <Skeleton className="h-44 w-full rounded-2xl" />
      <div className="grid gap-4 lg:grid-cols-[1.5fr_0.85fr]">
        <Skeleton className="h-72 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </div>
  );
}
