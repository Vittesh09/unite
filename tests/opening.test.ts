import { expect, it } from 'vitest';
import { steadyClock } from '../src/ui/opening-player';
import { signCurve } from '../src/ui/opening-scene';

it('draws the Unite sign on a curve that is a circle from above', () => {
  const steps = 256;
  const data = signCurve(steps);
  let gap = 0;
  for (let i = 0; i < steps; i += 1) {
    const [x, y, z] = [0, 1, 2].map((axis) => (data[i * 4 + axis] + data[(steps + i) * 4 + axis]) / 2);
    expect(Math.hypot(x / 0.95, z)).toBeCloseTo(1, 1);
    const next = (i + 1) % steps;
    const far = [0, 1, 2].map((axis) => (data[next * 4 + axis] + data[(steps + next) * 4 + axis]) / 2);
    gap = Math.max(gap, Math.hypot(far[0] - x, far[1] - y, far[2] - z));
  }
  expect(gap).toBeLessThan(0.06);
});

it('goes on from where it was after a stumble, and catches up', () => {
  const clock = steadyClock();
  let real = 0;
  let last = 0;
  let furthest = 0;
  for (let i = 0; i < 90; i += 1) {
    const gap = i === 30 ? 250 : 1000 / 60;
    real += gap;
    const time = clock(gap);
    furthest = Math.max(furthest, time - last);
    last = time;
  }
  expect(furthest).toBeLessThan(45);
  expect(last).toBeCloseTo(real, 5);
});

it('keeps to real time on a phone that is always slow, and after a while in the background', () => {
  const slow = steadyClock();
  let time = 0;
  for (let i = 0; i < 40; i += 1) time = slow(60);
  expect(time).toBeCloseTo(40 * 60, 5);
  expect(slow(5000)).toBeCloseTo(40 * 60 + 5000, 5);
});
