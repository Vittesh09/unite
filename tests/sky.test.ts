import { describe, expect, it } from 'vitest';
import { bodyState, galileanMoons, saturnTilt } from '../src/astro/ephemeris';
import { moonPose, moonUniforms } from '../src/astro/moon';
import { limitingMagnitude } from '../src/render/atmosphere';
import { cross, dot, type Vec3 } from '../src/render/gl';
import { SkyCamera, toDirection, toVector } from '../src/render/sky-camera';
import { constellations, findByName } from '../src/sky/catalogue';

const mumbai = { lat: 19.076, lon: 72.8777 };

describe('sky camera', () => {
  const camera = new SkyCamera();
  camera.width = 390;
  camera.height = 844;

  it('puts what it faces in the centre, east to the left of south', () => {
    camera.set(180, 30, 70);
    const centre = camera.project(toVector({ az: 180, alt: 30 }))!;
    expect(centre.x).toBeCloseTo(195);
    expect(centre.y).toBeCloseTo(422);
    expect(camera.project(toVector({ az: 170, alt: 30 }))!.x).toBeLessThan(195);
    expect(camera.project(toVector({ az: 180, alt: 40 }))!.y).toBeLessThan(422);
  });
  it('spans its field of view from top to bottom', () => {
    camera.set(90, 10, 60);
    expect(camera.project(toVector({ az: 90, alt: 40 }))!.y).toBeCloseTo(0, 3);
  });
  it('turns a touch back into the same direction', () => {
    camera.set(312, -20, 110);
    const at = toDirection(camera.unproject(camera.project(toVector({ az: 340, alt: 12 }))!));
    expect(at.az).toBeCloseTo(340, 6);
    expect(at.alt).toBeCloseTo(12, 6);
  });
});

describe('solid bodies', () => {
  it('lights the Moon to match its phase and keeps its near side towards Earth', () => {
    const lit = (iso: string) => {
      const pose = moonPose(new Date(iso));
      const right = cross([0, 0, 1], pose.toEarth);
      const { uSun } = moonUniforms(pose, right, cross(pose.toEarth, right), pose.toEarth);
      expect(dot(pose.axes[0], pose.toEarth)).toBeGreaterThan(0.97);
      return uSun as Vec3;
    };
    expect(lit('2024-01-25T17:54:00Z')[2]).toBeGreaterThan(0.99); // full
    expect(lit('2024-01-11T11:57:00Z')[2]).toBeLessThan(-0.99); // new
    expect(lit('2024-01-18T03:53:00Z')[0]).toBeGreaterThan(0.8); // first quarter: lit on the west, right of north-up
  });
  it('sizes and spaces Jupiter and its moons', () => {
    const date = new Date('2026-12-21T18:00:00Z');
    const jupiter = bodyState('Jupiter', date, mumbai);
    expect(jupiter.radius * 7200).toBeGreaterThan(30);
    expect(jupiter.radius * 7200).toBeLessThan(51);
    const reach = Object.fromEntries(galileanMoons(date, jupiter).map((m) => [m.name, Math.hypot(m.east, m.north) / jupiter.radius]));
    expect(reach.Io).toBeLessThan(6.1);
    expect(reach.Callisto).toBeLessThan(27);
  });
  it('knows Saturn’s rings were edge-on in March 2025', () => {
    expect(Math.abs(saturnTilt(new Date('2025-03-23T12:00:00Z')))).toBeLessThan(0.02);
  });
});

it('draws both halves of Serpens and spells names out', () => {
  const halves = constellations.filter((c) => c.name.startsWith('Serpens'));
  expect(halves).toHaveLength(2);
  expect(halves[0].lines).not.toEqual(halves[1].lines);
  expect(findByName('Andromeda Galaxy (M31)')).not.toBeNull();
});
it('measures a constellation from its stars, and keeps the label for its name', () => {
  const orion = constellations.find((c) => c.name === 'Orion')!;
  expect(orion.dec).toBeLessThan(9);
  expect(orion.label).toEqual({ ra: 84, dec: 13 });
  for (const c of constellations) {
    const vec = (ra: number, dec: number) => [Math.cos(dec * Math.PI / 180) * Math.cos(ra * Math.PI / 180), Math.cos(dec * Math.PI / 180) * Math.sin(ra * Math.PI / 180), Math.sin(dec * Math.PI / 180)];
    const middle = vec(c.ra, c.dec);
    // Every star lies on the same side of the sky as the middle, also across 0 h and at the poles. Hydra, the longest, reaches 66° from it.
    for (const line of c.lines) for (let i = 0; i < line.length; i += 2) {
      expect(vec(line[i], line[i + 1]).reduce((sum, v, k) => sum + v * middle[k], 0), c.name).toBeGreaterThan(0.4);
    }
  }
});
it('shows fainter stars as you zoom in', () => expect(limitingMagnitude(10)).toBeGreaterThan(limitingMagnitude(75)));
