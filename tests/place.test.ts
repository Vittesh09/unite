import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cities, searchCities } from '../src/lib/cities';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const phone = vi.hoisted(() => ({ getCurrentPosition: vi.fn(), checkPermissions: vi.fn() }));
vi.mock('@capacitor/geolocation', () => ({ Geolocation: phone }));
const { locateDevice, useCity, whyNotFound } = await import('../src/lib/location');
const { getState } = await import('../src/lib/store');

const names = (query: string) => searchCities(query).map((c) => c.name);

describe('searching for a city', () => {
  it('starts with all of them, and finds one by any word or its older name', () => {
    expect(searchCities('')).toEqual(cities);
    expect(names('mum')).toEqual(['Mumbai']);
    expect(names(' YORK ')).toEqual(['New York']);
    expect(names('bombay')).toEqual(['Mumbai']);
    expect(names('bangalore')).toEqual(['Bengaluru']);
    expect(names('new delhi')).toEqual(['Delhi']);
    expect(names('zz')).toEqual([]);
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
