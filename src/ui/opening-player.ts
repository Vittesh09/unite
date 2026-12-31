/** Plays the opening's picture: gets everything ready unseen first, then keeps to the clock. */
import { FULL, makeScene, SHORT, type View } from './opening-scene';

/** How a run went: frames shown, how many came late, the longest gap, and what one frame costs to draw. */
export interface Run { frames: number; late: number; worst: number; usual: number; cost: number; ratio: number }

/**
 * The opening's own clock, given the time since the last frame. It keeps to real time, but when the phone stumbles the picture goes on
 * from where it was, a little faster, until it has caught up. So it never jumps. A phone that is always slow is simply followed.
 */
export function steadyClock() {
  let time = 0;
  let behind = 0;
  /** How long a frame takes on this phone. */
  let usual = 1000 / 60;
  return (gap: number) => {
    behind += gap;
    // Unite was in the background: there is nothing left to catch up with.
    if (behind > 1000) { time += behind; behind = 0; return time; }
    const by = Math.min(behind, Math.min(gap, usual * 1.5) * 1.5);
    usual += (Math.min(gap, usual * 2) - usual) * 0.1;
    behind -= by;
    time += by;
    return time;
  };
}

/** `also` is called with the time of every frame. */
export function player(canvas: HTMLCanvasElement, full: boolean, also = (_time: number, _view: View) => {}) {
  const at = full ? FULL : SHORT;
  const scene = makeScene(canvas, at);
  if (!scene) return null;
  let view: View;
  let ratio = 2;
  let cost = 0;
  let frame = 0;
  let shown = 0;

  /** Draws moments of it unseen, so the phone has everything ready, and settles how fine it can be drawn before anyone sees it. */
  const warm = (now: View) => {
    view = now;
    const measure = () => {
      const moments = [at.sign + 0.6, at.open + 0.5, at.gather + 2, at.burst + 1].filter((t) => t > 0);
      moments.forEach((t) => scene.draw(t, { ...view, ratio }));
      scene.settle();
      const start = performance.now();
      for (let i = 0; i < 8; i += 1) scene.draw(moments[i % moments.length], { ...view, ratio });
      scene.settle();
      cost = (performance.now() - start) / 8;
    };
    ratio = Math.min(view.ratio, 2);
    measure();
    if (cost > 5) { ratio = Math.min(ratio, 1.25); measure(); }
    // Nothing shows until it starts.
    scene.clear();
    return { ...view, ratio };
  };

  /** `begun` is called with the first frame, so whatever goes with the picture starts at the very same moment. */
  const go = (begun = () => {}) => new Promise<Run>((resolve, reject) => {
    const gaps: number[] = [];
    const clock = steadyClock();
    let last = 0;
    const step = (now: number) => {
      if (!last) begun(); else gaps.push(now - last);
      const time = clock(last ? now - last : 0) / 1000;
      last = now;
      shown += 1;
      try { scene.draw(Math.min(time, at.end), { ...view, ratio }); also(Math.min(time, at.end), { ...view, ratio }); } catch (error) { reject(error as Error); return; }
      if (time < at.end) { frame = requestAnimationFrame(step); return; }
      const usual = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
      resolve({ frames: gaps.length, late: gaps.filter((gap) => gap > usual * 1.5).length, worst: Math.max(...gaps), usual, cost, ratio });
    };
    frame = requestAnimationFrame(step);
  });

  return {
    warm, go,
    /** How many frames have been drawn, so a start that hangs is noticed. */
    shown: () => shown,
    see(now: View) { view = now; },
    release() { cancelAnimationFrame(frame); scene.release(); },
  };
}
