import { describe, expect, it } from 'vitest';
import { factsOf, kilometres } from '../src/explore/facts';
import { MORE } from '../src/explore/more';
import { PLACES } from '../src/explore/places';

const now = new Date('2026-12-26T09:00:00Z');
const all = [...PLACES, ...MORE];
const facts = (name: string, group = 'planets') => Object.fromEntries(factsOf(all.find((p) => p.name === name && p.group === group)!, now));

describe('the facts in Explore', () => {
  it('gives everything exactly four, all filled in', () => {
    for (const p of all) {
      const list = factsOf(p, now);
      expect(list.length, p.name).toBe(4);
      expect(new Set(list.map(([label]) => label)).size, p.name).toBe(4);
      for (const [label, value] of list) expect(`${label} ${value}`, p.name).not.toMatch(/undefined|NaN|Infinity/);
    }
  });
  it('keeps each planet within its true range from the Sun', () => {
    const range: Record<string, [number, number]> = { Mercury: [46, 70], Venus: [107, 109], Mars: [206, 250], Jupiter: [740, 817] };
    for (const [name, [least, most]] of Object.entries(range)) {
      const million = parseInt(facts(name)['From the Sun now'], 10);
      expect(million, name).toBeGreaterThanOrEqual(least);
      expect(million, name).toBeLessThanOrEqual(most);
    }
    expect(facts('Saturn')['From the Sun now']).toMatch(/^1\.(3[5-9]|4\d|50|51) billion km$/);
    expect(facts('Sun')['From Earth now']).toBe('147 million km');
  });
  it('names the brightest star and the constellation', () => {
    const brightest = { Orion: 'Rigel', Scorpius: 'Antares', Leo: 'Regulus', Cygnus: 'Deneb', 'Ursa Major': 'Alioth', Lyra: 'Vega', Taurus: 'Aldebaran', Gemini: 'Pollux', Virgo: 'Spica', 'Canis Major': 'Sirius', Andromeda: 'Alpheratz', Pegasus: 'Enif', Puppis: 'Naos', Pyxis: 'α Pyxidis', Serpens: 'Unukalhai', Boötes: 'Arcturus', Antlia: 'α Antliae', 'Piscis Austrinus': 'Fomalhaut' };
    for (const [name, star] of Object.entries(brightest)) expect(facts(name, 'stars')['Brightest star'], name).toBe(star);
    expect(facts('Pleiades', 'deep').Constellation).toBe('Taurus');
    expect(facts('Whirlpool', 'deep').Constellation).toBe('Canes Venatici');
  });
  it('writes distances in words people read', () => {
    expect([kilometres(384_400), kilometres(78_340_000), kilometres(1_434_000_000)]).toEqual(['384,000 km', '78 million km', '1.43 billion km']);
  });
});
