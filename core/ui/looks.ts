import type { AppRole } from '../data/models';
import {
  AppWindow,
  BadgeCheck,
  BookOpen,
  Boxes,
  CalendarDays,
  Eye,
  FlaskConical,
  Globe2,
  MapPin,
  Pencil,
  TestTubes,
  Users,
  Wind,
  type LucideIcon,
} from './icons';

/** Colour families defined in core/design/tokens.css (data-tone="..."). */
export type Tone =
  | 'teal'
  | 'blue'
  | 'violet'
  | 'pink'
  | 'orange'
  | 'lime'
  | 'coral'
  | 'amber'
  | 'green'
  | 'cyan'
  | 'red'
  | 'ink'
  | 'brown'
  | 'stone';

export interface Look {
  icon: LucideIcon;
  tone: Tone;
}

/** Icon and colour of each app, by its key in the apps table. Red is kept for deleting. */
const APP_LOOKS: Record<string, Look> = {
  people: { icon: Users, tone: 'orange' },
  sites: { icon: MapPin, tone: 'green' },
  calendar: { icon: CalendarDays, tone: 'amber' },
  standards: { icon: FlaskConical, tone: 'pink' },
  'sample-bank': { icon: Boxes, tone: 'blue' },
  extraction: { icon: TestTubes, tone: 'violet' },
  'air-volume': { icon: Wind, tone: 'cyan' },
  publications: { icon: BookOpen, tone: 'lime' },
  'gaps-globe': { icon: Globe2, tone: 'coral' },
};

export function appLook(key: string): Look {
  return APP_LOOKS[key] ?? { icon: AppWindow, tone: 'teal' };
}

/** Name, icon and colour of each role, from least to most rights. */
export const ROLE_LOOKS: Record<AppRole, Look & { label: string; does: string }> = {
  viewer: { label: 'Viewer', icon: Eye, tone: 'blue', does: 'Can view' },
  contributor: { label: 'Contributor', icon: Pencil, tone: 'amber', does: 'Can add and edit, with approval' },
  editor: { label: 'Editor', icon: BadgeCheck, tone: 'green', does: 'Can edit and approve' },
};
