import { describe, expect, it, vi } from 'vitest';
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
import { bestHere } from '../src/explore/when';
import { timeIn } from '../src/lib/cities';
import { zoneOf } from '../src/lib/home';
import { loadTowns, searchTowns, townsNear } from '../src/lib/towns';

await loadTowns();
describe('anywhere in the world', () => {
  it('knows the time zone of every town it offers', () => {
    const zone = (name: string) => searchTowns(name)[0].zone;
    expect(['Boston', 'Leeds', 'Osaka', 'Nairobi', 'Perth', 'Nagpur', 'Denver'].map(zone)).toEqual(['America/New_York', 'Europe/London', 'Asia/Tokyo', 'Africa/Nairobi', 'Australia/Perth', 'Asia/Kolkata', 'America/Denver']);
    const used = new Set(townsNear({ lat: 0, lon: 0 }, 21_000, 1e6).map((t) => t.zone));
    expect(used.size).toBeGreaterThan(250);
    for (const z of used) expect(() => timeIn(z, '1990-06-15', '08:00'), z).not.toThrow();
  });
  it('tells apart towns that share a name', () => {
    expect(searchTowns('portland').map((t) => t.region)).toEqual(expect.arrayContaining(['Oregon, USA', 'Maine, USA']));
  });
  it('starts from the right zone, whatever the phone calls it', () => {
    expect(['Asia/Calcutta', 'America/New_York', 'Europe/Kyiv', 'America/Buenos_Aires'].map(zoneOf)).toEqual(['Asia/Kolkata', 'America/New_York', 'Europe/Kiev', 'America/Argentina/Buenos_Aires']);
  });
  it('says when a constellation can’t be seen from there', () => {
    expect(bestHere('May to August', -60, 51)).toBe('Never rises');
    expect(bestHere('May to August', -60, 19)).toBe('Always very low');
    expect(bestHere('May to August', -60, -33)).toBe('May to August');
  });
});
