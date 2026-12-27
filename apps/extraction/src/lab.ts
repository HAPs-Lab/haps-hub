/**
 * What this app knows and what waits to be sent, for all its screens. It starts with the
 * copies on the device, brings them up to date when there is a connection, and sends
 * entries as soon as it can. The rules of the queue are in queue.ts.
 */
import { friendlyError, isNoConnection, supabase, type BatchEntry, type BatchSample, type EntryValues, type ExtractionBatch } from 'core/data';
import { fetchBatch, fetchLists, fetchOpenBatches, sendEntries, type BatchData, type Lists } from './data';
import { clearCopies, readCopy, readWaiting, writeCopy, writeWaiting } from './db';
import { adopt, boxKey, decide, discard, markTried, mergeRows, put, settle, toSend, type Box, type Queue, type Waiting } from './queue';

/** Sent in parts, so that one request never gets too big. */
const PART = 60;
const EVERY_MS = 15_000;
const REFRESH_MS = 60_000;

export interface LabState {
  /** Null until there is something to show. */
  lists: Lists | null;
  /** Open batches, and finished ones that were opened. */
  batches: ReadonlyMap<string, ExtractionBatch>;
  items: ReadonlyMap<string, BatchSample[]>;
  rows: ReadonlyMap<string, BatchEntry>;
  queue: Queue;
  online: boolean;
  /** The sign-in ran out: entries wait until the person signs in again. */
  signedOut: boolean;
  /** The device refuses to keep things (a private window, or no room). */
  cannotKeep: boolean;
  /** Why the last attempt to load or send did not work, unless there is no connection. */
  error: string | null;
}

const START: LabState = {
  lists: null, batches: new Map(), items: new Map(), rows: new Map(), queue: new Map(),
  online: true, signedOut: false, cannotKeep: false, error: null,
};

export class Lab {
  private state = START;
  private listeners = new Set<() => void>();
  /** Changes to the waiting entries are written one after the other. */
  private writing: Promise<unknown> = Promise.resolve();
  /** Off after signing out: from then on nothing is sent, or it would go under the next person's name. */
  private running = false;
  /** Off when signing out, so that a late answer does not leave a copy behind. */
  private keeping = true;
  private sending = false;
  private sendTimer = 0;
  private timers: number[] = [];
  private release: (() => void) | null = null;
  private refreshed = 0;
  private refreshing: Promise<void> | null = null;
  /** Finished batches on the screen, kept up to date too. */
  private watched = new Set<string>();
  /** Other windows with entries that this one takes over when they are gone. */
  private awaited = new Set<string>();
  private readonly window = crypto.randomUUID();

  constructor(readonly me: string) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  get = () => this.state;
  private set(change: Partial<LabState>) {
    this.state = { ...this.state, ...change };
    for (const l of this.listeners) l();
  }

  // ---------- Starting and stopping ----------

  start = () => {
    this.running = true;
    void this.wake();
    window.addEventListener('online', this.onOnline);
    window.addEventListener('offline', this.onOffline);
    document.addEventListener('visibilitychange', this.onVisible);
    this.timers = [window.setInterval(this.tick, EVERY_MS)];
    if (!navigator.onLine) this.set({ online: false });
    return () => {
      this.running = false;
      clearTimeout(this.sendTimer);
      window.removeEventListener('online', this.onOnline);
      window.removeEventListener('offline', this.onOffline);
      document.removeEventListener('visibilitychange', this.onVisible);
      this.timers.forEach((t) => clearInterval(t));
      this.release?.();
      this.release = null;
    };
  };

  private onOnline = () => {
    this.set({ online: true });
    void this.send().then(() => this.refresh());
  };
  private onOffline = () => this.set({ online: false });
  private onVisible = () => {
    if (document.visibilityState === 'visible') this.tick();
  };
  private tick = () => {
    void this.adoptLeft().catch(() => undefined);
    if (toSend(this.state.queue).length) void this.send();
    if (document.visibilityState === 'visible' && Date.now() - this.refreshed > REFRESH_MS) void this.refresh();
  };

