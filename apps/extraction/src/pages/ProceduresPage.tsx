import { useState } from 'react';
import { friendlyError, type Procedure } from 'core/data';
import { Button, ButtonLink, Empty, PendingChip } from 'core/ui';
import { BookOpen, Droplet, Plus, Upload } from 'core/ui/icons';
import { useLab } from '../context';
import { addProcedures } from '../data';
import { plural, RULES } from '../logic';
import { goTo } from '../nav';
import { SamplerPill } from '../parts';
import { ProcedureForm } from '../ProcedureForm';

export function ProceduresPage() {
  const { lab, state, procedures, mayEdit, mayReview } = useLab();
  const [adding, setAdding] = useState(false);
  const inUse = procedures.filter((p) => p.active);
  const old = procedures.filter((p) => !p.active);
  return (
    <div className="hh-stack">
      <div className="hh-title">
        <h1>Procedures</h1>
        {mayEdit && (
          <div className="hh-row">
            {mayReview && (
              <ButtonLink compact icon={Upload} href="#/procedures/file">
                From a file
              </ButtonLink>
            )}
            <Button kind="primary" icon={Plus} disabled={!state.online} title={state.online ? undefined : 'Needs a connection'} onClick={() => setAdding(true)}>
              New procedure
            </Button>
          </div>
        )}
      </div>
      {inUse.length ? (
        <Cards procedures={inUse} />
      ) : (
        <Empty icon={BookOpen} tone="violet" title="No procedures yet">
          {mayEdit && <p className="hh-muted">A batch needs one: add its steps once, and every batch starts with them.</p>}
        </Empty>
      )}
      {old.length > 0 && (
        <>
          <h2>No longer used</h2>
          <Cards procedures={old} />
        </>
      )}
      <ProcedureForm
        open={adding}
        onClose={() => setAdding(false)}
        onSave={async (fields) => {
          try {
            const [saved] = await addProcedures([{ ...fields, steps: [] }]);
            await lab.refresh();
            goTo(`/procedure/${saved!.id}`);
            return null;
          } catch (e) {
            return friendlyError(e, RULES);
          }
        }}
      />
    </div>
  );
}

function Cards({ procedures }: { procedures: Procedure[] }) {
  return (
    <ul className="hh-plain ex-cards">
      {procedures.map((p) => {
        const standards = p.steps.filter((s) => s.kind === 'standard').length;
        const methods = p.steps.flatMap((s) => (s.kind === 'ase' && s.method) || []);
        return (
          <li key={p.id}>
            <a className="ex-card" href={`#/procedure/${p.id}`}>
              <span className="ex-card__top">
                <strong>{p.title}</strong>
                <span className="hh-grow" />
                <PendingChip pending={p.needs_review} />
                <SamplerPill sampler={p.sampler} />
              </span>
              <small>{p.code}</small>
              <span className="ex-factpills">
                <span>{plural(new Set(p.steps.map((s) => s.day)).size, 'day')}</span>
                <span>{p.steps.filter((s) => s.confirm).length} to confirm</span>
                {standards > 0 && (
                  <span data-tone="pink">
                    <Droplet aria-hidden="true" />
                    {plural(standards, 'standard')}
                  </span>
                )}
                {methods.length > 0 && <span>ASE {methods.join(', ')}</span>}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
