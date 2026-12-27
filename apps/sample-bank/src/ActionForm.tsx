import { useState } from 'react';
import { dayText, SAMPLE_EVENT_LABELS, today, type SampleEventKind, type SampleRow } from 'core/data';
import { Button, DateField, IconButton } from 'core/ui';
import { Check, TriangleAlert, X } from 'core/ui/icons';
import { useActions, useBank } from './bank';
import type { EventDraft } from './data';
import { canHappen, plural, possibleEvents, shortName } from './logic';
import { EVENT_LOOKS, STATUS_LOOKS } from './looks';
import { FreezerField } from './parts';

/** The one thing to say about each event, besides the day and the person. */
const ASKS: Partial<Record<SampleEventKind, { label: string; example: string }>> = {
  portion_taken: { label: 'What for, and how much', example: 'Metals, one sixth' },
  shipped: { label: 'To whom', example: 'Partner lab, city' },
  not_received: { label: 'Comment', example: 'What the contact said, what is missing' },
};
const WITH_PLACE: SampleEventKind[] = ['received', 'moved', 'archived'];

/**
 * "What happened?": a button for everything that can happen to these samples, and under it
 * the day and whatever else is needed. The same for one sample and for many.
 */
export function ActionForm({
  rows,
  first,
  only,
  onSaved,
}: {
  rows: SampleRow[];
  /** Starts with this one. */
  first?: SampleEventKind;
  /** ... and offers nothing else. */
  only?: boolean;
  /** With the samples it did not fit. */
  onSaved?: (left: SampleRow[]) => void;
}) {
  const { me, staff, reasons, usualPlace } = useBank();
  const { record } = useActions();
  const fresh = (event: SampleEventKind): EventDraft => ({
    event,
    happened_on: today(),
    person_id: me,
    place: WITH_PLACE.includes(event) ? usualPlace(event) : null,
    reason: event === 'not_received' ? (reasons.find((r) => r.active)?.code ?? null) : null,
    detail: null,
  });
  const [draft, setDraft] = useState<EventDraft | null>(() => (first ? fresh(first) : null));
  const [busy, setBusy] = useState(false);

  const possible = possibleEvents(rows.map((r) => r.status));
  const chosen = draft && possible.includes(draft.event) ? draft : null;
  // What is possible for a single sample fits it.
  const does = (r: SampleRow) => rows.length === 1 || canHappen(chosen!.event, r.status);
  const fits = chosen ? rows.filter(does) : [];
  const left = chosen ? rows.filter((r) => !does(r)) : [];
  const corrects = chosen?.event === 'not_received' && rows.length === 1 && rows[0]!.status === 'received';
  const ask = chosen && ASKS[chosen.event];
  const incomplete = chosen?.event === 'moved' && !chosen.place;
  const early = chosen?.happened_on && chosen.event !== 'received' ? fits.filter((r) => r.received_on && r.received_on > chosen.happened_on!).length : 0;

  function choose(event: SampleEventKind) {
    if (draft?.event === event) return setDraft(null);
    const next = fresh(event);
    // What was entered already stays when another button is tried.
    setDraft(draft ? { ...next, happened_on: draft.happened_on, person_id: draft.person_id } : next);
  }
  async function save() {
    if (!chosen || incomplete || busy) return;
    setBusy(true);
    const ok = await record(fits, { ...chosen, detail: chosen.detail?.trim() || null });
    setBusy(false);
    if (!ok) return;
    setDraft(null);
    onSaved?.(left);
  }

  return (
    <div className="sb-form">
      {!only && (
      <div className="sb-events" role="group" aria-label="What happened">
        {possible.map((event) => {
          const { icon: Icon, tone } = EVENT_LOOKS[event];
          return (
            <button key={event} type="button" data-tone={tone} aria-pressed={chosen?.event === event} onClick={() => choose(event)}>
              <Icon aria-hidden="true" />
              {SAMPLE_EVENT_LABELS[event]}
            </button>
          );
        })}
      </div>
      )}
      {chosen && (
        <form
          className="sb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {chosen.event === 'not_received' && (
            <Reasons value={chosen.reason} onChange={(reason) => setDraft({ ...chosen, reason })} />
          )}
          <div className="sb-form__line">
            {ask && (
              <label className="hh-field sb-form__wide">
                <span className="hh-label">{ask.label}</span>
                <input value={chosen.detail ?? ''} placeholder={ask.example} onChange={(e) => setDraft({ ...chosen, detail: e.target.value })} />
              </label>
            )}
            <div className="hh-field">
              <span className="hh-label">Date</span>
              <DateField label="Date" day={chosen.happened_on} quick={[{ label: 'Today', day: today() }]} onChange={({ day }) => setDraft({ ...chosen, happened_on: day })} />
            </div>
            {WITH_PLACE.includes(chosen.event) && (
              <div className="hh-field">
                <span className="hh-label">Freezer</span>
                <FreezerField value={chosen.place} missing={incomplete} onChange={(place) => setDraft({ ...chosen, place })} />
              </div>
            )}
            <label className="hh-field">
              <span className="hh-label">Who</span>
              <select value={chosen.person_id ?? ''} onChange={(e) => setDraft({ ...chosen, person_id: e.target.value || null })}>
                {!staff.some((p) => p.id === chosen.person_id) && <option value={chosen.person_id ?? ''}>Me</option>}
                {staff.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" kind="primary" icon={Check} disabled={busy || incomplete || !fits.length}>
              Save
            </Button>
          </div>
          {corrects && <p className="hh-meta">This replaces its arrival{rows[0]!.received_on && ` of ${dayText(rows[0]!.received_on)}`}.</p>}
          {early > 0 && (
            <p className="sb-warn">
              <TriangleAlert aria-hidden="true" /> {early === fits.length && early === 1 ? 'It arrived' : `${plural(early, 'sample')} arrived`} after this day
            </p>
          )}
          {left.length > 0 && (
            <p className="sb-warn">
              <TriangleAlert aria-hidden="true" />
              <span>
                Left out: {left.slice(0, 3).map((r) => `${nameOf(r)} (${STATUS_LOOKS[r.status].label.toLowerCase()})`).join(', ')}
                {left.length > 3 && ` and ${left.length - 3} more`}
              </span>
            </p>
          )}
        </form>
      )}
    </div>
  );
}

