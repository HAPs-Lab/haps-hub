import type { ReactNode } from 'react';
import { ChevronRight } from './icons';

/** Records as a stack or grid of cards instead of a table. */
export function List({ grid, label, children }: { grid?: boolean; label?: string; children: ReactNode }) {
  return (
    <ul className={`hh-list${grid ? ' hh-list--grid' : ''}`} aria-label={label}>
      {children}
    </ul>
  );
}

/**
 * One record: a picture, its name, one short line, and small marks on the right. With
 * `href` the whole card opens the record.
 */
export function ListItem({
  href,
  lead,
  title,
  meta,
  trail,
  faded,
}: {
  href?: string;
  lead?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  trail?: ReactNode;
  /** For records that are no longer active. */
  faded?: boolean;
}) {
  return (
    <li className={`hh-item${href ? ' hh-item--link' : ''}${faded ? ' hh-item--faded' : ''}`}>
      {lead}
      <span className="hh-item__text">
        <span className="hh-item__title">{href ? <a href={href}>{title}</a> : title}</span>
        {meta && <span className="hh-meta">{meta}</span>}
      </span>
      {trail && <span className="hh-item__trail">{trail}</span>}
      {href && <ChevronRight className="hh-item__go" aria-hidden="true" />}
    </li>
  );
}
