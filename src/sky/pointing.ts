/** Follows the phone's motion sensors, smoothed, while switched on. */
import type { Direction } from '../astro/ephemeris';
import { North, orientationToDirection, Steady, SteadyNorth, type Orientation } from './pointing-math';

const NO_SENSOR_MS = 1500;
/** A steady reading older than this no longer goes with the compass. */
const GYRO_MS = 60;

export type PointingFailure = 'unsupported' | 'denied';
type PermissionAPI = { requestPermission?: () => Promise<'granted' | 'denied'> };

export class Pointing {
  private target: Direction | null = null;
  private steady = new Steady();
  private frame = 0;
  private lastTime = 0;
  private absolute = false;
  private north = new North();
  /** The latest reading from the gyroscope alone, and when it came. */
  private gyro: { direction: Direction; at: number } | null = null;
  private steadyNorth = new SteadyNorth();
  private compassAt = 0;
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
    this.target = this.gyro = null;
    this.steady = new Steady();
    this.steadyNorth = new SteadyNorth();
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
    const now = performance.now();
    this.absolute ||= event.absolute || compass;
    const direction = orientationToDirection(compass ? this.north.correct(event as Orientation) : event);
    if (!direction) return;
    if (compass || !this.absolute) { this.target = direction; return; }
    if (!event.absolute) {
      // Not from north, but steady, so every movement comes from this one.
      this.gyro = { direction, at: now };
      this.target = this.steadyNorth.correct(direction) ?? this.target;
      return;
    }
    const seconds = Math.min(0.25, (now - this.compassAt) / 1000);
    this.compassAt = now;
    if (this.gyro && now - this.gyro.at < GYRO_MS) this.steadyNorth.learn(this.gyro.direction, direction, seconds);
    // Phones without a gyroscope send only the compass.
    else this.target = direction;
  };

  private step = (now: number) => {
    if (!this.active) return;
    const seconds = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (this.target) {
      this.onAim(this.steady.next(this.target, seconds));
    }
    this.frame = requestAnimationFrame(this.step);
  };
}
