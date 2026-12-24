import { useState } from 'react';
import { useAuth } from 'core/auth';
import { canEdit } from 'core/data';
import { Notice, Skeleton } from 'core/ui';
import { emptyCurve, firstWish, toCurveDraft, type CurveDraft } from '../curveForm';
import { useRegister, type Register } from '../hooks';
import { today } from '../logic';
import { CurveCalculator } from './CurveCalculator';
import { CurveForm } from './CurveForm';

/** Add a curve (by hand, calculated or as a copy), or edit one. */
export function CurveFormPage({ id, start, fromId }: { id?: string; start?: string; fromId?: string }) {
  const { access } = useAuth();
  const { data, error } = useRegister();

  if (!canEdit(access, 'standards')) {
    return <Notice>You can see curves but not change them. Ask the Hub admin for the contributor role.</Notice>;
  }
  if (error && !data) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Skeleton rows={3} />;
  const wanted = id ?? fromId;
  const found = wanted ? data.curves.find((c) => c.id === wanted) : undefined;
  if (wanted && !found) return <Notice kind="error">This curve was not found.</Notice>;

  if (found) {
    return (
      <CurveForm
        register={data}
        curve={id ? found : undefined}
        title={id ? `Edit ${found.name}` : 'Make it again'}
        start={{ name: found.name, madeOn: id ? (found.prepared_on ?? '') : today(), notes: found.notes ?? '', draft: toCurveDraft(found, data) }}
        cancel={`#/curve/${found.id}`}
      />
    );
  }
  if (start === 'calculate') return <Calculated register={data} />;
  // The next curve is often like the last one, in size at least.
  const last = data.curves[0];
  const draft = emptyCurve(last?.levels.length, last && String(last.final_volume_ul));
  // Made before, perhaps long ago: no date is better than a wrong one.
  return <CurveForm register={data} title="Existing curve" start={{ name: '', madeOn: '', notes: '', draft }} cancel="#/curves" />;
}

/** What is wanted, then the same form as for any other curve with the volumes filled in. */
function Calculated({ register }: { register: Register }) {
  const [wish, setWish] = useState(() => firstWish(register.curves[0]));
  const [result, setResult] = useState<{ draft: CurveDraft; notes: string[] } | null>(null);
  if (!result) {
    return (
      <CurveCalculator
        register={register}
        wish={wish}
        onChange={setWish}
        onDone={(draft, notes) => {
          setResult({ draft, notes });
          window.scrollTo(0, 0);
        }}
      />
    );
  }
  const name = wish.natives.map((id) => register.standard(id)!.name).join(' + ');
  return (
    <CurveForm
      register={register}
      title="Suggested curve"
      suggested={result.notes}
      start={{ name, madeOn: today(), notes: '', draft: result.draft }}
      onBack={() => setResult(null)}
    />
  );
}
