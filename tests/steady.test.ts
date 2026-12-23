import { describe, expect, it } from 'vitest';
import type { Direction } from '../src/astro/ephemeris';
import { orientationToDirection, Steady, SteadyNorth } from '../src/sky/pointing-math';

const RAD = Math.PI / 180;
const HZ = 60;
/** The same noise every time. */
function noise(seed: number) {
  let a = seed;
  const flat = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  return () => Math.sqrt(-2 * Math.log(flat())) * Math.cos(2 * Math.PI * flat());
}
/** Degrees between two directions on the sky. */
const apart = (a: Direction, b: Direction) => {
  const v = ({ az, alt }: Direction) => [Math.sin(az * RAD) * Math.cos(alt * RAD), Math.cos(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD)];
  const [p, q] = [v(a), v(b)];
  return 2 * Math.asin(Math.min(1, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / 2)) / RAD;
};
/** How it was before: one fixed amount of smoothing. */
function fixed() {
  let view: Direction | null = null;
  return (to: Direction, seconds: number) => {
    const part = 1 - Math.exp(-seconds / 0.09);
    view = view ? { az: (view.az + ((((to.az - view.az) % 360) + 540) % 360 - 180) * part + 360) % 360, alt: view.alt + (to.alt - view.alt) * part } : to;
    return view;
  };
}
/** A hand holding a phone: a tremble of about nine a second, a slow sway, and the sensor's own hiss. */
function held(path: (t: number) => Direction, seconds: number, { hiss = 0.12, tremble = 0.18, sway = 0.12, seed = 7 } = {}) {
  const n = noise(seed);
  return Array.from({ length: seconds * HZ }, (_, i) => {
    const t = i / HZ;
    const { az, alt } = path(t);
    const shake = (phase: number) => tremble * Math.sin(2 * Math.PI * 9 * t + phase) + sway * Math.sin(2 * Math.PI * 0.4 * t + phase) + hiss * n();
    return { t, truth: { az: (az + 360) % 360, alt }, seen: { az: (az + shake(0) / Math.max(0.05, Math.cos(alt * RAD)) + 360) % 360, alt: alt + shake(2) } };
  });
}
function run(samples: ReturnType<typeof held>) {
  const steady = new Steady();
  const old = fixed();
  return samples.map(({ t, truth, seen }) => ({ t, truth, now: steady.next(seen, 1 / HZ), before: old(seen, 1 / HZ) }));
}
type Frame = ReturnType<typeof run>[number];
/** How far the view travels in a second, in degrees. At rest it should be nothing. */
const travel = (frames: Frame[], key: 'now' | 'before') => frames.slice(1).reduce((sum, f, i) => sum + apart(f[key], frames[i][key]), 0) / (frames.length / HZ);
const worst = (frames: Frame[], key: 'now' | 'before') => Math.max(...frames.map((f) => apart(f[key], f.truth)));
/** The largest change of speed from one frame to the next: what the eye sees as a jerk. */
const jerk = (frames: Frame[], key: 'now' | 'before') => {
  const steps = frames.slice(1).map((f, i) => apart(f[key], frames[i][key]));
  return Math.max(...steps.slice(1).map((s, i) => Math.abs(s - steps[i]))) * HZ;
};
const show = (name: string, f: Frame[]) => { if (process.env.NUMBERS) console.log(name, ...(['before', 'now'] as const).map((k) => `${k}: travels ${travel(f, k).toFixed(2)}°/s, worst ${worst(f, k).toFixed(2)}°, jerk ${jerk(f, k).toFixed(2)}°/s`)); };

