import { useState } from 'react';
import { Button, Pick, Segmented } from 'core/ui';
import { TriangleAlert, type LucideIcon } from 'core/ui/icons';
import { useBank } from './bank';
import { letterAfter, nextLetter, sampleCode, type Lettered, type SamplePlace } from './logic';
import { samplerTone } from './looks';
import { YearStepper } from './parts';

/**
 * Sampler, kind, quarter and year of one sample of a site, with the code that follows. If
 * a sample is there already it says so, and gives the new one the next letter.
 */
export function PlaceForm({
  start,
  existing,
  own,
  action,
  icon,
  onSave,
}: {
  start: SamplePlace;
  existing: Lettered[];
  /** When correcting one: the letter it has now, null for none. */
  own?: string | null;
  action: string;
  icon: LucideIcon;
  onSave: (place: SamplePlace, replicate: string | null) => void | Promise<void>;
}) {
  const { samplers, site } = useBank();
  const [place, setPlace] = useState(start);
  const letter = own === undefined ? nextLetter(existing, place) : letterAfter(existing, place, own);
  const at = site(place.site_id);
  if (!at) return null;
  return (
    <div className="sb-form">
      <Segmented
        tinted
        label="Sampler"
        value={place.sampler}
        onChange={(sampler) => setPlace({ ...place, sampler })}
        options={samplers.map((s) => ({ value: s, label: s, tone: samplerTone(s) }))}
      />
      <Segmented
        label="Kind"
        value={place.kind}
        onChange={(kind) => setPlace({ ...place, kind })}
        options={[
          { value: 'sample', label: 'Sample', tone: 'blue' },
          { value: 'field_blank', label: 'Field blank', tone: 'blue' },
        ]}
      />
      <div className="sb-bar">
        {[1, 2, 3, 4].map((q) => (
          <Pick key={q} on={place.quarter === q} onClick={() => setPlace({ ...place, quarter: q })}>
            Q{q}
          </Pick>
        ))}
        <YearStepper year={place.year} onChange={(year) => setPlace({ ...place, year })} />
      </div>
      {letter !== null && letter !== (own ?? null) && (
        <p className="sb-warn">
          <TriangleAlert aria-hidden="true" />
          {letter ? `There is one already, so this one gets the letter ${letter}.` : 'There are 26 of these already.'}
        </p>
      )}
      <div className="hh-row sb-ends">
        <strong className="sb-code">{sampleCode(place, at, letter ?? null)}</strong>
        <Button kind="primary" icon={icon} disabled={letter === undefined} onClick={() => void onSave(place, letter ?? null)}>
          {action}
        </Button>
      </div>
    </div>
  );
}
