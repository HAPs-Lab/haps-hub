import { useCallback } from 'react';
import { useAuth } from '../auth/context';
import { canReview } from '../data/access';
import { changedFieldNames, fetchPending } from '../data/history';
import { Button } from './Controls';
import { Notice } from './Feedback';
import { Check, Clock, X } from './icons';
import { useLoad } from './useLoad';
import { useReview } from './useReview';

/**
 * Top of a record's page while changes to it wait for approval: what they are, and
 * the buttons to approve or deny them for people who may.
 */
export function PendingBar({
  app,
  table,
  recordId,
  name,
  onDone,
}: {
  app: string;
  table: string;
  recordId: string;
  /** What to call the record when asking to confirm. */
  name: string;
  /** Called after approving or denying. `removed` when a new record was denied. */
  onDone: (removed: boolean) => void;
}) {
  const { access } = useAuth();
  const load = useCallback(() => fetchPending(table, recordId), [table, recordId]);
  const { data: entries, error } = useLoad(load);
  const review = useReview();

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!entries?.length) return null;
  const ids = entries.map((e) => e.id);
  const isNew = entries.some((e) => e.action === 'insert');
  const people = [...new Set(entries.map((e) => e.changed_by_person?.full_name ?? 'Someone'))].join(', ');

  return (
    <>
      <div className="hh-pending" data-tone="amber">
        <Clock aria-hidden="true" />
        <p>
          <strong>{people}</strong> {isNew ? 'added this' : `changed ${changedFieldNames(entries)}`}
          <span className="hh-muted"> · waiting for approval</span>
        </p>
        {canReview(access, app) && (
          <div className="hh-row">
            <Button
              small
              icon={X}
              tone="red"
              disabled={review.busy}
              onClick={() => void review.deny(ids, name).then((n) => n && onDone(isNew))}
            >
              Deny
            </Button>
            <Button
              small
              kind="primary"
              tone="green"
              icon={Check}
              disabled={review.busy}
              onClick={() => void review.approve(ids).then((n) => n !== null && onDone(false))}
            >
              Approve
            </Button>
          </div>
        )}
      </div>
      {review.error && <Notice kind="error">{review.error}</Notice>}
      {review.dialog}
    </>
  );
}
