import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, canReview, type Chemical, type Standard } from 'core/data';
import { Button, ButtonLink, Chip, IconBadge, IconButton, Notice, Skeleton, Switch, useConfirm, useLeaveGuard } from 'core/ui';
import { Check, ChevronDown, Droplets, FlaskConical, Minus, Plus, X } from 'core/ui/icons';
import { createStandard, updateStandard, type StandardFields } from '../data';
import { roleTone, useRegister, type Register } from '../hooks';
import { curveChange, curvesWith } from '../curve';
import {
  dilutionName,
  emptyRecipe,
  emptyStandard,
  formatDay,
  isDifferent,
  nextNumber,
  parseAmount,
  rangeText,
  readRecipe,
  standardError,
  toDraft,
  today,
  type RecipeDraft,
} from '../logic';
import { goTo } from '../nav';
import { allContents, concentrationRange, descendants, kindOf, type Kind } from '../recipe';
import { RecipeEditor } from './RecipeEditor';

/** Add a standard (from nothing, as a dilution or as a copy), or edit one. */
export function StandardFormPage({ id, start, fromId }: { id?: string; start?: string; fromId?: string }) {
  const { access } = useAuth();
  const { data, error } = useRegister();

  if (!canEdit(access, 'standards')) {
    return <Notice>You can see standards but not change them. Ask the Hub admin for the contributor role.</Notice>;
  }
  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={3} />;
  const wanted = id ?? fromId;
  const found = wanted ? data.standard(wanted) : undefined;
  if (wanted && !found) return <Notice kind="error">This standard was not found.</Notice>;
  return <StandardForm loaded={data} standard={id ? found : undefined} start={start} from={id ? undefined : found} />;
}

/** Listed one by one in the warning before saving. */
const MOST_FOLLOWERS = 8;

function firstRecipe(kind: Kind, from?: Standard): RecipeDraft {
  if (kind === 'mix') return emptyRecipe();
  // Dilutions are usually made in the solvent the standard is in.
  return emptyRecipe([emptyStandard(from)], from?.recipe?.solvents[0]?.solvent);
}

