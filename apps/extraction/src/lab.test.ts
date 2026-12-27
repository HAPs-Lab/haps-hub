import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BatchEntry, EntryValues, ExtractionBatch } from 'core/data';
import type { BatchData, Lists } from './data';
import type { Waiting } from './queue';
import { boxKey, EMPTY, type Box } from './queue';

// The device: one for all windows of a test.
const device = vi.hoisted(() => ({ copies: new Map<string, unknown>(), waiting: new Map<string, unknown>() }));
vi.mock('./db', () => ({
  readCopy: (p: string, n: string) => Promise.resolve(structuredClone(device.copies.get(`${p}/${n}`))),
  writeCopy: (p: string, n: string, v: unknown) => Promise.resolve(void device.copies.set(`${p}/${n}`, structuredClone(v))),
  clearCopies: (except?: string) => {
    for (const k of [...device.copies.keys()]) if (!except || !k.startsWith(`${except}/`)) device.copies.delete(k);
    return Promise.resolve();
  },
  readWaiting: (p: string) =>
    Promise.resolve([...device.waiting].filter(([k]) => k.startsWith(`${p}/`)).map(([k, waiting]) => ({ window: k.split('/')[1], waiting: structuredClone(waiting) }))),
  writeWaiting: (p: string, w: string, put: Waiting[], remove: string[]) => {
    for (const x of put) device.waiting.set(`${p}/${w}/${x.key}`, structuredClone(x));
    for (const k of remove) device.waiting.delete(`${p}/${w}/${k}`);
    return Promise.resolve();
  },
}));

// The database: remembers boxes; can be out of reach, or do its work and lose the answer.
const server = vi.hoisted(() => ({ mode: 'on' as 'on' | 'off' | 'lose', rows: new Map<string, unknown>(), saves: 0, clock: 0, session: true }));
const lost = () => Promise.reject(new TypeError('Failed to fetch'));
vi.mock('./data', () => ({
  fetchLists: () => (server.mode === 'on' ? Promise.resolve({ projects: [] } as unknown as Lists) : lost()),
  fetchOpenBatches: () => (server.mode === 'on' ? Promise.resolve(open()) : lost()),
  fetchBatch: () => Promise.resolve({ batches: [], items: [], entries: [] }),
  sendEntries: (list: Waiting[]) => {
    if (server.mode === 'off') return lost();
    const answers = list.map((w) => {
      const at = server.rows.get(w.key) as BatchEntry | undefined;
      if (at && JSON.stringify(pick(at)) === JSON.stringify(w.values)) return { status: 'saved', row: at };
      server.saves++;
      const row = { ...w.box, ...w.values, id: w.key, updated_at: `2026-12-27T10:00:${String(++server.clock).padStart(2, '0')}+00:00` };
      server.rows.set(w.key, row);
      return { status: 'saved', row };
    });
    return server.mode === 'lose' ? lost() : Promise.resolve(answers);
  },
}));
vi.mock('core/data', async (original) => ({
  ...(await original<object>()),
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: server.session ? {} : null }, error: null }) } },
}));

const pick = (row: BatchEntry): EntryValues => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, row[k as keyof EntryValues]])) as unknown as EntryValues;
const open = (): BatchData => ({
  batches: [{ id: 'b', finished_on: null } as ExtractionBatch],
  items: [],
  entries: [...server.rows.values()] as BatchEntry[],
});

/** Web Locks as in a browser: one holder per name, the others wait. */
class Locks {
  private last = new Map<string, Promise<unknown>>();
  request(name: string, work: () => unknown) {
    const next = (this.last.get(name) ?? Promise.resolve()).then(work);
    this.last.set(name, next.catch(() => undefined));
    return next;
  }
}

const { Lab } = await import('./lab');
const settleDown = () => vi.advanceTimersByTimeAsync(1_000);
const box = (item: string): Box => ({ batch_id: 'b', item_id: item, step_id: 's' });
const done: EntryValues = { ...EMPTY, result: 'done', done_on: '2026-12-27', person_id: 'me' };
const stops: (() => void)[] = [];
function openWindow(me = 'me') {
  const lab = new Lab(me);
  const stop = lab.start();
  stops.push(stop);
  return { lab, stop };
}

