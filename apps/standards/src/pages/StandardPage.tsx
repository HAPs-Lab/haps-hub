import { useState, type ReactNode } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, vialCode, vialLetter, type Standard } from 'core/data';
import { BackLink, Button, ButtonLink, Chip, Disclosure, HistoryPanel, IconButton, Notice, PendingBar, Skeleton, useConfirm } from 'core/ui';
import { Copy, Droplets, History, Pencil, Plus, Trash2, Undo2 } from 'core/ui/icons';
import { deleteStandard, updateStandard } from '../data';
import { roleTone, useRegister } from '../hooks';
import { byNewest, formatDay, isAllEmpty, recipeSummary, standardError } from '../logic';
import { goTo } from '../nav';
import { ContentGlance, FirstFew, RecipeGlance, Vial } from '../parts';
import { curvesWith } from '../curve';
import { madeFrom } from '../recipe';
import { CurveCards } from './CurvesPage';
import { Cards } from './StandardsPage';

export function StandardPage({ id }: { id: string }) {
  const { access } = useAuth();
  const { data, error, reload } = useRegister();
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDialog, confirm] = useConfirm();

  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={3} />;
  const s = data.standard(id);
  if (!s) {
    return (
      <Notice kind="error">
        This standard was not found. <a href="#/">See all standards</a>.
      </Notice>
    );
  }

  const mayEdit = canEdit(access, 'standards');
  const content = data.contents.get(s.id);
  const children = madeFrom(data.standards, s.id).sort(byNewest);
  const curves = curvesWith(data.curves, new Set([s.id]));
  const role = data.roles.find((r) => r.code === s.standard_role);
  const maker = data.people.find((p) => p.id === s.prepared_by)?.full_name ?? s.initials;

  async function onDelete(standard: Standard) {
    const ok = await confirm({
      title: `Delete ${standard.code}?`,
      text: 'Only for standards added by mistake. When it is used up, mark it as empty instead.',
      action: 'Delete',
      icon: Trash2,
    });
    if (!ok) return;
    try {
      await deleteStandard(standard.id);
      goTo('#/');
    } catch (e) {
      setActionError(standardError(e));
    }
  }

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <BackLink href="#/" label="All standards" />
        <h1>{s.code}</h1>
        <div className="hh-row">
          {access?.is_admin && <IconButton icon={Trash2} label="Delete" tone="red" onClick={() => void onDelete(s)} />}
          {mayEdit && (
            <>
              <ButtonLink kind="soft" icon={Droplets} href={`#/new/dilution/${s.id}`}>
                Dilute
              </ButtonLink>
              <ButtonLink kind="primary" icon={Pencil} href={`#/standard/${s.id}/edit`}>
                Edit
              </ButtonLink>
            </>
          )}
        </div>
      </div>
      {s.needs_review && (
        <PendingBar
          key={s.updated_at}
          app="standards"
          table="standards"
          recordId={s.id}
          name={s.code}
          onDone={(removed) => (removed ? goTo('#/') : reload())}
        />
      )}
      {actionError && <Notice kind="error">{actionError}</Notice>}

      <section className="hh-card sd-summary">
        <Vials standard={s} mayEdit={mayEdit} onChanged={reload} onError={setActionError}>
          <h2>{s.name}</h2>
          <p className="hh-meta sd-about">
            {role && (
              <Chip tone={roleTone(role.code)} title={role.description ?? undefined}>
                {role.label}
              </Chip>
            )}
            <span>{recipeSummary(s.recipe, data.codeOf)}</span>
            {maker && <span>{maker}</span>}
            {s.prepared_on && <span>{formatDay(s.prepared_on)}</span>}
          </p>
          {s.notes && <p className="hh-small">{s.notes}</p>}
        </Vials>
      </section>

      {s.recipe && content ? (
        <div className="sd-two">
          <section className="hh-card">
            <div className="sd-cardhead">
              <h2>What is in it</h2>
            </div>
            <ContentGlance content={content} register={data} />
          </section>
          <section className="hh-card">
            <div className="sd-cardhead">
              <h2>How it was made</h2>
              {mayEdit && (
                <ButtonLink small icon={Copy} href={`#/new/copy/${s.id}`}>
                  Make again
                </ButtonLink>
              )}
            </div>
            <RecipeGlance recipe={s.recipe} register={data} />
          </section>
        </div>
      ) : (
        <section className="hh-card hh-row">
          <p className="hh-grow">The recipe is not entered yet, so there are no concentrations to show.</p>
          {mayEdit && (
            <ButtonLink kind="soft" icon={Plus} href={`#/standard/${s.id}/edit`}>
              Add the recipe
            </ButtonLink>
          )}
        </section>
      )}

      {children.length > 0 && (
        <section className="hh-stack">
          <h2>Made from it</h2>
          <FirstFew items={children} count={6}>
            {(few) => <Cards label={`Made from ${s.code}`} standards={few} register={data} />}
          </FirstFew>
        </section>
      )}
      {curves.length > 0 && (
        <section className="hh-stack">
          <h2>Calibration curves with it</h2>
          <CurveCards label={`Curves with ${s.code}`} curves={curves} register={data} count={4} />
        </section>
      )}

      <Disclosure title="History" icon={History} tone="stone">
        {/* Remounted after a save, so it always includes the latest change. */}
        <HistoryPanel key={s.updated_at} app="standards" table="standards" recordId={s.id} onRestored={reload} />
      </Disclosure>
      {confirmDialog}
    </div>
  );
}

