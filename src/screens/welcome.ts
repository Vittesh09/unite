/** The first visit: what Unite is, the nights you can keep, and the two ways to explore. */
import { pushBack } from '../lib/back';
import { h, type Child } from '../lib/dom';
import { update } from '../lib/store';
import { drawPoster } from '../pro/poster';
import { constellations } from '../sky/catalogue';
import { asPoster } from '../pro/moments';
import { music } from '../ui/music';
import { example } from './moments';

/** Hides everything on Home except the Moon, so the first step can use the real one. */
export const setWelcoming = (on: boolean) => document.documentElement.classList.toggle('welcoming', on);

/** A finished poster, as it would be kept. */
function posterPicture() {
  const canvas = h('canvas', { class: 'tour-poster', 'aria-hidden': 'true' });
  void drawPoster(canvas, 900, asPoster(example('met'))).catch(() => {});
  return canvas;
}

/** A phone passing over the stars. Whatever is behind it gets its lines and name. */
function phoneDemo() {
  const canvas = h('canvas', { class: 'tour-phone', 'aria-hidden': 'true' });
  const orion = constellations.find((c) => c.name === 'Orion')!;
  const RAD = Math.PI / 180;
  const at = (ra: number, dec: number) => [-(((ra - 84 + 540) % 360) - 180) * Math.cos(dec * RAD), -(dec - 1)] as const;
  const lines = orion.lines.map((line) => Array.from({ length: line.length / 2 }, (_, i) => at(line[i * 2], line[i * 2 + 1])));
  // The same faint stars every time.
  const dust = Array.from({ length: 170 }, (_, i) => [((i * 0.754877) % 1 - 0.5) * 50, ((i * 0.569840) % 1 - 0.5) * 50, 0.3 + (i * 0.381966 % 1) * 0.8]);
  const names = [['Betelgeuse', 88.8, 7.4], ['Rigel', 78.6, -8.2]] as const;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame = 0;

  function draw(now: number) {
    const [w, high] = [canvas.clientWidth, canvas.clientHeight];
    if (!w) return;
    const ratio = Math.min(devicePixelRatio, 3);
    if (canvas.width !== Math.round(w * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(high * ratio); }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, high);
    // On a narrow picture everything shrinks together, so the tilted phone keeps its corners.
    const room = Math.min(high, w * 1.3);
    const unit = room / 38;
    const x = (v: number) => w / 2 + v * unit;
    const y = (v: number) => high / 2 + v * unit;
    const dot = (a: number, b: number, r: number) => { ctx.beginPath(); ctx.arc(x(a), y(b), r, 0, 7); ctx.fill(); };
    const sky = (near: boolean) => {
      ctx.fillStyle = near ? '#dfe6ff' : '#7f8aa8';
      dust.forEach(([a, b, r]) => dot(a, b, near ? r * 1.3 : r));
      lines.flat().forEach(([a, b]) => dot(a, b, near ? 2.2 : 1.5));
    };
    sky(false);

    const t = still ? 0 : now / 1000;
    // Drifts in from the side, rests on Orion, then drifts on.
    const sway = still ? 0 : Math.sin(t * 0.75) ** 3;
    const [tall, wide] = [room * 0.86, room * 0.43];
    // Far enough to leave Orion, never out of the picture.
    const reach = Math.max(4, (w - wide) / 2 - tall * 0.08 - 3);
    const size = Math.min(15, room / 17);
    ctx.save();
    ctx.translate(w / 2 + sway * reach, high / 2 + Math.sin(t * 0.6) * 4);
    ctx.rotate(sway * 0.16);
    const body = new Path2D();
    // Square corners where rounded ones aren't known yet.
    if (typeof body.roundRect === 'function') body.roundRect(-wide / 2, -tall / 2, wide, tall, wide * 0.15);
    else body.rect(-wide / 2, -tall / 2, wide, tall);
    ctx.save();
    ctx.clip(body);
    ctx.fillStyle = '#0d1530';
    ctx.fill(body);
    // Back to the sky's own position, so the stars stay put while the phone moves.
    ctx.rotate(-sway * 0.16);
    ctx.translate(-(w / 2 + sway * reach), -(high / 2 + Math.sin(t * 0.6) * 4));
    ctx.strokeStyle = 'rgb(150 175 240 / 0.85)';
    ctx.lineWidth = 1.3;
    lines.forEach((line) => { ctx.beginPath(); line.forEach(([a, b]) => ctx.lineTo(x(a), y(b))); ctx.stroke(); });
    sky(true);
    ctx.fillStyle = '#ece6d8';
    ctx.font = `500 ${size * 0.87}px "Anek Latin Variable", sans-serif`;
    names.forEach(([name, ra, dec]) => { const [a, b] = at(ra, dec); dot(a, b, 3.4); ctx.textAlign = name === 'Rigel' ? 'right' : 'left'; ctx.fillText(name, x(a) + (name === 'Rigel' ? -8 : 8), y(b) - 7); });
    ctx.fillStyle = '#a9bdf5';
    ctx.font = `600 ${size}px "Anek Latin Variable", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Orion', x(0), y(15.2));
    ctx.textAlign = 'left';
    ctx.restore();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ece6d8';
    ctx.stroke(body);
    ctx.restore();
  }
  const tick = (now: number) => { draw(now); if (!still) frame = requestAnimationFrame(tick); };
  return { el: canvas, start: () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(tick); }, stop: () => cancelAnimationFrame(frame) };
}

/** The Moon fills up as you go through the steps. */
function progress(step: number, steps: number) {
  return h('ol', { class: 'tour-progress', 'aria-label': `Step ${step + 1} of ${steps}` }, Array.from({ length: steps }, (_, i) => {
    const lit = (i + 1) / steps;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '-6 -6 12 12');
    const path = document.createElementNS(NS, 'path');
    const bulge = 5 * Math.abs(2 * lit - 1);
    path.setAttribute('d', `M0 -5A5 5 0 0 1 0 5A${bulge} 5 0 0 ${lit < 0.5 ? 0 : 1} 0 -5Z`);
    svg.append(path);
    return h('li', { class: i === step ? 'is-here' : '' }, svg);
  }));
}

/** Resolves when the person is done, with true if they went through to the end. */
export function welcome(): Promise<boolean> {
  return new Promise((resolve) => {
    let step = 0;
    let release = () => {};
    const phone = phoneDemo();
    const poster = posterPicture();
    const stage = h('div', { class: 'tour-stage' });
    const copy = h('div', { class: 'tour-copy' });
    const el = h('section', { class: 'tour', role: 'dialog', 'aria-label': 'Welcome to Unite' }, stage, copy,
      h('button', { type: 'button', class: 'link tour-skip', onclick: () => finish(false) }, 'Skip'));

    const finish = (whole: boolean) => {
      release();
      phone.stop();
      music.end();
      update({ welcomed: true });
      setWelcoming(false);
      el.classList.add('is-done');
      window.setTimeout(() => el.remove(), 350);
      resolve(whole);
    };
    const go = (next: number) => {
      release();
      step = next;
      // Android's back button returns to the step before.
      release = step ? pushBack(() => go(step - 1)) : () => {};
      render();
    };
    const way = (picture: Child, name: string, text: string) => h('li', {}, h('div', { class: 'tour-picture' }, picture), h('div', {}, h('h2', {}, name), h('p', {}, text)));
    const ways = h('ul', { class: 'tour-ways' },
      way(phone.el, 'Astro Walk', 'Point your phone at the sky. It names what’s there.'),
      way(h('img', { src: 'images/saturn.webp', alt: '' }), 'Explore', 'Planets, constellations and the deep sky.'));

    const steps: { stage: Node | null; title: string; text?: string; action: string }[] = [
      // The Moon behind this one is the real one on Home.
      { stage: null, title: 'Welcome to Unite', text: 'See what’s in the sky above you, find it with your phone, and keep the nights that matter.', action: 'Next' },
      { stage: poster, title: 'Save your moments', text: 'Bring back the sky from when you met, married or were born.', action: 'Next' },
      { stage: ways, title: 'Explore the sky', action: 'Start' },
    ];

    function render() {
      const { stage: picture, title, text, action } = steps[step];
      const last = step === steps.length - 1;
      if (last) phone.start(); else phone.stop();
      el.dataset.step = String(step);
      const heading = h('h1', { tabindex: '-1' }, title);
      stage.replaceChildren(...(picture ? [picture] : []));
      copy.replaceChildren(progress(step, steps.length), heading, ...(text ? [h('p', {}, text)] : []),
        h('button', { type: 'button', class: 'button button-primary button-wide', onclick: () => (last ? finish(true) : go(step + 1)) }, action));
      heading.focus({ preventScroll: true });
    }
    setWelcoming(true);
    document.body.append(el);
    render();
  });
}
