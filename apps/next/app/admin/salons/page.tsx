'use client';

import React, { useEffect, useState } from 'react';
import {
  Building2,
  ChevronRight,
  MapPin,
  Phone,
  Plus,
  Search,
  Store,
  UserRound,
  Users,
} from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { errorText } from '@/lib/session';
import { platformApi } from '@/lib/api';
import type {
  PlatformSalonDetailResponse,
  PlatformSalonsResponse,
} from '@/lib/engine/types';
import { inr, niceDate, statusLabel, statusTone } from '@/lib/utils';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Loading,
  PageLoading,
  Segmented,
  Sheet,
  StatCard,
} from '@/components/ui';
import { PageHead } from '@/components/shell';

type StatusFilter = 'all' | 'active' | 'suspended';
type Plan = 'trial' | 'growth' | 'pro';

export default function AdminSalonsPage() {
  const [status, setStatus] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const salons = useApi<PlatformSalonsResponse>(['platform.salons', status, query], () =>
      platformApi.salons({
        status: status === 'all' ? undefined : status,
        q: query.trim() || undefined,
      }));

  const detail = useApi<PlatformSalonDetailResponse | null>(['platform.salon', openId], async () => (openId ? platformApi.salon(openId) : null));

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('new') === '1') setCreateOpen(true);
    const open = params.get('open');
    if (open) setOpenId(open);
  }, []);

  const rows = salons.data?.salons ?? [];
  const activeCount = rows.filter((s) => s.status === 'active').length;
  const suspendedCount = rows.filter((s) => s.status === 'suspended').length;

  const refresh = async () => {
    await Promise.all([salons.reload(), detail.reload()]);
  };

  const updateSalon = async (patch: { status?: 'active' | 'suspended'; plan?: Plan }, text: string) => {
    if (!openId) return;
    setMessage(null);
    try {
      await platformApi.updateSalon(openId, patch);
      setMessage({ tone: 'success', text });
      await refresh();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(err) });
    }
  };

  return (
    <div>
      <PageHead
        eyebrow="Platform"
        title="Salons"
        subtitle="Search every salon, open one to review its branches, suspend access or change the plan."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New salon
          </Button>
        }
      />

      {message ? (
        <div className="mb-4">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      ) : null}

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <StatCard label="Listed salons" value={String(rows.length)} sub={`${activeCount} active`} icon={<Store className="h-4 w-4" />} />
        <StatCard
          label="Suspended"
          value={String(suspendedCount)}
          sub="Access blocked for owners and clients"
          icon={<Building2 className="h-4 w-4" />}
        />
        <StatCard
          label="Completed value"
          value={inr(rows.reduce((sum, s) => sum + s.completedValue, 0))}
          sub="Across listed salons"
          icon={<Users className="h-4 w-4" />}
          tone="sage"
        />
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented<StatusFilter>
          value={status}
          onChange={setStatus}
          options={[
            { value: 'all', label: 'All' },
            { value: 'active', label: 'Active' },
            { value: 'suspended', label: 'Suspended' },
          ]}
        />
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search salon, owner or phone"
            className="pl-9"
          />
        </div>
      </div>

      {salons.error ? (
        <div className="mb-4">
          <Alert tone="error">
            {salons.error}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void salons.reload()}>
              Try again
            </button>
          </Alert>
        </div>
      ) : null}

      {salons.loading && !salons.data ? (
        <PageLoading />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Store className="h-5 w-5" />}
          title={query.trim() || status !== 'all' ? 'No salons match' : 'No salons yet'}
          message={
            query.trim() || status !== 'all'
              ? 'Try a different search or filter.'
              : 'Create the first salon and its owner login to get started.'
          }
          action={
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> New salon
            </Button>
          }
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          {rows.map((salon, index) => (
            <button
              key={salon.id}
              type="button"
              onClick={() => {
                setMessage(null);
                setOpenId(salon.id);
              }}
              className={`flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-muted/60 sm:px-5 ${index > 0 ? 'border-t border-border' : ''}`}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <Store className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-medium text-foreground">{salon.name}</span>
                  <Badge tone={statusTone(salon.status)}>{statusLabel(salon.status)}</Badge>
                  <Badge tone="outline" className="capitalize">
                    {salon.plan}
                  </Badge>
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                  {salon.owner ? `${salon.owner.name} · ${salon.owner.phone}` : 'No owner'}
                  {salon.address ? ` · ${salon.address}` : ''}
                </span>
              </span>
              <span className="hidden text-right md:block">
                <span className="block text-sm font-medium tabular-nums text-foreground">{inr(salon.completedValue)}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {salon.branchCount} branches · {salon.staffCount} staff · {salon.customerCount} clients
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
            </button>
          ))}
        </Card>
      )}

      <Sheet
        open={openId !== null}
        onClose={() => setOpenId(null)}
        title={detail.data?.salon.name ?? 'Salon details'}
        description={detail.data?.salon.address}
        size="lg"
        footer={
          detail.data ? (
            <>
              <Button variant="outline" onClick={() => setOpenId(null)}>
                Close
              </Button>
              {detail.data.salon.status === 'active' ? (
                <Button
                  variant="danger"
                  onClick={() =>
                    void updateSalon({ status: 'suspended' }, `${detail.data!.salon.name} is suspended.`)
                  }
                >
                  Suspend salon
                </Button>
              ) : (
                <Button
                  variant="sage"
                  onClick={() =>
                    void updateSalon({ status: 'active' }, `${detail.data!.salon.name} is active again.`)
                  }
                >
                  Reactivate salon
                </Button>
              )}
            </>
          ) : null
        }
      >
        {detail.loading && !detail.data ? (
          <Loading label="Loading salon…" />
        ) : detail.error ? (
          <Alert tone="error">
            {detail.error}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void detail.reload()}>
              Try again
            </button>
          </Alert>
        ) : detail.data ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={statusTone(detail.data.salon.status)}>{statusLabel(detail.data.salon.status)}</Badge>
              <Badge tone="outline" className="capitalize">
                {detail.data.salon.plan} plan
              </Badge>
              <span className="text-xs text-muted-foreground">Added {niceDate(detail.data.salon.createdAt.slice(0, 10))}</span>
            </div>

            <div className="grid gap-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
              <div className="flex items-center gap-2 text-muted-foreground">
                <MapPin className="h-4 w-4 shrink-0" />
                <span className="text-foreground">{detail.data.salon.address}</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Phone className="h-4 w-4 shrink-0" />
                <span>{detail.data.salon.contact ?? 'No contact number'}</span>
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <UserRound className="h-4 w-4 shrink-0" />
                <span>
                  {detail.data.salon.owner
                    ? `${detail.data.salon.owner.name} · ${detail.data.salon.owner.phone}`
                    : 'Owner not set'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: 'Branches', value: detail.data.salon.branchCount },
                { label: 'Staff', value: detail.data.salon.staffCount },
                { label: 'Clients', value: detail.data.salon.customerCount },
                { label: 'Completed', value: inr(detail.data.salon.completedValue) },
              ].map((item) => (
                <div key={item.label} className="rounded-lg border border-border px-3 py-2.5">
                  <p className="text-[11px] text-muted-foreground">{item.label}</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">{item.value}</p>
                </div>
              ))}
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Plan</p>
              <Segmented<Plan>
                value={(detail.data.salon.plan as Plan) ?? 'trial'}
                onChange={(plan) => void updateSalon({ plan }, `Plan changed to ${plan}.`)}
                options={[
                  { value: 'trial', label: 'Trial' },
                  { value: 'growth', label: 'Growth' },
                  { value: 'pro', label: 'Pro' },
                ]}
              />
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Branches</p>
              {detail.data.branches.length === 0 ? (
                <p className="text-sm text-muted-foreground">No branches recorded.</p>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border">
                  {detail.data.branches.map((branch) => (
                    <div key={branch.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">{branch.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{branch.address}</p>
                      </div>
                      <Badge tone={statusTone(branch.status)}>{statusLabel(branch.status)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {detail.data.recentAudit.length > 0 ? (
              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Recent activity</p>
                <div className="space-y-2">
                  {detail.data.recentAudit.slice(0, 5).map((entry) => (
                    <p key={entry.id} className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{entry.action}</span> · {entry.actorName ?? 'System'}
                    </p>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Sheet>

      <CreateSalonSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={async (id, name) => {
          setCreateOpen(false);
          setMessage({ tone: 'success', text: `${name} was created.` });
          await salons.reload();
          setOpenId(id);
        }}
      />
    </div>
  );
}

function CreateSalonSheet({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string, name: string) => Promise<void> | void;
}) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [contact, setContact] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [branchName, setBranchName] = useState('');
  const [plan, setPlan] = useState<Plan>('trial');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setAddress('');
    setContact('');
    setOwnerName('');
    setOwnerPhone('');
    setBranchName('');
    setPlan('trial');
    setBusy(false);
    setError(null);
  }, [open]);

  const submit = async () => {
    if (name.trim().length < 2) return setError('Enter the salon name.');
    if (address.trim().length < 4) return setError('Enter the salon address.');
    if (ownerName.trim().length < 2) return setError('Enter the owner’s name.');
    const phone = ownerPhone.replace(/\D/g, '').slice(-10);
    if (phone.length !== 10) return setError('Enter the owner’s 10 digit mobile number.');
    setBusy(true);
    setError(null);
    try {
      const res = await platformApi.createSalon({
        name: name.trim(),
        address: address.trim(),
        contact: contact.trim() || null,
        ownerName: ownerName.trim(),
        ownerPhone: phone,
        branchName: branchName.trim() || undefined,
        plan,
      });
      await onCreated(res.salon.id, res.salon.name);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New salon"
      description="Creates the salon, its first branch and the owner’s login. The owner signs in with this mobile number."
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            <Plus className="h-4 w-4" /> Create salon
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <Field label="Salon name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cedar & Co." />
        </Field>
        <Field label="Address">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, area, city" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Contact number (optional)">
            <Input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="080 4123 4567" />
          </Field>
          <Field label="First branch name (optional)">
            <Input value={branchName} onChange={(e) => setBranchName(e.target.value)} placeholder="Main branch" />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Owner name">
            <Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Nisha Rao" />
          </Field>
          <Field label="Owner mobile">
            <Input
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              inputMode="numeric"
              placeholder="10 digit number"
            />
          </Field>
        </div>
        <div>
          <p className="mb-1.5 text-xs font-medium text-foreground/80">Plan</p>
          <Segmented<Plan>
            value={plan}
            onChange={setPlan}
            options={[
              { value: 'trial', label: 'Trial' },
              { value: 'growth', label: 'Growth' },
              { value: 'pro', label: 'Pro' },
            ]}
          />
        </div>
      </div>
    </Sheet>
  );
}
