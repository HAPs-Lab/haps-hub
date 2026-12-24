import { useMemo, useState } from 'react';
import { formatAmount, levelLetter, type Standard } from 'core/data';
import { Button, ButtonLink, Dialog, IconBadge, IconButton, Notice } from 'core/ui';
import { ArrowRight, Calculator, FlaskConical, Plus, TriangleAlert, X } from 'core/ui/icons';
import { mainConcentration } from '../curve';
import {
  isUsable,
  missingRoles,
  nativeChoices,
  suggestCurve,
  usualConcentration,
  withDilutions,
  type CurveDraft,
  type Wish,
} from '../curveForm';
import { roleTone, type Register } from '../hooks';
import { Vial } from '../parts';
import { AmountInput } from './AmountInput';
import { Boxes, LevelButtons } from './CurveForm';
import { SolventSelect } from './SolventSelect';
import { StandardPicker } from './StandardPicker';

/** The concentrations somebody wants and the standards to use; the volumes follow from them. */
export function CurveCalculator({
  register,
  wish,
  onChange,
  onDone,
}: {
  register: Register;
  wish: Wish;
  onChange: (wish: Wish) => void;
  onDone: (draft: CurveDraft, notes: string[]) => void;
}) {
  const [problems, setProblems] = useState<string[]>([]);
  const [choosing, setChoosing] = useState<string | null>(null);

  const missing = missingRoles(register);
  const missingNames = missing.map((r) => register.roleName(r).toLowerCase()).join(' or ');
  const choices = useMemo(() => {
    const of = (role: string) => register.standards.filter((s) => s.standard_role === role && isUsable(s, register));
    return new Map<string, Standard[]>([
      ['native', nativeChoices(register)],
      ['surrogate', of('surrogate')],
      ['internal', of('internal')],
      ['injection', of('injection')],
    ]);
  }, [register]);

  function calculate() {
    const { draft, problems: found, notes } = suggestCurve(wish, register);
    setProblems(found);
    if (draft) onDone(draft, notes);
    else window.scrollTo({ top: 0 });
  }

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <IconBadge icon={Calculator} />
        <h1>Calculate a curve</h1>
        <div className="hh-row">
          <ButtonLink compact icon={X} href="#/curves">
            Cancel
          </ButtonLink>
        </div>
      </div>
      {missing.length > 0 && (
        <div className="hh-alert" data-tone="amber" role="status">
          <TriangleAlert aria-hidden="true" />
          <div>
            <strong>There is no {missingNames} standard to use in the app.</strong> A full curve needs native, surrogate and injection standards that are
            not empty and have their recipe. <a href="#/">See the standards</a>
            {missing.includes('native') ? '.' : ', or go on without it.'}
          </div>
        </div>
      )}
      {problems.length > 0 && (
        <Notice kind="error">
          {problems.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </Notice>
      )}

      <section className="hh-card hh-stack">
        <div className="sd-cardhead">
          <h2>Which concentrations?</h2>
          <LevelButtons
            levels={wish.targets.length}
            onChange={(n) => onChange({ ...wish, targets: Array.from({ length: n }, (_, i) => wish.targets[i] ?? '') })}
          />
        </div>
        <div className="sd-curve sd-curve--wide" style={{ '--n': wish.targets.length } as React.CSSProperties}>
          <div className="sd-curve__row" aria-hidden="true">
            {wish.targets.map((_, i) => (
              <span key={i} className="sd-level">
                <Vial tone="teal">{levelLetter(i)}</Vial>
              </span>
            ))}
          </div>
          <div className="sd-curve__row">
            <Boxes id="cc" name="the natives" tone="teal" unit="pg/µL" volumes={wish.targets} onChange={(targets) => onChange({ ...wish, targets })} />
          </div>
        </div>
        <p className="hh-meta">pg/µL of the native chemicals</p>
      </section>

      <section className="hh-card hh-stack">
        <h2>From which standards?</h2>
        {[...choices].map(([role, from]) => {
          // Internal standards are rare: only shown where there are some.
          if (!from.length) return null;
          const chosen = role === 'native' ? wish.natives : wish.others.map((o) => o.standardId).filter((id) => from.some((s) => s.id === id));
          const more = from.some((s) => !chosen.includes(s.id));
          return (
            <div key={role} className="sd-use" data-tone={roleTone(role)} role="group" aria-label={register.roleName(role)}>
              <span className="hh-label">{register.roleName(role)}</span>
              {chosen.map((id) => (
                <Chosen key={id} id={id} role={role} register={register} wish={wish} onChange={onChange} />
              ))}
              {more && (
                <div>
                  <Button small icon={Plus} onClick={() => setChoosing(role)}>
                    {chosen.length ? 'Another one' : 'Choose'}
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </section>

      <section className="hh-card">
        <div className="hh-fields">
          <div className="hh-field">
            <label htmlFor="cc-final">Volume of each</label>
            <AmountInput id="cc-final" unit="µL" value={wish.finalVolume} onChange={(finalVolume) => onChange({ ...wish, finalVolume })} />
          </div>
          <div className="hh-field">
            <label htmlFor="cc-solvent">Filled up with</label>
            <SolventSelect id="cc-solvent" register={register} value={wish.solvent} onChange={(solvent) => onChange({ ...wish, solvent })} />
          </div>
        </div>
      </section>
      <div className="hh-row hh-row--end">
        <Button kind="primary" icon={ArrowRight} onClick={calculate}>
          Calculate
        </Button>
      </div>

      <Dialog
        open={choosing !== null}
        onClose={() => setChoosing(null)}
        title={`Choose ${register.roleName(choosing ?? '').toLowerCase()} standards`}
        icon={FlaskConical}
      >
        {choosing && (
          <StandardPicker
            register={register}
            // One vial of each: which one is decided when calculating.
            from={choices.get(choosing)!.filter((s) => ![...wish.natives, ...wish.others.map((o) => o.standardId)].includes(s.id)).map((s) => ({ ...s, vials: 1, empty_vials: [] }))}
            onPicked={(picked) => {
              const ids = picked.map((p) => p.standardId);
              if (choosing === 'native') {
                const solvent = wish.solvent || (register.standard(ids[0]!)?.recipe?.solvents[0]?.solvent ?? '');
                onChange({ ...wish, natives: [...wish.natives, ...ids], solvent });
              } else {
                const added = ids.map((standardId) => ({ standardId, concentration: usualConcentration(standardId, register.curves, register) }));
                onChange({ ...wish, others: [...wish.others, ...added] });
              }
              setChoosing(null);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

/** A standard that will be used, and for all but the natives how much of it. */
function Chosen({ id, role, register, wish, onChange }: { id: string; role: string; register: Register; wish: Wish; onChange: (wish: Wish) => void }) {
  const s = register.standard(id)!;
  const main = mainConcentration(register.contents.get(id));
  const dilutions = role === 'native' ? withDilutions(id, register).filter((x) => x.standard.id !== id) : [];
  const other = wish.others.find((o) => o.standardId === id);
  const about = [
    main && `${formatAmount(main.value, 4)} pg/µL`,
    dilutions.length > 0 && `with ${dilutions.map((x) => `${x.standard.code} (${formatAmount(x.strength, 4)})`).join(' and ')} for the low levels`,
    main && !main.same && 'the concentrations above are for most of its chemicals',
  ];
  return (
    <div className="sd-use__one">
      <Vial small tone={roleTone(role)} />
      <span className="sd-use__name">
        <strong>{s.code}</strong> {s.name}
        <span className="hh-meta">{about.filter(Boolean).join(', ')}</span>
      </span>
      {other && (
        <span className="sd-use__amount">
          <AmountInput
            label={`pg/µL of ${s.code} in every level`}
            unit="pg/µL"
            value={other.concentration}
            onChange={(concentration) => onChange({ ...wish, others: wish.others.map((o) => (o === other ? { ...o, concentration } : o)) })}
          />
          <span className="hh-meta">in every level</span>
        </span>
      )}
      <IconButton
        small
        icon={X}
        label={`Take out ${s.code}`}
        className="hh-button--bare"
        onClick={() => onChange({ ...wish, natives: wish.natives.filter((x) => x !== id), others: wish.others.filter((o) => o.standardId !== id) })}
      />
    </div>
  );
}
