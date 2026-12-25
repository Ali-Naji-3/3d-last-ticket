/**
 * The film's clock. `f` is film position: the whole part is the chapter,
 * the fraction is how far through it the viewer has scrolled.
 */
export const CHAPTERS = ['tap', 'radio', 'ocean', 'desk', 'checks', 'seat', 'back', 'control'] as const;
export type Chapter = (typeof CHAPTERS)[number];

export interface Leg {
  readonly name: string;
  readonly ms: number;
  /** Film positions at which this leg starts and ends. */
  readonly from: number;
  readonly to: number;
}

/** Typical figures for a 6,000 km crossing over a connection that is already open. */
export const LEGS: readonly Leg[] = [
  { name: 'Phone', ms: 4, from: 0.3, to: 0.5 },
  { name: 'Radio', ms: 15, from: 0.5, to: 1.5 },
  { name: 'Land', ms: 5, from: 1.5, to: 2.12 },
  { name: 'Ocean', ms: 30, from: 2.12, to: 2.92 },
  { name: 'Desk', ms: 1, from: 2.92, to: 3.95 },
  { name: 'Checks', ms: 10, from: 4.05, to: 4.95 },
  { name: 'Seat', ms: 6, from: 5.08, to: 5.62 },
  { name: 'Way home', ms: 51, from: 6.02, to: 6.8 },
  { name: 'Screen', ms: 6, from: 6.8, to: 6.92 },
];

export const TOTAL_MS = LEGS.reduce((sum, leg) => sum + leg.ms, 0);

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const span = (v: number, a: number, b: number): number => clamp((v - a) / (b - a));
export const smooth = (v: number, a = 0, b = 1): number => {
  const t = span(v, a, b);
  return t * t * (3 - 2 * t);
};

/** Milliseconds on the clock at film position f. */
export function msAt(f: number): number {
  return LEGS.reduce((sum, leg) => sum + leg.ms * span(f, leg.from, leg.to), 0);
}

/** Index of the leg the request is on, or the last one finished between two legs. */
export function legAt(f: number): number {
  const next = LEGS.findIndex((leg) => f < leg.to);
  return next === -1 ? LEGS.length - 1 : next;
}
