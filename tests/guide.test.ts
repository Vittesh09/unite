import { describe, expect, it } from 'vitest';
import { nextStep, worthFinding } from '../src/sky/guide';
import { North, orientationToDirection } from '../src/sky/pointing-math';

const mumbai = { lat: 19.076, lon: 72.8777 };

describe('guide', () => {
  it('gives one movement at a time', () => {
    expect(nextStep({ az: 0, alt: 20 }, { az: 90, alt: 40 }).text).toBe('Turn right');
    expect(nextStep({ az: 10, alt: 20 }, { az: 350, alt: 20 }).text).toBe('Turn left a little');
    expect(nextStep({ az: 0, alt: 20 }, { az: 180, alt: 20 }).text).toBe('Turn around');
    expect(nextStep({ az: 88, alt: 5 }, { az: 90, alt: 50 }).text).toBe('Tilt up');
    expect(nextStep({ az: 0, alt: 60 }, { az: 160, alt: 88 }).text).toBe('Tilt up');
    expect(nextStep({ az: 88, alt: 48 }, { az: 90, alt: 50 }).found).toBe(true);
  });
  it('always leads there', () => {
    for (const target of [{ az: 200, alt: 15 }, { az: 10, alt: 80 }, { az: 355, alt: 45 }]) {
      const view = { az: 90, alt: 0 };
      let steps = 0;
      for (; steps < 400; steps += 1) {
        const step = nextStep(view, target);
        if (step.found) break;
        if (Math.abs(step.turn) === 90) view.az = (view.az + Math.sign(step.turn) * 2 + 360) % 360;
        else view.alt += step.turn === 0 ? 2 : -2;
      }
      expect(steps).toBeLessThan(400);
    }
  });
  it('suggests only what is up', () => {
    const list = worthFinding(new Date('2026-12-21T14:30:00Z'), mumbai);
    expect(list[0].object.name).toBe('Moon');
    expect(list.length).toBeGreaterThan(4);
    expect(list.every((o) => o.alt > 5)).toBe(true);
  });
});

describe('iPhone compass', () => {
  /** What an iPhone reports when alpha started `start` degrees from north. */
  const reading = (alpha: number, beta: number, gamma: number, start: number) => {
    // The heading is where the top of the phone points, so it flips once the phone leans back past upright.
    const heading = ((360 - alpha + (beta > 90 ? 180 : 0)) % 360 + 360) % 360;
    return { alpha: (alpha + start) % 360, beta, gamma, webkitCompassHeading: heading, webkitCompassAccuracy: 10 };
  };
  it('keeps facing the same way as the phone is raised past upright', () => {
    const north = new North();
    for (const beta of [40, 60, 80, 89, 91, 110, 140]) {
      const direction = orientationToDirection(north.correct(reading(250, beta, 0, 77)))!;
      expect(direction.az).toBeCloseTo(110, 3);
      expect(direction.alt).toBeCloseTo(beta - 90, 3);
    }
  });
});