function StandardForm({ loaded, standard, start, from }: { loaded: Register; standard?: Standard; start?: string; from?: Standard }) {
  const { access } = useAuth();
  const me = access?.person;
  // Chemicals added from this form join the ones it was opened with.
  const [added, setAdded] = useState<Chemical[]>([]);
  const register = useMemo<Register>(() => {
    if (!added.length) return loaded;
    const names = new Map(added.map((c) => [c.id, c.name]));
    return {
      ...loaded,
      chemicals: [...loaded.chemicals, ...added],
      chemicalName: (chemical) => names.get(chemical) ?? loaded.chemicalName(chemical),
    };
  }, [loaded, added]);

  const copy = start === 'copy' ? from : undefined;
  const base = standard ?? copy;
  const [ownCode, setOwnCode] = useState(!!standard && standard.number === null);
  const [code, setCode] = useState(standard?.number === null ? standard.code : '');
  const [maker, setMaker] = useState(standard ? (standard.prepared_by ?? '') : (me?.id ?? ''));
  const [initials, setInitials] = useState(standard ? (standard.initials ?? '') : (me?.initials ?? ''));
  const [number, setNumber] = useState(standard?.number?.toString() ?? '');
  const [name, setName] = useState(base?.name ?? '');
  const [role, setRole] = useState(base?.standard_role ?? from?.standard_role ?? '');
  // Codes entered without a recipe are mostly older standards: no date is better than a wrong one.
  const [madeOn, setMadeOn] = useState(standard ? (standard.prepared_on ?? '') : start === 'later' ? '' : today());
  const [vials, setVials] = useState(standard?.vials ?? 1);
  const [notes, setNotes] = useState(base?.notes ?? '');
  const [kind, setKind] = useState<Kind | null>(base ? kindOf(base.recipe) : start === 'mix' || start === 'dilution' ? start : null);
  const [draft, setDraft] = useState<RecipeDraft | null>(() =>
    base?.recipe ? toDraft(base.recipe) : kind ? firstRecipe(kind, from) : null,
  );
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirmDialog, confirm] = useConfirm();
  const entered = JSON.stringify([ownCode, code, maker, initials, number, name, role, madeOn, vials, notes, draft]);
  const [atStart] = useState(entered);
  const leaveDialog = useLeaveGuard(entered !== atStart && !busy);

  const usable = useMemo(() => {
    const not = new Set(standard ? [standard.id, ...descendants(loaded.standards, standard.id).map((s) => s.id)] : []);
    return loaded.standards.filter((s) => !not.has(s.id));
  }, [loaded, standard]);
  const read = draft && readRecipe(draft, usable, register.chemicalName);
  const next = nextNumber(loaded.standards);
  const theNumber = number.trim() ? parseAmount(number) : standard ? null : next;
  const clash = !ownCode && theNumber !== null ? loaded.standards.find((s) => s.number === theNumber && s.id !== standard?.id) : undefined;

  const older = !standard && !ownCode && !clash && theNumber !== null && next !== null && theNumber < next && madeOn === today();

  // A dilution is named after what it is a dilution of, unless something else is typed.
  const source = kind === 'dilution' && draft?.sources[0]?.kind === 'standard' ? register.standard(draft.sources[0].standardId) : undefined;
  const factor = (parseAmount(draft?.finalVolume ?? '') ?? 0) / (parseAmount(draft?.sources[0]?.volume ?? '') || Infinity);
  const suggested = source && factor > 1 ? dilutionName(source.name, factor) : '';

  const makers = loaded.people
    .filter((p) => p.id === maker || (p.active && p.kind !== 'site_contact'))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));

  function chooseMaker(id: string) {
    setMaker(id);
    const known = loaded.people.find((p) => p.id === id)?.initials;
    if (known) setInitials(known);
  }

  /** Initials in the code nearly always belong to the person who made it. */
  function typeInitials(text: string) {
    const typed = text.toUpperCase().replace(/[^A-Z]/g, '');
    setInitials(typed);
    if (typed) setMaker(loaded.people.find((p) => p.initials === typed)?.id ?? '');
  }

  /** A dilution takes over the use and the solvent of what is diluted, unless they are chosen already. */
  function changeRecipe(next: RecipeDraft) {
    const idOf = (d: RecipeDraft | null) => (d?.sources[0]?.kind === 'standard' ? d.sources[0].standardId : '');
    const parent = kind === 'dilution' && idOf(next) !== idOf(draft) ? register.standard(idOf(next)) : undefined;
    if (!parent) return setDraft(next);
    if (!role) setRole(parent.standard_role ?? '');
    const solvent = parent.recipe?.solvents[0]?.solvent ?? '';
    setDraft({ ...next, solvents: next.solvents.map((s, i) => (i === 0 && !s.solvent ? { ...s, solvent } : s)) });
  }

  function begin(k: Kind) {
    setKind(k);
    setDraft(firstRecipe(k));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found: string[] = [];
    if (ownCode) {
      if (!/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(code)) found.push('The code can have letters, digits and hyphens.');
    } else {
      if (!/^[A-Z]{1,4}$/.test(initials)) found.push('Enter the initials that start the code: 1 to 4 letters.');
      if (theNumber === null || !Number.isInteger(theNumber) || theNumber < 1 || theNumber > 99999) found.push('Enter the number, without the initials.');
      if (clash) found.push(`Number ${theNumber} is already ${clash.code} ${clash.name}.`);
    }
    const theName = name.trim() || suggested;
    if (!theName) found.push('Enter a name.');
    found.push(...(read?.problems ?? []));
    setProblems(found);
    if (found.length) return window.scrollTo({ top: 0 });

    const fields: StandardFields = {
      initials: ownCode ? null : initials,
      number: ownCode ? null : theNumber,
      code: ownCode ? code : `${initials}${theNumber}`,
      name: theName,
      standard_role: role || null,
      vials,
      empty_vials: (standard?.empty_vials ?? []).filter((v) => v <= vials),
      prepared_by: maker || null,
      prepared_on: madeOn || null,
      recipe: read?.recipe ?? null,
      notes: notes.trim() || null,
    };
    if (standard && !(await agreeToFollowers(standard, fields))) return;

    setBusy(true);
    try {
      const saved = standard ? await updateStandard(standard, fields) : await createStandard(fields);
      goTo(`#/standard/${saved.id}`);
    } catch (err) {
      setProblems([standardError(err)]);
      setBusy(false);
      window.scrollTo({ top: 0 });
    }
  }

  /** A corrected recipe also changes everything made from it: show how, and ask first. */
  async function agreeToFollowers(now: Standard, fields: StandardFields): Promise<boolean> {
    const after = allContents(loaded.standards.map((s) => (s.id === now.id ? { ...s, recipe: fields.recipe } : s)));
    const changed = descendants(loaded.standards, now.id).filter((s) => isDifferent(loaded.contents.get(s.id), after.get(s.id)));
    const range = (contents: typeof after, s: Standard) => rangeText(concentrationRange(contents.get(s.id))) || 'not known';
    const followers = changed.map((s) => ({ id: s.id, name: s.code, before: range(loaded.contents, s), after: range(after, s) }));
    const curves = curvesWith(loaded.curves, new Set([now.id, ...changed.map((s) => s.id)])).flatMap((c) => {
      const change = curveChange(c, loaded.contents, after);
      return change ? [{ id: c.id, name: `${c.name}${c.prepared_on ? `, ${formatDay(c.prepared_on)}` : ''}`, ...change }] : [];
    });
    const all = [...followers, ...curves];
    if (!all.length) return true;
    const count = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : '');
    return confirm({
      title: `This also changes ${all.length === 1 ? all[0]!.name : [count(followers.length, 'standard'), count(curves.length, 'curve')].filter(Boolean).join(' and ')}`,
      text: (
        <>
          Made from {now.code}, so the concentrations follow. The old recipe stays in the history.
          {all.slice(0, MOST_FOLLOWERS).map((f) => (
            <span key={f.id} className="sd-follower">
              <strong>{f.name}</strong>
              <span>
                {f.before} → {f.after} pg/µL
              </span>
            </span>
          ))}
          {all.length > MOST_FOLLOWERS && <span className="sd-follower">and {all.length - MOST_FOLLOWERS} more</span>}
        </>
      ),
      action: 'Save',
      icon: Check,
      tone: 'pink',
    });
  }

  // Enter in a field would save a half-finished recipe.
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault();
  }

  const makerName = loaded.people.find((p) => p.id === maker)?.full_name ?? 'Someone else';
  const details = [
    makerName,
    vials === 1 ? '1 vial' : `${vials} vials`,
    notes.trim() && 'Notes',
  ];
  const title = standard ? `Edit ${standard.code}` : kind === 'dilution' ? 'New dilution' : kind === 'mix' ? 'New stock solution' : 'New standard';
  return (
    <>
      <form className="hh-stack" onSubmit={(e) => void onSubmit(e)} onKeyDown={onKeyDown} noValidate>
        <div className="hh-title">
          <IconBadge icon={kind === 'dilution' ? Droplets : FlaskConical} />
          <h1>{title}</h1>
          {/* The code as it will be on the label. */}
          {!standard && <Chip>{ownCode ? code || '…' : `${initials || '…'}${theNumber ?? '…'}`}</Chip>}
          <div className="hh-row">
            <ButtonLink compact icon={X} href={standard || from ? `#/standard/${(standard ?? from)!.id}` : '#/'}>
              Cancel
            </ButtonLink>
            <Button kind="primary" icon={Check} type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
        {!canReview(access, 'standards') && (
          <Notice>Your changes show at once, marked as pending until an editor approves them.</Notice>
        )}
        {problems.length > 0 && (
          <Notice kind="error">
            {problems.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </Notice>
        )}

        <section className="hh-card hh-stack">
          <div className="sd-identity">
            <div className="sd-codeline">
              {ownCode ? (
                <div className="hh-field">
                  <label htmlFor="sf-code">Code</label>
                  <input id="sf-code" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.trim())} />
                </div>
              ) : (
                <>
                  <div className="hh-field">
                    <label htmlFor="sf-initials">Initials</label>
                    <input
                      id="sf-initials"
                      autoComplete="off"
                      maxLength={4}
                      value={initials}
                      onChange={(e) => typeInitials(e.target.value)}
                    />
                  </div>
                  <div className="hh-field">
                    <label htmlFor="sf-number">Number</label>
                    <input
                      id="sf-number"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder={!standard && next ? String(next) : undefined}
                      value={number}
                      onChange={(e) => setNumber(e.target.value)}
                    />
                  </div>
                </>
              )}
            </div>
            <div className="hh-field">
              <label htmlFor="sf-name">Name</label>
              <input id="sf-name" autoComplete="off" placeholder={suggested || 'PCB mix'} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="hh-field sd-identity__date">
              <label htmlFor="sf-on">Made on</label>
              <input id="sf-on" type="date" value={madeOn} onChange={(e) => setMadeOn(e.target.value)} />
            </div>
          </div>
          {clash && (
            <p className="hh-field__hint">
              Number {theNumber} is already {clash.code}
              {next && `; the next free one is ${next}`}.
            </p>
          )}
          {older && <p className="hh-field__hint">An older one? Enter the day it was made, or clear the date if it is not known.</p>}
          {!standard && !next && !ownCode && <p className="hh-field__hint">The first one here: enter the next number of the notebook.</p>}
          <fieldset className="sd-plain">
            <legend className="hh-label">Used as</legend>
            <div className="hh-row">
              {register.roles
                .filter((r) => r.active || r.code === role)
                .map((r) => (
                  <label key={r.code} className="hh-pick" data-tone={roleTone(r.code)} title={r.description ?? undefined}>
                    <input
                      type="radio"
                      name="role"
                      checked={role === r.code}
                      onChange={() => setRole(r.code)}
                      // Pressing the chosen one again takes it off.
                      onClick={() => role === r.code && setRole('')}
                    />
                    <span className="hh-text">{r.label}</span>
                  </label>
                ))}
            </div>
          </fieldset>
          <details className="hh-fold sd-more" open={start === 'later' || undefined}>
            <summary>
              <strong className="hh-small">Details</strong>
              <span className="hh-meta">{details.filter(Boolean).join(' · ')}</span>
              <ChevronDown className="hh-mark-open" aria-hidden="true" />
            </summary>
            <div className="hh-fold__body hh-stack">
              <div className="hh-fields">
                <div className="hh-field">
                  <label htmlFor="sf-maker">Made by</label>
                  <select id="sf-maker" value={maker} onChange={(e) => chooseMaker(e.target.value)}>
                    <option value="">Someone else</option>
                    {makers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name}
                        {p.initials ? ` (${p.initials})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="hh-field">
                  <span className="hh-label" id="sf-vials">
                    Divided into
                  </span>
                  <div className="sd-stepper" role="group" aria-labelledby="sf-vials">
                    <IconButton icon={Minus} label="One vial less" disabled={vials <= 1} onClick={() => setVials(vials - 1)} />
                    <output>{vials}</output>
                    <IconButton icon={Plus} label="One vial more" disabled={vials >= 26} onClick={() => setVials(vials + 1)} />
                    <span className="hh-meta">{vials === 1 ? 'vial' : `vials, a to ${String.fromCharCode(96 + vials)}`}</span>
                  </div>
                </div>
                <div className="hh-field hh-fields__wide">
                  <label htmlFor="sf-notes">Notes</label>
                  <textarea id="sf-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </div>
              </div>
              <Switch
                label="Another kind of code"
                hint="For standards that do not follow initials and number"
                checked={ownCode}
                onChange={setOwnCode}
              />
            </div>
          </details>
        </section>

        {!draft && (
          <section className="hh-card hh-stack">
            <h2>Recipe</h2>
            <p className="hh-muted">Add it now, or save without it and come back later.</p>
            <div className="hh-row">
              <Button kind="soft" icon={FlaskConical} onClick={() => begin('mix')}>
                A stock solution
              </Button>
              <Button kind="soft" tone="blue" icon={Droplets} onClick={() => begin('dilution')}>
                A dilution
              </Button>
            </div>
          </section>
        )}
      </form>
      {/* Not inside the form: adding a chemical has a form of its own. */}
      {draft && read && (
        <div className="hh-stack sd-recipe" onKeyDown={onKeyDown}>
          <RecipeEditor
            draft={draft}
            onChange={changeRecipe}
            read={read}
            dilution={kind === 'dilution'}
            usable={usable}
            register={register}
            onChemicalAdded={(c) => setAdded((all) => [...all, c])}
          />
          <div className="hh-row hh-row--end">
            <Button kind="primary" icon={Check} disabled={busy} onClick={(e) => void onSubmit(e)}>
              {busy ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      )}
      {confirmDialog}
      {leaveDialog}
    </>
  );
}
