import { useCallback, useState } from 'react';
import { useAuth } from 'core/auth';
import { dayText, SAMPLE_EVENT_LABELS, shortTime, today, type SampleEvent, type SampleRow } from 'core/data';
import { Button, ButtonLink, Chip, DateField, Disclosure, HistoryPanel, IconButton, Notice, PendingBar, Pick, Popover, useConfirm, useLoad, useToast } from 'core/ui';
import { Check, Copy, History, MapPin, PackageCheck, Pencil, SlidersHorizontal, Trash2, TriangleAlert, Truck, Undo2, X } from 'core/ui/icons';
import { ActionForm, Reasons } from './ActionForm';
import { useActions, useBank, type Actions } from './bank';
import { deleteSample, fetchEvents, updateEvent } from './data';
import { bankError, dayOrUnknown, doubt, isHere, isIncomplete, KIND_LABELS, needsLetter, plural, quarterStart, samplingDays, twins } from './logic';
import { EVENT_LOOKS } from './looks';
import { Circle, FreezerField, SamplerPill, StatusChip } from './parts';
import { PlaceForm } from './PlaceForm';

/**
 * Everything about one sample: its dates, what happened to it, and every change. Shown
 * beside the lists, and alone on its own page.
 */
export function Details({
  sample: s,
  others,
  onOpen,
  onClose,
  onGone = onClose,
}: {
  sample: SampleRow;
  /** Samples it may share its place with; itself included or not. */
  others: SampleRow[];
  onOpen: (id: string) => void;
  /** Shows a button to close it. */
  onClose?: () => void;
  /** The sample was new, and denied. */
  onGone?: () => void;
}) {
  const { access } = useAuth();
  const { site, mayEdit, version, changed } = useBank();
  const actions = useActions();
  const load = useCallback(async () => ({ version, events: await fetchEvents(s.id) }), [version, s.id]);
  const { data, error } = useLoad(load);
  const events = (data?.events ?? []).filter((e) => !e.removed);
  const pending = (data?.events ?? []).filter((e) => e.needs_review);
  const at = site(s.site_id);
  const same = twins(others.some((o) => o.id === s.id) ? others : [...others, s], s);
  const days = samplingDays(s);
  const problem = doubt(s);
  const incomplete = isIncomplete(s);

  return (
    <>
      <header className="sb-side__top">
        <Circle sample={s} big />
        <div>
          <h2>
            <Code code={s.sample_code} />
          </h2>
          <div className="hh-row">
            <StatusChip status={s.status} />
            <SamplerPill sampler={s.sampler} />
            {days !== null && <Chip>{plural(days, 'day')}</Chip>}
          </div>
        </div>
        {onClose && <IconButton icon={X} label="Close" className="hh-button--bare" onClick={onClose} />}
      </header>

      {same.length > 1 && (
        <div className="hh-row">
          <span className="hh-meta">{same.length} here:</span>
          {same.map((x) => (
            <Pick key={x.id} on={x.id === s.id} onClick={() => onOpen(x.id)}>
              {x.replicate ?? 'No letter'}
            </Pick>
          ))}
        </div>
      )}
      {s.needs_review && (
        <PendingBar
          key={`${s.id}|${s.updated_at}`}
          app="sample-bank"
          table="samples"
          recordId={s.id}
          name={s.sample_code}
          onDone={(gone) => {
            if (gone) onGone?.();
            changed();
          }}
        />
      )}
      {pending.map((e) => (
        <PendingBar key={`${e.id}|${e.updated_at}`} app="sample-bank" table="sample_events" recordId={e.id} name={SAMPLE_EVENT_LABELS[e.event]} onDone={changed} />
      ))}
      {mayEdit && needsLetter(others, s) && (
        <div className="hh-alert">
          <Copy aria-hidden="true" />
          <div>There is another one here now, and this one has no letter.</div>
          <Button small icon={Pencil} onClick={() => void actions.edit(s, { replicate: 'A' }, 'Now')}>
            Add the A
          </Button>
        </div>
      )}

      {s.kind === 'lab_blank' ? (
        <p className="hh-muted">
          Lab blank of the extraction of {s.extraction_date && dayText(s.extraction_date)}.
        </p>
      ) : (
        <Values sample={s} incomplete={incomplete} actions={actions} />
      )}
      {problem && (
        <p className="sb-warn">
          <TriangleAlert aria-hidden="true" /> {problem}
        </p>
      )}

      {mayEdit && (
        <section className="hh-stack sb-close">
          <h3>What happened?</h3>
          <ActionForm key={`${s.id}|${s.status}`} rows={[s]} />
        </section>
      )}

      <section className="hh-stack sb-close">
        <h3>So far</h3>
        {error && <Notice kind="error">{error}</Notice>}
        {data && <Timeline sample={s} events={events} onChanged={changed} />}
      </section>

      <div className="hh-row">
        {at && (
          <ButtonLink small icon={PackageCheck} href={`#/site/${at.id}/${s.year}`}>
            Everything from {at.short_code}
          </ButtonLink>
        )}
        {mayEdit && s.kind !== 'lab_blank' && <CorrectCode sample={s} others={others} actions={actions} />}
        {access?.is_admin && <DeleteSample sample={s} onGone={onGone} />}
      </div>
      <Disclosure title="Changes" icon={History} tone="stone">
        <HistoryPanel key={`${s.id}|${s.updated_at}`} app="sample-bank" table="samples" recordId={s.id} onRestored={changed} />
      </Disclosure>
    </>
  );
}

