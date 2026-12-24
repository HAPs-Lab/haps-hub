import { useState } from 'react';
import { useAuth } from 'core/auth';
import { canEdit, formatAmount, levelLetter, type CalibrationCurve } from 'core/data';
import { BackLink, Button, ButtonLink, Chip, Dialog, Disclosure, HistoryPanel, IconButton, Notice, PendingBar, Skeleton, useConfirm } from 'core/ui';
import { ArrowLeft, ArrowRight, Copy, Download, FlaskConical, History, Pencil, Trash2 } from 'core/ui/icons';
import { curveSolvents, curveStrips, levelRecipe, mainConcentration, nativeLevels, roleOrder, runsOf, type Strip } from '../curve';
import { deleteCurve } from '../data';
import { exportCurves } from '../exportCurves';
import { roleTone, useRegister, type Register } from '../hooks';
import { formatDay, standardError } from '../logic';
import { goTo } from '../nav';
import { Chemicals, RecipeGlance, Vial } from '../parts';
import { mixContent } from '../recipe';

/** One curve: its vials in a row, and below them what went into each. */
export function CurvePage({ id }: { id: string }) {
  const { access } = useAuth();
  const { data, error, reload } = useRegister();
  const [level, setLevel] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDialog, confirm] = useConfirm();

  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={3} />;
  const curve = data.curves.find((c) => c.id === id);
  if (!curve) {
    return (
      <Notice kind="error">
        This curve was not found. <a href="#/curves">See all curves</a>.
      </Notice>
    );
  }
  const mayEdit = canEdit(access, 'standards');
  const maker = data.people.find((p) => p.id === curve.prepared_by)?.full_name;

  async function onDelete(c: CalibrationCurve) {
    const ok = await confirm({ title: `Delete ${c.name}?`, text: 'Only for curves added by mistake.', action: 'Delete', icon: Trash2 });
    if (!ok) return;
    try {
      await deleteCurve(c.id);
      goTo('#/curves');
    } catch (e) {
      setActionError(standardError(e));
    }
  }

  return (
    <div className="hh-stack">
      <div className="hh-title">
        <BackLink href="#/curves" label="All curves" />
        <h1>{curve.name}</h1>
        <div className="hh-row">
          {access?.is_admin && <IconButton icon={Trash2} label="Delete" tone="red" onClick={() => void onDelete(curve)} />}
          <IconButton icon={Download} label="Export this curve" onClick={() => exportCurves([curve], data)} />
          {mayEdit && (
            <>
              <ButtonLink kind="soft" icon={Copy} href={`#/new-curve/copy/${curve.id}`}>
                Make again
              </ButtonLink>
              <ButtonLink kind="primary" icon={Pencil} href={`#/curve/${curve.id}/edit`}>
                Edit
              </ButtonLink>
            </>
          )}
        </div>
      </div>
      {curve.needs_review && (
        <PendingBar
          key={curve.updated_at}
          app="standards"
          table="calibration_curves"
          recordId={curve.id}
          name={curve.name}
          onDone={(removed) => (removed ? goTo('#/curves') : reload())}
        />
      )}
      {actionError && <Notice kind="error">{actionError}</Notice>}

      <p className="hh-meta sd-about">
        <span>{curve.levels.length === 1 ? '1 level' : `${curve.levels.length} levels`}</span>
        <span>{formatAmount(curve.final_volume_ul)} µL each</span>
        <span>{curve.prepared_on ? formatDay(curve.prepared_on) : 'No date'}</span>
        {maker && <span>{maker}</span>}
      </p>
      {curve.notes && <p className="hh-small">{curve.notes}</p>}

      <section className="hh-card" aria-label="Levels">
        <Levels curve={curve} register={data} onOpen={setLevel} />
      </section>

      <Disclosure title="History" icon={History} tone="stone">
        <HistoryPanel key={curve.updated_at} app="standards" table="calibration_curves" recordId={curve.id} onRestored={reload} />
      </Disclosure>
      <Dialog open={level !== null} onClose={() => setLevel(null)} title={`Level ${levelLetter(level ?? 0)}`} icon={FlaskConical}>
        {level !== null && <LevelDetails curve={curve} index={level} register={data} onGo={setLevel} />}
      </Dialog>
      {confirmDialog}
    </div>
  );
}

