import { useMemo, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { useAuth } from 'core/auth';
import { canReview, formatAmount, levelLetter, vialCode, type CalibrationCurve } from 'core/data';
import { Button, ButtonLink, Chip, Dialog, IconBadge, IconButton, Notice, useLeaveGuard } from 'core/ui';
import { ArrowLeft, ChartSpline, Check, ChevronDown, Droplet, FlaskConical, Minus, Pencil, Plus, X } from 'core/ui/icons';
import { mainConcentration, nativeLevels } from '../curve';
import { fillUp, inOrder, MOST_LEVELS, readCurve, resize, sameEverywhere, solventRow, standardRow, totals, typeInto, type CurveDraft } from '../curveForm';
import { createCurve, updateCurve, type CurveFields } from '../data';
import { roleTone, type Register } from '../hooks';
import { parseAmount, standardError } from '../logic';
import { goTo } from '../nav';
import { Vial } from '../parts';
import { AmountInput } from './AmountInput';
import { StandardPicker } from './StandardPicker';

const letters = (n: number) => Array.from({ length: n }, (_, i) => levelLetter(i));
const filled = (volumes: string[]) => volumes.filter((v) => v.trim() !== '');

/**
 * What went into each vial of a curve: a line per standard and per solvent, a box per level.
 * Every way of adding a curve ends here, so there is one form to know.
 */
export function CurveForm({
  register,
  curve,
  title,
  start,
  suggested,
  cancel,
  onBack,
}: {
  register: Register;
  /** The curve being edited; none for a new one. */
  curve?: CalibrationCurve;
  title: string;
  start: { name: string; madeOn: string; notes: string; draft: CurveDraft };
  /** For a calculated curve: what is worth knowing about it. */
  suggested?: string[];
  cancel?: string;
  onBack?: () => void;
}) {
  const { access } = useAuth();
  const [name, setName] = useState(start.name);
  const [madeOn, setMadeOn] = useState(start.madeOn);
  const [notes, setNotes] = useState(start.notes);
  const [maker, setMaker] = useState(curve ? (curve.prepared_by ?? '') : (access?.person?.id ?? ''));
  const [draft, setDraft] = useState(start.draft);
  /** Adding standards, or changing the one of a line. */
  const [choosing, setChoosing] = useState<'add' | number | null>(null);
  const [addingSolvent, setAddingSolvent] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const entered = JSON.stringify([name, madeOn, notes, maker, draft]);
  const [atStart] = useState(entered);
  // A calculated curve is worth keeping even before it is changed.
  const leaveDialog = useLeaveGuard((entered !== atStart || !!suggested) && !busy);

  const read = readCurve(draft, register, register.solventName);
  const sums = totals(draft);
  const final = parseAmount(draft.finalVolume) || 0;
  const natives = useMemo(() => (read.preview ? nativeLevels(read.preview, register) : []), [read.preview, register]);
  const makers = register.people
    .filter((p) => p.id === maker || (p.active && p.kind !== 'site_contact'))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));
  const replaced = register.standard(draft.standards.find((r) => r.key === choosing)?.standardId ?? '');
  const taken = useMemo(() => draft.standards.map(({ standardId, vial }) => ({ standardId, vial })), [draft.standards]);

  // One volume more than there are levels: the curve gets longer.
  const setVolumes = (kind: 'standards' | 'solvents', key: number, volumes: string[]) =>
    setDraft(resize({ ...draft, [kind]: draft[kind].map((r) => (r.key === key ? { ...r, volumes } : r)) }, Math.max(draft.levels, volumes.length)));
  const takeOut = (kind: 'standards' | 'solvents', key: number) => setDraft({ ...draft, [kind]: draft[kind].filter((r) => r.key !== key) });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = [...(name.trim() ? [] : ['Enter a name.']), ...read.problems];
    setProblems(found);
    if (found.length || !read.curve) return window.scrollTo({ top: 0 });
    const fields: CurveFields = {
      name: name.trim(),
      prepared_by: maker || null,
      prepared_on: madeOn || null,
      notes: notes.trim() || null,
      ...read.curve,
    };
    setBusy(true);
    try {
      const saved = curve ? await updateCurve(curve, fields) : await createCurve(fields);
      goTo(`#/curve/${saved.id}`);
    } catch (err) {
      setProblems([standardError(err)]);
      setBusy(false);
      window.scrollTo({ top: 0 });
    }
  }

  const save = (
    <Button kind="primary" icon={Check} type="submit" disabled={busy}>
      {busy ? 'Saving…' : 'Save'}
    </Button>
  );
  const makerName = register.people.find((p) => p.id === maker)?.full_name ?? 'Someone else';
  const freeSolvents = register.solvents.filter((s) => s.active && !draft.solvents.some((r) => r.solvent === s.code));

  return (
    <>
      <form
        className="hh-stack"
        onSubmit={(e) => void onSubmit(e)}
        // Enter in a box would save a half-finished curve.
        onKeyDown={(e) => e.key === 'Enter' && e.target instanceof HTMLInputElement && e.preventDefault()}
        noValidate
      >
        <div className="hh-title">
          <IconBadge icon={ChartSpline} />
          <h1>{title}</h1>
          <div className="hh-row">
            {onBack ? (
              <Button icon={ArrowLeft} onClick={onBack}>
                Back
              </Button>
            ) : (
              <ButtonLink compact icon={X} href={cancel!}>
                Cancel
              </ButtonLink>
            )}
            {save}
          </div>
        </div>
        {!canReview(access, 'standards') && <Notice>Your changes show at once, marked as pending until an editor approves them.</Notice>}
        {problems.length > 0 && (
          <Notice kind="error">
            {problems.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </Notice>
        )}
        {suggested && !problems.length && (
          <Notice>
            <p>Calculated for you. If you pipette something else, change it here, then save.</p>
            {suggested.map((s) => (
              <p key={s}>{s}</p>
            ))}
          </Notice>
        )}

        <section className="hh-card hh-stack">
          <div className="sd-about3">
            <div className="hh-field">
              <label htmlFor="cf-name">Name</label>
              <input id="cf-name" autoComplete="off" placeholder="PCB + pesticides" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="hh-field">
              <label htmlFor="cf-on">Made on</label>
              <input id="cf-on" type="date" value={madeOn} onChange={(e) => setMadeOn(e.target.value)} />
            </div>
            <div className="hh-field">
              <label htmlFor="cf-final">Volume of each</label>
              <AmountInput id="cf-final" unit="µL" value={draft.finalVolume} onChange={(finalVolume) => setDraft({ ...draft, finalVolume })} />
            </div>
          </div>
          <details className="hh-fold sd-more">
            <summary>
              <strong className="hh-small">Details</strong>
              <span className="hh-meta">{[makerName, notes.trim() && 'Notes'].filter(Boolean).join(' · ')}</span>
              <ChevronDown className="hh-mark-open" aria-hidden="true" />
            </summary>
            <div className="hh-fold__body hh-fields">
              <div className="hh-field">
                <label htmlFor="cf-maker">Made by</label>
                <select id="cf-maker" value={maker} onChange={(e) => setMaker(e.target.value)}>
                  <option value="">Someone else</option>
                  {makers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="hh-field hh-fields__wide">
                <label htmlFor="cf-notes">Notes</label>
                <textarea id="cf-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>
          </details>
        </section>

        <section className="hh-card hh-stack">
          <div className="sd-cardhead">
            <h2>µL in each vial</h2>
            <LevelButtons levels={draft.levels} onChange={(n) => setDraft(resize(draft, n))} />
          </div>
          <div className="sd-curve" style={{ '--n': draft.levels } as React.CSSProperties}>
            <div className="sd-curve__row" aria-hidden="true">
              <div className="sd-curve__label" />
              {letters(draft.levels).map((l) => (
                <span key={l} className="sd-level">
                  <Vial tone="teal">{l}</Vial>
                </span>
              ))}
            </div>
            {draft.standards.map((r) => {
              const s = register.standard(r.standardId);
              const code = s ? vialCode(s, r.vial) : '?';
              const strength = mainConcentration(register.contents.get(r.standardId));
              const typed = filled(r.volumes);
              return (
                <div key={r.key} className="sd-curve__row" role="group" aria-label={code}>
                  <div className="sd-curve__label sd-curve__label--form">
                    <span>
                      <button type="button" className="sd-swap" title="Choose another one; the volumes stay" onClick={() => setChoosing(r.key)}>
                        <strong>{code}</strong>
                        <Pencil aria-hidden="true" />
                      </button>
                      {/* When making a curve again, what is used up has to be replaced. */}
                      {!curve && s?.empty_vials.includes(r.vial) && <Chip tone="amber">Empty</Chip>}
                      <span className="hh-meta">{[s?.name, strength && `${formatAmount(strength.value, 4)} pg/µL`].filter(Boolean).join(' · ')}</span>
                    </span>
                    <IconButton small icon={X} label={`Take out ${code}`} className="hh-button--bare" onClick={() => takeOut('standards', r.key)} />
                  </div>
                  <Boxes id={`cf-${r.key}`} name={code} tone={roleTone(s?.standard_role ?? null)} volumes={r.volumes} onChange={(v) => setVolumes('standards', r.key, v)} />
                  {typed.length === 1 && draft.levels > 1 && s?.standard_role !== 'native' && (
                    <div className="sd-curve__more">
                      <Button small onClick={() => setDraft(sameEverywhere(draft, r.key))}>
                        Same in every level
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
            <div className="sd-curve__add">
              <Button kind="soft" icon={FlaskConical} onClick={() => setChoosing('add')}>
                Add standards
              </Button>
            </div>
            {draft.solvents.map((r) => {
              const solvent = register.solventName(r.solvent);
              const typed = filled(r.volumes);
              const room = final > 0 && sums.some((t) => t > 0 && t < final);
              return (
                <div key={r.key} className="sd-curve__row" role="group" aria-label={solvent}>
                  <div className="sd-curve__label sd-curve__label--form">
                    <span>
                      <strong>{solvent}</strong>
                      <span className="hh-meta">Solvent</span>
                    </span>
                    <IconButton small icon={X} label={`Take out ${solvent}`} className="hh-button--bare" onClick={() => takeOut('solvents', r.key)} />
                  </div>
                  <Boxes id={`cf-${r.key}`} name={solvent} tone="stone" volumes={r.volumes} onChange={(v) => setVolumes('solvents', r.key, v)} />
                  {(room || (typed.length === 1 && draft.levels > 1)) && (
                    <div className="sd-curve__more">
                      {typed.length === 1 && draft.levels > 1 && (
                        <Button small onClick={() => setDraft(sameEverywhere(draft, r.key))}>
                          Same in every level
                        </Button>
                      )}
                      {room && (
                        <Button small icon={Droplet} onClick={() => setDraft(fillUp(draft, r.key))}>
                          Fill up to {formatAmount(final)} µL
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            <div className="sd-curve__add">
              <Button kind="soft" icon={Droplet} onClick={() => setAddingSolvent(true)}>
                Add a solvent
              </Button>
            </div>
            {draft.standards.length > 0 && (
              <>
                <div className="sd-curve__row sd-curve__sum">
                  <div className="sd-curve__label">
                    <strong>Total</strong>
                    <span className="hh-meta">of {final > 0 ? formatAmount(final) : '…'} µL</span>
                  </div>
                  {sums.map((t, i) => {
                    const state = !t || !final ? undefined : Math.abs(t - final) <= final * 0.0001 ? 'full' : t > final ? 'over' : undefined;
                    return (
                      <output key={i} data-state={state} aria-label={`Total of level ${levelLetter(i)}`}>
                        {t ? formatAmount(t, 6) : '–'}
                      </output>
                    );
                  })}
                </div>
                <div className="sd-curve__row sd-curve__sum">
                  <div className="sd-curve__label">
                    <strong>Native</strong>
                    <span className="hh-meta">pg/µL</span>
                  </div>
                  {letters(draft.levels).map((l, i) => (
                    <output key={l} className="sd-curve__native" aria-label={`Native concentration of level ${l}`}>
                      {natives[i] ? formatAmount(natives[i].value, 4) : '–'}
                    </output>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
        <div className="hh-row hh-row--end">{save}</div>
      </form>

      <Dialog open={choosing !== null} onClose={() => setChoosing(null)} title={choosing === 'add' ? 'Add standards' : 'Choose another one'} icon={FlaskConical}>
        <StandardPicker
          register={register}
          from={register.standards}
          taken={taken}
          one={choosing !== 'add'}
          startRole={replaced?.standard_role ?? ''}
          onPicked={(picked) => {
            const standards =
              typeof choosing === 'number'
                ? draft.standards.map((r) => (r.key === choosing ? { ...r, ...picked[0]! } : r))
                : [...draft.standards, ...picked.map((p) => standardRow(p.standardId, p.vial, draft.levels))];
            setDraft({ ...draft, standards: inOrder(standards, register) });
            setChoosing(null);
          }}
        />
      </Dialog>
      <Dialog open={addingSolvent} onClose={() => setAddingSolvent(false)} title="Add a solvent" icon={Droplet}>
        <div className="hh-row">
          {freeSolvents.map((s) => (
            <Button
              key={s.code}
              onClick={() => {
                setDraft({ ...draft, solvents: [...draft.solvents, solventRow(s.code, draft.levels)] });
                setAddingSolvent(false);
              }}
            >
              {s.label}
            </Button>
          ))}
        </div>
      </Dialog>
      {leaveDialog}
    </>
  );
}

export function LevelButtons({ levels, onChange }: { levels: number; onChange: (levels: number) => void }) {
  return (
    <div className="hh-row">
      <IconButton icon={Minus} label="One level less" disabled={levels <= 1} onClick={() => onChange(levels - 1)} />
      <IconButton icon={Plus} label="One more level" disabled={levels >= MOST_LEVELS} onClick={() => onChange(levels + 1)} />
    </div>
  );
}

/** A box per level. Space or Enter goes to the next; `onChange` can bring one box more than there were. */
export function Boxes({
  id,
  name,
  tone,
  unit = 'µL',
  volumes,
  onChange,
}: {
  id: string;
  /** What the numbers are of, read aloud. */
  name: string;
  tone: React.ComponentProps<typeof Vial>['tone'];
  unit?: 'µL' | 'pg/µL';
  volumes: string[];
  onChange: (volumes: string[]) => void;
}) {
  const go = (i: number) => {
    const box = document.getElementById(`${id}-${i}`) as HTMLInputElement | null;
    box?.focus();
    box?.select();
  };
  function type(i: number, text: string) {
    const { boxes, next } = typeInto(volumes, i, text);
    // On screen at once, because the next box can be a new one.
    flushSync(() => onChange(boxes));
    if (next !== null) go(next);
  }
  return (
    <div className="sd-run sd-run--form" data-tone={tone} style={{ gridColumn: `span ${volumes.length}` }}>
      {volumes.map((v, i) => (
        <input
          key={i}
          id={`${id}-${i}`}
          className="hh-control"
          inputMode="decimal"
          autoComplete="off"
          aria-label={`${unit} of ${name} in level ${levelLetter(i)}`}
          // The vials on top scroll away on a phone.
          placeholder={levelLetter(i)}
          value={v}
          onChange={(e) => type(i, e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && go(i + 1)}
        />
      ))}
    </div>
  );
}
