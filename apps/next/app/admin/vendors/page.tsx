'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Search, UserRound, Users } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { platformApi } from '@/lib/api';
import type { PlatformVendorsResponse } from '@/lib/engine/types';
import { niceDate, statusLabel, statusTone } from '@/lib/utils';
import { Avatar, Badge, Button, Card, EmptyState, Input, PageLoading } from '@/components/ui';
import { PageHead } from '@/components/shell';

export default function AdminVendorsPage() {
  const [query, setQuery] = useState('');
  const vendors = useApi<PlatformVendorsResponse>(['platform.vendors', query], () => platformApi.vendors({ q: query.trim() || undefined }));

  const rows = vendors.data?.vendors ?? [];

  return (
    <div>
      <PageHead
        eyebrow="Platform"
        title="Salon owners"
        subtitle="Owner accounts across the platform, with the salon each one runs."
      />

      <div className="relative mb-5 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search owner, phone or salon"
          className="pl-9"
        />
      </div>

      {vendors.loading && !vendors.data ? (
        <PageLoading />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<UserRound className="h-5 w-5" />}
          title={query.trim() ? 'No owner matches that search' : 'No salon owners yet'}
          message={
            query.trim()
              ? 'Check the spelling or try the mobile number.'
              : 'Owners appear here when a salon is created from the admin console.'
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((vendor) => (
            <Card key={vendor.id} className="flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <Avatar name={vendor.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{vendor.name}</p>
                  <p className="text-xs text-muted-foreground">{vendor.phone}</p>
                </div>
                <Badge tone={vendor.userStatus === 'active' ? 'sage' : 'neutral'}>{statusLabel(vendor.userStatus)}</Badge>
              </div>

              <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5">
                {vendor.salonId && vendor.salonName ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-medium text-foreground">{vendor.salonName}</span>
                      {vendor.salonStatus ? (
                        <Badge tone={statusTone(vendor.salonStatus)}>{statusLabel(vendor.salonStatus)}</Badge>
                      ) : null}
                      {vendor.plan ? (
                        <Badge tone="outline" className="capitalize">
                          {vendor.plan}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5" /> {vendor.staffCount} staff
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <UserRound className="h-3.5 w-3.5" /> {vendor.customerCount} clients
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">No salon linked yet</p>
                )}
              </div>

              <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3">
                <span className="text-xs text-muted-foreground">Joined {niceDate(vendor.createdAt.slice(0, 10))}</span>
                {vendor.salonId ? (
                  <Link href={`/admin/salons?open=${vendor.salonId}`}>
                    <Button variant="outline" size="sm">
                      Open salon <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
