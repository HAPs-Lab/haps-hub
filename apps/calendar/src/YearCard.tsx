import { memo, useState } from 'react';
import { IconButton, type Tone } from 'core/ui';
import { Clock, MessageSquare, MessageSquarePlus, Plus, Trash2 } from 'core/ui/icons';
import { Item } from './Item';
import { covering, entryText, QUARTERS, shown, toLines, type NetworkYear } from './logic';
import { cellId, sameSpot, type Spot } from './spots';

/** One year: a card with a line per network. */
export const YearCard = memo(function YearCard({
  year,
  networks,
  samplers,
  tones,
  isNow,
  editable,
  open,
  onOpen,
  onRemove,
}: {
  year: number;
  networks: NetworkYear[];
  samplers: string[];
  /** Colour of each network, by its id. */
  tones: Record<string, Tone>;
  isNow: boolean;
  editable: boolean;
  open?: Spot;
  onOpen: (spot: Spot) => void;
  /** Only for years that were added and are still blank. */
  onRemove?: (year: number) => void;
}) {
  return (
    <section className="cl-year" data-now={isNow || undefined} aria-label={String(year)}>
      <div className="cl-year__side">
        <h2 className="cl-year__name" title={isNow ? 'This year' : undefined}>
          {year}
        </h2>
        {onRemove && (
          <IconButton small icon={Trash2} tone="red" label={`Remove ${year}`} className="hh-button--bare" onClick={() => onRemove(year)} />
        )}
      </div>
      <div className="cl-year__rows">
        {networks.map((n) => (
          <Row key={n.project.id} row={n} samplers={samplers} tone={tones[n.project.id]} editable={editable} open={open} onOpen={onOpen} />
        ))}
      </div>
    </section>
  );
});

function Row({
  row,
  samplers,
  tone,
  editable,
  open,
  onOpen,
}: {
  row: NetworkYear;
  samplers: string[];
  tone?: Tone;
  editable: boolean;
  open?: Spot;
  onOpen: (spot: Spot) => void;
}) {
  const { project, year, number } = row;
  const lines = toLines(row.entries.filter(shown), samplers);
  const name = `${project.code} ${year}`;

  return (
    <div className="cl-row" role="group" aria-label={name}>
      <div className="cl-net" data-tone={tone}>
        <strong>{project.code}</strong>
        {number !== null && <span>Y{number}</span>}
      </div>
      {/* The buttons are the tiles; the bars lie on top and let clicks through, so a
          whole-year sample is one bar and every quarter can still be opened. */}
      <div className="cl-quarters" style={{ gridTemplateRows: `repeat(${Math.max(lines.length, 1)}, auto)` }}>
        {QUARTERS.map((quarter) => {
          const spot: Spot = { projectId: project.id, year, quarter };
          const here = covering(row.entries.filter(shown), quarter);
          const words = here.map((e) => `${entryText(e)}${e.removed ? ', taken off' : ''}${e.needs_review ? ', pending' : ''}`);
          return (
            <button
              key={quarter}
              type="button"
              id={cellId(spot)}
              className="cl-cell"
              data-empty={here.length === 0 || undefined}
              style={{ gridColumn: quarter }}
              aria-label={`${name} Q${quarter}: ${words.join('; ') || 'nothing'}`}
              aria-expanded={!!open && sameSpot(open, spot)}
              onClick={() => onOpen(spot)}
            >
              {editable && here.length === 0 && <Plus aria-hidden="true" />}
            </button>
          );
        })}
        {lines.map((line, i) =>
          line.map((e) => (
            <Item key={e.id} entry={e} style={{ gridColumn: `${e.quarter} / ${e.last_quarter + 1}`, gridRow: i + 1 }} />
          )),
        )}
      </div>
      <Comment row={row} name={name} editable={editable} open={open} onOpen={onOpen} />
    </div>
  );
}

/**
 * The comment on one line, whatever its length. If it does not fit, pointing at it shows
 * all of it in a bubble; clicking opens it, to read or change.
 */
function Comment({
  row,
  name,
  editable,
  open,
  onOpen,
}: {
  row: NetworkYear;
  name: string;
  editable: boolean;
  open?: Spot;
  onOpen: (spot: Spot) => void;
}) {
  const [bubble, setBubble] = useState<'below' | 'above' | null>(null);
  const { note } = row;
  const text = note?.note;
  const pending = !!note?.needs_review;
  if (!text && !pending && !editable) return null;

  const spot: Spot = { projectId: row.project.id, year: row.year, quarter: null };
  const expanded = !!open && sameSpot(open, spot);
  const Icon = pending ? Clock : text ? MessageSquare : MessageSquarePlus;
  return (
    <div
      className="cl-note"
      onPointerEnter={(e) => {
        const line = e.currentTarget.querySelector('.cl-note__text');
        const cut = e.pointerType === 'mouse' && !!line && line.scrollWidth > line.clientWidth;
        const low = e.currentTarget.getBoundingClientRect().bottom > window.innerHeight * 0.75;
        setBubble(cut ? (low ? 'above' : 'below') : null);
      }}
      onPointerLeave={() => setBubble(null)}
    >
      <button
        type="button"
        id={cellId(spot)}
        className="cl-note__button"
        data-keep-box
        data-empty={!text || undefined}
        data-tone={pending ? 'amber' : undefined}
        aria-label={`Comment for ${name}: ${text ?? 'none'}${pending ? ', pending' : ''}`}
        aria-expanded={expanded}
        onClick={() => onOpen(spot)}
      >
        <Icon aria-hidden="true" />
        <span className="cl-note__text">{text ?? (pending ? 'Cleared' : 'Comment')}</span>
      </button>
      {bubble && !expanded && (
        <div className="cl-bubble" data-side={bubble} aria-hidden="true">
          {text}
        </div>
      )}
    </div>
  );
}
