import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cities } from '../src/lib/cities';
import { loadTowns, placeName, searchTowns } from '../src/lib/towns';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const phone = vi.hoisted(() => ({ getCurrentPosition: vi.fn(), checkPermissions: vi.fn() }));
vi.mock('@capacitor/geolocation', () => ({ Geolocation: phone }));
const { locateDevice, useCity, whyNotFound } = await import('../src/lib/location');
const { getState, placeLabel } = await import('../src/lib/store');

await loadTowns();
const names = (query: string) => searchTowns(query).map((c) => c.name);

describe('searching for a city', () => {
  it('finds one by any word, an older name or its state, larger ones first', () => {
    expect(names('mum')[0]).toBe('Mumbai');
    expect(names(' YORK ')[0]).toBe('New York');
    expect(names('bombay')[0]).toBe('Mumbai');
    expect(names('bangalore')[0]).toBe('Bengaluru');
    expect(names('new delhi')[0]).toBe('Delhi');
    expect(names('allahabad')[0]).toBe('Prayagraj');
    expect(names('kota')[0]).toBe('Kota');
    expect(names('lonavla')).toContain('Lonavla');
    expect(names('goa')).toContain('Panaji');
    expect(names('')).toEqual([]);
    expect(names('zzz')).toEqual([]);
  });
  it('knows the state when two share a name', () => {
    const two = searchTowns('aurangabad').filter((t) => t.name === 'Aurangabad');
    expect(two.map((t) => [t.region, t.shared])).toEqual(expect.arrayContaining([['Maharashtra', true], ['Bihar', true]]));
  });
});

describe('using where the phone is', () => {
  beforeEach(() => { useCity(cities.find((c) => c.name === 'Pune')!); vi.clearAllMocks(); });
  it('keeps it to about a kilometre', async () => {
    phone.getCurrentPosition.mockResolvedValue({ coords: { latitude: 12.971599, longitude: 77.594566, accuracy: 5 } });
    expect(await locateDevice()).toBe(true);
    expect(getState().place).toEqual({ lat: 12.97, lon: 77.59, source: 'device' });
  });
  it('changes nothing for someone who has since moved on', async () => {
    phone.getCurrentPosition.mockResolvedValue({ coords: { latitude: 12.97, longitude: 77.59 } });
    await locateDevice(() => false);
    expect(getState().place.name).toBe('Pune');
  });
  it('says what stopped it', async () => {
    phone.getCurrentPosition.mockRejectedValue(new Error('no'));
    expect(await locateDevice()).toBe(false);
    expect(getState().place.name).toBe('Pune');
    phone.checkPermissions.mockResolvedValue({ location: 'denied', coarseLocation: 'denied' });
    expect(await whyNotFound()).toBe('app');
    phone.checkPermissions.mockResolvedValue({ location: 'granted', coarseLocation: 'granted' });
    expect(await whyNotFound()).toBe('unknown');
    phone.checkPermissions.mockRejectedValue(new Error('Location services are not enabled'));
    expect(await whyNotFound()).toBe('phone');
  });
});

describe('what a found place is called', () => {
  const at = (lat: number, lon: number) => placeLabel({ lat, lon, source: 'device' });
  it('is the town it is in, and a big city rather than a small place inside it', () => {
    const spots: [string, number, number][] = [['Mumbai', 19.12, 72.87], ['Mumbai', 18.94, 72.83], ['Thane', 19.2, 72.97], ['Navi Mumbai', 19.03, 73.02], ['Navi Mumbai', 19.08, 73.0], ['Pune', 18.51, 73.81],
      ['Bengaluru', 12.97, 77.64], ['Bengaluru', 12.91, 77.62], ['Delhi', 28.61, 77.21], ['Gurugram', 28.46, 77.05], ['Noida', 28.57, 77.33], ['Hyderabad', 17.44, 78.38], ['Kolkata', 22.54, 88.36], ['Chennai', 13.0, 80.25],
      ['Prayagraj', 25.45, 81.84], ['Lonavla', 18.75, 73.41], ['London', 51.5, -0.12]];
    expect(spots.map(([, lat, lon]) => at(lat, lon))).toEqual(spots.map(([name]) => name));
  });
  it('says near, and then gives coordinates, where no town is close', () => {
    expect(at(27.0, 70.2)).toMatch(/^Near /);
    expect(at(10, -40)).toBe('10.0°N 40.0°W');
    expect(placeName({ lat: 10, lon: -40 })).toBeNull();
  });
  it('keeps a chosen name', () => expect(placeLabel({ lat: 19.12, lon: 72.9, source: 'manual', name: 'Home' })).toBe('Home'));
});
