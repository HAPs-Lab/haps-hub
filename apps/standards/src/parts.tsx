/** Small pieces shared by the screens of the Standards app. */
import { useState, type ReactNode } from 'react';
import { formatAmount, isStandardSource, vialLetter, type BottleSource, type Recipe, type Standard } from 'core/data';
import { Button, PendingChip, type Tone } from 'core/ui';
import { ChevronDown, Droplet } from 'core/ui/icons';
import { partTone, roleTone, type Register } from './hooks';
import { byConcentration, likeBottles, rangeText } from './logic';
import { concentrationRange, type Content } from './recipe';

/**
 * Drawing of a vial in the colour of its use; hollow when it is empty. It never shows a
 * level: how much is left is not recorded. Decorative: say its code and state next to it.
 */
export function Vial({
  tone,
  empty,
  small,
  letter,
  children,
}: {
  tone: Tone;
  empty?: boolean;
  small?: boolean;
  /** Small, with just enough room for a letter. */
  letter?: boolean;
  children?: ReactNode;
}) {
  return (
    <span className={`sd-vial${small ? ' sd-vial--small' : ''}${letter ? ' sd-vial--letter' : ''}`} data-tone={empty ? 'stone' : tone} data-empty={empty || undefined} aria-hidden="true">
      {children}
    </span>
  );
}

/** A small vial with its letter for each one of a standard that has several. */
export function VialDots({ standard }: { standard: Standard }) {
  if (standard.vials < 2) return null;
  const n = standard.empty_vials.length;
  const words = `${standard.vials} vials${n ? `, ${n} empty` : ''}`;
  return (
    <span className="sd-dots" title={words}>
      <span className="hh-visually-hidden">{words}</span>
      {Array.from({ length: standard.vials }, (_, i) => (
        <Vial key={i} letter tone={roleTone(standard.standard_role)} empty={standard.empty_vials.includes(i + 1)}>
          {vialLetter(i + 1)}
        </Vial>
      ))}
    </span>
  );
}

export function Amount({ value, unit, digits }: { value: number; unit: 'µL' | 'pg/µL'; digits?: number }) {
  return (
    <span className="sd-amount">
      {formatAmount(value, digits)} <span>{unit}</span>
    </span>
  );
}

/** The concentration of a standard in one glance: a number, or the lowest and highest. */
export function Concentration({ content }: { content: Content | undefined }) {
  const range = concentrationRange(content);
  if (!content || !range) return null;
  const n = content.chemicals.size;
  return (
    <span className="sd-concentration">
      <span className="sd-amount">
        {rangeText(range)} <span>pg/µL</span>
      </span>
      <span className="hh-meta">{n === 1 ? '1 chemical' : `${n} chemicals`}</span>
    </span>
  );
}

const byName = (register: Register) => (a: string, b: string) =>
  register.chemicalName(a).localeCompare(register.chemicalName(b), 'en', { numeric: true });

/** Names of chemicals as small labels that open them. */
function Names({ ids, register, plain }: { ids: string[]; register: Register; plain?: boolean }) {
  return (
    <span className="sd-names">
      {[...ids].sort(byName(register)).map((id) =>
        plain ? (
          <span key={id}>{register.chemicalName(id)}</span>
        ) : (
          <a key={id} href={`#/chemical/${id}`}>
            {register.chemicalName(id)}
          </a>
        ),
      )}
    </span>
  );
}

/** More different concentrations than this read better as a list. */
const MOST_GROUPS = 3;

/** Chemicals under the concentration they share. */
export function Chemicals({ content, register, plain }: { content: Pick<Content, 'chemicals'>; register: Register; plain?: boolean }) {
  const groups = byConcentration(content);
  return (
    <>
      {groups.length > MOST_GROUPS ? (
        <ul className="hh-plain sd-contents">
          {[...content.chemicals.keys()].sort(byName(register)).map((id) => (
            <li key={id}>
              {plain ? <span>{register.chemicalName(id)}</span> : <a href={`#/chemical/${id}`}>{register.chemicalName(id)}</a>}
              <Amount value={content.chemicals.get(id)!} unit="pg/µL" digits={5} />
            </li>
          ))}
        </ul>
      ) : (
        groups.map((g) => (
          <div key={g.value} className="sd-group">
            <span className="sd-big">
              {formatAmount(g.value, 5)} <span>pg/µL{g.ids.length > 1 && ' each'}</span>
            </span>
            <Names ids={g.ids} register={register} plain={plain} />
          </div>
        ))
      )}
    </>
  );
}

/** What is in a standard: its chemicals, then the solvents. */
export function ContentGlance({ content, register, plain }: { content: Content; register: Register; plain?: boolean }) {
  const solvents = [...content.solvents].sort((a, b) => b[1] - a[1]);
  return (
    <div className="sd-glance">
      <Chemicals content={content} register={register} plain={plain} />
      {content.unknown.length > 0 && (
        <p className="hh-meta">
          {content.unknown.map((id) => register.codeOf(id)).join(', ')} {content.unknown.length === 1 ? 'has' : 'have'} no recipe
          yet, so what {content.unknown.length === 1 ? 'it brings' : 'they bring'} is missing here.
        </p>
      )}
      {solvents.length > 0 && (
        <p className="sd-solvents">
          <Droplet aria-hidden="true" />
          {solvents
            .map(([code, share]) => `${formatAmount(share * 100, 3)}% ${code ? register.solventName(code).toLowerCase() : 'unknown solvent'}`)
            .join(', ')}
        </p>
      )}
    </div>
  );
}

