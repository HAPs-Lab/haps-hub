import type { ReactNode } from 'react';
import { LOGO } from '../design/logo';
import type { LucideIcon } from './icons';
import { appLook, type Tone } from './looks';

type BadgeSize = 'sm' | 'md' | 'lg';

/** full: active; soft: pale, for less; outline: only a line, for the least. */
type BadgeLook = 'full' | 'soft' | 'outline';

/** An app's icon on its own colour. Decorative: always show or label the app's name too. */
export function AppBadge({ app, size, look }: { app: string; size?: BadgeSize; look?: BadgeLook }) {
  const { icon, tone } = appLook(app);
  return <IconBadge icon={icon} tone={tone} size={size} look={look} />;
}

export function IconBadge({
  icon: Icon,
  tone,
  size = 'md',
  look = 'full',
}: {
  icon: LucideIcon;
  tone?: Tone;
  size?: BadgeSize;
  look?: BadgeLook;
}) {
  return (
    <span className={`hh-badge hh-badge--${size} hh-badge--${look}`} data-tone={tone} aria-hidden="true">
      <Icon />
    </span>
  );
}

/** Round picture of a person: their initials on a colour. Decorative: show the name next to it. */
export function Avatar({
  name,
  initials,
  tone = 'stone',
  size = 'md',
  quiet,
}: {
  name: string;
  initials?: string | null;
  tone?: Tone;
  size?: 'sm' | 'md' | 'lg';
  /** Pale, for people who are not active. */
  quiet?: boolean;
}) {
  const text =
    initials ||
    name
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join('');
  return (
    <span
      className={`hh-avatar hh-avatar--${size}${quiet ? ' hh-avatar--soft' : ''}`}
      data-tone={tone}
      data-long={text.length > 2 || undefined}
      aria-hidden="true"
    >
      {text}
    </span>
  );
}

/** Small coloured label, with an optional icon. */
export function Chip({ icon: Icon, tone, title, children }: { icon?: LucideIcon; tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <span className={`hh-chip${tone ? ' hh-chip--tone' : ''}`} data-tone={tone} title={title}>
      {Icon && <Icon aria-hidden="true" />}
      <span className="hh-text">{children}</span>
    </span>
  );
}

/** The Hub's logo (core/design/logo.ts). Decorative: the name is always next to it. */
export function HubMark() {
  return <img className="hh-mark" src={LOGO} alt="" width="36" height="36" />;
}
