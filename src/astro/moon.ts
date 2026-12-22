/** How the Moon is turned and lit at a moment, for drawing it as a solid globe. */
import { Body, GeoMoon, GeoVector, Libration, RotationAxis } from 'astronomy-engine';
import { add, cross, dot, normalize, scale, type Vec3 } from '../render/gl';

const RAD = Math.PI / 180;

export interface MoonPose {
  /** All J2000 equatorial unit vectors. */
  toEarth: Vec3;
  toSun: Vec3;
  /** The Moon's own axes: longitude 0, longitude 90° east, and north pole. */
  axes: [Vec3, Vec3, Vec3];
}

export function moonPose(date: Date): MoonPose {
  const moon = GeoMoon(date);
  const sun = GeoVector(Body.Sun, date, false);
  const toEarth = normalize([-moon.x, -moon.y, -moon.z]);
  const pole = RotationAxis(Body.Moon, date).north;
  const north = normalize([pole.x, pole.y, pole.z]);
  // The meridian facing Earth has longitude `elon`, so longitude 0 is that far back to the west.
  const facing = normalize(add(toEarth, scale(north, -dot(toEarth, north))));
  const east = cross(north, facing);
  const { elon } = Libration(date);
  const prime = add(scale(facing, Math.cos(elon * RAD)), scale(east, -Math.sin(elon * RAD)));
  return { toEarth, toSun: normalize([sun.x - moon.x, sun.y - moon.y, sun.z - moon.z]), axes: [prime, cross(north, prime), north] };
}

/** Matrices for a view whose right, up and towards-viewer axes are given in J2000. */
export function moonUniforms({ axes, toSun }: MoonPose, right: Vec3, up: Vec3, towards: Vec3) {
  const inView = (v: Vec3): Vec3 => [dot(v, right), dot(v, up), dot(v, towards)];
  const [x, y, z] = axes.map(inView);
  return { uViewToMoon: [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], uSun: inView(toSun) };
}
