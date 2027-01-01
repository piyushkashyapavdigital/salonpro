'use client';

import React, { useState } from 'react';
import { BarChart3, CalendarDays, Clock, RotateCcw, Users, Wallet } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { adminApi } from '@/lib/api';
import type { RetentionReportResponse, RevenueReportResponse } from '@/lib/engine/types';
import { cn, inr, methodLabel, niceDate, plusDays, todayIso } from '@/lib/utils';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageLoading,
  SectionTitle,
  Segmented,
  StatCard,
} from '@/components/ui';
import { PageHead } from '@/components/shell';

type Range = '7' | '30' | '90';

const STAGE_LABELS: Record<string, string> = {
  day7: '7-day follow-up',
  day14: '14-day follow-up',
  day30: '30-day follow-up',
  appointment: 'Appointment reminder',
};

export default function SalonInsightsPage() {
  const [range, setRange] = useState<Range>('30');
  const [refreshing, setRefreshing] = useState(false);
  const to = todayIso();
  const from = plusDays(-(Number(range) - 1));

  const revenue = useApi<RevenueReportResponse>(['admin.revenueReport', from, to], () => adminApi.revenueReport({ from, to }));
  const retention = useApi<RetentionReportResponse>(['admin.retentionReport'], () => adminApi.retentionReport());

  const report = revenue.data?.report;
  const retentionReport = retention.data?.report;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([revenue.reload(), retention.reload()]);
    } finally {
      setRefreshing(false);
    }
  };

  if (
    (revenue.loading && !revenue.data) ||
    (retention.loading && !retention.data)
  ) {
    return <PageLoading />;
  }

  const series = report?.series ?? [];
  const maxSeries = Math.max(1, ...series.map((point) => point.net));
  const byMethod = report?.byMethod ?? [];
  const maxMethod = Math.max(1, ...byMethod.map((entry) => entry.amount));
  const topServices = [...(report?.byService ?? [])].sort((a, b) => b.revenue - a.revenue).slice(0, 8);
  const maxService = Math.max(1, ...topServices.map((entry) => entry.revenue));
  const popularServices = retentionReport?.popularServices ?? [];
  const maxPopular = Math.max(1, ...popularServices.map((entry) => entry.count));
  const conversions = retentionReport?.reminderConversions ?? [];
  const repeatPercent = retentionReport?.repeatCustomerPercent ?? 0;

  return (
    <div>
      <PageHead
        eyebrow="Reports"
        title="Revenue and retention"
        subtitle="Collections, payment mix and client retention from completed visits on this device."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<Range>
              value={range}
              onChange={setRange}
              options={[
                { value: '7', label: 'Last 7 days' },
                { value: '30', label: '30 days' },
                { value: '90', label: '90 days' },
              ]}
            />
            <Button variant="outline" size="sm" loading={refreshing} onClick={() => void refresh()}>
              {refreshing ? null : <RotateCcw className="h-3.5 w-3.5" />} Refresh
            </Button>
          </div>
        }
      />

      {revenue.error ? (
        <div className="mb-4">
          <Alert tone="error">
            Revenue report: {revenue.error}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void revenue.reload()}>
              Try again
            </button>
          </Alert>
        </div>
      ) : null}
      {retention.error ? (
        <div className="mb-4">
          <Alert tone="error">
            Retention report: {retention.error}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void retention.reload()}>
              Try again
            </button>
          </Alert>
        </div>
      ) : null}

      <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
        <CalendarDays className="h-3.5 w-3.5" />
        <span>
          {niceDate(from)} – {niceDate(to)}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Net collected"
          value={inr(report?.netCollected ?? 0)}
          sub={`${inr(report?.directCollected ?? 0)} direct · ${inr(report?.walletCashCollected ?? 0)} wallet`}
          icon={<Wallet className="h-4 w-4" />}
          tone="sage"
        />
        <StatCard
          label="Gross service sales"
          value={inr(report?.grossServiceSales ?? 0)}
          sub={
            (report?.discounts ?? 0) > 0
              ? `${inr(report?.discounts ?? 0)} discounts given`
              : 'No discounts given'
          }
          icon={<BarChart3 className="h-4 w-4" />}
        />
        <StatCard
          label="Outstanding"
          value={inr(report?.outstanding ?? 0)}
          sub={
            (report?.refunds ?? 0) > 0
              ? `${inr(report?.refunds ?? 0)} refunded to wallets`
              : 'No refunds in this range'
          }
          icon={<Clock className="h-4 w-4" />}
          tone="amber"
        />
        <StatCard
          label="Wallet liabilities"
          value={inr((report?.cashLiability ?? 0) + (report?.bonusLiability ?? 0))}
          sub={`${inr(report?.cashLiability ?? 0)} purchased · ${inr(report?.bonusLiability ?? 0)} bonus`}
          icon={<Users className="h-4 w-4" />}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        <section>
          <SectionTitle eyebrow="Daily" title="Net collected" />
          <Card>
            {series.length === 0 ? (
              <p className="text-sm text-muted-foreground">No days to show for this range.</p>
            ) : (
              <>
                <div className="flex h-36 items-end gap-[2px]">
                  {series.map((point) => (
                    <div
                      key={point.date}
                      title={`${niceDate(point.date)} · ${inr(point.net)}`}
                      className={cn(
                        'min-w-0 flex-1 rounded-sm transition-colors',
                        point.net > 0 ? 'bg-primary/80 hover:bg-primary' : 'bg-muted',
                      )}
                      style={{
                        height: `${Math.max(point.net > 0 ? 4 : 2, Math.round((point.net / maxSeries) * 100))}%`,
                      }}
                    />
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{niceDate(series[0]!.date)}</span>
                  <span>{niceDate(series[series.length - 1]!.date)}</span>
                </div>
              </>
            )}
          </Card>
        </section>

        <section>
          <SectionTitle eyebrow="Breakdown" title="Money movement" />
          <Card className="space-y-0">
            <DetailRow label="Gross service sales" value={inr(report?.grossServiceSales ?? 0)} />
            <DetailRow label="Discounts given" value={inr(report?.discounts ?? 0)} />
            <DetailRow label="Refunds to wallet" value={inr(report?.refunds ?? 0)} />
            <DetailRow label="Net collected" value={inr(report?.netCollected ?? 0)} strong />
            <DetailRow label="Outstanding bills" value={inr(report?.outstanding ?? 0)} />
            <DetailRow label="Wallet cash collected" value={inr(report?.walletCashCollected ?? 0)} />
            <DetailRow label="Wallet bonus granted" value={inr(report?.walletBonusGranted ?? 0)} />
            <DetailRow label="Direct collected" value={inr(report?.directCollected ?? 0)} />
            <DetailRow label="Referral reward expense" value={inr(report?.referralRewardExpense ?? 0)} />
            <DetailRow label="Cash liability" value={inr(report?.cashLiability ?? 0)} />
            <DetailRow label="Bonus liability" value={inr(report?.bonusLiability ?? 0)} last />
          </Card>
        </section>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section>
          <SectionTitle eyebrow="Payments" title="How clients paid" />
          <Card>
            {byMethod.length === 0 ? (
              <p className="text-sm text-muted-foreground">No completed visit payments in this range.</p>
            ) : (
              <div className="space-y-4">
                {byMethod.map((entry) => (
                  <div key={entry.method}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-foreground">{methodLabel(entry.method)}</span>
                      <span className="tabular-nums text-foreground">
                        {inr(entry.amount)}{' '}
                        <span className="text-xs text-muted-foreground">
                          · {entry.count} visit{entry.count === 1 ? '' : 's'}
                        </span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-sm bg-muted">
                      <div
                        className="h-full rounded-sm bg-primary"
                        style={{ width: `${Math.max(2, Math.round((entry.amount / maxMethod) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </section>

        <section>
          <SectionTitle eyebrow="Services" title="Top earning services" />
          <Card>
            {topServices.length === 0 ? (
              <p className="text-sm text-muted-foreground">No completed services in this range.</p>
            ) : (
              <div className="space-y-3.5">
                {topServices.map((entry, index) => (
                  <div key={entry.serviceId}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="w-4 shrink-0 text-xs tabular-nums text-muted-foreground">
                          {index + 1}
                        </span>
                        <span className="truncate font-medium text-foreground">{entry.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">× {entry.count}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-foreground">{inr(entry.revenue)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-sm bg-muted">
                      <div
                        className="h-full rounded-sm bg-primary"
                        style={{ width: `${Math.max(2, Math.round((entry.revenue / maxService) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </section>
      </div>

      <div className="mt-8">
        <SectionTitle eyebrow="Clients" title="Retention" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Repeat clients"
            value={`${repeatPercent.toFixed(0)}%`}
            sub="Visited two or more times"
            icon={<Users className="h-4 w-4" />}
            tone="sage"
          />
          <StatCard
            label="Average spend"
            value={inr(retentionReport?.averageSpend ?? 0)}
            sub="Per completed visit"
            icon={<Wallet className="h-4 w-4" />}
          />
          <StatCard
            label="Inactive 30+ days"
            value={String(retentionReport?.inactive30 ?? 0)}
            sub={`60 days: ${retentionReport?.inactive60 ?? 0} · 90 days: ${retentionReport?.inactive90 ?? 0}`}
            icon={<Clock className="h-4 w-4" />}
            tone="amber"
          />
          <StatCard
            label="Referral joins"
            value={String(retentionReport?.referralAcquisition ?? 0)}
            sub="Clients acquired through referrals"
            icon={<Users className="h-4 w-4" />}
            tone="brand"
          />
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section>
          <SectionTitle eyebrow="Popular" title="Most booked services" />
          <Card>
            {popularServices.length === 0 ? (
              <EmptyState
                icon={<BarChart3 className="h-5 w-5" />}
                title="No service history yet"
                message="Completed visits will rank the services clients choose most."
              />
            ) : (
              <div className="space-y-3.5">
                {popularServices.map((entry) => (
                  <div key={entry.name}>
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate text-foreground">{entry.name}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {entry.count} visit{entry.count === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-sm bg-muted">
                      <div
                        className="h-full rounded-sm bg-primary"
                        style={{ width: `${Math.max(3, Math.round((entry.count / maxPopular) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </section>

        <section>
          <SectionTitle eyebrow="Reminders" title="Follow-up conversions" />
          <Card>
            {conversions.length === 0 ? (
              <EmptyState
                icon={<Clock className="h-5 w-5" />}
                title="No conversion data yet"
                message="Once reminders are sent and clients rebook, each stage will show its booked rate here."
              />
            ) : (
              <div className="divide-y divide-border">
                {conversions.map((entry) => {
                  const pct = entry.conversion > 0 && entry.conversion <= 1 ? entry.conversion * 100 : entry.conversion;
                  return (
                    <div key={entry.stage} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <span className="text-muted-foreground">
                        {STAGE_LABELS[entry.stage] ?? entry.stage}
                      </span>
                      <span className="flex items-center gap-2 tabular-nums text-foreground">
                        <Badge tone="outline">
                          {entry.booked}/{entry.sent}
                        </Badge>
                        {pct.toFixed(0)}%
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </section>
      </div>

      <p className="mt-6 text-xs text-muted-foreground">
        Calculated from completed visits, wallet top-ups and refunds recorded on this device.
      </p>
    </div>
  );
}

function DetailRow({
  label,
  value,
  strong = false,
  last = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
  last?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 py-2.5 text-sm',
        !last && 'border-b border-border',
        strong && 'font-semibold',
      )}
    >
      <span className={strong ? 'text-foreground' : 'text-muted-foreground'}>{label}</span>
      <span className={cn('tabular-nums', strong ? 'text-foreground' : 'text-foreground/90')}>{value}</span>
    </div>
  );
}