const SOLVENT_TONES: Tone[] = ['stone', 'ink'];

/** What fills the final volume, to scale. Decorative: the same is written below it. */
export function VolumeBar({ recipe }: { recipe: Recipe }) {
  return (
    <div className="sd-bar" aria-hidden="true">
      {recipe.sources.map((s, i) => (
        <span key={`s${i}`} data-tone={partTone(i)} style={{ flexGrow: s.volume_ul }} />
      ))}
      {recipe.solvents.map((s, i) => (
        <span key={`v${i}`} data-tone={SOLVENT_TONES[i % 2]} style={{ flexGrow: s.volume_ul }} />
      ))}
    </div>
  );
}

/** How a standard was made, step by step. Bottles that went in the same way share a line. */
export function RecipeGlance({ recipe, register }: { recipe: Recipe; register: Register }) {
  const bottles = recipe.sources.filter((s): s is BottleSource => !isStandardSource(s));
  const solventOf = (code?: string | null) => (code ? ` in ${register.solventName(code).toLowerCase()}` : '');
  const groups = likeBottles(bottles);
  // One bottle shows its label right away; several together keep theirs for a click.
  const detailed = groups.filter((g) => g.length > 1).flat().filter((b) => b.vendor || b.catalogue_code);
  return (
    <div className="sd-glance">
      <VolumeBar recipe={recipe} />
      <ul className="hh-plain sd-steps">
        {recipe.sources.filter(isStandardSource).map((s, i) => {
          const from = register.standard(s.standard_id);
          return (
            <li key={`s${i}`}>
              <Amount value={s.volume_ul} unit="µL" />
              <span className="sd-steps__what">
                <a href={`#/standard/${s.standard_id}`}>
                  <strong>{register.codeOf(s.standard_id, s.vial)}</strong>
                </a>{' '}
                {from?.name} <PendingChip pending={from?.needs_review} />
              </span>
            </li>
          );
        })}
        {groups.map((group, i) => {
          const [first] = group;
          const together = first!.chemicals.length > 1;
          return (
            <li key={`b${i}`}>
              <span>
                <Amount value={first!.volume_ul} unit="µL" />
                {group.length > 1 && <span className="hh-meta"> each</span>}
              </span>
              <span className="sd-steps__what">
                <Names ids={group.flatMap((b) => b.chemicals.map((c) => c.chemical_id))} register={register} />
                <span className="hh-meta">
                  {together
                    ? `One bottle, ${rangeText(concentrationRange({ chemicals: new Map(first!.chemicals.map((c) => [c.chemical_id, c.concentration_pg_ul])), solvents: new Map(), unknown: [] }))} pg/µL`
                    : `${formatAmount(first!.chemicals[0]!.concentration_pg_ul)} pg/µL`}
                  {solventOf(first!.solvent)}
                </span>
                {group.length === 1 && (first!.vendor || first!.catalogue_code) && (
                  <span className="hh-meta">{[first!.vendor, first!.catalogue_code].filter(Boolean).join(' ')}</span>
                )}
              </span>
            </li>
          );
        })}
        {recipe.solvents.map((s) => (
          <li key={s.solvent}>
            <Amount value={s.volume_ul} unit="µL" />
            <span className="sd-steps__what">{register.solventName(s.solvent)}</span>
          </li>
        ))}
        <li className="sd-steps__total">
          <Amount value={recipe.final_volume_ul} unit="µL" />
          <span className="sd-steps__what">Final volume</span>
        </li>
      </ul>
      {detailed.length > 0 && (
        <details className="hh-fold">
          <summary>
            <strong className="hh-small hh-grow">{detailed.length === 1 ? 'Vendor and code' : 'Vendors and codes'}</strong>
            <ChevronDown className="hh-mark-open" aria-hidden="true" />
          </summary>
          <ul className="hh-plain hh-fold__body sd-bottles">
            {detailed.map((b, i) => (
              <li key={i}>
                <span>
                  {b.chemicals.map((c) => `${register.chemicalName(c.chemical_id)}${b.chemicals.length > 1 ? ` (${formatAmount(c.concentration_pg_ul)} pg/µL)` : ''}`).join(', ')}
                </span>
                <span className="hh-meta">{[b.vendor, b.catalogue_code].filter(Boolean).join(' ')}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** The first few of a list that can get long, and a button for the rest. */
export function FirstFew<T>({ items, count, children }: { items: T[]; count: number; children: (items: T[]) => ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <>
      {children(all ? items : items.slice(0, count))}
      {!all && items.length > count && (
        <div>
          <Button small icon={ChevronDown} onClick={() => setAll(true)}>
            Show all {items.length}
          </Button>
        </div>
      )}
    </>
  );
}