/** A code that breaks only after an underscore. */
export function Code({ code }: { code: string }) {
  return code.split('_').map((part, i, all) => (
    <span key={i}>
      {part}
      {i < all.length - 1 && '_'}
      <wbr />
    </span>
  ));
}

function Values({ sample: s, incomplete, actions }: { sample: SampleRow; incomplete: boolean; actions: Actions }) {
  const { mayEdit, reasonName } = useBank();
  const here = isHere(s.status);
  return (
    <div className="sb-values">
      <div className="hh-field">
        <span className="hh-label">Deployed</span>
        <DeployedField sample={s} missing={incomplete} disabled={!mayEdit} onChange={(change) => void actions.edit(s, change)} />
      </div>
      <div className="hh-field">
        <span className="hh-label">Retrieved</span>
        <RetrievedField sample={s} missing={incomplete} disabled={!mayEdit} onChange={(change) => void actions.edit(s, change)} />
      </div>
      {here && s.received_event_id && (
        <div className="hh-field">
          <span className="hh-label">Received</span>
          <DateField label="Received" day={s.received_on} disabled={!mayEdit} onChange={({ day }) => void actions.setReceived(s, day)} />
        </div>
      )}
      {here && (s.place || s.status === 'received' || s.status === 'archived') && (
        <div className="hh-field">
          <span className="hh-label">Freezer</span>
          <FreezerField value={s.place} missing={incomplete} disabled={!mayEdit} onChange={(place) => void actions.setPlace(s, place)} />
        </div>
      )}
      {s.status === 'not_received' && (
        <p className="sb-values__wide">
          {[reasonName(s.status_reason), s.status_detail].filter(Boolean).join(': ') || 'No reason entered.'}
        </p>
      )}
      <NoteField key={`${s.id}|${s.notes ?? ''}`} note={s.notes} disabled={!mayEdit} onSave={(notes) => void actions.edit(s, { notes })} />
    </div>
  );
}

type Dates = Pick<SampleRow, 'deployed_on' | 'deployed_time' | 'retrieved_on' | 'retrieved_time'>;
interface DateProps {
  sample: Pick<SampleRow, 'kind' | 'year' | 'quarter'> & Dates;
  missing?: boolean;
  disabled?: boolean;
  compact?: boolean;
  /** Retrieval of the sample before it at the same place: usually the same visit. */
  before?: { quarter: number; day: string; time: string | null };
  onChange: (change: Partial<Dates>) => void;
}

export function DeployedField({ sample: s, before, onChange, ...rest }: DateProps) {
  return (
    <DateField
      {...rest}
      label="Deployed"
      withTime
      day={s.deployed_on}
      time={s.deployed_time}
      otherYear={s.year}
      start={s.retrieved_on && s.kind === 'field_blank' ? s.retrieved_on : quarterStart(s.year, s.quarter ?? 1)}
      quick={before ? [{ label: `Q${before.quarter} retrieved: ${dayText(before.day)}`, day: before.day, time: before.time }] : []}
      onChange={({ day, time }) => onChange({ deployed_on: day, deployed_time: time })}
    />
  );
}

