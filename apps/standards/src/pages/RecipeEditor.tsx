import { useState } from 'react';
import { formatAmount, vialCode, type Chemical, type Standard } from 'core/data';
import { Button, Dialog, IconButton, Notice, Pick } from 'core/ui';
import { Atom, FlaskConical, Pencil, Plus, X } from 'core/ui/icons';
import type { Register } from '../hooks';
import {
  emptyStandard,
  newBottles,
  newKey,
  parseAmount,
  setFactor,
  vendorsOf,
  type BottleDraft,
  type ReadRecipe,
  type RecipeDraft,
  type StandardDraft,
} from '../logic';
import { ContentGlance, VolumeBar } from '../parts';
import { mixContent } from '../recipe';
import { AmountInput } from './AmountInput';
import { ChemicalPicker } from './ChemicalPicker';
import { SolventSelect } from './SolventSelect';
import { StandardPicker } from './StandardPicker';

/**
 * What goes into a standard, a line each: chemicals from the list and other standards, then
 * the solvents. A dilution has exactly one standard. The result shows while typing.
 */
export function RecipeEditor({
  draft,
  onChange,
  read,
  dilution,
  usable,
  register,
  onChemicalAdded,
}: {
  draft: RecipeDraft;
  onChange: (draft: RecipeDraft) => void;
  read: ReadRecipe;
  dilution: boolean;
  /** Standards this one can be made from. */
  usable: Standard[];
  register: Register;
  onChemicalAdded: (chemical: Chemical) => void;
}) {
  const [picking, setPicking] = useState(false);
  /** Adding standards, or changing the one of a line. */
  const [choosing, setChoosing] = useState<'add' | number | null>(null);
  const final = parseAmount(draft.finalVolume);
  const content = read.preview && mixContent(read.preview, (id) => register.contents.get(id) ?? null);
  const bottles = draft.sources.filter((s) => s.kind === 'bottle');
  const taken = bottles.flatMap((s) => s.chemicals.map((c) => c.id));

  const setSource = (key: number, part: Partial<BottleDraft> | Partial<StandardDraft>) =>
    onChange({ ...draft, sources: draft.sources.map((s) => (s.key === key ? ({ ...s, ...part } as typeof s) : s)) });
  const takeOut = (key: number) => onChange({ ...draft, sources: draft.sources.filter((s) => s.key !== key) });
  const setSolvent = (key: number, part: Partial<RecipeDraft['solvents'][number]>) =>
    onChange({ ...draft, solvents: draft.solvents.map((s) => (s.key === key ? { ...s, ...part } : s)) });

  return (
    <section className="hh-card hh-stack">
      <h2>{dilution ? 'Diluted from' : 'What goes in'}</h2>

      {draft.sources.length > 0 && (
        <div className="sd-lines">
          {bottles.length > 0 && (
            <div className="sd-line sd-line--head" aria-hidden="true">
              <span className="sd-line__name" />
              <span className="sd-line__code">Standard code</span>
              <span className="sd-line__conc">In the bottle</span>
              <span className="sd-line__volume">Added</span>
              <span className="sd-line__result">In the standard</span>
            </div>
          )}
          {draft.sources.map((s) =>
            s.kind === 'standard' ? (
              <StandardLine
                key={s.key}
                source={s}
                standard={usable.find((x) => x.id === s.standardId)}
                onChoose={() => setChoosing(s.key)}
                onChange={(part) => setSource(s.key, part)}
                onRemove={dilution ? undefined : () => takeOut(s.key)}
              />
            ) : (
              <BottleLines key={s.key} source={s} register={register} final={final} onChange={(part) => setSource(s.key, part)} onRemove={() => takeOut(s.key)} />
            ),
          )}
        </div>
      )}
      {dilution && <Factors draft={draft} onChange={onChange} />}
      {!dilution && (
        <div className="hh-row">
          <Button kind="soft" icon={Atom} onClick={() => setPicking(true)}>
            Add chemicals
          </Button>
          <Button icon={FlaskConical} onClick={() => setChoosing('add')}>
            Add a standard
          </Button>
        </div>
      )}

      <hr className="sd-rule" />
      <div className="sd-fill">
        <div className="hh-field">
          <label htmlFor="re-final">Final volume</label>
          <AmountInput id="re-final" unit="µL" value={draft.finalVolume} onChange={(finalVolume) => onChange({ ...draft, finalVolume })} />
        </div>
        <div className="hh-field">
          <label htmlFor="re-fill">Filled up with</label>
          <SolventSelect
            id="re-fill"
            register={register}
            value={draft.solvents[0]!.solvent}
            onChange={(solvent) => setSolvent(draft.solvents[0]!.key, { solvent })}
          />
        </div>
        <div className="hh-field">
          <span className="hh-label" id="re-add">
            Add
          </span>
          <output className="sd-fill__amount" aria-labelledby="re-add" htmlFor="re-final">
            {read.fill !== null && read.fill >= 0 ? `${formatAmount(read.fill)} µL` : '–'}
          </output>
        </div>
        {draft.solvents.slice(1).map((s) => (
          <div key={s.key} className="sd-fill__more" role="group" aria-label="Another solvent">
            <SolventSelect label="Solvent" register={register} value={s.solvent} onChange={(solvent) => setSolvent(s.key, { solvent })} />
            <AmountInput label="Volume" unit="µL" value={s.volume} onChange={(volume) => setSolvent(s.key, { volume })} />
            <IconButton icon={X} label="Take out this solvent" onClick={() => onChange({ ...draft, solvents: draft.solvents.filter((x) => x !== s) })} />
          </div>
        ))}
      </div>
      <div className="sd-fill__button">
        <Button small icon={Plus} onClick={() => onChange({ ...draft, solvents: [...draft.solvents, { key: newKey(), solvent: '', volume: '' }] })}>
          Another solvent
        </Button>
      </div>

      {read.fill !== null && read.fill < 0 && <Notice kind="error">More goes in than the final volume holds.</Notice>}
      {read.preview && content && content.chemicals.size > 0 && (
        <div className="sd-result" aria-live="polite">
          <h3>Result</h3>
          <VolumeBar recipe={read.preview} />
          <ContentGlance content={content} register={register} plain />
        </div>
      )}

      <datalist id="sd-vendors">
        {vendorsOf(register.standards).map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>
      <Dialog open={choosing !== null} onClose={() => setChoosing(null)} title={choosing === 'add' ? 'Add standards' : 'Choose a standard'} icon={FlaskConical}>
        <StandardPicker
          register={register}
          from={usable}
          one={choosing !== 'add'}
          onPicked={(picked) => {
            if (typeof choosing === 'number') setSource(choosing, picked[0]!);
            else onChange({ ...draft, sources: [...draft.sources, ...picked.map((p) => ({ ...emptyStandard(), ...p }))] });
            setChoosing(null);
          }}
        />
      </Dialog>
      <Dialog open={picking} onClose={() => setPicking(false)} title="Add chemicals" icon={Atom}>
        <ChemicalPicker
          register={register}
          volume={bottles.at(-1)?.volume ?? ''}
          taken={taken}
          onChemicalAdded={onChemicalAdded}
          onPicked={({ ids, ...same }) => {
            onChange({ ...draft, sources: [...draft.sources, ...newBottles(ids, { ...same, standards: register.standards })] });
            setPicking(false);
          }}
        />
      </Dialog>
    </section>
  );
}

const FACTORS = [2, 5, 10, 20, 50, 100];

/** The usual dilutions with one click: works out the volume to add. */
function Factors({ draft, onChange }: { draft: RecipeDraft; onChange: (draft: RecipeDraft) => void }) {
  const now = (parseAmount(draft.finalVolume) ?? 0) / (parseAmount(draft.sources[0]?.volume ?? '') || Infinity);
  return (
    <div className="sd-picks" role="group" aria-label="Dilution">
      {FACTORS.map((f) => (
        <Pick key={f} on={Math.abs(now - f) < f * 1e-6} onClick={() => onChange(setFactor(draft, f))}>
          1:{f}
        </Pick>
      ))}
    </div>
  );
}

/** A standard that goes in: which one, which vial if it has several, and how much. */
function StandardLine({
  source: s,
  standard,
  onChoose,
  onChange,
  onRemove,
}: {
  source: StandardDraft;
  standard?: Standard;
  onChoose: () => void;
  onChange: (part: Partial<StandardDraft>) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="sd-line sd-line--standard" role="group" aria-label={standard?.code ?? 'Standard'}>
      <span className="sd-line__name">
        {standard ? (
          <>
            <button type="button" className="sd-swap" title="Choose another one" onClick={onChoose}>
              <strong>{vialCode(standard, s.vial)}</strong>
              <Pencil aria-hidden="true" />
            </button>
            <span className="hh-meta">
              {standard.name}
              {standard.empty_vials.includes(s.vial) && ' (empty)'}
            </span>
          </>
        ) : (
          <Button kind="soft" icon={FlaskConical} onClick={onChoose}>
            Choose a standard
          </Button>
        )}
      </span>
      <span className="sd-line__volume">
        <AmountInput label="Volume added" unit="µL" value={s.volume} onChange={(volume) => onChange({ volume })} />
      </span>
      {onRemove && (
        <span className="sd-line__more">
          <IconButton small icon={X} label="Take out" className="hh-button--bare" onClick={onRemove} />
        </span>
      )}
    </div>
  );
}

/** A bottle that goes in: a line per chemical, and its label details on demand. */
function BottleLines({
  source: s,
  register,
  final,
  onChange,
  onRemove,
}: {
  source: BottleDraft;
  register: Register;
  final: number | null;
  onChange: (part: Partial<BottleDraft>) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const volume = parseAmount(s.volume);
  const names = s.chemicals.map((c) => register.chemicalName(c.id)).join(', ');
  const several = s.chemicals.length > 1;
  const label = [s.vendor || 'Vendor', s.solvent && `in ${register.solventName(s.solvent).toLowerCase()}`].filter(Boolean).join(', ');

  return (
    <div className={several ? 'sd-bottle' : undefined} role="group" aria-label={names}>
      {s.chemicals.map((c, i) => {
        const concentration = parseAmount(c.concentration);
        const result = concentration && volume && final ? (concentration * volume) / final : null;
        return (
          <div key={c.id} className="sd-line">
            <span className="sd-line__name">
              <span>{register.chemicalName(c.id)}</span>
              {i === 0 && (
                <button type="button" className="sd-label" aria-expanded={open} aria-label={`Vendor and solvent of ${names}: ${label}`} onClick={() => setOpen(!open)}>
                  {s.vendor ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />}
                  {label}
                </button>
              )}
            </span>
            <span className="sd-line__code">
              {i === 0 && (
                <input
                  className="hh-control"
                  autoComplete="off"
                  aria-label={`Standard code of ${names}`}
                  placeholder="Code"
                  value={s.catalogue}
                  onChange={(e) => onChange({ catalogue: e.target.value })}
                />
              )}
            </span>
            <span className="sd-line__conc">
              <AmountInput
                label={`Concentration of ${register.chemicalName(c.id)} in the bottle`}
                unit="pg/µL"
                value={c.concentration}
                onChange={(text) => onChange({ chemicals: s.chemicals.map((x) => (x === c ? { ...x, concentration: text } : x)) })}
              />
            </span>
            <span className="sd-line__volume">
              {i === 0 ? (
                <AmountInput label={`Volume of ${names} added`} unit="µL" value={s.volume} onChange={(text) => onChange({ volume: text })} />
              ) : (
                <span className="hh-meta">same bottle</span>
              )}
            </span>
            <output className="sd-line__result">{result ? formatAmount(result, 5) : '–'}</output>
            {i === 0 && (
              <span className="sd-line__more">
                <IconButton small icon={X} label={`Take out ${names}`} className="hh-button--bare" onClick={onRemove} />
              </span>
            )}
          </div>
        );
      })}
      {open && (
        <div className="sd-details">
          <div className="hh-field">
            <label htmlFor={`re-${s.key}-vendor`}>Vendor</label>
            <input id={`re-${s.key}-vendor`} list="sd-vendors" autoComplete="off" value={s.vendor} onChange={(e) => onChange({ vendor: e.target.value })} />
          </div>
          <div className="hh-field">
            <label htmlFor={`re-${s.key}-solvent`}>Solvent in the bottle</label>
            <SolventSelect id={`re-${s.key}-solvent`} register={register} empty="Not known" value={s.solvent} onChange={(solvent) => onChange({ solvent })} />
          </div>
        </div>
      )}
    </div>
  );
}
