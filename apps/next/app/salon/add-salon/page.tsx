'use client';

import React from 'react';
import { Plus } from 'lucide-react';
import { PageHead } from '@/components/shell';
import { AddSalonForm } from '@/components/add-salon-form';

export default function SalonAddSalonPage() {
  return (
    <div>
      <PageHead
        eyebrow="Grow"
        title="Add a salon"
        subtitle="Create another salon and its owner login. Use your own number to open the new salon with your login, or another owner’s number to create a login for them."
      />
      <AddSalonForm signedIn />
      <div className="mt-6 flex items-center gap-2 text-xs text-ink-faint">
        <Plus className="h-3.5 w-3.5" /> One phone can hold any number of salons.
      </div>
    </div>
  );
}
