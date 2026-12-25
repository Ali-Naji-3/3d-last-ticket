import { describe, expect, it } from 'vitest';
import { CHAPTERS, LEGS, TOTAL_MS, legAt, msAt } from '../src/story';

describe('the clock', () => {
  it('adds up to the figure in the headline', () => {
    expect(TOTAL_MS).toBe(128);
    expect(msAt(0)).toBe(0);
    expect(msAt(CHAPTERS.length)).toBe(TOTAL_MS);
  });

  it('never runs backwards and its legs never overlap', () => {
    for (let f = 0; f < CHAPTERS.length; f += 0.01) expect(msAt(f + 0.01)).toBeGreaterThanOrEqual(msAt(f));
    LEGS.slice(1).forEach((leg, i) => expect(leg.from).toBeGreaterThanOrEqual(LEGS[i]!.to));
  });

  it('crosses 6,000 km at the speed of light in glass', () => {
    const ocean = LEGS.find((leg) => leg.name === 'Ocean');
    expect(ocean?.ms).toBeCloseTo((6000 / 200_000) * 1000);
  });

  it('spends 16 ms deciding', () => {
    const deciding = LEGS.filter((leg) => leg.name === 'Checks' || leg.name === 'Seat');
    expect(deciding.reduce((sum, leg) => sum + leg.ms, 0)).toBe(16);
  });

  it('knows which leg the request is on', () => {
    expect(LEGS[legAt(2.5)]?.name).toBe('Ocean');
    expect(LEGS[legAt(5.3)]?.name).toBe('Seat');
  });
});
