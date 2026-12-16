import type { ReactNode } from 'react';

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="hh-center" role="status">
      <div className="hh-row">
        <div className="hh-spinner" aria-hidden="true" />
        <span className="hh-muted">{label}</span>
      </div>
    </div>
  );
}

export function Notice({
  kind = 'info',
  children,
}: {
  kind?: 'info' | 'error' | 'success';
  children: ReactNode;
}) {
  const cls = kind === 'info' ? 'hh-alert' : `hh-alert hh-alert--${kind}`;
  return (
    <div className={cls} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

/** The "Needs review" marker shown on any record an editor changed after it was locked. */
export function ReviewBadge({ needsReview }: { needsReview: boolean | null | undefined }) {
  if (!needsReview) return null;
  return (
    <span className="hh-chip hh-chip--review" title="Changed after it was locked; waiting for the admin.">
      Needs review
    </span>
  );
}

export function LockedBadge({ locked }: { locked: boolean | null | undefined }) {
  if (!locked) return null;
  return (
    <span className="hh-chip" title="Edits to this record are reviewed by the admin.">
      Locked
    </span>
  );
}
