'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Clock, MessageSquare, Play, Save } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { adminApi } from '@/lib/api';
import { errorText } from '@/lib/session';
import type { AdminRemindersResponse } from '@/lib/engine/types';
import { cn, niceDateTime, statusLabel } from '@/lib/utils';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageLoading,
  SectionTitle,
  StatCard,
  Switch,
  Textarea,
} from '@/components/ui';
import { PageHead } from '@/components/shell';

const STAGE_META = [
  { key: 'day7', label: '7-day follow-up', hint: 'Invite clients back a week after a visit.' },
  { key: 'day14', label: '14-day follow-up', hint: 'Second nudge for colour and treatments.' },
  { key: 'day30', label: '30-day follow-up', hint: 'Win back clients after a month.' },
  { key: 'appointment', label: 'Appointment reminder', hint: 'Remind clients before a booked visit.' },
];

const STAGE_LABELS: Record<string, string> = Object.fromEntries(
  STAGE_META.map((stage) => [stage.key, stage.label]),
);

const CHANNEL_META = [
  { key: 'whatsapp', label: 'WhatsApp', hint: 'Needs a connected WhatsApp provider.' },
  { key: 'push', label: 'Push notification', hint: 'Needs a connected push provider.' },
  { key: 'sms', label: 'SMS', hint: 'Needs a connected SMS provider.' },
  { key: 'email', label: 'Email', hint: 'Needs a connected email provider.' },
];

const TEMPLATE_ORDER = [
  'day7',
  'day14',
  'day30',
  'appointment_confirmation',
  'referral_reward',
  'wallet_credit',
];

const TEMPLATE_META: Record<string, { label: string; hint: string }> = {
  day7: { label: '7-day follow-up', hint: 'Sent a week after a completed visit.' },
  day14: { label: '14-day follow-up', hint: 'Second follow-up after two weeks.' },
  day30: { label: '30-day follow-up', hint: 'Sent after a month of no visit.' },
  appointment_confirmation: { label: 'Appointment reminder', hint: 'Sent for an upcoming booking.' },
  referral_reward: { label: 'Referral reward', hint: 'Sent when a referral reward is credited.' },
  wallet_credit: { label: 'Wallet top-up', hint: 'Sent when wallet balance is credited.' },
};

function notificationTone(status: string): 'sage' | 'amber' | 'danger' | 'sky' | 'neutral' {
  if (status === 'sent' || status === 'delivered') return 'sage';
  if (status === 'failed') return 'danger';
  if (status === 'cancelled') return 'neutral';
  return 'amber';
}

