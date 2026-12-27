import type { SampleEventKind, SampleStatus } from 'core/data';
import type { Tone } from 'core/ui';
import { Archive, Ban, MapPin, PackageCheck, PackageOpen, Refrigerator, Scissors, Send, Snowflake, TestTubes, Truck, type LucideIcon } from 'core/ui/icons';

export interface StatusLook {
  label: string;
  tone: Tone;
  icon: LucideIcon;
}

/** In the order things happen; also the order of the counts and filters. */
export const STATUS_LOOKS: Record<SampleStatus, StatusLook> = {
  planned: { label: 'To send', tone: 'brown', icon: PackageOpen },
  sent: { label: 'At the site', tone: 'amber', icon: MapPin },
  received: { label: 'In the lab', tone: 'green', icon: Snowflake },
  extracted: { label: 'Extracted', tone: 'violet', icon: TestTubes },
  shipped: { label: 'Shipped out', tone: 'cyan', icon: Send },
  archived: { label: 'Archived', tone: 'blue', icon: Archive },
  not_received: { label: 'Not received', tone: 'coral', icon: Ban },
};
export const STATUSES = Object.keys(STATUS_LOOKS) as SampleStatus[];

export const EVENT_LOOKS: Record<SampleEventKind, { tone: Tone; icon: LucideIcon }> = {
  sent: { tone: 'amber', icon: Truck },
  received: { tone: 'green', icon: PackageCheck },
  extracted: { tone: 'violet', icon: TestTubes },
  portion_taken: { tone: 'pink', icon: Scissors },
  moved: { tone: 'green', icon: Refrigerator },
  shipped: { tone: 'cyan', icon: Send },
  archived: { tone: 'blue', icon: Archive },
  not_received: { tone: 'coral', icon: Ban },
};

/** The same colours as in the GAPS Calendar. */
const SAMPLER_TONES: Record<string, Tone> = { PUF: 'amber', SIP: 'blue', PUFmetal: 'green' };
export const samplerTone = (sampler: string): Tone => SAMPLER_TONES[sampler] ?? 'violet';
