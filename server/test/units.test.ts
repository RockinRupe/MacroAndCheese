import { describe, expect, it } from 'vitest';
import {
  kgToLb, lbToKg, cmToIn, inToCm, kmToMi, miToKm,
  displayWeight, storeWeight, weightLabel, distanceLabel,
} from '../src/shared.js';

describe('weight conversion', () => {
  it('converts kg to lb', () => {
    expect(kgToLb(100)).toBe(220.5);
    expect(kgToLb(82.5)).toBe(181.9);
  });

  it('converts lb to kg', () => {
    expect(lbToKg(220.5)).toBeCloseTo(100.017, 3);
    expect(lbToKg(180)).toBeCloseTo(81.647, 3);
  });

  /**
   * The display rounds to 0.1 lb, so a kg value cannot survive the trip exactly. What
   * matters is that it CONVERGES: the pound figure you typed is always the pound figure
   * you see back, and re-saving does not walk the number away a little each time.
   */
  it('settles after one round trip instead of drifting', () => {
    let kg = 100;
    const seen: number[] = [];
    for (let i = 0; i < 6; i++) {
      const lb = kgToLb(kg);
      seen.push(lb);
      kg = lbToKg(lb);
    }
    expect(new Set(seen).size).toBe(1); // the displayed value never moves
    expect(kg).toBeCloseTo(100.017, 3); // and the stored value stops moving too
  });

  it('round-trips a pound value the user actually typed', () => {
    // Entering 185.0 lb must read back as exactly 185.0 lb.
    for (const lb of [150, 180.5, 185, 212.4, 99.9]) {
      expect(kgToLb(lbToKg(lb))).toBe(lb);
    }
  });

  it('passes metric through untouched', () => {
    expect(displayWeight(82.55, 'metric')).toBe(82.6);
    expect(storeWeight(82.5, 'metric')).toBe(82.5);
  });

  it('converts at the display edge for imperial', () => {
    expect(displayWeight(100, 'imperial')).toBe(220.5);
    expect(storeWeight(220.5, 'imperial')).toBeCloseTo(100.017, 3);
  });
});

describe('length and distance', () => {
  it('round-trips inches at the precision the display keeps', () => {
    // cmToIn rounds to 0.1 in, so 0.1 is the finest value that can survive the trip.
    for (const inches of [32, 40.5, 15.3]) {
      expect(cmToIn(inToCm(inches))).toBe(inches);
    }
  });

  it('converts km and miles', () => {
    expect(kmToMi(5)).toBeCloseTo(3.11, 2);
    expect(miToKm(3.11)).toBeCloseTo(5.005, 2);
  });
});

describe('labels', () => {
  it('names the unit for each system', () => {
    expect(weightLabel('imperial')).toBe('lb');
    expect(weightLabel('metric')).toBe('kg');
    expect(distanceLabel('imperial')).toBe('mi');
    expect(distanceLabel('metric')).toBe('km');
  });
});
