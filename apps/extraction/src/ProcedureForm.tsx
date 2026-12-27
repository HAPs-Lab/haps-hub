import { useState } from 'react';
import type { Procedure } from 'core/data';
import { Button, Dialog, Notice, Segmented } from 'core/ui';
import { BookOpen, Check, Plus } from 'core/ui/icons';
import { useLab } from './context';
import { samplerTone } from './looks';
import type { ProcedureFields } from './data';

type Fields = Pick<ProcedureFields, 'code' | 'title' | 'sampler' | 'parts'>;

/** Name, code, sampler and parts. `onSave` gives back what went wrong, or null. */
export function ProcedureForm({
  open,
  procedure,
  copying,
  onClose,
  onSave,
}: {
  open: boolean;
  procedure?: Procedure;
  /** The steps come from `procedure`, which itself stays as it is. */
  copying?: boolean;
  onClose: () => void;
  onSave: (fields: Fields) => Promise<string | null>;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={copying ? 'Copy of the procedure' : procedure ? 'Procedure' : 'New procedure'} icon={BookOpen}>
      <Form procedure={procedure} copying={copying} onClose={onClose} onSave={onSave} />
    </Dialog>
  );
}

function Form({ procedure: p, copying, onClose, onSave }: { procedure?: Procedure; copying?: boolean; onClose: () => void; onSave: (fields: Fields) => Promise<string | null> }) {
  const { samplers } = useLab();
  const [title, setTitle] = useState(p?.title ?? '');
  const [code, setCode] = useState(copying ? '' : (p?.code ?? ''));
  const [sampler, setSampler] = useState(p?.sampler ?? samplers[0]?.code ?? '');
  const [parts, setParts] = useState(p?.parts.join(', ') ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="hh-stack"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        const list = parts.split(',').map((x) => x.trim()).filter(Boolean);
        void onSave({ title: title.trim(), code: code.trim(), sampler, parts: list }).then((why) => {
          setError(why);
          setBusy(false);
        });
      }}
    >
      <div className="hh-field">
        <label htmlFor="ex-title">Name</label>
        <input id="ex-title" required placeholder="What it is for: PAHs" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="hh-field">
        <label htmlFor="ex-pcode">Code of the document</label>
        <input id="ex-pcode" required placeholder="As written on it, with the version" value={code} onChange={(e) => setCode(e.target.value)} />
      </div>
      <div className="hh-field">
        <span className="hh-label">Sampler</span>
        <Segmented tinted label="Sampler" value={sampler} onChange={setSampler} options={samplers.map((s) => ({ value: s.code, label: s.code, tone: samplerTone(s.code) }))} />
      </div>
      <div className="hh-field">
        <label htmlFor="ex-parts">Parts the sample is divided into, if any</label>
        <input id="ex-parts" placeholder="Fraction 1, Fraction 2" value={parts} onChange={(e) => setParts(e.target.value)} />
        <span className="hh-field__hint">With commas between them.</span>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="hh-row hh-row--end">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" kind="primary" icon={p && !copying ? Check : Plus} disabled={busy}>
          {p && !copying ? 'Save' : 'Add'}
        </Button>
      </div>
    </form>
  );
}
