import { describe, expect, it } from 'vitest';
import { PATIENCE_MS, Sale, type SaleConfig } from '../src/sim/sale';

const base: SaleConfig = { buyers: 1500, seats: 200, servers: 4, lock: true, seed: 7 };
const run = (config: Partial<SaleConfig> = {}): Sale => {
  const sale = new Sale({ ...base, ...config });
  sale.advance(60_000);
  return sale;
};

describe('Sale', () => {
  it('never sells a seat twice with the lock on', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const sale = run({ seed });
      expect(sale.stats.double).toBe(0);
      expect(Math.max(...sale.tickets)).toBe(1);
    }
  });

  it('sells seats twice with the lock off', () => {
    const { double, sold } = run({ lock: false }).stats;
    expect(double).toBeGreaterThan(0);
    expect(sold).toBe(200);
  });

  it('answers every buyer exactly once', () => {
    for (const config of [{}, { lock: false }, { servers: 1, buyers: 6000 }]) {
      const { sold, double, soldOut, gaveUp, finished } = run(config).stats;
      expect(sold + double + soldOut + gaveUp).toBe({ ...base, ...config }.buyers);
      expect(finished).toBe(true);
    }
  });

  it('moves requests off a machine that loses power, without losing or repeating one', () => {
    const sale = new Sale(base);
    sale.advance(120);
    sale.setPower(0, false);
    sale.setPower(1, false);
    expect(sale.stats.moved).toBeGreaterThan(0);
    sale.advance(60_000);
    const { sold, double, soldOut, gaveUp } = sale.stats;
    expect(sold).toBe(200);
    expect(double).toBe(0);
    expect(sold + soldOut + gaveUp).toBe(base.buyers);
  });

  it('lets people give up when nothing is running, and recovers if power returns in time', () => {
    const dark = new Sale(base);
    for (let i = 0; i < base.servers; i++) dark.setPower(i, false);
    dark.advance(PATIENCE_MS + 2000);
    expect(dark.stats.gaveUp).toBe(base.buyers);

    const back = new Sale(base);
    for (let i = 0; i < base.servers; i++) back.setPower(i, false);
    back.advance(1000);
    back.setPower(2, true);
    back.advance(60_000);
    expect(back.stats.sold).toBe(200);
  });

  it('gets slower with fewer machines', () => {
    expect(run({ servers: 1 }).stats.p95).toBeGreaterThan(run({ servers: 8 }).stats.p95);
  });

  it('replays the same sale from the same seed', () => {
    expect(run().stats).toEqual(run().stats);
  });

  it('rejects impossible settings', () => {
    expect(() => new Sale({ ...base, buyers: 0 })).toThrow(RangeError);
    expect(() => new Sale(base).setPower(9, false)).toThrow(RangeError);
  });
});
