import { today } from 'core/data';

let day: string | null = today();
let justSaved = false;

/** The day of the last parcel entered while the app is open: the next one often came with it. */
export const parcelDay = () => day;

export function parcelSaved(on: string | null) {
  day = on;
  justSaved = true;
}

/** True once after a parcel was saved. */
export function afterParcel(): boolean {
  const was = justSaved;
  justSaved = false;
  return was;
}
