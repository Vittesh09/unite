/**
 * The opening. Stars burst out, ease back together into a ring that turns to show the Unite sign, then one clean line takes over and opens into the ring of light around the Moon.
 * The page draws the stars and has nothing else to do meanwhile. The words and fades are handed to the browser as finished animations.
 * Drawing the stars in a worker looked better on paper, but on a Pixel 6a it froze on the first frame.
 */
import { h } from '../lib/dom';
import { moonDrawn } from '../lib/opened';
import { getState } from '../lib/store';
import { player } from './opening-player';
import { music, soundButton } from './music';
import { RING_AT } from './moon-time';
import { ease, FULL, OPEN, out, SHORT, sway, type View } from './opening-scene';
import { drawLine, openingSign, openingSize } from './sign-line';

const wait = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });

function look(): View {
  const { innerWidth: width, innerHeight: height } = window;
  const box = (document.querySelector('.tour .moon-time') ?? document.querySelector('.moon-time'))?.getBoundingClientRect();
  return {
    width, height, ratio: window.devicePixelRatio, red: getState().nightMode,
    dial: box?.width ? { x: box.left + box.width / 2 - width / 2, y: height / 2 - box.top - box.height / 2, radius: box.width / 2 * RING_AT }
      : { x: 0, y: height * 0.15, radius: width * 0.4 },
  };
}

/** Draws the line from the sign to the ring. It lies under the stars, which fade and leave it there. */
function liner(canvas: HTMLCanvasElement, AT: typeof FULL) {
  const ink = canvas.getContext('2d')!;
  return (t: number, { width, height, ratio, dial, red }: View) => {
    if (t < AT.open - 0.1) return;
    const [w, tall] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== w || canvas.height !== tall) { canvas.width = w; canvas.height = tall; canvas.classList.toggle('is-red', red); }
    ink.setTransform(ratio, 0, 0, ratio, 0, 0);
    ink.clearRect(0, 0, width, height);
    const open = ease(t, AT.open, OPEN);
    const size = openingSize(width) + (dial.radius - openingSize(width)) * open;
    const line = openingSign(open, ease(t, AT.open, 0.85), sway(t, AT), size, width, height, dial.x * open, height * 0.05 * (1 - open) + dial.y * open);
    // Home's own ring takes its place.
    drawLine(ink, line, ease(t, AT.open - 0.1, 0.1) * (1 - ease(t, AT.fade, AT.end - AT.fade)), 1 - ease(t, AT.open + 0.1, 0.8), size);
  };
}

/** Plays at every fresh start, in full on the first visit. A tap skips it. `behind` is what must be drawn before it starts. Resolves once the app is in view. */
export async function playIntro(full: boolean, behind?: Promise<unknown>): Promise<void> {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const AT = full ? FULL : SHORT;
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const line = h('canvas', { 'aria-hidden': 'true' });
  const shade = h('div', { class: 'intro-shade' });
  const letters = [...'Unite'].map((letter) => h('span', {}, letter));
  const word = h('div', { class: 'intro-word', 'aria-hidden': 'true' }, letters);
  const about = h('div', { class: 'intro-about', 'aria-hidden': 'true' }, 'Everyday astronomy app');
  let skip = () => {};
  const skipped = new Promise<void>((resolve) => { skip = resolve; });
  const intro = h('button', { type: 'button', class: 'intro', 'aria-label': 'Skip opening', onclick: () => skip() }, shade, line, canvas, word, about);
  const sound = full ? soundButton() : null;
  // The glass bar blurs whatever is behind it again for every frame, so it only comes in afterwards.
  document.documentElement.classList.add('opening');
  document.body.append(intro, ...(sound ? [sound] : []));
  // The ring becomes the dial around the Moon, so the real one stays out of sight until it has landed there.
  const dial = document.querySelector<HTMLElement>('.moon-dial');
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
    film = player(canvas, full, liner(line, AT));
    if (!film) return;
    // The Moon's map is large. Putting it in place while the opening plays would make it stumble.
    await Promise.race([Promise.all([moonDrawn, document.fonts?.load('250 44px "Anek Latin Variable"', 'Unite').catch(() => {}), full ? music.ready() : null, behind]), wait(2500)]);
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
    // Under the welcome's words a faint sky comes up with it.
    play(document.querySelector('.tour-sky'), AT.reveal, AT.end + 0.6, (time) => ({ opacity: ease(time, AT.reveal, 1.9) }));
    play(dial, AT.fade, AT.end, (time) => ({ opacity: ease(time, AT.fade, AT.end - AT.fade) }));
    // On a busy first start the browser can take a moment to begin these. The picture waits, so the two never drift apart.
    await Promise.race([Promise.all(playing.map((animation) => animation.ready)).catch(() => {}), wait(1500)]);
    // One that hangs, or never gets going, gives way to the app.
    const stuck = wait(1000).then(() => (film!.shown() < 3 ? null : wait(AT.end * 1000 - 600).then(() => null)));
    await Promise.race([film.go(() => { if (full) music.begin(); }), stuck]);
  }

  await Promise.race([perform().catch(() => { /* The app simply opens without it. */ }), skipped]);
  if (dial) dial.style.opacity = '';
  // Skipped, or never started: the music goes straight to its quiet part.
  if (full) music.settle();
  // The words hold still while everything fades. What stays goes back to being itself.
  playing.forEach((animation) => { if (!intro.contains((animation.effect as KeyframeEffect).target)) animation.cancel(); });
  intro.classList.add('is-done');
  document.documentElement.classList.remove('opening');
  await wait(350);
  window.removeEventListener('resize', resized);
  intro.remove();
  (film as ReturnType<typeof player>)?.release();
}
