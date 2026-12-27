import { useState } from 'react';
import { friendlyError, stepText } from 'core/data';
import { BackLink, Button, Disclosure, Notice, useToast } from 'core/ui';
import { BookOpen, Plus, Upload } from 'core/ui/icons';
import { useLab } from '../context';
import { addProcedures } from '../data';
import { plural, readProcedures, RULES, type FileProcedure } from '../logic';
import { goTo } from '../nav';

/** Adds procedures from a file, after a look at them. It only adds: existing ones stay as they are. */
export function ProceduresFilePage() {
  const { lab, state, procedures, samplers, roles, mayReview } = useLab();
  const toast = useToast();
  const [found, setFound] = useState<FileProcedure[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const has = new Set(procedures.map((p) => p.code.toUpperCase()));
  const fresh = found?.filter((p) => !has.has(p.code.toUpperCase())) ?? [];

  async function choose(file: File | undefined) {
    setFound(null);
    setError(null);
    if (!file) return;
    try {
      setFound(readProcedures(await file.text(), samplers.map((s) => s.code), roles.map((r) => r.code)));
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  async function add() {
    setBusy(true);
    try {
      await addProcedures(fresh);
      await lab.refresh();
      toast({ text: `${plural(fresh.length, 'procedure')} added` });
      goTo('/procedures');
    } catch (e) {
      setError(friendlyError(e, RULES));
      setBusy(false);
    }
  }

  if (!mayReview) return <Notice>Adding procedures from a file is for editors.</Notice>;
  return (
    <div className="hh-stack">
      <div className="hh-title">
        <BackLink href="#/procedures" label="All procedures" />
        <h1>Procedures from a file</h1>
      </div>
      <p className="hh-muted">A JSON file with a list of procedures. Nothing is saved until you press the button below, and the file never leaves this device.</p>
      <div className="hh-row">
        <label className="hh-button hh-button--soft ex-file">
          <Upload aria-hidden="true" />
          <span className="hh-text">{found ? 'Choose another file' : 'Choose the file'}</span>
          <input type="file" accept=".json,application/json" onChange={(e) => void choose(e.target.files?.[0])} />
        </label>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {found?.map((p) => (
        <Disclosure
          key={p.code}
          icon={BookOpen}
          title={p.title}
          count={has.has(p.code.toUpperCase()) ? 'Already in the Hub, skipped' : `${p.code} · ${p.sampler} · ${plural(p.steps.length, 'step')}`}
        >
          <ol className="ex-filesteps">
            {p.steps.map((s) => (
              <li key={s.id} data-kind={s.kind}>
                {stepText({ ...s, how: undefined }, p.parts)}
              </li>
            ))}
          </ol>
        </Disclosure>
      ))}
      {found && (
        <div className="hh-row hh-row--end">
          <Button kind="primary" icon={Plus} disabled={busy || !fresh.length || !state.online} onClick={() => void add()}>
            {fresh.length ? `Add ${plural(fresh.length, 'procedure')}` : 'Nothing new to add'}
          </Button>
        </div>
      )}
    </div>
  );
}
