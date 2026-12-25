/**
 * A box office under load. Pure logic, no DOM and no clock of its own, so it can be
 * tested and replayed: the same seed and the same calls always give the same sale.
 *
 * Every buyer sends one request. A free worker reads which seats are open, takes some
 * time, then writes the sale. With the lock off, two workers can read the same open seat
 * and both write it, which is exactly how real seats get sold twice.
 */
export interface SaleConfig {
  readonly buyers: number;
  readonly seats: number;
  readonly servers: number;
  readonly lock: boolean;
  readonly seed: number;
}

export type Outcome = 'sold' | 'double' | 'soldOut' | 'gaveUp';

export type SaleEvent =
  | { readonly type: 'assigned'; readonly server: number }
  | { readonly type: 'done'; readonly server: number; readonly outcome: Exclude<Outcome, 'gaveUp'> }
  | { readonly type: 'gaveUp' }
  | { readonly type: 'moved'; readonly server: number };

export interface SaleStats {
  readonly now: number;
  readonly waiting: number;
  readonly sold: number;
  readonly double: number;
  readonly soldOut: number;
  readonly gaveUp: number;
  readonly moved: number;
  readonly p95: number;
  readonly finished: boolean;
}

export const WORKERS = 4;
export const PATIENCE_MS = 3000;
const RUSH_MS = 1000;
const SALE_MS = 40;
const REJECT_MS = 8;
const FRONT_ROWS = 12;

interface Request { readonly at: number }
interface Job { readonly request: Request; readonly server: number; readonly seat: number | null; readonly doneAt: number }

export function randomFrom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Sale {
  /** How many times each seat has been sold. */
  readonly tickets: Uint8Array;
  private readonly random: () => number;
  private readonly arrivals: Request[];
  private readonly power: boolean[];
  private readonly held = new Set<number>();
  private readonly waits: number[] = [];
  private queue: Request[] = [];
  private jobs: Job[] = [];
  private nextArrival = 0;
  private now = 0;
  private moved = 0;
  private readonly count: Record<Outcome, number> = { sold: 0, double: 0, soldOut: 0, gaveUp: 0 };

  constructor(private readonly config: SaleConfig, private readonly emit: (event: SaleEvent) => void = () => {}) {
    for (const key of ['buyers', 'seats', 'servers'] as const) {
      if (!Number.isInteger(config[key]) || config[key] < 1) throw new RangeError(`${key} must be a positive whole number`);
    }
    this.random = randomFrom(config.seed);
    this.tickets = new Uint8Array(config.seats);
    this.power = new Array<boolean>(config.servers).fill(true);
    // Most people press the button early, so arrivals bunch up at the start.
    this.arrivals = Array.from({ length: config.buyers }, () => ({ at: this.random() ** 2 * RUSH_MS })).sort((a, b) => a.at - b.at);
  }

  /** Cutting the power sends unfinished requests back to the front of the queue. */
  setPower(server: number, on: boolean): void {
    if (this.power[server] === undefined) throw new RangeError(`No server ${server}`);
    this.power[server] = on;
    if (on) return;
    const lost = this.jobs.filter((job) => job.server === server);
    this.jobs = this.jobs.filter((job) => job.server !== server);
    for (const job of lost) {
      if (job.seat !== null) this.held.delete(job.seat);
      this.moved++;
      this.emit({ type: 'moved', server });
    }
    this.queue = [...lost.map((job) => job.request), ...this.queue];
  }

  advance(ms: number): void {
    for (let i = 0; i < ms && !this.finished; i++) this.tick();
  }

  get stats(): SaleStats {
    const { sold, double, soldOut, gaveUp } = this.count;
    const sorted = this.waits.toSorted((a, b) => a - b);
    return {
      now: this.now, waiting: this.queue.length, sold, double, soldOut, gaveUp, moved: this.moved,
      p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
      finished: this.finished,
    };
  }

  private get finished(): boolean {
    const { sold, double, soldOut, gaveUp } = this.count;
    return sold + double + soldOut + gaveUp === this.config.buyers;
  }

  private tick(): void {
    this.now++;
    for (let r = this.arrivals[this.nextArrival]; r && r.at <= this.now; r = this.arrivals[++this.nextArrival]) this.queue.push(r);

    const done = this.jobs.filter((job) => job.doneAt <= this.now);
    this.jobs = this.jobs.filter((job) => job.doneAt > this.now);
    for (const job of done) this.finish(job);

    while (this.queue[0] && this.now - this.queue[0].at > PATIENCE_MS) {
      this.queue.shift();
      this.count.gaveUp++;
      this.emit({ type: 'gaveUp' });
    }
    this.assign();
  }

  private assign(): void {
    while (this.queue.length > 0) {
      const server = this.leastBusy();
      if (server === null) return;
      const open: number[] = [];
      for (let s = 0; s < this.tickets.length && open.length < FRONT_ROWS; s++) {
        if (this.tickets[s] === 0 && !this.held.has(s)) open.push(s);
      }
      const seat = open[Math.floor(this.random() * open.length)] ?? null;
      // Every open seat is held by someone mid-purchase: wait and see if one comes back.
      if (seat === null && this.held.size > 0) return;
      const request = this.queue.shift();
      if (!request) return;
      if (seat !== null && this.config.lock) this.held.add(seat);
      const work = seat === null ? REJECT_MS : SALE_MS * (0.7 + 0.6 * this.random());
      this.jobs.push({ request, server, seat, doneAt: this.now + work });
      this.emit({ type: 'assigned', server });
    }
  }

  private finish(job: Job): void {
    let outcome: Exclude<Outcome, 'gaveUp'> = 'soldOut';
    if (job.seat !== null) {
      this.held.delete(job.seat);
      const before = this.tickets[job.seat] ?? 0;
      this.tickets[job.seat] = before + 1;
      outcome = before === 0 ? 'sold' : 'double';
    }
    this.count[outcome]++;
    this.waits.push(this.now - job.request.at);
    this.emit({ type: 'done', server: job.server, outcome });
  }

  private leastBusy(): number | null {
    const load: number[] = this.power.map((on) => (on ? 0 : WORKERS));
    for (const job of this.jobs) load[job.server] = (load[job.server] ?? 0) + 1;
    const least = Math.min(...load);
    return least >= WORKERS ? null : load.indexOf(least);
  }
}