  private async wake() {
    try {
      this.holdWindow();
      await clearCopies(this.me);
      const [lists, batches] = await Promise.all([readCopy<Lists>(this.me, 'lists'), readCopy<BatchData>(this.me, 'batches')]);
      // What the network brought meanwhile is newer.
      if (lists && !this.state.lists) this.set({ lists });
      if (batches && !this.refreshed) this.takeIn(batches, true);
      await this.adoptLeft();
    } catch {
      this.set({ cannotKeep: true });
    }
    await this.send();
    await this.refresh();
  }

  /** A lock with the name of this window tells the others that it is still there. */
  private holdWindow() {
    // Made before asking, so that stopping before the lock is there lets go of it too.
    const until = new Promise<void>((resolve) => (this.release = resolve));
    void navigator.locks?.request(`haps-extraction/${this.window}`, () => until);
  }

  /**
   * Entries of other windows of this app, once those are closed: each window holds a lock
   * with its name, so getting that lock means that the window is gone. A window that is
   * just being closed or loaded again may take a moment to let go.
   */
  private async adoptLeft() {
    const windows = new Set((await readWaiting(this.me)).map((w) => w.window));
    for (const name of windows) {
      if (name === this.window || this.awaited.has(name)) continue;
      this.awaited.add(name);
      const take = () => this.takeOver(name);
      if (navigator.locks) void navigator.locks.request(`haps-extraction/${name}`, take).finally(() => this.awaited.delete(name));
      else await take();
    }
  }

  private async takeOver(name: string) {
    if (!this.running) return;
    // Another window may have taken them over in the meantime.
    const left = (await readWaiting(this.me)).filter((w) => w.window === name).map((w) => w.waiting);
    if (!left.length) return;
    this.setQueue(adopt(this.state.queue, left));
    await this.writing;
    await writeWaiting(this.me, name, [], left.map((w) => w.key));
    this.sendSoon();
  }

  // ---------- Up to date ----------

  /** Asks for everything again. Resolves when done, also without a connection. */
  refresh = (): Promise<void> => {
    if (!this.running) return Promise.resolve();
    this.refreshing ??= this.load().finally(() => (this.refreshing = null));
    return this.refreshing;
  };

  private async load() {
    try {
      if (!(await this.maySend())) return;
      const [lists, open, ...others] = await Promise.all([fetchLists(), fetchOpenBatches(), ...[...this.watched].map(fetchBatch)]);
      this.refreshed = Date.now();
      this.set({ lists, online: true, error: null });
      const all = { batches: [...open.batches], items: [...open.items], entries: [...open.entries] };
      for (const o of others) {
        if (all.batches.some((b) => b.id === o.batches[0]?.id)) continue;
        all.batches.push(...o.batches);
        all.items.push(...o.items);
        all.entries.push(...o.entries);
      }
      this.takeIn(all, true);
      if (this.keeping) await writeCopy(this.me, 'lists', lists).catch(() => this.set({ cannotKeep: true }));
      await this.keepBatches();
    } catch (e) {
      this.failed(e);
    }
  }

  /** `whole`: these are all the batches there are to show; others are gone. */
  private takeIn(data: BatchData, whole: boolean) {
    const batches = new Map(whole ? [] : this.state.batches);
    const items = new Map(whole ? [] : this.state.items);
    for (const b of data.batches) batches.set(b.id, b);
    for (const b of data.batches) items.set(b.id, data.items.filter((i) => i.batch_id === b.id).sort((x, y) => x.position - y.position));
    this.set({ batches, items, rows: mergeRows(this.state.rows, data.entries) });
  }

