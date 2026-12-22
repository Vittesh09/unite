/**
 * The sky's camera: a stereographic projection, as planetariums use, so constellations keep their shape at any zoom.
 * Directions are unit vectors [east, north, up].
 */
import type { Direction } from '../astro/ephemeris';
import { add, dot, scale, type Vec3 } from './gl';

const RAD = Math.PI / 180;
export const MIN_FOV = 0.05;
export const MAX_FOV = 140;

export const toVector = ({ az, alt }: Direction): Vec3 =>
  [Math.sin(az * RAD) * Math.cos(alt * RAD), Math.cos(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD)];
export const toDirection = ([e, n, u]: Vec3): Direction =>
  ({ alt: Math.asin(Math.max(-1, Math.min(1, u))) / RAD, az: (Math.atan2(e, n) / RAD + 360) % 360 });

export interface Point { x: number; y: number }

export class SkyCamera {
  az = 180;
  alt = 30;
  /** Degrees from the top of the screen to the bottom. */
  fov = 75;
  width = 1;
  height = 1;
  right: Vec3 = [1, 0, 0];
  up: Vec3 = [0, 0, 1];
  forward: Vec3 = [0, 1, 0];

  set(az: number, alt: number, fov = this.fov) {
    this.az = ((az % 360) + 360) % 360;
    this.alt = Math.max(-89.5, Math.min(89.5, alt));
    this.fov = Math.max(MIN_FOV, Math.min(MAX_FOV, fov));
    const [sa, ca] = [Math.sin(this.az * RAD), Math.cos(this.az * RAD)];
    const [sh, ch] = [Math.sin(this.alt * RAD), Math.cos(this.alt * RAD)];
    this.forward = [sa * ch, ca * ch, sh];
    this.right = [ca, -sa, 0];
    this.up = [-sa * sh, -ca * sh, ch];
  }

  /** Screen pixels per unit on the projection plane. */
  get scale() { return this.height / 4 / Math.tan(this.fov * RAD / 4); }
  get pixelsPerDegree() { return this.scale * RAD; }

  /** Null for anything far behind the viewer. */
  project(v: Vec3): Point | null {
    const z = dot(v, this.forward);
    if (z < -0.7) return null;
    const k = 2 * this.scale / (1 + z);
    return { x: this.width / 2 + dot(v, this.right) * k, y: this.height / 2 - dot(v, this.up) * k };
  }

  unproject({ x, y }: Point): Vec3 {
    const [px, py] = [(x - this.width / 2) / this.scale, (this.height / 2 - y) / this.scale];
    const r2 = px * px + py * py;
    const k = 4 / (4 + r2);
    return add(add(scale(this.right, px * k), scale(this.up, py * k)), scale(this.forward, (4 - r2) / (4 + r2)));
  }
}
