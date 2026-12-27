import { useState } from 'react';
import { useAuth } from 'core/auth';
import { Button, Dialog, Notice } from 'core/ui';
import { CloudCheck, CloudOff, CloudUpload, Trash2, TriangleAlert } from 'core/ui/icons';
import type { Lab, LabState } from './lab';
import { plural, shortName } from './logic';
import type { Waiting } from './queue';

/** Always in sight: whether everything is saved, and how much waits on this device. */
export function SyncPill({ lab, state }: { lab: Lab; state: LabState }) {
  const [open, setOpen] = useState(false);
  const waiting = [...state.queue.values()];
  const stuck = waiting.filter((w) => w.state !== 'waiting').length;
  const trouble = !state.online || state.signedOut || !!state.error;
  const look = stuck
    ? { icon: TriangleAlert, tone: 'coral', count: stuck, text: 'to check' }
    : waiting.length && trouble
      ? { icon: CloudOff, tone: 'amber', count: waiting.length, text: 'to send' }
      : waiting.length
        ? { icon: CloudUpload, tone: 'green', text: 'Saving' }
        : !state.online
          ? { icon: CloudOff, tone: 'stone', text: 'No connection' }
          : trouble || state.cannotKeep
            ? { icon: TriangleAlert, tone: 'amber', text: 'Look' }
            : { icon: CloudCheck, tone: 'green', text: 'Saved' };
  const quiet = look.text === 'Saved' || look.text === 'Saving';
  const label = 'count' in look ? `${look.count} ${look.text}` : look.text;
  return (
    <>
      <button type="button" className="ex-sync" data-tone={look.tone} data-quiet={quiet || undefined} aria-label={label} title={label} onClick={() => setOpen(true)}>
        <look.icon aria-hidden="true" />
        {'count' in look && <strong>{look.count}</strong>}
        <span>{look.text}</span>
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={waiting.length ? `${plural(waiting.length, 'entry', 'entries')} on this device` : state.online ? 'Everything is saved' : 'No connection'}
        icon={look.icon}
        tone={look.tone as 'green'}
      >
        <Details lab={lab} state={state} waiting={waiting} onClose={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function Details({ lab, state, waiting, onClose }: { lab: Lab; state: LabState; waiting: Waiting[]; onClose: () => void }) {
  const auth = useAuth();
  const nameOf = (w: Waiting) => {
    const batch = state.batches.get(w.box.batch_id);
    const item = state.items.get(w.box.batch_id)?.find((i) => i.id === w.box.item_id);
    return { step: batch?.steps.find((s) => s.id === w.box.step_id)?.name ?? 'A step that is gone', sample: item ? shortName(item) : w.box.item_id ? 'a sample that is gone' : 'not used' };
  };
  // One line for all the samples of a step.
  const lines = new Map<string, { step: string; samples: string[] }>();
  for (const w of waiting.filter((x) => x.state === 'waiting')) {
    const { step, sample } = nameOf(w);
    const line = lines.get(`${w.box.batch_id}/${w.box.step_id}`) ?? { step, samples: [] };
    line.samples.push(sample);
    lines.set(`${w.box.batch_id}/${w.box.step_id}`, line);
  }
  // The same reason for several samples of a step is one line too.
  const stuck = new Map<string, Waiting[]>();
  for (const w of waiting.filter((x) => x.state !== 'waiting')) {
    const key = w.state === 'clash' ? w.key : `${w.box.batch_id}/${w.box.step_id}/${w.error}`;
    stuck.set(key, [...(stuck.get(key) ?? []), w]);
  }
  return (
    <>
      {state.cannotKeep && (
        <Notice kind="error">This browser does not let the app keep entries on the device (a private window, or no room). Keep the app open until everything is saved.</Notice>
      )}
      {state.signedOut && (
        <Notice>
          Your sign-in has run out. What you entered stays on this device and is sent after you sign in again.{' '}
          <button type="button" className="ex-link" onClick={() => void auth.signOut()}>
            Sign in
          </button>
        </Notice>
      )}
      {state.error && <Notice kind="error">{state.error}</Notice>}
      <p className="hh-muted">
        {waiting.length
          ? 'They are kept here, also when you close the app, and are sent by themselves as soon as there is a connection.'
          : state.online
            ? 'All entries are in the Hub.'
            : 'Go on ticking. What you enter stays on this device and is sent when the connection is back.'}
      </p>
      <ul className="hh-plain ex-lines">
        {[...stuck].map(([key, list]) => {
          const w = list[0]!;
          return (
            <li key={key} data-tone="coral">
              <TriangleAlert aria-hidden="true" />
              <span className="hh-grow">
                <strong>{nameOf(w).step}</strong>, {list.map((x) => nameOf(x).sample).join(', ')}
                <small>{w.state === 'clash' ? 'Someone else entered something different. Open the batch to choose.' : `Not saved: ${w.error}`}</small>
              </span>
              {w.state === 'refused' && (
                <Button small icon={Trash2} onClick={() => list.forEach((x) => lab.discard(x.key))}>
                  Discard
                </Button>
              )}
              {w.state === 'clash' && (
                <a className="hh-button hh-button--soft hh-button--small" href={`#/batch/${w.box.batch_id}`} onClick={onClose}>
                  <span className="hh-text">Open</span>
                </a>
              )}
            </li>
          );
        })}
        {[...lines].map(([key, l]) => (
          <li key={key}>
            <CloudUpload aria-hidden="true" />
            <span className="hh-grow">
              <strong>{l.step}</strong>
              <small>{l.samples.join(', ')}</small>
            </span>
          </li>
        ))}
      </ul>
      <div className="hh-row hh-row--end">
        {(waiting.length > 0 || state.error) && <Button onClick={() => void lab.send().then(lab.refresh)}>Try now</Button>}
        <Button kind="primary" data-autofocus onClick={onClose}>
          Close
        </Button>
      </div>
    </>
  );
}
