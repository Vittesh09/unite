/**
 * The app's own short opening, once a visit: the sign of stars settles, a clean line takes over, and it opens into the edge of the Moon as the Moon rises.
 * The page is ready beneath it. Any tap, key or scroll goes straight there. The first lines of index.html decide whether it plays, before anything is drawn.
 */
import { ease, makeScene, OPEN, out, sway, type Times, type View } from '../../src/ui/opening-scene';
import { drawLine, openingSign, openingSize } from '../../src/ui/sign-line';

/** The app's short opening with a shorter hold. */
const AT: Times = { burst: -9, gather: -5, turn: -1.1, sign: -0.25, word: 0, leave: 1.2, open: 1.25, reveal: 1.5, fade: 2.35, end: 2.75 };
/** Where the Moon's edge lies in moon.webp: middle and radius, as parts of its width. */
const MOON = { x: 706 / 1400, y: 683 / 1400, radius: 670 / 1400 };
const root = document.documentElement;

export async function hello(moon: HTMLElement) {
  const stage = document.createElement('div');
  stage.className = 'hello';
  stage.setAttribute('aria-hidden', 'true');
  const [line, stars] = [document.createElement('canvas'), document.createElement('canvas')];
  const word = document.createElement('p');
  const letters = [...'Unite'].map((letter) => Object.assign(document.createElement('span'), { textContent: letter }));
  word.append(...letters);
  stage.append(line, stars, word);

  const scene = makeScene(stars, AT);
  const ink = line.getContext('2d');
  let over = !scene || !ink;
  const skip = () => { over = true; };
  const ways = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
  ways.forEach((way) => addEventListener(way, skip, { passive: true }));

  const look = (): View => {
    const [width, height] = [root.clientWidth, innerHeight];
    const box = moon.getBoundingClientRect();
    return { width, height, ratio: Math.min(devicePixelRatio, 2), red: false,
      dial: { x: box.left + box.width * MOON.x - width / 2, y: height / 2 - box.top - box.width * MOON.y, radius: box.width * MOON.radius } };
  };
  const draw = (t: number) => {
    const view = look();
    const { width, height, ratio, dial } = view;
    scene!.draw(t, view);
    const [w, tall] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (line.width !== w || line.height !== tall) { line.width = w; line.height = tall; }
    ink!.setTransform(ratio, 0, 0, ratio, 0, 0);
    ink!.clearRect(0, 0, width, height);
    if (t > AT.open - 0.1) {
      const open = ease(t, AT.open, OPEN);
      const size = openingSize(width) + (dial.radius - openingSize(width)) * open;
      drawLine(ink!, openingSign(open, ease(t, AT.open, 0.85), sway(t, AT), size, width, height, dial.x * open, height * 0.05 * (1 - open) + dial.y * open),
        ease(t, AT.open - 0.1, 0.1) * (1 - ease(t, AT.fade, AT.end - AT.fade)), 1 - ease(t, AT.open + 0.1, 0.5), size);
    }
    const gone = 1 - ease(t, AT.leave, 0.35);
    letters.forEach((letter, i) => {
      letter.style.opacity = String(ease(t, AT.word, 0.6) * gone);
      letter.style.transform = `translateX(${(i - 2) * (1 - out(t, AT.word + Math.abs(i - 2) * 0.05, 0.9)) * 0.7}em)`;
    });
    stage.style.setProperty('--shade', String(1 - ease(t, AT.reveal, 0.8)));
  };

  try {
    if (!over) {
      draw(0);
      document.body.append(stage);
      await new Promise<void>((resolve, reject) => {
        let [time, last] = [0, 0];
        const step = (now: number) => {
          // A page that stumbles goes on from where it was, so the picture never jumps.
          time += last ? Math.min(now - last, 50) / 1000 : 0;
          last = now;
          if (over || time >= AT.end) { resolve(); return; }
          try { draw(time); } catch (error) { reject(error as Error); return; }
          // From here on the stage carries the dark, and the Moon starts to rise under it.
          if (time > AT.open) root.classList.remove('is-opening');
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }
  } catch { /* The page simply shows without it. */ }
  root.classList.remove('is-opening');
  ways.forEach((way) => removeEventListener(way, skip));
  stage.classList.add('is-done');
  setTimeout(() => { stage.remove(); scene?.release(); }, 350);
}