/** "AF05 Q2 B": short, because the network and year are the same nearly always. */
function nameOf(r: SampleRow) {
  return `${r.sample_code.split('_').find((part) => /^[A-Z]{2}\d+$/.test(part)) ?? ''} ${shortName(r)}${r.replicate ? ` ${r.replicate}` : ''}`.trim();
}

export function Reasons({ value, onChange }: { value: string | null; onChange: (reason: string) => void }) {
  const { reasons } = useBank();
  return (
    <div className="sb-chips" data-tone="coral" role="group" aria-label="Why">
      {reasons
        .filter((r) => r.active || r.code === value)
        .map((r) => (
          <button key={r.code} type="button" aria-pressed={r.code === value} onClick={() => onChange(r.code)}>
            {r.label}
          </button>
        ))}
    </div>
  );
}

const NAMED = 12;

/** At the bottom of every list while samples are chosen: which ones, and what happened to them. */
export function ActionBar() {
  const { chosen, choose, chooseNone, mayEdit } = useBank();
  const rows = [...chosen.values()];
  if (!rows.length || !mayEdit) return null;
  return (
    <section className="sb-action" aria-label="Chosen samples">
      <div className="sb-action__top">
        <strong>{plural(rows.length, 'sample')}</strong>
        <span className="sb-action__names">
          {rows.slice(0, NAMED).map((r) => (
            <button key={r.id} type="button" title={`Take ${r.sample_code} out`} onClick={() => choose([r], false)}>
              {nameOf(r)} <X aria-hidden="true" />
            </button>
          ))}
          {rows.length > NAMED && <span className="hh-meta">+{rows.length - NAMED}</span>}
        </span>
        <IconButton small icon={X} label="Choose none" className="hh-button--bare" onClick={chooseNone} />
      </div>
      <ActionForm
        rows={rows}
        onSaved={(left) => {
          chooseNone();
          if (left.length) choose(left, true);
        }}
      />
    </section>
  );
}
