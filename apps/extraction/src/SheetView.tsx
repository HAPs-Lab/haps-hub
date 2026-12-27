import { shortDay, type BatchSample, type Step } from 'core/data';
import { Ban, Check, TriangleAlert } from 'core/ui/icons';
import { useLab } from './context';
import { differences, tileName, type Sheet } from './logic';
import { PartPill } from './parts';
import { Unsent } from './StepsView';

/**
 * The whole batch at once, like the paper sheet turned on its side: the steps run down the
 * page and the samples across, so that it never scrolls sideways. Remarks are right under
 * their step.
 */
export function SheetView({ sheet, onOpen }: { sheet: Sheet; onOpen: (step: Step, item: BatchSample) => void }) {
  const { person } = useLab();
  const steps = sheet.toConfirm;
  return (
    <div className="ex-sheet" style={{ '--n': sheet.items.length } as object}>
      <div className="ex-row ex-row--head">
        <span className="ex-row__name" />
        {sheet.items.map((item) => {
          const [top, below] = tileName(item);
          const blank = item.kind === 'lab_blank';
          return (
            <span key={item.id} title={item.sample_code}>
              <i>{item.position}</i>
              <strong>{blank ? 'LB' : top}</strong>
              <small>{blank ? item.replicate : below}</small>
            </span>
          );
        })}
      </div>
      {sheet.days.map((day) => {
        const own = steps.filter((s) => s.day === day);
        if (!own.length) return null;
        const boxes = own.flatMap((s) => sheet.filled(s).map((b) => b.values));
        const days = [...new Set(boxes.flatMap((v) => v.done_on ?? []))].sort().map(shortDay);
        const people = [...new Set(boxes.map((v) => v.person_id))].flatMap((id) => {
          const p = person(id);
          return p ? (p.initials ?? p.full_name) : [];
        });
        return (
          <section key={day}>
            <h2>
              Day {day}
              <small>{[days.join(', '), people.join(', ')].filter(Boolean).join(' · ')}</small>
            </h2>
            {own.map((s) => (
              <Row key={s.id} sheet={sheet} step={s} onOpen={onOpen} />
            ))}
          </section>
        );
      })}
      {sheet.batch.notes && <p className="ex-sheet__notes">{sheet.batch.notes}</p>}
    </div>
  );
}

function Row({ sheet, step, onOpen }: { sheet: Sheet; step: Step; onOpen: (step: Step, item: BatchSample) => void }) {
  const { vialName, person } = useLab();
  const use = sheet.usual(step);
  const off = !!sheet.off(step);
  const standard = step.kind === 'standard';
  const remarks = sheet.items.flatMap((item) => {
    const v = sheet.at(step, item)?.values;
    if (!v) return [];
    const text = [v.result === 'not_done' && 'not done', v.result === 'problem' && 'problem', ...differences(step, v, use, vialName), v.comment].filter(Boolean).join(', ');
    return text ? [{ item, text, by: person(v.person_id) }] : [];
  });
  return (
    <div className="ex-row" data-kind={step.kind} data-tone={standard ? 'pink' : undefined} data-off={off || undefined}>
      <span className="ex-row__name">
        <strong>{step.name}</strong>
        {!off && standard && (
          <small>
            <b>{vialName(use.standard_id, use.vial) || 'vial?'}</b>
            {use.volume_ul ? ` · ${use.volume_ul} µL` : ''}
          </small>
        )}
        {!off && step.kind === 'ase' && use.method && <small>Method {use.method}</small>}
        <PartPill parts={sheet.batch.parts} part={step.part} short />
      </span>
      {off ? (
        <span className="ex-row__off">Not used</span>
      ) : (
        sheet.items.map((item) => {
          const shown = sheet.at(step, item);
          const v = shown?.values;
          const differs = v && differences(step, v, use, vialName).length > 0;
          return (
            <button
              key={item.id}
              type="button"
              data-s={v?.result ?? undefined}
              data-differs={differs || undefined}
              data-pending={shown?.row?.needs_review || undefined}
              aria-label={`${step.name}, ${item.sample_code}: ${v?.result ? v.result.replace('_', ' ') : 'empty'}`}
              onClick={() => onOpen(step, item)}
            >
              {!v ? null : v.result === 'not_done' ? (
                <Ban aria-hidden="true" />
              ) : v.result === 'problem' ? (
                <TriangleAlert aria-hidden="true" />
              ) : standard ? (
                (v.volume_ul ?? '?')
              ) : (
                <Check aria-hidden="true" />
              )}
              {shown?.waiting && <Unsent state={shown.waiting.state} />}
            </button>
          );
        })
      )}
      {remarks.length > 0 && (
        <p className="ex-row__remarks">
          {remarks.map(({ item, text, by }) => (
            <span key={item.id}>
              <strong>{tileName(item).join(' ').replace(' lab blank', '')}</strong> {text} {by && <small>{by.initials ?? by.full_name}</small>}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}
