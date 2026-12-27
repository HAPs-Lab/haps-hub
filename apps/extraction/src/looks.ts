import type { StepKind } from 'core/data';
import type { Tone } from 'core/ui';
import { Check, Droplet, Flame, type LucideIcon } from 'core/ui/icons';

export const STEP_ICONS: Record<StepKind, LucideIcon> = { check: Check, standard: Droplet, ase: Flame };

const SAMPLER_TONES: Record<string, Tone> = { PUF: 'amber', SIP: 'blue', PUFmetal: 'green' };
/** The same colours as in the GAPS Calendar and the Sample Bank. */
export const samplerTone = (sampler: string): Tone => SAMPLER_TONES[sampler] ?? 'violet';
