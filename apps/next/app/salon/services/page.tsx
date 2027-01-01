'use client';

import React, { useMemo, useState } from 'react';
import { Clock, Edit3, Plus, Scissors, Search } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { adminApi } from '@/lib/api';
import { errorText } from '@/lib/session';
import type { AdminServicesResponse } from '@/lib/engine/types';
import type { Service } from '@salonpro/shared';
import { cn, inr } from '@/lib/utils';
import { Alert, Badge, Button, Card, EmptyState, Field, Input, PageLoading, Sheet, Switch, Textarea } from '@/components/ui';
import { PageHead } from '@/components/shell';

type AdminService = Service & { completions?: number; revenue?: number };

export default function SalonServicesPage() {
  const services = useApi<AdminServicesResponse>(['admin.services'], () => adminApi.services());
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<AdminService | null>(null);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const list = services.data?.services ?? [];
  const categories = useMemo(() => ['All', ...Array.from(new Set(list.map((s) => s.category).filter(Boolean)))], [list]);
  const rows = list.filter((s) => {
    if (category !== 'All' && s.category !== category) return false;
    if (query.trim() && !s.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
    return true;
  });

  const toggleActive = async (service: AdminService) => {
    setBusyId(service.id);
    setMessage(null);
    try {
      await adminApi.updateService(service.id, { active: service.active === false });
      setMessage({ tone: 'success', text: `${service.name} is now ${service.active === false ? 'on the menu' : 'hidden'}.` });
      await services.reload();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(err) });
    } finally {
      setBusyId(null);
    }
  };

  if (services.loading && !services.data) return <PageLoading />;

  return (
    <div>
      <PageHead
        eyebrow="Services"
        title="The menu your clients see."
        subtitle="Set the name, price and time for every treatment. Hide a service to take it off the booking screen without deleting it."
        actions={
          <Button variant="brand" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> Add service
          </Button>
        }
      />

      {message ? (
        <div className="mb-4">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      ) : null}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {categories.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setCategory(item)}
              className={cn(
                'shrink-0 rounded-full border px-4 py-2 text-[13px] font-semibold transition-all',
                category === item ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-soft hover:border-brand/30 hover:text-ink',
              )}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search services" className="h-11 pl-10" />
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Scissors className="h-5 w-5" />}
          title={list.length === 0 ? 'No services yet' : 'No services match'}
          message={
            list.length === 0
              ? 'Add your first treatment — name, category, price and how long it takes. It shows on the client app right away.'
              : 'Try another category or clear the search.'
          }
          action={
            list.length === 0 ? (
              <Button variant="brand" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> Add first service
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((service) => {
            const on = service.active !== false;
            return (
              <Card key={service.id} className={cn('flex flex-col gap-4', !on && 'opacity-70')}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-brand">{service.category}</p>
                    <h3 className="mt-1 text-[17px] font-bold leading-snug tracking-[-0.02em] text-ink">{service.name}</h3>
                  </div>
                  {on ? <Badge tone="sage">On menu</Badge> : <Badge tone="neutral">Hidden</Badge>}
                </div>
                {service.description ? (
                  <p className="line-clamp-2 text-[13px] leading-relaxed text-ink-soft">{service.description}</p>
                ) : null}
                <div className="flex items-center gap-4 text-sm">
                  <span className="text-[18px] font-bold tabular-nums text-ink">{inr(service.price)}</span>
                  <span className="inline-flex items-center gap-1.5 text-xs text-ink-soft">
                    <Clock className="h-3.5 w-3.5" /> {service.durationMinutes} min
                  </span>
                </div>
                {service.completions ? (
                  <p className="text-xs text-ink-faint">
                    {service.completions} completed · {inr(service.revenue ?? 0)} billed
                  </p>
                ) : null}
                <div className="mt-auto flex items-center justify-between gap-3 border-t border-line-soft pt-4">
                  <div className="flex items-center gap-2.5">
                    <Switch checked={on} onChange={() => void toggleActive(service)} label={`Show ${service.name} on menu`} disabled={busyId === service.id} />
                    <span className="text-xs font-semibold text-ink-soft">{on ? 'Visible to clients' : 'Hidden from clients'}</span>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setEditing(service)}>
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ServiceSheet
        open={creating || editing !== null}
        service={editing}
        existingCategories={categories.filter((c) => c !== 'All')}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSaved={async (text) => {
          setCreating(false);
          setEditing(null);
          setMessage({ tone: 'success', text });
          await services.reload();
        }}
      />
    </div>
  );
}

function ServiceSheet({
  open,
  service,
  existingCategories,
  onClose,
  onSaved,
}: {
  open: boolean;
  service: AdminService | null;
  existingCategories: string[];
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [duration, setDuration] = useState('');
  const [description, setDescription] = useState('');
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setBusy(false);
    if (service) {
      setName(service.name);
      setCategory(service.category);
      setPrice(String(Math.round(service.price / 100)));
      setDuration(String(service.durationMinutes));
      setDescription(service.description ?? '');
      setActive(service.active !== false);
    } else {
      setName('');
      setCategory('');
      setPrice('');
      setDuration('45');
      setDescription('');
      setActive(true);
    }
  }, [open, service]);

  const save = async () => {
    const rupees = Number(price);
    const minutes = Number(duration);
    if (name.trim().length < 2) return setError('Give the service a name.');
    if (category.trim().length < 2) return setError('Give it a category, e.g. Hair or Skin.');
    if (!Number.isFinite(rupees) || rupees <= 0) return setError('Enter a price in rupees.');
    if (!Number.isFinite(minutes) || minutes < 5) return setError('Duration must be at least 5 minutes.');
    setBusy(true);
    setError(null);
    try {
      const body = {
        name: name.trim(),
        category: category.trim(),
        price: Math.round(rupees * 100),
        durationMinutes: Math.round(minutes),
        description: description.trim(),
        active,
      };
      if (service) {
        await adminApi.updateService(service.id, body);
        await onSaved(`${body.name} is updated.`);
      } else {
        await adminApi.createService(body);
        await onSaved(`${body.name} is on the menu now.`);
      }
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
      title={service ? 'Edit service' : 'Add a service'}
      description={service ? 'Changes show on the client app right away.' : 'A clear name and honest timing help clients pick with confidence.'}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="brand" loading={busy} onClick={() => void save()}>
            {service ? 'Save changes' : 'Add to menu'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <Field label="Service name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Keratin Smoothening" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category" hint="Pick an existing one or type a new one.">
            <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Hair, Skin, Makeup…" list="service-categories" />
            <datalist id="service-categories">
              {existingCategories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Price (₹)">
              <Input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, '').slice(0, 7))} inputMode="numeric" placeholder="1200" />
            </Field>
            <Field label="Time (min)">
              <Input value={duration} onChange={(e) => setDuration(e.target.value.replace(/[^\d]/g, '').slice(0, 4))} inputMode="numeric" placeholder="45" />
            </Field>
          </div>
        </div>
        <Field label="Description (optional)">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="What is included, how long it lasts, after-care…" />
        </Field>
        <div className="flex items-center justify-between rounded-2xl bg-canvas px-4 py-3">
          <div>
            <p className="text-sm font-bold text-ink">Show on the client menu</p>
            <p className="text-xs text-ink-soft">Turn off to hide it from new bookings.</p>
          </div>
          <Switch checked={active} onChange={setActive} label="Service active" />
        </div>
      </div>
    </Sheet>
  );
}
