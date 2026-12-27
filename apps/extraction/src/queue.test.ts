import { describe, expect, it } from 'vitest';
import type { BatchEntry, EntryValues } from 'core/data';
import { adopt, boxKey, decide, EMPTY, markTried, mergeRows, overlay, payload, put, settle, toSend, type Box, type Queue } from './queue';

const box = (item: string | null, step = 's1'): Box => ({ batch_id: 'b', item_id: item, step_id: step });
const done = (more: Partial<EntryValues> = {}): EntryValues => ({ ...EMPTY, result: 'done', done_on: '2026-05-04', person_id: 'me', ...more });
const row = (b: Box, values: EntryValues, updated_at = '2026-05-04T10:00:00.1+00:00', by = 'me'): BatchEntry => ({
  id: boxKey(b), ...b, ...values, not_kept: null, needs_review: false, created_at: updated_at, created_by: by, updated_at, updated_by: by,
});
const none: Queue = new Map();
const key = boxKey(box('1'));

describe('entering', () => {
  it('waits to be sent, and shows at once', () => {
    const q = put(none, box('1'), done(), null, 't1');
    expect(toSend(q)).toHaveLength(1);
    expect(overlay([], q).get(key)?.values.result).toBe('done');
    expect(payload(q.get(key)!)).toMatchObject({ entry: { batch_id: 'b', item_id: '1', step_id: 's1', result: 'done' }, base: null });
  });

  it('keeps one entry per box, on top of what the database had first', () => {
    const saved = done({ volume_ul: 100 });
    let q = put(none, box('1'), done({ volume_ul: 90 }), saved, 't1');
    q = put(q, box('1'), done({ volume_ul: 80 }), saved, 't2');
    expect(q.size).toBe(1);
    expect(q.get(key)).toMatchObject({ values: { volume_ul: 80 }, base: { volume_ul: 100 }, rev: 2 });
  });

  it('forgets a tick that was taken back before it was sent', () => {
    let q = put(none, box('1'), done(), null, 't1');
    q = put(q, box('1'), EMPTY, null, 't2');
    expect(q.size).toBe(0);
  });

  it('but sends the taking back when the tick may have arrived', () => {
    let q = markTried(put(none, box('1'), done(), null, 't1'), [key]);
    q = put(q, box('1'), EMPTY, null, 't2');
    expect(toSend(q).map((w) => w.values.result)).toEqual([null]);
  });

  it('shows a saved box as empty when it was taken back here', () => {
    const q = put(none, box('1'), EMPTY, done(), 't1');
    expect(overlay([row(box('1'), done())], q).has(key)).toBe(false);
  });

  it('sends in the order it was entered', () => {
    let q = put(none, box('2'), done(), null, 't2');
    q = put(q, box('1'), done(), null, 't1');
    expect(toSend(q).map((w) => w.box.item_id)).toEqual(['1', '2']);
  });
});

describe('answers', () => {
  const one = put(none, box('1'), done({ volume_ul: 50 }), null, 't1');
  const sent = toSend(one);

  it('removes what is saved', () => {
    expect(settle(one, sent, [{ status: 'saved', row: row(box('1'), done({ volume_ul: 50 })) }]).size).toBe(0);
  });

  it('keeps a change made while sending, now on top of what was saved', () => {
    const changed = put(markTried(one, [key]), box('1'), done({ volume_ul: 60 }), null, 't2');
    const q = settle(changed, sent, [{ status: 'saved', row: row(box('1'), done({ volume_ul: 50 })) }]);
    expect(q.get(key)).toMatchObject({ values: { volume_ul: 60 }, base: { volume_ul: 50 }, tried: false, state: 'waiting' });
  });

  it('sends the taking back when a tick was taken back while sending', () => {
    const changed = put(markTried(one, [key]), box('1'), EMPTY, null, 't2');
    const q = settle(changed, sent, [{ status: 'saved', row: row(box('1'), done({ volume_ul: 50 })) }]);
    expect(toSend(q).map((w) => w.values.result)).toEqual([null]);
  });

  it('stops at a reason, without holding up the others', () => {
    const two = put(one, box('2'), done(), null, 't2');
    const q = settle(two, toSend(two), [{ status: 'refused', error: 'no' }, { status: 'saved', row: row(box('2'), done()) }]);
    expect([...q.values()].map((w) => [w.state, w.error])).toEqual([['refused', 'no']]);
    expect(toSend(q)).toHaveLength(0);
  });

  it('sends again when asked, or when there was no answer', () => {
    expect(toSend(settle(one, sent, [{ status: 'again' }]))).toHaveLength(1);
    expect(toSend(settle(one, sent, []))).toHaveLength(1);
  });

  it('changing a refused entry sends it again', () => {
    const q = settle(one, sent, [{ status: 'refused', error: 'no' }]);
    expect(toSend(put(q, box('1'), done({ volume_ul: 10 }), null, 't3'))).toHaveLength(1);
  });
});

describe('two people and the same box', () => {
  const mine = put(none, box('1'), done({ volume_ul: 50 }), null, 't1');
  const theirs = row(box('1'), done({ volume_ul: 60, person_id: 'you' }), undefined, 'you');
  const clash = settle(mine, toSend(mine), [{ status: 'clash', row: theirs }]);

  it('waits for a decision, and still shows mine', () => {
    expect(toSend(clash)).toHaveLength(0);
    expect(overlay([theirs], clash).get(key)).toMatchObject({ values: { volume_ul: 50 }, waiting: { state: 'clash', theirs: { volume_ul: 60 } } });
  });

  it('mine: sent as a change of theirs', () => {
    expect(payload(toSend(decide(clash, key, 'mine', 't2'))[0]!)).toMatchObject({ entry: { volume_ul: 50 }, base: { volume_ul: 60 }, not_kept: null });
  });

  it('theirs: sent as it is, with mine on record', () => {
    expect(payload(toSend(decide(clash, key, 'theirs', 't2'))[0]!)).toMatchObject({
      entry: { volume_ul: 60, person_id: 'you' }, base: { volume_ul: 60 }, not_kept: { volume_ul: 50 },
    });
  });

  it('a decision that is not needed changes nothing', () => {
    expect(decide(mine, key, 'mine', 't2')).toBe(mine);
  });
});

describe('what was known before', () => {
  it('a late answer never replaces a newer one', () => {
    const newer = row(box('1'), done({ volume_ul: 2 }), '2026-05-04T10:00:00.25+00:00');
    const older = row(box('1'), done({ volume_ul: 1 }), '2026-05-04T10:00:00+00:00');
    const known = mergeRows(new Map(), [newer]);
    expect(mergeRows(known, [older]).get(key)?.volume_ul).toBe(2);
    expect(mergeRows(new Map([[key, older]]), [newer]).get(key)?.volume_ul).toBe(2);
  });

  it('takes over what a closed window left, the newest of each box', () => {
    const old = [...put(none, box('1'), done({ volume_ul: 1 }), null, 't1').values()];
    const now = put(none, box('1'), done({ volume_ul: 2 }), null, 't2');
    expect(adopt(now, old).get(key)?.values.volume_ul).toBe(2);
    expect(adopt(none, [...old, ...now.values()]).get(key)?.values.volume_ul).toBe(2);
  });
});
