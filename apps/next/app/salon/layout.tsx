'use client';

import React from 'react';
import { WorkspaceShell } from '@/components/shell';

export default function SalonLayout({ children }: { children: React.ReactNode }) {
  return <WorkspaceShell workspace="salon">{children}</WorkspaceShell>;
}
