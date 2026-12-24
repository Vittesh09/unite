/**
 * The opening. Stars burst out, ease back together into a ring that turns to show the Unite sign, then it turns again to become the dial around the Moon.
 * The page draws the stars and has nothing else to do meanwhile. The words and fades are handed to the browser as finished animations.
 * Drawing the stars in a worker looked better on paper, but on a Pixel 6a it froze on the first frame.
 */
import { h } from '../lib/dom';
import { moonDrawn } from '../lib/opened';
import { getState } from '../lib/store';
import { STORE } from '../pro/access';
import { player, type Run } from './opening-player';
import { ease, FULL, out, SHORT, type View } from './opening-scene';

const wait = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });

/** How far the dial around the Moon is turned, in radians. */
const dialAngle = () => -Number(/-?[\d.]+/.exec(document.querySelector('.moon-dial g')?.getAttribute('transform') ?? '')?.[0] ?? 0) * Math.PI / 180;

function look(): View {
  const { innerWidth: width, innerHeight: height } = window;
  const box = document.querySelector('.moon-time')?.getBoundingClientRect();
  return {
    width, height, ratio: window.devicePixelRatio, red: getState().nightMode,
    dial: box?.width ? { x: box.left + box.width / 2 - width / 2, y: height / 2 - box.top - box.height / 2, radius: box.width / 2, angle: dialAngle() }
      : { x: 0, y: height * 0.15, radius: width * 0.4, angle: 0 },
  };
}

/** For test versions: how the last opening went on this phone. */
export const lastRun = () => (STORE === 'practice' ? localStorage.getItem('unite.opening') : null);
const note = ({ frames, late, worst, usual, cost, ratio }: Run) => {
  if (STORE === 'practice') localStorage.setItem('unite.opening', `${frames} frames, ${late} late, longest ${Math.round(worst)} ms, usual ${usual.toFixed(1)} ms, drawing ${cost.toFixed(1)} ms at ${ratio.toFixed(2)}`);
};

/** Plays at every fresh start, in full on the first visit. A tap skips it. Resolves once the app is in view. */
export async function playIntro(full: boolean): Promise<void> {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const AT = full ? FULL : SHORT;
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const shade = h('div', { class: 'intro-shade' });
  const letters = [...'Unite'].map((letter) => h('span', {}, letter));
  const word = h('div', { class: 'intro-word', 'aria-hidden': 'true' }, letters);
  const about = h('div', { class: 'intro-about', 'aria-hidden': 'true' }, 'Everyday astronomy app');
  let skip = () => {};
  const skipped = new Promise<void>((resolve) => { skip = resolve; });
  const intro = h('button', { type: 'button', class: 'intro', 'aria-label': 'Skip opening', onclick: () => skip() }, shade, canvas, word, about);
  // The glass bar blurs whatever is behind it again for every frame, so it only comes in afterwards.
  document.documentElement.classList.add('opening');
  document.body.append(intro);
  // The ring becomes the dial around the Moon, so the real one stays out of sight until it has landed there.
  const dial = document.querySelector<SVGElement>('.moon-dial');
  if (dial) dial.style.opacity = '0';
  const playing: Animation[] = [];
  /** Hands a change over to the browser as steps worked out beforehand. */
  const play = (el: Element | null, from: number, to: number, at: (time: number) => Keyframe) => {
    if (!el) return;
    const begin = Math.max(0, from);
    const steps = Math.ceil((to - begin) * 30);
    playing.push(el.animate(Array.from({ length: steps + 1 }, (_, i) => at(begin + (to - begin) * i / steps)), { delay: begin * 1000, duration: (to - begin) * 1000, fill: 'both' }));
  };

  let film: ReturnType<typeof player> = null;
  const resized = () => film?.see(look());

  async function perform() {
    film = player(canvas, full);
    if (!film) return;
    // The Moon's map is large. Putting it in place while the opening plays would make it stumble.
    await Promise.race([Promise.all([moonDrawn, document.fonts?.load('250 44px "Anek Latin Variable"', 'Unite').catch(() => {})]), wait(2500)]);
    film.warm(look());
    window.addEventListener('resize', resized);
    const gone = (time: number) => ease(time, AT.leave, 0.35);
    letters.forEach((letter, i) => play(letter, AT.word, AT.leave + 0.35, (time) => ({
      opacity: ease(time, AT.word, 0.7) * (1 - gone(time)),
      // The letters come together.
      transform: `translateX(${(i - 2) * (1 - out(time, AT.word + Math.abs(i - 2) * 0.05, 1.0)) * 0.7}em)`,
    })));
    play(about, AT.word + 0.25, AT.leave + 0.35, (time) => ({ opacity: ease(time, AT.word + 0.25, 0.7) * (1 - gone(time)) }));
    play(shade, AT.reveal, AT.reveal + 0.8, (time) => ({ opacity: 1 - ease(time, AT.reveal, 0.8) }));
    play(dial, AT.fade, AT.end, (time) => ({ opacity: ease(time, AT.fade, AT.end - AT.fade) }));
    // On a busy first start the browser can take a moment to begin these. The picture waits, so the two never drift apart.
    await Promise.race([Promise.all(playing.map((animation) => animation.ready)).catch(() => {}), wait(1500)]);
    // One that hangs, or never gets going, gives way to the app.
    const stuck = wait(1000).then(() => (film!.shown() < 3 ? null : wait(AT.end * 1000 - 600).then(() => null)));
    const run = await Promise.race([film.go(), stuck]);
    if (run) note(run);
  }

  await Promise.race([perform().catch(() => { /* The app simply opens without it. */ }), skipped]);
  if (dial) dial.style.opacity = '';
  // The words hold still while everything fades. Only the dial goes back to being itself.
  playing.forEach((animation) => { if ((animation.effect as KeyframeEffect).target === dial) animation.cancel(); });
  intro.classList.add('is-done');
  document.documentElement.classList.remove('opening');
  await wait(350);
  window.removeEventListener('resize', resized);
  intro.remove();
  (film as ReturnType<typeof player>)?.release();
}
