/** Follows the phone's motion sensors, smoothed, while switched on. */
import type { Direction } from '../astro/ephemeris';
import { blendDirection, North, orientationToDirection, type Orientation } from './pointing-math';

const SMOOTH_SECONDS = 0.09;
const NO_SENSOR_MS = 1500;

export type PointingFailure = 'unsupported' | 'denied';
type PermissionAPI = { requestPermission?: () => Promise<'granted' | 'denied'> };

export class Pointing {
  private target: Direction | null = null;
  private view: Direction | null = null;
  private frame = 0;
  private lastTime = 0;
  private absolute = false;
  private north = new North();
  active = false;

  constructor(private onAim: (direction: Direction) => void, private onFail: (reason: PointingFailure) => void) {}

  /** Must be called from a tap: iOS only shows its motion prompt then. */
  async start() {
    if (this.active) return;
    if (typeof DeviceOrientationEvent === 'undefined') return this.onFail('unsupported');
    try {
      const permission = await (DeviceOrientationEvent as unknown as PermissionAPI).requestPermission?.();
      if (permission === 'denied') return this.onFail('denied');
    } catch {
      return this.onFail('denied');
    }
    this.active = true;
    this.target = this.view = null;
    this.absolute = false;
    this.north = new North();
    window.addEventListener('deviceorientationabsolute', this.onOrientation as EventListener);
    window.addEventListener('deviceorientation', this.onOrientation as EventListener);
    this.lastTime = performance.now();
    this.frame = requestAnimationFrame(this.step);
    window.setTimeout(() => {
      if (this.active && !this.target) {
        this.stop();
        this.onFail('unsupported');
      }
    }, NO_SENSOR_MS);
  }

  stop() {
    this.active = false;
    cancelAnimationFrame(this.frame);
    window.removeEventListener('deviceorientationabsolute', this.onOrientation as EventListener);
    window.removeEventListener('deviceorientation', this.onOrientation as EventListener);
  }

  private onOrientation = (event: DeviceOrientationEvent) => {
    const compass = (event as Orientation).webkitCompassHeading != null;
    this.absolute ||= event.absolute || compass;
    // Relative readings drift, so ignore them once a north-referenced one has arrived.
    if (this.absolute && !event.absolute && !compass) return;
    this.target = orientationToDirection(this.north.correct(event as Orientation)) ?? this.target;
  };

  private step = (now: number) => {
    if (!this.active) return;
    const seconds = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (this.target) {
      this.view = this.view
        ? blendDirection(this.view, this.target, 1 - Math.exp(-seconds / SMOOTH_SECONDS))
        : this.target;
      this.onAim(this.view);
    }
    this.frame = requestAnimationFrame(this.step);
  };
}
