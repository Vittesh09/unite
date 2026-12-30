/** Perseus A in Explore: real paths of light, the real sky behind it, and gas of our own making. */
import { bindTexture, cross, dot, normalize, scale, add, type Uniforms } from '../render/gl';
import { HOLE_FRAGMENT, STAR_VERTEX } from '../render/hole-shaders';
import { lightPaths, ROWS, STEPS } from './light-paths';
import { LiveView } from './live-view';

const RAD = Math.PI / 180;
/** Which way the gas circles, by galactic longitude and latitude, so that the Milky Way crosses behind it. */
const AXIS = normalize([0.12, -0.42, 0.9]);
const [ACROSS, BEYOND] = (() => { const c = normalize(cross(AXIS, [0, 1, 0])); const a = c[0] > 0 ? c : scale(c, -1); return [a, cross(AXIS, a)]; })();
const [SIDE, FRONT] = (() => { const a = normalize(cross(AXIS, [0.31, 0.2, 0.93])); return [a, cross(AXIS, a)]; })();
const FAR = 40;
/** How far the picture leans. */
const ROLL = -14 * RAD;

export class BlackHole extends LiveView {
  protected turn = 24;
  protected tilt = 79;
  private paths = lightPaths(FAR);
  private along!: WebGLTexture;
  private out!: WebGLTexture;

  /** `loud` is how loud the sound is just now, from 0 to 1. The gas glows with it. */
  constructor(ready: () => void, private loud: () => number) {
    // Its time runs fast: round the real one, gas takes hours or days. It never tips quite level with the gas, or that would vanish into a line.
    super('Perseus A, a black hole,', { fragment: HOLE_FRAGMENT, stars: STAR_VERTEX, copies: 2 }, { time: 8, turn: 0.9, tilt: [12, 88] }, ready);
  }

  protected setUp() {
    const gl = this.gl!;
    super.setUp();
    this.along = this.texture(gl.R16F, STEPS, 2 * ROWS, gl.RED, gl.FLOAT, this.paths.along, true);
    this.out = this.texture(gl.R32F, 2 * ROWS, 1, gl.RED, gl.FLOAT, this.paths.out, false);
  }

  protected look(width: number, height: number): Uniforms {
    const [tilt, turn] = [this.tilt * RAD, this.turn * RAD];
    const eye = add(scale(AXIS, Math.cos(tilt)), scale(add(scale(ACROSS, -Math.cos(turn)), scale(BEYOND, Math.sin(turn))), Math.sin(tilt)));
    const ahead = scale(eye, -1);
    const upright = normalize(add(AXIS, scale(ahead, -dot(AXIS, ahead))));
    const up = add(scale(upright, Math.cos(ROLL)), scale(cross(ahead, upright), Math.sin(ROLL)));
    bindTexture(this.gl!, 0, this.along);
    bindTexture(this.gl!, 1, this.out);
    return {
      uAlong: 0, uOut: 1, uEye: eye, uRight: cross(ahead, up), uUp: up, uAhead: ahead, uAxis: AXIS, uSide: SIDE, uFront: FRONT,
      // The gas reaches a little past the sides, as Saturn's rings do.
      uFar: FAR, uEdge: this.paths.edge, uSpan: this.paths.span, uFocal: Math.min(width * 1.22, height * 1.02), uShift: [0, -0.007],
      uGlow: 236 * this.glow, uSky: 0.8, uLoud: this.loud(), uStars: 0.67,
    };
  }
}