/** Vials on top; in the same columns, a strip for everything that went in. */
function Levels({ curve, register, onOpen }: { curve: CalibrationCurve; register: Register; onOpen: (level: number) => void }) {
  const n = curve.levels.length;
  const natives = nativeLevels(curve, register);
  const mixed = natives.some((m) => m && !m.same);
  return (
    <div className="sd-curve" style={{ '--n': n } as React.CSSProperties}>
      <div className="sd-curve__row">
        <div className="sd-curve__label">
          <strong>pg/µL</strong>
          <span className="hh-meta">{mixed ? 'Of most natives. Press a vial for all' : 'Press a vial for the details'}</span>
        </div>
        {natives.map((m, i) => (
          <button key={i} type="button" className="sd-level" aria-label={`Level ${levelLetter(i)}${m ? `, ${formatAmount(m.value, 4)} pg/µL` : ''}`} onClick={() => onOpen(i)}>
            <Vial tone="teal">{levelLetter(i)}</Vial>
            <strong>{m ? formatAmount(m.value, 4) : '?'}</strong>
          </button>
        ))}
      </div>
      {curveStrips(curve, register).map((strip, i) => (
        <StripRow key={i} strip={strip} curve={curve} register={register} />
      ))}
      {curveSolvents(curve).map((s) => (
        <div key={s.solvent} className="sd-curve__row">
          <div className="sd-curve__label">
            <strong>{register.solventName(s.solvent)}</strong>
            <span className="hh-meta">µL</span>
          </div>
          <div className="sd-run" data-tone="stone" style={{ gridColumn: `span ${n}` }}>
            <Volumes volumes={s.volumes} levels={n} />
          </div>
        </div>
      ))}
    </div>
  );
}

function StripRow({ strip, curve, register }: { strip: Strip; curve: CalibrationCurve; register: Register }) {
  const n = curve.levels.length;
  const first = strip.cells[0];
  const standard = register.standard(strip.standardId);
  const strength = first && mainConcentration(register.contents.get(first.standardId));
  // What is the same everywhere is best known by its concentration.
  const everywhere = strip.cells.every((c) => c && c.standardId === first?.standardId && c.volume === first.volume);
  const chemicals = register.contents.get(strip.standardId)?.chemicals.size ?? 0;
  return (
    <div className="sd-curve__row">
      <div className="sd-curve__label">
        <strong>{standard?.name}</strong>
        <span className="hh-meta">
          {everywhere && strength && n > 1
            ? `${formatAmount((first!.volume * strength.value) / curve.final_volume_ul, 4)} pg/µL in each`
            : [chemicals > 1 && `${chemicals} chemicals`, 'µL'].filter(Boolean).join(', ')}
        </span>
      </div>
      {runsOf(strip.cells, (c) => (c ? register.codeOf(c.standardId, c.vial) : '')).map((run) =>
        run.key ? (
          <div key={run.at} className="sd-run" data-tone={roleTone(strip.role)} style={{ gridColumn: `span ${run.items.length}` }}>
            <RunCode id={run.items[0]!.standardId} code={run.key} register={register} />
            <Volumes volumes={run.items.map((c) => c!.volume)} levels={n} />
          </div>
        ) : (
          <span key={run.at} style={{ gridColumn: `span ${run.items.length}` }} />
        ),
      )}
    </div>
  );
}

function RunCode({ id, code, register }: { id: string; code: string; register: Register }) {
  const strength = mainConcentration(register.contents.get(id));
  return (
    <a className="sd-run__code" href={`#/standard/${id}`} title={`${code} ${register.standard(id)?.name ?? ''}`}>
      <strong>{code}</strong>
      {strength && (
        <>
          {' '}
          {formatAmount(strength.value, 4)}
          <span className="sd-wide"> pg/µL</span>
        </>
      )}
    </a>
  );
}

function Volumes({ volumes, levels }: { volumes: number[]; levels: number }) {
  if (levels > 1 && volumes.length === levels && volumes.every((v) => v === volumes[0])) {
    return <span className="sd-run__all">{formatAmount(volumes[0]!)} µL in every level</span>;
  }
  return volumes.map((v, i) => <span key={i}>{v ? formatAmount(v) : '–'}</span>);
}

/** Everything in one vial, and how it was made. */
function LevelDetails({ curve, index, register, onGo }: { curve: CalibrationCurve; index: number; register: Register; onGo: (level: number) => void }) {
  const recipe = levelRecipe(curve, index);
  const roleOf = (id: string) => register.standard(id)?.standard_role ?? null;
  const sources = curve.levels[index]!.sources;
  const roles = [...new Set(sources.map((s) => roleOf(s.standard_id)))].sort((a, b) => roleOrder(a) - roleOrder(b));
  return (
    <div className="hh-stack">
      <div className="hh-row">
        <Button small icon={ArrowLeft} disabled={index === 0} onClick={() => onGo(index - 1)}>
          Level before
        </Button>
        <Button small icon={ArrowRight} disabled={index === curve.levels.length - 1} onClick={() => onGo(index + 1)}>
          Next level
        </Button>
      </div>
      <h2>What is in it</h2>
      <div className="sd-glance">
        {roles.map((role) => {
          const own = { ...recipe, sources: sources.filter((s) => roleOf(s.standard_id) === role), solvents: [] };
          const content = mixContent(own, (id) => register.contents.get(id) ?? null);
          return (
            <div key={role} className="sd-group">
              <span>
                <Chip tone={roleTone(role)}>{register.roleName(role) || 'Use not entered'}</Chip>
              </span>
              <Chemicals content={content} register={register} />
              {content.unknown.length > 0 && <p className="hh-meta">{content.unknown.map((id) => register.codeOf(id)).join(', ')}: no recipe yet</p>}
            </div>
          );
        })}
      </div>
      <h2>How it was made</h2>
      <RecipeGlance recipe={recipe} register={register} />
    </div>
  );
}
