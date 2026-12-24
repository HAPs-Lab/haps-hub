import { useCallback, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/context';
import { changedFieldNames, diffValues, fetchHistory, fieldLabel, formatValue, rollbackRecord } from '../data/history';
import { friendlyError } from '../data/errors';
import { canReview } from '../data/access';
import { fetchLinkedNames, type LinkedNames } from '../data/linked';
import type { AuditEntry } from '../data/models';
import { Chip } from './Badges';
import { Button } from './Controls';
import { Notice, PendingChip, Skeleton } from './Feedback';
import { Check, ChevronDown, Pencil, Plus, RotateCcw, Trash2, X, type LucideIcon } from './icons';
import type { Tone } from './looks';
import { useConfirm } from './useConfirm';
import { useLoad } from './useLoad';
import { When } from './When';

const ACTION: Record<AuditEntry['action'], { icon: LucideIcon; tone: Tone; verb: string }> = {
  insert: { icon: Plus, tone: 'green', verb: 'added this' },
  update: { icon: Pencil, tone: 'blue', verb: 'changed' },
  delete: { icon: Trash2, tone: 'red', verb: 'deleted this' },
};

const FIRST_SHOWN = 5;

/** List of dated events, newest first: a dot, one line, and details on demand. */
export function Log({ children }: { children: ReactNode }) {
  return <ol className="hh-log">{children}</ol>;
}

export function LogItem({
  icon: Icon,
  tone,
  date,
  chips,
  details,
  open,
  children,
}: {
  icon: LucideIcon;
  tone: Tone;
  date: string;
  chips?: ReactNode;
  /** Shown when the entry is opened. */
  details?: ReactNode;
  /** Start with the details showing. */
  open?: boolean;
  children: ReactNode;
}) {
  const line = (
    <>
      <span className="hh-log__text">{children}</span>
      {chips}
      <span className="hh-log__when">
        <When date={date} />
      </span>
    </>
  );
  return (
    <li className="hh-log__item" data-tone={tone}>
      <span className="hh-log__dot" aria-hidden="true">
        <Icon />
      </span>
      {details ? (
        <details open={open}>
          <summary>
            {line}
            <ChevronDown className="hh-mark-open" aria-hidden="true" />
          </summary>
          <div className="hh-log__details">{details}</div>
        </details>
      ) : (
        <div className="hh-log__line">{line}</div>
      )}
    </li>
  );
}

export function ReviewStatusChip({ status }: { status: AuditEntry['review_status'] }) {
  if (status === 'needs_review') return <PendingChip pending />;
  if (status === 'approved') return <Chip icon={Check}>Approved</Chip>;
  if (status === 'rolled_back') return <Chip icon={X}>Denied</Chip>;
  return null;
}

/** One history entry in words: "Maya changed name, initials". */
export function AuditLogItem({
  entry,
  names,
  actions,
  open,
}: {
  entry: AuditEntry;
  /** Names of linked records (fetchLinkedNames). */
  names?: LinkedNames;
  actions?: ReactNode;
  open?: boolean;
}) {
  const { icon, tone, verb } = ACTION[entry.action];
  const what = entry.action === 'update' ? `${verb} ${changedFieldNames([entry])}` : verb;
  return (
    <LogItem
      icon={icon}
      tone={entry.review_status === 'needs_review' ? 'amber' : tone}
      date={entry.changed_at}
      open={open}
      chips={<ReviewStatusChip status={entry.review_status} />}
      details={
        <>
          <ChangeList entry={entry} names={names} />
          {actions}
        </>
      }
    >
      <strong>{entry.changed_by_person?.full_name ?? 'System'}</strong> {what}
    </LogItem>
  );
}

/** Every change to one record: who, when, old and new values. */
export function HistoryPanel({
  app,
  table,
  recordId,
  onRestored,
}: {
  /** The app the record belongs to: its editors can restore versions. */
  app: string;
  table: string;
  recordId: string;
  /** Called after someone restores an older version, so the page can reload the record. */
  onRestored?: () => void;
}) {
  const { access } = useAuth();
  const load = useCallback(async () => {
    const entries = await fetchHistory(table, recordId);
    return { entries, names: await fetchLinkedNames(entries) };
  }, [table, recordId]);
  const { data, error, reload } = useLoad(load);
  const entries = data?.entries;
  const [actionError, setActionError] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [confirmDialog, confirm] = useConfirm();

  async function restore(entry: AuditEntry) {
    const ok = await confirm({
      title: 'Restore this version?',
      text: 'The record goes back to how it was right after this change. Later changes are undone, and stay in the history.',
      action: 'Restore',
      icon: RotateCcw,
      tone: 'blue',
    });
    if (!ok) return;
    setActionError(null);
    try {
      await rollbackRecord(entry.id, 'after');
      reload();
      onRestored?.();
    } catch (e) {
      setActionError(friendlyError(e));
    }
  }

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!entries) return <Skeleton rows={2} label="Loading history…" />;
  if (entries.length === 0) return <p className="hh-muted">No changes yet.</p>;

  const shown = all ? entries : entries.slice(0, FIRST_SHOWN);
  return (
    <div className="hh-stack">
      {actionError && <Notice kind="error">{actionError}</Notice>}
      <Log>
        {shown.map((e, i) => (
          <AuditLogItem
            key={e.id}
            entry={e}
            names={data?.names}
            actions={
              // The newest entry is already the current version.
              canReview(access, app) && e.action !== 'delete' && i > 0 ? (
                <Button small icon={RotateCcw} onClick={() => void restore(e)}>
                  Restore this version
                </Button>
              ) : undefined
            }
          />
        ))}
      </Log>
      {entries.length > shown.length && (
        <div>
          <Button small icon={ChevronDown} onClick={() => setAll(true)}>
            Show all {entries.length}
          </Button>
        </div>
      )}
      {confirmDialog}
    </div>
  );
}

/** Old and new value of each field one change touched. */
export function ChangeList({ entry, names }: { entry: AuditEntry; names?: LinkedNames }) {
  const changes = diffValues(entry.old_values, entry.new_values);
  if (changes.length === 0) return null;
  return (
    <dl className="hh-diff">
      {changes.map((c) => (
        <div key={c.column}>
          <dt>{fieldLabel(c.column, names)}</dt>
          <dd>
            {entry.action !== 'insert' && <del>{formatValue(c.before, names)}</del>}
            {entry.action === 'update' && <span aria-hidden="true">→</span>}
            {entry.action !== 'delete' && <ins>{formatValue(c.after, names)}</ins>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
