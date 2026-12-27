import { Button, Dialog, Pick } from 'core/ui';
import { Check, Users } from 'core/ui/icons';
import { useLab } from './context';
import { DayPick } from './parts';

/** For a shared tablet, or for copying from paper: the name and day of what is ticked. */
export function WhoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { who, setWho, staff } = useLab();
  return (
    <Dialog open={open} onClose={onClose} title="Who and when" icon={Users}>
      <p className="hh-muted">Goes with everything you tick from now on, until tomorrow.</p>
      <div className="ex-people" role="group" aria-label="Who">
        {staff.map((p) => (
          <Pick key={p.id} on={p.id === who.person_id} onClick={() => setWho({ person_id: p.id })}>
            {p.full_name}
          </Pick>
        ))}
      </div>
      <DayPick label="Day" day={who.done_on} near="before" onChange={(done_on) => setWho({ done_on })} />
      <div className="hh-row hh-row--end">
        <Button kind="primary" icon={Check} onClick={onClose}>
          Done
        </Button>
      </div>
    </Dialog>
  );
}
