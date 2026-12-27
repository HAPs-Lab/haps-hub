import { useMemo, useRef, useState } from 'react';
import { shortDay, today } from 'core/data';
import { friendlyError } from 'core/data';
import { BackLink, Button, ButtonLink, Dialog, Notice, Segmented, useLeaveGuard, useToast } from 'core/ui';
import { BookOpen, CalendarDays, Plus, TestTubes, TriangleAlert } from 'core/ui/icons';
import { useLab } from '../context';
import { samplerTone } from '../looks';
import { startBatch, type FreeSample } from '../data';
import { blankName, countText, plural, RULES, shortName } from '../logic';
import { goTo } from '../nav';
import { Chosen, DayPick, YearStepper } from '../parts';
import { SamplePicker } from '../SamplePicker';
import { useFreeSamples } from '../useFreeSamples';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function NewBatchPage() {
  const { lab, state, mayEdit, projects, procedures, samplers, network } = useLab();
  const toast = useToast();
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '');
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [sampler, setSampler] = useState(samplers[0]?.code ?? '');
  const [procedureId, setProcedureId] = useState('');
  const [startedOn, setStartedOn] = useState(today);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [blanks, setBlanks] = useState(0);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The same batch when it is sent again after a lost answer.
  const id = useRef(crypto.randomUUID());
  const { samples, error: loadError } = useFreeSamples(projectId, year, sampler);
  const guard = useLeaveGuard(chosen.size > 0 && !busy);

  const possible = procedures.filter((p) => p.sampler === sampler && p.active && p.steps.length);
  const procedure = possible.find((p) => p.id === procedureId) ?? (possible.length === 1 ? possible[0] : undefined);
  const picked = useMemo(() => (samples ?? []).filter((s) => chosen.has(s.id)), [samples, chosen]);
  // Other lab blanks of that day may take the first letters; the database gives the real ones.
  const names = Array.from({ length: blanks }, (_, i) => blankName(startedOn, LETTERS[i]!));

  function change(set: () => void) {
    set();
    setChosen(new Set());
  }
  function toggle(s: FreeSample) {
    setChosen((now) => {
      const next = new Set(now);
      if (!next.delete(s.id)) next.add(s.id);
      return next;
    });
  }

  async function start(withBlanks: number) {
    setAsking(false);
    setBusy(true);
    setError(null);
    try {
      await startBatch({ id: id.current, projectId, procedureId: procedure!.id, year, startedOn, samples: picked.map((s) => s.id), blanks: withBlanks });
      await lab.watch(id.current);
      void lab.refresh();
      toast({ text: `Started. ${plural(picked.length, 'sample')} now extracted in the Sample Bank` });
      goTo(`/batch/${id.current}`);
    } catch (e) {
      setError(friendlyError(e, RULES));
      setBusy(false);
    }
  }

  if (!mayEdit) return <Notice>You can see the batches, but starting one needs a role in the Extraction Tracker.</Notice>;
  return (
    <div className="hh-stack">
      <div className="hh-title">
        <BackLink href="#/" label="All batches" />
        <h1>New batch</h1>
      </div>
      {!state.online && <Notice>Starting a batch needs a connection. What you choose here stays while this page is open.</Notice>}
      <div className="ex-scope">
        <Segmented
          label="Network"
          value={projectId}
          onChange={(v) => change(() => setProjectId(v))}
          options={projects.filter((p) => p.active).map((p) => ({ value: p.id, label: p.code, tone: 'blue' }))}
        />
        <YearStepper year={year} onChange={(v) => change(() => setYear(v))} />
        <Segmented tinted label="Sampler" value={sampler} onChange={(v) => change(() => setSampler(v))} options={samplers.map((s) => ({ value: s.code, label: s.code, tone: samplerTone(s.code) }))} />
      </div>

      <div className="ex-duo">
        <div className="ex-duo__left">
          <section className="ex-box">
            <h2>
              <BookOpen aria-hidden="true" />
              <label htmlFor="ex-procedure">Procedure</label>
              {procedure && <small>{procedure.code}</small>}
            </h2>
            {possible.length ? (
              <select id="ex-procedure" className="hh-control" data-missing={!procedure || undefined} value={procedure?.id ?? ''} onChange={(e) => setProcedureId(e.target.value)}>
                {!procedure && <option value="">Choose the procedure</option>}
                {possible.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.code})
                  </option>
                ))}
              </select>
            ) : (
              <div className="hh-row">
                <p className="hh-muted hh-grow">None for {sampler} yet.</p>
                <ButtonLink small icon={Plus} href="#/procedures">
                  Procedures
                </ButtonLink>
              </div>
            )}
          </section>
          <section className="ex-box">
            <h2>
              <CalendarDays aria-hidden="true" />
              Extraction starts
            </h2>
            <DayPick label="Extraction starts" day={startedOn} near="after" onChange={setStartedOn} />
          </section>
        </div>
        <section className="ex-box" aria-live="polite">
          <h2>
            <TestTubes aria-hidden="true" />
            In this batch
            <span className="ex-count">{picked.length + blanks}</span>
            <Button small kind="soft" icon={Plus} disabled={blanks >= 26} onClick={() => setBlanks(blanks + 1)}>
              Lab blank
            </Button>
          </h2>
          <small>{countText(picked, blanks) || 'Press the samples below'}</small>
          {picked.length + blanks > 0 && (
            <div className="ex-chosenlist">
              {names.map((name, i) => (
                <Chosen key={name} tone="violet" onRemove={i === blanks - 1 ? () => setBlanks(blanks - 1) : undefined}>
                  {name}
                </Chosen>
              ))}
              {picked.map((s) => (
                <Chosen key={s.id} onRemove={() => toggle(s)}>
                  {shortName({ ...s, extraction_date: null })}
                </Chosen>
              ))}
            </div>
          )}
        </section>
      </div>

      <SamplePicker samples={samples} error={loadError} chosen={chosen} onToggle={toggle} what={`${network(projectId)} ${sampler} ${year}`} />

      <div className="ex-bottom">
        {error && <Notice kind="error">{error}</Notice>}
        <div className="ex-go">
          <span className="hh-grow">
            <strong>{picked.length + blanks ? `${picked.length + blanks} chosen` : 'Choose the samples'}</strong>
            <small>
              {procedure?.title ?? 'Choose the procedure'} · {shortDay(startedOn)}
            </small>
          </span>
          <Button kind="primary" icon={TestTubes} disabled={!picked.length || !procedure || busy || !state.online} onClick={() => (blanks ? void start(blanks) : setAsking(true))}>
            {busy ? 'Starting…' : 'Start'}
          </Button>
        </div>
      </div>

      <Dialog open={asking} onClose={() => setAsking(false)} title="No lab blank in this batch" icon={TriangleAlert} tone="amber">
        <p>Every batch should have at least one. It would be {blankName(startedOn, 'A')}.</p>
        <div className="hh-row hh-row--end">
          <Button onClick={() => void start(0)}>Start without</Button>
          <Button kind="primary" icon={Plus} data-autofocus onClick={() => void start(1)}>
            Add and start
          </Button>
        </div>
      </Dialog>
      {guard}
    </div>
  );
}
