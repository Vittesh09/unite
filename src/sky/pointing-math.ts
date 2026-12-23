import type { Direction } from '../astro/ephemeris';

export interface Orientation {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  /** iOS only: degrees clockwise from north. */
  webkitCompassHeading?: number;
  /** iOS only: degrees of error, or negative when the compass can't be trusted. */
  webkitCompassAccuracy?: number;
}

const RAD = Math.PI / 180;

/** Where the back of the phone points, from W3C device orientation angles. */
export function orientationToDirection(o: Orientation): Direction | null {
  const alpha = o.webkitCompassHeading != null ? 360 - o.webkitCompassHeading : o.alpha;
  if (alpha == null || o.beta == null || o.gamma == null) return null;
  const [z, x, y] = [alpha * RAD, o.beta * RAD, o.gamma * RAD];
  const east = -(Math.cos(y) * Math.sin(z) * Math.sin(x) + Math.cos(z) * Math.sin(y));
  const north = -(Math.sin(z) * Math.sin(y) - Math.cos(z) * Math.sin(x) * Math.cos(y));
  const up = -(Math.cos(x) * Math.cos(y));
  return {
    alt: Math.asin(Math.max(-1, Math.min(1, up))) / RAD,
    az: (Math.atan2(east, north) / RAD + 360) % 360,
  };
}

/**
 * Finds north for iPhones, whose alpha starts anywhere. The compass reading only matches alpha while the phone is
 * well short of upright: past that the two angles trade places. So learn the difference when the phone is low, and
 * keep it while the phone is raised to the sky.
 */
export class North {
  private offset: number | null = null;
  private readings = 0;

  /** The same reading with alpha measured from north. */
  correct(o: Orientation): Orientation {
    const { alpha, beta, webkitCompassHeading: heading, webkitCompassAccuracy: accuracy } = o;
    if (heading == null || alpha == null || beta == null) return o;
    if (Math.abs(beta) < 65 && !(accuracy != null && accuracy < 0)) {
      const seen = 360 - heading - alpha;
      // The compass wobbles and the gyroscope doesn't, so take in new readings slowly once the first have settled it.
      this.readings += 1;
      this.offset = this.offset == null ? seen : this.offset + turn(this.offset, seen) * Math.max(0.006, 1 / this.readings);
    }
    if (this.offset == null) return o;
    return { alpha: ((alpha + this.offset) % 360 + 360) % 360, beta, gamma: o.gamma };
  }
}

/** The short way round from one bearing to another, in degrees. */
const turn = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

/**
 * North for Android, which sends two readings: one from the compass, which wobbles and corrects itself in jumps, and one
 * from the gyroscope, which is steady but starts anywhere. The steady one gives every movement, and the compass only turns
 * it, gently, towards north.
 */
export class SteadyNorth {
  private offset: number | null = null;
  private weight = 0;

  /** Takes in where the phone points by each, `seconds` after the last time. */
  learn(steady: Direction, compass: Direction, seconds: number) {
    const seen = turn(steady.az, compass.az);
    // Straight up has no bearing, so what the compass says there means little.
    const trust = Math.max(1e-6, Math.cos(steady.alt * RAD) ** 2);
    this.weight += trust;
    // An average of the first readings settles it. After that a correction takes seconds.
    this.offset = this.offset == null ? seen : this.offset + turn(this.offset, seen) * Math.max(trust / this.weight, Math.min(1, seconds / NORTH_SECONDS) * trust);
  }

  /** The steady reading from true north, or null while north isn't known. */
  correct(steady: Direction): Direction | null {
    return this.offset == null ? null : { alt: steady.alt, az: (steady.az + this.offset + 720) % 360 };
  }
}
const NORTH_SECONDS = 4;

type Vector = [number, number, number];
const toVector = ({ az, alt }: Direction): Vector => [Math.sin(az * RAD) * Math.cos(alt * RAD), Math.cos(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD)];
const length = (v: Vector) => Math.hypot(...v);
const map = (a: Vector, b: Vector, f: (a: number, b: number) => number): Vector => [f(a[0], b[0]), f(a[1], b[1]), f(a[2], b[2])];

/** How much passes through at rest and how fast that opens up with movement, in hertz, and hertz for each degree a second. */
const REST_HZ = 0.9;
const OPENS = 0.05;
/** How quickly a change of speed is noticed. */
const SPEED_HZ = 1.6;
/** Movement smaller than this, in degrees, is a hand trembling. */
const STILL = 0.3;

/**
 * A One Euro filter: strong smoothing while the phone is nearly still, little while it moves. It works on the direction
 * as a point on the sky, so north and straight up need no special care.
 */
export class Steady {
  private raw: Vector | null = null;
  private first: Vector = [0, 0, 0];
  private smooth: Vector = [0, 0, 0];
  private speed: Vector = [0, 0, 0];
  private shown: Vector = [0, 0, 0];

  next(target: Direction, seconds: number): Direction {
    const point = toVector(target);
    if (!this.raw) this.raw = this.first = this.smooth = this.shown = point;
    if (seconds > 0) {
      const part = (hz: number) => 1 - Math.exp(-2 * Math.PI * hz * seconds);
      const quick = part(SPEED_HZ);
      this.speed = map(this.speed, map(point, this.raw, (a, b) => (a - b) / seconds), (a, b) => a + (b - a) * quick);
      this.raw = point;
      const follow = part(REST_HZ + OPENS * length(this.speed) / RAD);
      // Twice over, so that a single stray reading can't show as a twitch.
      this.first = map(this.first, point, (a, b) => a + (b - a) * follow);
      this.smooth = map(this.smooth, this.first, (a, b) => a + (b - a) * follow);
      // Like a stone on a short string: it stays put until the string is tight, then comes along without a jerk.
      const gap = map(this.smooth, this.shown, (a, b) => a - b);
      const far = length(gap) / RAD;
      if (far > STILL) this.shown = map(this.shown, gap, (a, b) => a + b * (1 - STILL / far));
    }
    const [east, north, up] = this.shown;
    return {
      az: (Math.atan2(east, north) / RAD + 360) % 360,
      alt: Math.max(-89, Math.min(89, Math.atan2(up, Math.hypot(east, north)) / RAD)),
    };
  }
}