export function RetrievedField({ sample: s, onChange, ...rest }: Omit<DateProps, 'before'>) {
  const blank = s.kind === 'field_blank';
  const quarter = s.quarter ?? 1;
  return (
    <DateField
      {...rest}
      label="Retrieved"
      withTime
      day={s.retrieved_on}
      time={s.retrieved_time}
      otherYear={s.year}
      // A sample stays out for a quarter, so it comes back around the first day of the next one.
      start={blank ? (s.deployed_on ?? quarterStart(s.year, quarter)) : quarter === 4 ? `${s.year + 1}-01-01` : quarterStart(s.year, quarter + 1)}
      quick={blank && s.deployed_on ? [{ label: `Same day: ${dayText(s.deployed_on)}`, day: s.deployed_on }] : []}
      onChange={({ day, time }) => onChange({ retrieved_on: day, retrieved_time: time })}
    />
  );
}

/** Saved when it is left, or with Enter. */
function NoteField({ note, disabled, onSave }: { note: string | null; disabled: boolean; onSave: (note: string | null) => void }) {
  const [text, setText] = useState(note ?? '');
  const save = () => {
    const next = text.trim() || null;
    if (next !== note) onSave(next);
  };
  if (disabled) return note ? <p className="sb-values__wide">{note}</p> : null;
  return (
    <label className="hh-field sb-values__wide">
      <span className="hh-label">Comment</span>
      <input
        value={text}
        placeholder="Jar, disk, weather, what the label says"
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  );
}

