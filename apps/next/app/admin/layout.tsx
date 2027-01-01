'use client';

import React from 'react';
import { WorkspaceShell } from '@/components/shell';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <WorkspaceShell workspace="admin">{children}</WorkspaceShell>;
}