/** The vials next to what they are, and marking them as empty. Nearly always there is one. */
function Vials({
  standard: s,
  mayEdit,
  onChanged,
  onError,
  children,
}: {
  standard: Standard;
  mayEdit: boolean;
  onChanged: () => void;
  onError: (message: string | null) => void;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const tone = roleTone(s.standard_role);
  const one = s.vials === 1;

  async function toggle(position: number) {
    const empty = s.empty_vials.includes(position) ? s.empty_vials.filter((v) => v !== position) : [...s.empty_vials, position].sort((a, b) => a - b);
    setBusy(true);
    onError(null);
    try {
      await updateStandard(s, { empty_vials: empty });
      onChanged();
    } catch (e) {
      onError(standardError(e));
    }
    setBusy(false);
  }

  const empty = isAllEmpty(s);
  return (
    <>
      {one && <Vial tone={tone} empty={empty} />}
      <div className="sd-summary__text">{children}</div>
      {one ? (
        <div className="sd-summary__side">
          {empty && <Chip>Empty</Chip>}
          {mayEdit && (
            <Button small icon={empty ? Undo2 : undefined} disabled={busy} onClick={() => void toggle(1)}>
              {empty ? 'Not empty' : 'Mark as empty'}
            </Button>
          )}
        </div>
      ) : (
        <div className="sd-summary__side sd-vials">
          {Array.from({ length: s.vials }, (_, i) => i + 1).map((p) => {
            const gone = s.empty_vials.includes(p);
            const code = vialCode(s, p);
            const picture = (
              <>
                <Vial tone={tone} empty={gone}>
                  {vialLetter(p)}
                </Vial>
                <span className="hh-meta">{gone ? 'Empty' : 'In use'}</span>
              </>
            );
            return mayEdit ? (
              <button
                key={p}
                type="button"
                aria-pressed={gone}
                aria-label={`${code} is empty`}
                title={gone ? `${code} is not empty` : `Mark ${code} as empty`}
                disabled={busy}
                onClick={() => void toggle(p)}
              >
                {picture}
              </button>
            ) : (
              <span key={p}>
                <span className="hh-visually-hidden">{code}</span>
                {picture}
              </span>
            );
          })}
        </div>
      )}
    </>
  );
}
