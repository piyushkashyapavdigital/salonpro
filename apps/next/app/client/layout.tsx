'use client';

import React from 'react';
import { WorkspaceShell } from '@/components/shell';

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return <WorkspaceShell workspace="client">{children}</WorkspaceShell>;
}
