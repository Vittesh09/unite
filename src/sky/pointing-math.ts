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

  /** The same reading with alpha measured from north. */
  correct(o: Orientation): Orientation {
    const { alpha, beta, webkitCompassHeading: heading, webkitCompassAccuracy: accuracy } = o;
    if (heading == null || alpha == null || beta == null) return o;
    if (Math.abs(beta) < 65 && !(accuracy != null && accuracy < 0)) {
      const seen = 360 - heading - alpha;
      // The compass wobbles and the gyroscope doesn't, so take in new readings slowly.
      this.offset = this.offset == null ? seen : this.offset + ((((seen - this.offset) % 360) + 540) % 360 - 180) * 0.03;
    }
    if (this.offset == null) return o;
    return { alpha: ((alpha + this.offset) % 360 + 360) % 360, beta, gamma: o.gamma };
  }
}

/** Move `from` towards `to` by `blend` (0 to 1), going the short way round north. */
export function blendDirection(from: Direction, to: Direction, blend: number): Direction {
  const deltaAz = ((to.az - from.az + 540) % 360) - 180;
  return {
    az: (from.az + deltaAz * blend + 360) % 360,
    alt: Math.max(-89, Math.min(89, from.alt + (to.alt - from.alt) * blend)),
  };
}
