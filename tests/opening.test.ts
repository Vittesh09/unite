import { expect, it } from 'vitest';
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
