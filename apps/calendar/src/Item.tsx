import type { CSSProperties } from 'react';
import type { CalendarEntry } from 'core/data';
import type { Tone } from 'core/ui';
import { Archive, Clock, Minus } from 'core/ui/icons';

const TONES: Record<string, Tone> = { PUF: 'amber', SIP: 'blue', PUFmetal: 'green' };

/** Colour of a sampler. Archived PUF has its own, as in the lab's old spreadsheet. */
function toneOf(sampler: string, archive: boolean): Tone {
  return sampler === 'PUF' && archive ? 'orange' : (TONES[sampler] ?? 'violet');
}

/**
 * One deployment as a bar: solid when executed, dashed when planned, crossed out when
 * cancelled. Decorative: the button around it says the same in words.
 */
export function Item({
  entry,
  style,
}: {
  entry: Pick<CalendarEntry, 'sampler' | 'archive' | 'status'> & Partial<Pick<CalendarEntry, 'removed' | 'needs_review'>>;
  style?: CSSProperties;
}) {
  const { sampler, archive, status, removed, needs_review } = entry;
  return (
    <span className="cl-item" data-tone={toneOf(sampler, archive)} data-status={removed ? 'removed' : status} style={style}>
      {removed && <Minus aria-hidden="true" />}
      {archive && <Archive aria-hidden="true" />}
      <span className="hh-text">{sampler}</span>
      {needs_review && (
        <span className="cl-wait" data-tone="amber">
          <Clock aria-hidden="true" />
        </span>
      )}
    </span>
  );
}
