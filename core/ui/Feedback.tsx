import type { ReactNode } from 'react';
import { Check, Clock, Search, Sparkles, TriangleAlert, type LucideIcon } from './icons';
import { Chip, IconBadge } from './Badges';
import type { Tone } from './looks';

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="hh-center" role="status">
      <div className="hh-spinner" aria-hidden="true" />
      <span className="hh-visually-hidden">{label}</span>
    </div>
  );
}

/** Grey shapes in the place of a list while it loads. */
export function Skeleton({ rows = 4, label = 'Loading…' }: { rows?: number; label?: string }) {
  return (
    <div className="hh-list" role="status">
      <span className="hh-visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="hh-skeleton" aria-hidden="true" />
      ))}
    </div>
  );
}

const NOTICE_ICON = { info: Sparkles, error: TriangleAlert, success: Check } as const;

export function Notice({
  kind = 'info',
  children,
}: {
  kind?: 'info' | 'error' | 'success';
  children: ReactNode;
}) {
  const Icon = NOTICE_ICON[kind];
  const tone = { info: undefined, error: 'red', success: 'green' }[kind];
  return (
    <div className="hh-alert" data-tone={tone} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

/** Friendly placeholder when there is nothing to show. */
export function Empty({
  icon = Search,
  tone = 'stone',
  title,
  children,
}: {
  icon?: LucideIcon;
  tone?: Tone;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="hh-empty">
      <IconBadge icon={icon} tone={tone} size="lg" look="soft" />
      <strong>{title}</strong>
      {children}
    </div>
  );
}

/** Shown on any record with changes that wait for approval. */
export function PendingChip({ pending }: { pending: boolean | null | undefined }) {
  if (!pending) return null;
  return (
    <Chip icon={Clock} tone="amber" title="Waiting for an editor to approve it.">
      Pending
    </Chip>
  );
}