/** What happened, newest first, with deployment and retrieval among it. */
function Timeline({ sample: s, events, onChanged }: { sample: SampleRow; events: SampleEvent[]; onChanged: () => void }) {
  const { personName, placeName, reasonName, mayEdit } = useBank();
  const visits = [
    s.deployed_on && { key: 'deployed', day: s.deployed_on, order: -2, icon: MapPin, label: 'Deployed', more: shortTime(s.deployed_time) },
    s.retrieved_on && { key: 'retrieved', day: s.retrieved_on, order: -1, icon: Truck, label: 'Retrieved', more: shortTime(s.retrieved_time) },
  ].filter((v) => !!v);
  const lines = [
    ...visits.map((v) => ({ ...v, tone: 'amber' as const, who: '', event: null })),
    ...events.map((e) => ({
      key: e.id,
      day: e.happened_on,
      order: e.seq,
      icon: EVENT_LOOKS[e.event].icon,
      tone: EVENT_LOOKS[e.event].tone,
      label: SAMPLE_EVENT_LABELS[e.event],
      more: [placeName(e.place), reasonName(e.reason), e.detail].filter(Boolean).join(', '),
      who: personName(e.person_id),
      event: e,
    })),
  ].sort((a, b) => (b.day ?? '9').localeCompare(a.day ?? '9') || b.order - a.order);
  if (!lines.length) return <p className="hh-muted">Nothing yet.</p>;
  return (
    <ol className="hh-log">
      {lines.map(({ key, day, icon: Icon, tone, label, more, who, event }) => (
        <li key={key} className="hh-log__item" data-tone={tone}>
          <span className="hh-log__dot" aria-hidden="true">
            <Icon />
          </span>
          <div className="hh-log__line sb-line">
            <span className="hh-log__text">
              <strong>{label}</strong> {more}
              {who && <span className="hh-meta">{who}</span>}
            </span>
            <span className="hh-log__when">{dayOrUnknown(day)}</span>
            {mayEdit && event && <EventEditor event={event} onChanged={onChanged} />}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Corrects something that was recorded, or takes it back. */
function EventEditor({ event: e, onChanged }: { event: SampleEvent; onChanged: () => void }) {
  const { staff, personName } = useBank();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [draft, setDraft] = useState(e);
  const [problem, setProblem] = useState<string | null>(null);
  const label = SAMPLE_EVENT_LABELS[e.event];

  async function save(change: Partial<SampleEvent>) {
    setProblem(null);
    try {
      await updateEvent(e, change);
      setAnchor(null);
      onChanged();
    } catch (error) {
      setProblem(bankError(error));
    }
  }
  return (
    <>
      <IconButton
        small
        icon={Pencil}
        label={`Correct: ${label}`}
        className="hh-button--bare"
        aria-expanded={!!anchor}
        onClick={(click) => {
          setDraft(e);
          setProblem(null);
          setAnchor(anchor ? null : click.currentTarget);
        }}
      />
      {anchor && (
        <Popover anchor={anchor} label={`Correct: ${label}`} wide onClose={() => setAnchor(null)}>
          <strong>{label}</strong>
          {problem && <Notice kind="error">{problem}</Notice>}
          <div className="sb-values">
            <div className="hh-field">
              <span className="hh-label">Date</span>
              <DateField label="Date" day={draft.happened_on} quick={[{ label: 'Today', day: today() }]} onChange={({ day }) => setDraft({ ...draft, happened_on: day })} />
            </div>
            {['received', 'moved', 'archived'].includes(e.event) && (
              <div className="hh-field">
                <span className="hh-label">Freezer</span>
                <FreezerField value={draft.place} onChange={(place) => setDraft({ ...draft, place })} />
              </div>
            )}
            {e.event === 'not_received' && (
              <div className="sb-values__wide">
                <Reasons value={draft.reason} onChange={(reason) => setDraft({ ...draft, reason })} />
              </div>
            )}
            {['shipped', 'portion_taken', 'not_received'].includes(e.event) && (
              <label className="hh-field sb-values__wide">
                <span className="hh-label">Details</span>
                <input value={draft.detail ?? ''} onChange={(x) => setDraft({ ...draft, detail: x.target.value })} />
              </label>
            )}
            <label className="hh-field sb-values__wide">
              <span className="hh-label">Who</span>
              <select value={draft.person_id ?? ''} onChange={(x) => setDraft({ ...draft, person_id: x.target.value || null })}>
                {!staff.some((p) => p.id === draft.person_id) && <option value={draft.person_id ?? ''}>{personName(draft.person_id) || 'Not known'}</option>}
                {staff.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="hh-row sb-ends">
            <Button small icon={Undo2} tone="red" onClick={() => void save({ removed: true })}>
              Take it back
            </Button>
            <Button
              small
              kind="primary"
              icon={Check}
              onClick={() =>
                void save({
                  happened_on: draft.happened_on,
                  place: draft.place,
                  reason: draft.reason,
                  detail: draft.detail?.trim() || null,
                  person_id: draft.person_id,
                })
              }
            >
              Save
            </Button>
          </div>
        </Popover>
      )}
    </>
  );
}

/** Admin only. */
function DeleteSample({ sample: s, onGone }: { sample: SampleRow; onGone?: () => void }) {
  const { changed } = useBank();
  const toast = useToast();
  const [dialog, confirm] = useConfirm();
  async function remove() {
    const ok = await confirm({
      title: `Delete ${s.sample_code}?`,
      text: 'Only for samples added by mistake; what happened to it goes too. If it never came, mark it as not received instead.',
      action: 'Delete',
      icon: Trash2,
    });
    if (!ok) return;
    try {
      await deleteSample(s.id);
      toast({ text: `${s.sample_code} deleted` });
      onGone?.();
    } catch (e) {
      toast({ kind: 'error', text: bankError(e) });
    }
    changed();
  }
  return (
    <>
      <IconButton small icon={Trash2} label="Delete" tone="red" onClick={() => void remove()} />
      {dialog}
    </>
  );
}

/** For a sample entered under the wrong quarter, year, sampler or kind. */
function CorrectCode({ sample: s, others, actions }: { sample: SampleRow; others: SampleRow[]; actions: Actions }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <Button small icon={SlidersHorizontal} aria-expanded={!!anchor} onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}>
        Correct the code
      </Button>
      {anchor && (
        <Popover anchor={anchor} label="Correct the code" wide onClose={() => setAnchor(null)}>
          <strong>{KIND_LABELS[s.kind]}, corrected</strong>
          <PlaceForm
            start={{ site_id: s.site_id!, kind: s.kind as 'sample' | 'field_blank', year: s.year, quarter: s.quarter!, sampler: s.sampler }}
            // Its own place is free for itself.
            existing={others.filter((o) => o.id !== s.id)}
            own={s.replicate}
            action="Save"
            icon={Check}
            onSave={async (place, replicate) => {
              const { kind, year, quarter, sampler } = place;
              if (await actions.edit(s, { kind, year, quarter, sampler, replicate }, 'Now')) setAnchor(null);
            }}
          />
        </Popover>
      )}
    </>
  );
}
