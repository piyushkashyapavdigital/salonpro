'use client';

import React, { useMemo, useState } from 'react';
import { ExternalLink, MessageSquare, Star, TrendingUp } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { adminApi } from '@/lib/api';
import type { AdminReviewsResponse } from '@/lib/engine/types';
import { cn, niceDateTime } from '@/lib/utils';
import {
  Alert,
  Avatar,
  Badge,
  Card,
  EmptyState,
  PageLoading,
  SectionTitle,
  Segmented,
  StatCard,
} from '@/components/ui';
import { PageHead } from '@/components/shell';

type RatingFilter = 'all' | '5' | '4' | '3' | '2' | '1';

function ratingTone(rating: number): 'sage' | 'amber' | 'danger' {
  if (rating >= 4) return 'sage';
  if (rating === 3) return 'amber';
  return 'danger';
}

export default function SalonReviewsPage() {
  const reviews = useApi<AdminReviewsResponse>(['admin.reviews'], () => adminApi.reviews());
  const [filter, setFilter] = useState<RatingFilter>('all');

  const data = reviews.data;
  const stats = data?.stats;
  const total = stats?.total ?? 0;
  const average = stats?.average ?? 0;
  const positive = stats?.positive ?? 0;

  const distribution = useMemo(
    () => [
      { rating: 5, count: stats?.fiveStar ?? 0 },
      { rating: 4, count: stats?.fourStar ?? 0 },
      { rating: 3, count: stats?.threeStar ?? 0 },
      { rating: 2, count: stats?.twoStar ?? 0 },
      { rating: 1, count: stats?.oneStar ?? 0 },
    ],
    [stats],
  );

  const rows = useMemo(
    () =>
      (data?.reviews ?? []).filter(
        (review) => filter === 'all' || review.rating === Number(filter),
      ),
    [data, filter],
  );

  if (reviews.loading && !data) return <PageLoading />;

  return (
    <div>
      <PageHead
        eyebrow="Reviews"
        title="Client feedback"
        subtitle="Ratings and messages clients left after their visits. Positive reviews can open Google when a Place ID is connected."
      />

      {reviews.error ? (
        <div className="mb-4">
          <Alert tone="error">
            {reviews.error}{' '}
            <button type="button" className="font-semibold underline" onClick={() => void reviews.reload()}>
              Try again
            </button>
          </Alert>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Average rating"
          value={total > 0 ? `${average.toFixed(1)} / 5` : '—'}
          sub={`${total} review${total === 1 ? '' : 's'}`}
          icon={<Star className="h-4 w-4" />}
          tone="amber"
        />
        <StatCard
          label="Positive"
          value={String(positive)}
          sub={total > 0 ? `${Math.round((positive / total) * 100)}% rated 4–5★` : 'Rated 4–5★'}
          icon={<TrendingUp className="h-4 w-4" />}
          tone="sage"
        />
        <StatCard
          label="Private feedback"
          value={String(stats?.privateFeedback ?? 0)}
          sub="Kept inside the salon"
          icon={<MessageSquare className="h-4 w-4" />}
        />
        <StatCard
          label="Sent to Google"
          value={String(stats?.googleRedirected ?? 0)}
          sub="4–5★ reviews redirected"
          icon={<ExternalLink className="h-4 w-4" />}
          tone="brand"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
        <section>
          <SectionTitle eyebrow="Breakdown" title="Rating distribution" />
          <Card>
            {total === 0 ? (
              <p className="text-sm text-muted-foreground">No reviews yet. Ratings will appear once clients submit them.</p>
            ) : (
              <div className="space-y-3">
                {distribution.map((entry) => {
                  const pct = total > 0 ? Math.round((entry.count / total) * 100) : 0;
                  return (
                    <div key={entry.rating} className="flex items-center gap-3">
                      <span className="w-7 text-xs font-medium tabular-nums text-muted-foreground">
                        {entry.rating}★
                      </span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-muted">
                        <div className="h-full rounded-sm bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-6 text-right text-xs tabular-nums text-muted-foreground">
                        {entry.count}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="mt-4 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
              4–5★ reviews can open Google when a Place ID is set in Settings. 1–3★ feedback stays private.
            </p>
          </Card>
        </section>

        <section>
          <SectionTitle
            eyebrow="Feedback"
            title="Client reviews"
            action={
              <span className="text-xs text-muted-foreground">
                {rows.length} of {total}
              </span>
            }
          />

          <div className="mb-4 overflow-x-auto">
            <Segmented<RatingFilter>
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: '5', label: '5★' },
                { value: '4', label: '4★' },
                { value: '3', label: '3★' },
                { value: '2', label: '2★' },
                { value: '1', label: '1★' },
              ]}
            />
          </div>

          {rows.length === 0 ? (
            <EmptyState
              icon={<Star className="h-5 w-5" />}
              title={total === 0 ? 'No reviews yet' : 'No reviews with this rating'}
              message={
                total === 0
                  ? 'When a client completes a visit and opens the review link, their feedback lands here.'
                  : 'Choose another rating filter to see more feedback.'
              }
            />
          ) : (
            <Card padded={false} className="overflow-hidden">
              {rows.map((review, index) => (
                <article
                  key={review.id}
                  className={cn('px-4 py-4 sm:px-5', index > 0 && 'border-t border-border')}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar name={review.customerName ?? 'Client'} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {review.customerName ?? 'Anonymous client'}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {review.customerPhone ?? 'No number'} · {niceDateTime(review.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <Stars rating={review.rating} />
                      <Badge tone={ratingTone(review.rating)}>{review.rating}/5</Badge>
                    </div>
                  </div>

                  {review.message ? (
                    <p className="mt-3 text-sm leading-relaxed text-foreground/90">{review.message}</p>
                  ) : (
                    <p className="mt-3 text-sm text-muted-foreground">No written comment.</p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {review.googleRedirected ? (
                      <Badge tone="sage">
                        <ExternalLink className="h-3 w-3" /> Sent to Google
                      </Badge>
                    ) : (
                      <Badge tone="outline">Kept private</Badge>
                    )}
                    {review.appointmentId ? <Badge tone="outline">Linked to a visit</Badge> : null}
                    {review.source ? (
                      <span className="text-[11px] text-muted-foreground">via {review.source}</span>
                    ) : null}
                  </div>
                </article>
              ))}
            </Card>
          )}
        </section>
      </div>
    </div>
  );
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          className={cn(
            'h-3.5 w-3.5',
            value <= rating ? 'fill-amber text-amber' : 'text-muted-foreground/30',
          )}
        />
      ))}
    </span>
  );
}
