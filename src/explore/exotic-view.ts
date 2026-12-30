/** The pulsar, the magnetar, the quasar, the white dwarf and Eta Carinae, each alive in its own way. */
import { fromRows, normalize, Program, type Uniforms, type Vec3 } from '../render/gl';
import { DWARF, ETA, FIELD_VERTEX, MAGNETAR, PULSAR, QUASAR, SKY_VERTEX } from '../render/exotic-shaders';
import { STAR_FRAGMENT } from '../render/live-shaders';
import { LiveView } from './live-view';

const RAD = Math.PI / 180;
export type Exotic = 'pulsar' | 'magnetar' | 'quasar' | 'dwarf' | 'eta';
interface Look { fragment: string; tilt: number; lean: number; turn: number; /** How much of the view it fills. */ fill: number; detail?: number }
const LOOKS: Record<Exotic, Look> = {
  pulsar: { fragment: PULSAR, tilt: 28, lean: 24, turn: 2, fill: 0.9 },
  magnetar: { fragment: MAGNETAR, tilt: 14, lean: -18, turn: 7, fill: 0.86 },
  quasar: { fragment: QUASAR, tilt: 30, lean: -38, turn: 2, fill: 0.96 },
  dwarf: { fragment: DWARF, tilt: 6, lean: 0, turn: 2.5, fill: 0.86 },
  // Soft clouds: fewer pixels are enough, and each costs more.
  eta: { fragment: ETA, tilt: 20, lean: 58, turn: 4, fill: 0.98, detail: 0.75 },
};
/** Points in the magnetar's field: 14 loops round it in each of 4 sizes, 260 to a loop. */
const FIELD = 14 * 4 * 260;
/** The real pulsar turns 30 times a second. This is slow enough to follow, and never flickers. */
const SWEEP = 0.9;
const QUAKE_EVERY = 11;

/** Where the crust cracks next, and how bright it is: a quick rise, then a slow fade. */
export function quakeAt(seconds: number): [number, number, number, number] {
  const n = Math.floor(seconds / QUAKE_EVERY);
  const t = seconds - n * QUAKE_EVERY;
  const bright = t < 0.7 ? (t / 0.7) ** 2 * (3 - 2 * t / 0.7) : Math.exp(-(t - 0.7) * 0.75);
  const [y, a] = [0.75 * Math.sin(n * 2.3 + 0.4), n * 2.4 + 1];
  const [x, , z] = [Math.cos(a), y, Math.sin(a)];
  return [...normalize([x, y, z]), bright];
}

export class ExoticView extends LiveView {
  private field: Program | null = null;
  constructor(name: string, private kind: Exotic, ready: () => void) {
    const { fragment, turn, detail } = LOOKS[kind];
    super(name, { fragment, stars: SKY_VERTEX, copies: 1 }, { time: 1, turn, tilt: [-80, 80] }, ready, detail);
    this.tilt = LOOKS[kind].tilt;
    this.turn = 20;
  }
  protected setUp() {
    super.setUp();
    this.field = this.kind === 'magnetar' ? new Program(this.gl!, FIELD_VERTEX, STAR_FRAGMENT) : null;
  }
  protected look(width: number, height: number): Uniforms {
    const { lean, fill } = LOOKS[this.kind];
    const [tilt, turn, roll] = [this.tilt * RAD, -this.turn * RAD, lean * RAD];
    const [ct, st, cy, sy, cr, sr] = [Math.cos(tilt), Math.sin(tilt), Math.cos(turn), Math.sin(turn), Math.cos(roll), Math.sin(roll)];
    // First upright and turned, then tipped toward us, then leaned over to one side.
    const column = (x: number, y: number, z: number): Vec3 => { const [a, b] = [cr * x + sr * y, -sr * x + cr * y]; const [c, e] = [ct * b + st * z, -st * b + ct * z]; return [cy * a - sy * e, c, sy * a + cy * e]; };
    const [r, u, f] = [column(1, 0, 0), column(0, 1, 0), column(0, 0, 1)];
    const sweep = this.time * SWEEP;
    const circle = -(this.time - 100) * 0.05 - 1.35;
    return {
      uSpin: fromRows([r[0], u[0], f[0]], [r[1], u[1], f[1]], [r[2], u[2], f[2]]), uHalf: Math.min(width, height * 0.98) / 2 * fill,
      uBeam: normalize([Math.cos(sweep) * 0.9, 0.62, Math.sin(sweep) * 0.9]), uQuake: quakeAt(this.time),
      uPartner: [3 * Math.cos(circle), 1.15, 3 * Math.sin(circle)],
    };
  }
  protected over(uniforms: Uniforms) {
    if (!this.field) return;
    this.field.use(uniforms);
    this.gl!.drawArrays(this.gl!.POINTS, 0, FIELD);
  }
}
