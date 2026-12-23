import { useCallback, useMemo, useState } from 'react';
import { useAuth } from 'core/auth';
import { changedFieldNames, fetchReviewQueue, recordName, reviewableApps } from 'core/data';
import {
  AppBadge,
  Button,
  ButtonLink,
  ChangeList,
  Checkbox,
  Empty,
  Notice,
  recordUrl,
  Skeleton,
  useLoad,
  useReview,
  When,
} from 'core/ui';
import { ArrowUpRight, Check, ChevronDown, ShieldCheck, X } from 'core/ui/icons';
import { batchSummary, toBatches, type Batch, type PendingRecord } from '../batches';
import { fetchApps } from '../apps';

const FIRST_SHOWN = 6;

/** Everything contributors added or changed, one card per person, app and day. */
export function ReviewPage({ onChange }: { onChange: () => void }) {
  const { access } = useAuth();
  const load = useCallback(() => fetchReviewQueue(reviewableApps(access)), [access]);
  const { data: entries, error, reload } = useLoad(load);
  const { data: apps } = useLoad(fetchApps);
  const [done, setDone] = useState<string | null>(null);
  const batches = useMemo(() => toBatches(entries ?? []), [entries]);

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Review</h1>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">{done}</Notice>}
      {!entries && !error && <Skeleton rows={2} />}
      {entries && batches.length === 0 && <Empty icon={ShieldCheck} tone="green" title="Nothing to review" />}
      {batches.map((b) => (
        <BatchCard
          key={b.key}
          batch={b}
          appName={apps?.find((a) => a.key === b.app)?.name ?? ''}
          onDone={(message) => {
            setDone(message);
            reload();
            onChange();
          }}
        />
      ))}
    </div>
  );
}

function BatchCard({ batch, appName, onDone }: { batch: Batch; appName: string; onDone: (message: string) => void }) {
  // Everything starts ticked: the reviewer only unticks what looks wrong.
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [all, setAll] = useState(false);
  const review = useReview();

  const { records } = batch;
  const picked = records.filter((r) => !unticked.has(r.key));
  const ids = picked.flatMap((r) => r.entries.map((e) => e.id));
  const one = records.length === 1;
  const shown = all ? records : records.slice(0, FIRST_SHOWN);
  const count = (n: number) => (n === 1 ? '1 record' : `${n} records`);

  function tick(record: PendingRecord, on: boolean) {
    const next = new Set(unticked);
    if (on) next.delete(record.key);
    else next.add(record.key);
    setUnticked(next);
  }

  async function approve() {
    if ((await review.approve(ids)) !== null) onDone(`${count(picked.length)} approved.`);
  }
  async function deny() {
    const what = picked.length === 1 ? nameOf(picked[0]!) : count(picked.length);
    if ((await review.deny(ids, what)) !== null) onDone(`${count(picked.length)} denied.`);
  }

  return (
    <section className="hh-card hh-stack">
      <div className="hh-head">
        <AppBadge app={batch.app} />
        <div className="hh-head__text">
          <h2>{batch.person}</h2>
          <p className="hh-meta">
            {batchSummary(records)} · {appName && `${appName} · `}
            <When date={batch.date} />
          </p>
        </div>
        <div className="hh-row">
          <Button icon={X} tone="red" disabled={review.busy || !ids.length} onClick={() => void deny()}>
            Deny
          </Button>
          <Button
            kind="primary"
            tone="green"
            icon={Check}
            disabled={review.busy || !ids.length}
            onClick={() => void approve()}
          >
            Approve{one || !picked.length ? '' : ` ${picked.length}`}
          </Button>
        </div>
      </div>
      {review.error && <Notice kind="error">{review.error}</Notice>}
      <ul className="hb-pending" aria-label={`Changes by ${batch.person}`}>
        {!one && (
          <li>
            <Checkbox
              label={`All ${records.length}`}
              checked={picked.length === records.length}
              mixed={picked.length > 0}
              onChange={(on) => setUnticked(new Set(on ? [] : records.map((r) => r.key)))}
            />
          </li>
        )}
        {shown.map((r) => (
          <li key={r.key}>
            {!one && (
              <Checkbox label={nameOf(r)} hideLabel checked={!unticked.has(r.key)} onChange={(on) => tick(r, on)} />
            )}
            <RecordChanges record={r} open={one} />
          </li>
        ))}
      </ul>
      {shown.length < records.length && (
        <div>
          <Button small icon={ChevronDown} onClick={() => setAll(true)}>
            Show all {records.length}
          </Button>
        </div>
      )}
      {review.dialog}
    </section>
  );
}

const nameOf = (r: PendingRecord) => recordName(r.entries.at(-1)!.new_values);

/** One line per record; the old and new values open on click. */
function RecordChanges({ record, open }: { record: PendingRecord; open: boolean }) {
  const url = recordUrl(record.table, record.recordId);
  return (
    <details className="hh-fold" open={open}>
      <summary>
        <strong>{nameOf(record)}</strong>
        <span className="hh-meta">{record.isNew ? 'New' : `Changed ${changedFieldNames(record.entries)}`}</span>
        <ChevronDown className="hh-mark-open" aria-hidden="true" />
      </summary>
      <div className="hh-fold__body hh-stack">
        {record.entries.map((e) => (
          <ChangeList key={e.id} entry={e} />
        ))}
        {url && (
          <div>
            <ButtonLink small icon={ArrowUpRight} href={url}>
              Open
            </ButtonLink>
          </div>
        )}
      </div>
    </details>
  );
}