beforeEach(() => {
  vi.useFakeTimers();
  device.copies.clear();
  device.waiting.clear();
  server.rows.clear();
  Object.assign(server, { mode: 'on', saves: 0, clock: 0, session: true });
  const nothing = { addEventListener: () => undefined, removeEventListener: () => undefined };
  vi.stubGlobal('window', { ...nothing, setInterval, setTimeout });
  vi.stubGlobal('document', { ...nothing, visibilityState: 'visible' });
  vi.stubGlobal('navigator', { onLine: true, locks: new Locks() });
});
afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('with a connection', () => {
  it('sends right away, and leaves nothing waiting', async () => {
    const { lab } = openWindow();
    await settleDown();
    lab.enter([{ box: box('1'), values: done }]);
    expect(lab.get().queue.size).toBe(1);
    await settleDown();
    expect(lab.get().queue.size).toBe(0);
    expect(lab.get().rows.get(boxKey(box('1')))?.result).toBe('done');
    expect(device.waiting.size).toBe(0);
  });

  it('keeps what is saved in the copy for later, not only what was loaded', async () => {
    const { lab } = openWindow();
    await settleDown();
    lab.enter([{ box: box('1'), values: done }]);
    await settleDown();
    expect((device.copies.get('me/batches') as BatchData).entries).toHaveLength(1);
  });
});

describe('without a connection', () => {
  it('waits on the device, and goes out when the connection is back', async () => {
    const { lab } = openWindow();
    await settleDown();
    server.mode = 'off';
    lab.enter([{ box: box('1'), values: done }]);
    await settleDown();
    expect(lab.get()).toMatchObject({ online: false });
    expect(device.waiting.size).toBe(1);
    server.mode = 'on';
    await vi.advanceTimersByTimeAsync(16_000);
    expect(server.saves).toBe(1);
    expect(lab.get().queue.size).toBe(0);
    expect(lab.get().online).toBe(true);
  });

  it('starts with the copies and what was waiting', async () => {
    const first = openWindow();
    await settleDown();
    server.mode = 'off';
    first.lab.enter([{ box: box('1'), values: done }]);
    await settleDown();
    first.stop();
    const { lab } = openWindow();
    await settleDown();
    expect(lab.get().lists).not.toBeNull();
    expect(lab.get().batches.has('b')).toBe(true);
    expect(lab.get().queue.size).toBe(1);
  });

  it('saves once when an answer was lost', async () => {
    const { lab } = openWindow();
    await settleDown();
    server.mode = 'lose';
    lab.enter([{ box: box('1'), values: done }]);
    await settleDown();
    expect(server.saves).toBe(1);
    expect(lab.get().queue.size).toBe(1);
    server.mode = 'on';
    await vi.advanceTimersByTimeAsync(16_000);
    expect(server.saves).toBe(1);
    expect(lab.get().queue.size).toBe(0);
  });
});

describe('several windows and people', () => {
  it('leaves the entries of a window that is still open alone, and takes them over when it closes', async () => {
    server.mode = 'off';
    const first = openWindow();
    first.lab.enter([{ box: box('1'), values: done }]);
    await settleDown();
    const second = openWindow();
    await settleDown();
    expect(second.lab.get().queue.size).toBe(0);
    first.stop();
    await settleDown();
    expect(second.lab.get().queue.size).toBe(1);
    server.mode = 'on';
    await vi.advanceTimersByTimeAsync(16_000);
    expect(server.saves).toBe(1);
    expect(device.waiting.size).toBe(0);
  });

  it('lets go also when it was stopped and started at once', async () => {
    server.mode = 'off';
    const lab = new Lab('me');
    lab.start()();
    const stop = lab.start();
    lab.enter([{ box: box('1'), values: done }]);
    await settleDown();
    stop();
    const next = openWindow();
    await settleDown();
    expect(next.lab.get().queue.size).toBe(1);
  });

  it('after signing out the copies are gone, what waits stays, and nobody else gets it', async () => {
    const first = openWindow();
    await settleDown();
    server.mode = 'off';
    first.lab.enter([{ box: box('1'), values: done }]);
    await first.lab.leave();
    first.stop();
    expect(device.copies.size).toBe(0);
    expect(device.waiting.size).toBe(1);
    server.mode = 'on';
    const other = openWindow('you');
    await settleDown();
    expect(other.lab.get().queue.size).toBe(0);
    expect(server.saves).toBe(0);
    other.stop();
    openWindow('me');
    await settleDown();
    expect(server.saves).toBe(1);
    expect(device.waiting.size).toBe(0);
  });

  it('sends nothing without a sign-in, and says so', async () => {
    const { lab } = openWindow();
    await settleDown();
    server.session = false;
    lab.enter([{ box: box('1'), values: done }]);
    await settleDown();
    expect(lab.get()).toMatchObject({ signedOut: true });
    expect(lab.get().queue.size).toBe(1);
    expect(server.saves).toBe(0);
  });
});