  /** The open batches as they are now, for opening the app without a connection. */
  private async keepBatches() {
    if (!this.keeping) return;
    const { batches, items, rows } = this.state;
    const open = [...batches.values()].filter((b) => !b.finished_on);
    const ids = new Set(open.map((b) => b.id));
    const copy: BatchData = { batches: open, items: open.flatMap((b) => items.get(b.id) ?? []), entries: [...rows.values()].filter((r) => ids.has(r.batch_id)) };
    await writeCopy(this.me, 'batches', copy).catch(() => this.set({ cannotKeep: true }));
  }

  /** Shows a batch that is not among the open ones. Throws when it cannot be read. */
  watch = async (id: string) => {
    this.watched.add(id);
    if (this.state.batches.has(id)) return;
    this.takeIn(await fetchBatch(id), false);
  };
  unwatch = (id: string) => void this.watched.delete(id);

  private failed(e: unknown) {
    if (isNoConnection(e) || !navigator.onLine) this.set({ online: false });
    else this.set({ online: true, error: friendlyError(e) });
  }

  // ---------- Entries ----------

  private setQueue(queue: Queue) {
    const before = this.state.queue;
    const changed = [...queue.values()].filter((w) => before.get(w.key) !== w);
    const gone = [...before.keys()].filter((k) => !queue.has(k));
    this.set({ queue });
    if (!changed.length && !gone.length) return;
    this.writing = this.writing
      .then(() => writeWaiting(this.me, this.window, changed, gone))
      .catch(() => this.set({ cannotKeep: true }));
  }

  /** Fills in, changes or empties boxes. They show at once and are sent right after. */
  enter = (entries: { box: Box; values: EntryValues }[]) => {
    let { queue } = this.state;
    // One moment for all of them, a little apart so that their order stays.
    const now = Date.now();
    entries.forEach(({ box, values }, i) => {
      queue = put(queue, box, values, this.state.rows.get(boxKey(box)), new Date(now + i).toISOString());
    });
    this.setQueue(queue);
    void navigator.storage?.persist?.().catch(() => undefined);
    this.sendSoon();
  };

  decide = (key: string, right: 'mine' | 'theirs') => {
    this.setQueue(decide(this.state.queue, key, right, new Date().toISOString()));
    this.sendSoon();
  };
  discard = (key: string) => this.setQueue(discard(this.state.queue, key));

  private sendSoon() {
    clearTimeout(this.sendTimer);
    this.sendTimer = window.setTimeout(() => void this.send(), 250);
  }

  /** False without a usable sign-in: anything asked now would be refused, not lost. */
  private async maySend(): Promise<boolean> {
    if (!navigator.onLine) {
      this.set({ online: false });
      return false;
    }
    const { data, error } = await supabase.auth.getSession();
    if (data.session) {
      if (this.state.signedOut) this.set({ signedOut: false });
      return true;
    }
    if (error && isNoConnection(error)) this.set({ online: false });
    else this.set({ signedOut: true });
    return false;
  }

  send = async (): Promise<void> => {
    if (!this.running || this.sending || !toSend(this.state.queue).length) return;
    this.sending = true;
    try {
      if (!(await this.maySend())) return;
      // An entry may be asked to be sent again; not for ever.
      for (let round = 0; round < 20; round++) {
        const part: Waiting[] = toSend(this.state.queue).slice(0, PART);
        if (!part.length || !this.running) break;
        this.setQueue(markTried(this.state.queue, part.map((w) => w.key)));
        await this.writing;
        if (!this.running) break;
        const answers = await sendEntries(part);
        const saved = answers.flatMap((a) => (a.status === 'saved' || a.status === 'clash' ? [a.row] : []));
        this.set({ rows: mergeRows(this.state.rows, saved), online: true, error: null });
        // The copy first: once an entry stops waiting, it must be there.
        await this.keepBatches();
        this.setQueue(settle(this.state.queue, part, answers));
      }
    } catch (e) {
      this.failed(e);
    } finally {
      this.sending = false;
    }
  };

  /** Right before signing out: the copies go, and none is made any more. What waits stays. */
  leave = async () => {
    this.keeping = false;
    await Promise.all([this.writing, this.refreshing]);
    await clearCopies().catch(() => undefined);
  };
}
