import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { findByName } from '../src/sky/catalogue';

it('opens things in Explore that are there', () => {
  const names = [...readFileSync('src/screens/yours.ts', 'utf8').matchAll(/openInExplore\('([^']+)'/g)].map(([, name]) => name);
  expect(names.length).toBeGreaterThan(2);
  names.forEach((name) => expect(findByName(name), name).toBeTruthy());
});