export default function SalonRemindersPage() {
  const reminders = useApi<AdminRemindersResponse>(['admin.reminders'], () => adminApi.reminders());
  const data = reminders.data;

  const [enabled, setEnabled] = useState(true);
  const [stages, setStages] = useState<string[]>([]);
  const [channels, setChannels] = useState<string[]>([]);
  const [intervals, setIntervals] = useState<Record<string, number>>({});
  const [templates, setTemplates] = useState<Record<string, string>>({});
  const [dirtySettings, setDirtySettings] = useState(false);
  const [dirtyTemplates, setDirtyTemplates] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);

  useEffect(() => {
    if (!data) return;
    setEnabled(data.settings.enabled);
    setStages(data.settings.stages ?? []);
    setChannels(data.settings.channels ?? []);
    setIntervals(data.settings.intervals ?? {});
    setTemplates(data.templates ?? {});
    setDirtySettings(false);
    setDirtyTemplates(false);
  }, [data]);

  const templateKeys = useMemo(() => {
    const preferred = TEMPLATE_ORDER.filter((key) => key in templates);
    const extra = Object.keys(templates).filter((key) => !preferred.includes(key));
    return [...preferred, ...extra];
  }, [templates]);

  const notifications = data?.notifications ?? [];
  const stats = data?.stats;
  const statusCount = (name: string) =>
    stats?.byStatus.find((entry) => entry.status === name)?.count ?? 0;
  const sentCount = statusCount('sent') + statusCount('delivered');
  const scheduledCount = statusCount('scheduled') + statusCount('pending') + statusCount('queued');
  const failedCount = statusCount('failed');

  const toggleIn = (list: string[], value: string) =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  const toggleEnabled = async (next: boolean) => {
    setEnabled(next);
    setBusy('enabled');
    setMessage(null);
    try {
      await adminApi.updateReminderSettings({ enabled: next });
      setMessage({ tone: 'success', text: next ? 'Reminders are on.' : 'Reminders are paused.' });
      await reminders.reload();
    } catch (err) {
      setEnabled(!next);
      setMessage({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  const saveSettings = async () => {
    setBusy('settings');
    setMessage(null);
    try {
      await adminApi.updateReminderSettings({ enabled, stages, channels, intervals });
      setMessage({ tone: 'success', text: 'Reminder settings saved.' });
      await reminders.reload();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  const saveTemplates = async () => {
    setBusy('templates');
    setMessage(null);
    try {
      await adminApi.updateReminderTemplates(templates);
      setMessage({ tone: 'success', text: 'Message templates saved.' });
      await reminders.reload();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  const runNow = async () => {
    setBusy('run');
    setMessage(null);
    try {
      const res = await adminApi.runReminders();
      const result = res.result as { note?: string; queued?: number; delivered?: number } | null;
      setMessage({
        tone: 'info',
        text:
          result?.note ??
          `Reminder run finished — ${result?.queued ?? 0} queued, ${result?.delivered ?? 0} delivered.`,
      });
      await reminders.reload();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(err) });
    } finally {
      setBusy(null);
    }
  };

  if (reminders.loading && !data) return <PageLoading />;

  const connected = data?.integrations
    ? [
        data.integrations.whatsapp ? 'WhatsApp' : null,
        data.integrations.push ? 'Push' : null,
      ].filter(Boolean)
    : [];
  const conversions = stats?.conversions ?? [];

  return (
    <div>
      <PageHead
        eyebrow="Reminders"
        title="Keep clients coming back"
        subtitle="Choose when follow-ups go out, which channels they use and what the messages say."
        actions={
          <Button variant="outline" loading={busy === 'run'} onClick={() => void runNow()}>
            <Play className="h-4 w-4" /> Run reminders now
          </Button>
        }
      />

      {message ? (
        <div className="mb-4">
          <Alert tone={message.tone === 'info' ? 'info' : message.tone}>{message.text}</Alert>
        </div>
      ) : null}
      {reminders.error ? (
        <div className="mb-4">
          <Alert tone="error">
            {reminders.error}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void reminders.reload()}>
              Try again
            </button>
          </Alert>
        </div>
      ) : null}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Sent" value={String(sentCount)} sub="Delivered to clients" icon={<Bell className="h-4 w-4" />} tone="sage" />
        <StatCard label="Scheduled" value={String(scheduledCount)} sub="Waiting to go out" icon={<Clock className="h-4 w-4" />} tone="amber" />
        <StatCard label="Failed" value={String(failedCount)} sub="Needs attention" icon={<MessageSquare className="h-4 w-4" />} />
        <StatCard
          label="Active channels"
          value={String(channels.length)}
          sub={connected.length > 0 ? `Connected: ${connected.join(', ')}` : 'No provider connected'}
          icon={<MessageSquare className="h-4 w-4" />}
          tone="brand"
        />
      </div>

      <div className="mb-5">
        <Alert tone="info">
          {connected.length > 0
            ? `Connected on this device: ${connected.join(', ')}. Local mode records every reminder in the log below.`
            : 'No messaging provider is connected on this device. Reminders are tracked in the log below, but nothing is sent to clients.'}
        </Alert>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-6">
          <section>
            <SectionTitle eyebrow="Delivery" title="Stages, channels and timing" />
            <Card className="space-y-5">
              <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-foreground">Automatic reminders</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Pause to stop every follow-up without changing the templates.
                  </p>
                </div>
                <Switch
                  checked={enabled}
                  onChange={(next) => void toggleEnabled(next)}
                  label="Automatic reminders"
                  disabled={busy !== null}
                />
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Stages</p>
                <div className="divide-y divide-border rounded-md border border-border">
                  {STAGE_META.map((stage) => (
                    <div key={stage.key} className="flex items-center justify-between gap-3 px-3.5 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">{stage.label}</p>
                        <p className="text-xs text-muted-foreground">{stage.hint}</p>
                      </div>
                      <Switch
                        checked={stages.includes(stage.key)}
                        onChange={() => {
                          setStages((current) => toggleIn(current, stage.key));
                          setDirtySettings(true);
                        }}
                        label={stage.label}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Channels</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {CHANNEL_META.map((channel) => (
                    <div
                      key={channel.key}
                      className="flex items-center justify-between gap-3 rounded-md border border-border px-3.5 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">{channel.label}</p>
                        <p className="text-xs text-muted-foreground">{channel.hint}</p>
                      </div>
                      <Switch
                        checked={channels.includes(channel.key)}
                        onChange={() => {
                          setChannels((current) => toggleIn(current, channel.key));
                          setDirtySettings(true);
                        }}
                        label={channel.label}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-muted-foreground">Follow-up timing</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  {['day7', 'day14', 'day30'].map((stage) => (
                    <Field key={stage} label={`${STAGE_LABELS[stage]} · days`}>
                      <Input
                        type="number"
                        min={1}
                        max={365}
                        value={String(intervals[stage] ?? '')}
                        onChange={(e) => {
                          setIntervals((current) => ({
                            ...current,
                            [stage]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                          }));
                          setDirtySettings(true);
                        }}
                      />
                    </Field>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                <span className="text-xs text-muted-foreground">
                  {dirtySettings ? 'Unsaved changes to delivery settings.' : 'Delivery settings are up to date.'}
                </span>
                <Button loading={busy === 'settings'} disabled={busy !== null} onClick={() => void saveSettings()}>
                  <Save className="h-4 w-4" /> Save settings
                </Button>
              </div>
            </Card>
          </section>

          <section>
            <SectionTitle eyebrow="Messages" title="Templates" />
            <Card className="space-y-4">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Placeholders such as {'{{customer_name}}'}, {'{{salon_name}}'}, {'{{booking_link}}'},{' '}
                {'{{appointment_date}}'}, {'{{appointment_time}}'}, {'{{amount}}'} and {'{{balance}}'} are filled in
                when a message is prepared.
              </p>
              {templateKeys.length === 0 ? (
                <p className="text-sm text-muted-foreground">No templates available.</p>
              ) : (
                templateKeys.map((key) => (
                  <Field
                    key={key}
                    label={TEMPLATE_META[key]?.label ?? key.replace(/_/g, ' ')}
                    hint={TEMPLATE_META[key]?.hint}
                  >
                    <Textarea
                      value={templates[key] ?? ''}
                      onChange={(e) => {
                        setTemplates((current) => ({ ...current, [key]: e.target.value }));
                        setDirtyTemplates(true);
                      }}
                      rows={3}
                    />
                  </Field>
                ))
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                <span className="text-xs text-muted-foreground">
                  {dirtyTemplates ? 'Unsaved template changes.' : 'Templates are up to date.'}
                </span>
                <Button
                  loading={busy === 'templates'}
                  disabled={busy !== null || templateKeys.length === 0}
                  onClick={() => void saveTemplates()}
                >
                  <Save className="h-4 w-4" /> Save templates
                </Button>
              </div>
            </Card>
          </section>
        </div>

        <div className="space-y-6">
          {conversions.length > 0 ? (
            <section>
              <SectionTitle eyebrow="Performance" title="Reminder conversions" />
              <Card padded={false} className="overflow-hidden">
                {conversions.map((entry, index) => (
                  <div
                    key={entry.stage}
                    className={cn(
                      'flex items-center justify-between gap-3 px-4 py-3 text-sm',
                      index > 0 && 'border-t border-border',
                    )}
                  >
                    <span className="text-muted-foreground">{STAGE_LABELS[entry.stage] ?? entry.stage}</span>
                    <span className="tabular-nums text-foreground">
                      {entry.booked} booked / {entry.sent} sent
                    </span>
                  </div>
                ))}
              </Card>
            </section>
          ) : null}

          <section>
            <SectionTitle
              eyebrow="Log"
              title="Reminder history"
              action={<span className="text-xs text-muted-foreground">{notifications.length} total</span>}
            />
            {notifications.length === 0 ? (
              <EmptyState
                icon={<Bell className="h-5 w-5" />}
                title="No reminders yet"
                message="Scheduled and sent reminders will be listed here with the client, channel and message."
              />
            ) : (
              <Card padded={false} className="overflow-hidden">
                {notifications.slice(0, 30).map((notification, index) => (
                  <div
                    key={notification.id}
                    className={cn('px-4 py-3.5 sm:px-5', index > 0 && 'border-t border-border')}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-foreground">
                        {notification.customerName ?? 'Client'}
                      </p>
                      <Badge tone={notificationTone(notification.status)}>
                        {statusLabel(notification.status)}
                      </Badge>
                      <Badge tone="outline">
                        {TEMPLATE_META[notification.template]?.label ??
                          notification.template.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {notification.channel} · scheduled {niceDateTime(notification.scheduledAt)}
                      {notification.sentAt ? ` · sent ${niceDateTime(notification.sentAt)}` : ''}
                    </p>
                    {notification.body ? (
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        {notification.body}
                      </p>
                    ) : null}
                  </div>
                ))}
              </Card>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