describe('a steady view while the phone is followed', () => {
  it('all but stops when the phone is held still', () => {
    const f = run(held(() => ({ az: 200, alt: 40 }), 12)).slice(2 * HZ);
    show('at rest', f);
    expect(travel(f, 'now')).toBeLessThan(travel(f, 'before') / 10);
    expect(worst(f, 'now')).toBeLessThan(0.7);
  });
  it('stays calm with a much noisier sensor', () => {
    const f = run(held(() => ({ az: 200, alt: 40 }), 12, { hiss: 0.6, tremble: 0.35, sway: 0.15 })).slice(2 * HZ);
    show('noisy, at rest', f);
    expect(travel(f, 'now')).toBeLessThan(travel(f, 'before') / 10);
  });
  it('glides along on a slow pan across north', () => {
    const f = run(held((t) => ({ az: 340 + t * 8, alt: 30 }), 6)).slice(HZ);
    show('slow pan', f);
    expect(worst(f, 'now')).toBeLessThan(2.5);
    expect(jerk(f, 'now')).toBeLessThan(jerk(f, 'before') / 2);
  });
  it('keeps up with a fast turn and doesn’t overshoot', () => {
    const path = (t: number) => { const p = Math.min(1, Math.max(0, t - 1)); return { az: 100 + 120 * p * p * (3 - 2 * p), alt: 20 }; };
    const f = run(held(path, 5));
    show('fast turn', f);
    expect(worst(f, 'now')).toBeLessThan(worst(f, 'before') * 1.35);
    const after = f.filter(({ t }) => t > 2.3);
    expect(worst(after, 'now')).toBeLessThan(1.5);
    expect(Math.max(...f.map((x) => x.now.az))).toBeLessThan(221);
  });
  it('is calm looking straight up, and passes over the top', () => {
    const f = run(held(() => ({ az: 10, alt: 87 }), 8)).slice(2 * HZ);
    show('nearly overhead', f);
    expect(travel(f, 'now')).toBeLessThan(travel(f, 'before') / 5);
    const over = run(held((t) => (t < 2 ? { az: 0, alt: 60 + t * 15 } : { az: 180, alt: 120 - t * 15 }), 4));
    expect(worst(over.slice(HZ), 'now')).toBeLessThan(4);
    expect(over.every((x) => Number.isFinite(x.now.az) && x.now.alt <= 89)).toBe(true);
  });
  it('doesn’t move when the phone rolls about the direction it points', () => {
    // The same direction reached with the phone upright and turned on its side.
    const at = (roll: number) => {
      const [up, side] = [Math.cos(roll * RAD), Math.sin(roll * RAD)];
      return orientationToDirection({ alpha: Math.atan2(-side, 0) / RAD + (up > 0 ? 90 : 0), beta: Math.asin(up) / RAD, gamma: roll ? -90 : 0 })!;
    };
    expect(at(30).alt).toBeCloseTo(at(60).alt, 1);
    expect(at(30).az).toBeCloseTo(at(60).az, 1);
  });
  it('gives the same feel at 120 frames a second as at 60', () => {
    const [slow, fast] = [new Steady(), new Steady()];
    const to = (t: number) => ({ az: 100 + t * 40, alt: 10 });
    let [a, b] = [to(0), to(0)];
    for (let i = 1; i <= 120; i++) { b = fast.next(to(i / 120), 1 / 120); if (i % 2 === 0) a = slow.next(to(i / 120), 1 / 60); }
    expect(apart(a, b)).toBeLessThan(0.6);
  });
});

describe('north from a noisy compass and a steady gyroscope', () => {
  const readings = (wrong: (t: number) => number, seconds: number, moving = (_: number) => 0) => {
    const n = noise(3);
    const north = new SteadyNorth();
    return Array.from({ length: seconds * HZ }, (_, i) => {
      const t = i / HZ;
      const steady = { az: (40 + moving(t) + 360) % 360, alt: 35 };
      north.learn(steady, { az: (steady.az + 300 + wrong(t) + 2 * n() + 720) % 360, alt: 35 }, 1 / HZ);
      return { t, az: north.correct(steady)!.az };
    });
  };
  it('finds it, and the compass’s wobble hardly shows', () => {
    const f = readings(() => 0, 8).slice(4 * HZ).map(({ az }) => az);
    expect(Math.abs(f.at(-1)! - 340)).toBeLessThan(0.6);
    expect(Math.max(...f) - Math.min(...f)).toBeLessThan(0.7);
  });
  it('eases a sudden correction in over seconds', () => {
    const f = readings((t) => (t > 6 ? 15 : 0), 25);
    const steps = f.slice(5 * HZ).map(({ az }, i, all) => (i ? Math.abs(((az - all[i - 1].az + 540) % 360) - 180) * HZ : 0));
    expect(Math.max(...steps)).toBeLessThan(6);
    expect(f.at(-1)!.az).toBeGreaterThan(354);
  });
  it('follows a turn at once', () => {
    const f = readings(() => 0, 9, (t) => (t > 8 ? 90 : 0));
    expect(Math.abs(f.at(-1)!.az - 70)).toBeLessThan(1);
  });
  it('knows nothing before the first reading, and ignores the compass straight up', () => {
    expect(new SteadyNorth().correct({ az: 0, alt: 0 })).toBeNull();
    const north = new SteadyNorth();
    for (let i = 0; i < 60; i++) north.learn({ az: 0, alt: 0 }, { az: 50, alt: 0 }, 1 / HZ);
    for (let i = 0; i < 60; i++) north.learn({ az: 0, alt: 89.5 }, { az: 200, alt: 89.5 }, 1 / HZ);
    expect(north.correct({ az: 0, alt: 0 })!.az).toBeCloseTo(50, 0);
  });
});
