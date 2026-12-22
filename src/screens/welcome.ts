/** The first visit: the real Moon, your own sky, how Astro Walk works, and what is coming up. */
import { DAY_MS } from '../astro/ephemeris';
import { planNight } from '../astro/night';
import { upcomingSkyEvents } from '../astro/sky-events';
import { pushBack } from '../lib/back';
import { cities } from '../lib/cities';
import { h, type Child } from '../lib/dom';
import { formatDay, formatTime } from '../lib/format';
import { locateDevice } from '../lib/location';
import { getState, placeLabel, update } from '../lib/store';
import { hasPro } from '../pro/access';
import { askToAlert, canAlert, planAlerts } from '../pro/alerts';
import { drawPoster } from '../pro/poster';
import { constellations } from '../sky/catalogue';
import { toast } from '../ui/toast';
import { eventArt } from './events';

/** Hides everything on Tonight except the Moon, so the first step can use the real one. */
export const setWelcoming = (on: boolean) => document.documentElement.classList.toggle('welcoming', on);

/** The whole sky over a place tonight, cropped from the poster. */
function skyDisc() {
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  let ticket = 0;
  const show = async () => {
    const mine = ++ticket;
    const { place } = getState();
    const plan = planNight(new Date(), 0, place);
    const next = h('canvas');
    await drawPoster(next, 900, {
      date: plan.dark?.start ?? plan.sunset ?? new Date(), place, placeName: '', zone: 'UTC', title: '', style: 'Midnight', names: false,
    });
    if (mine !== ticket) return;
    canvas.width = canvas.height = 900;
    canvas.getContext('2d')!.drawImage(next, 0, 0);
  };
  return { el: h('div', { class: 'tour-disc' }, canvas), show: () => void show().catch(() => {}) };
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
    const unit = high / 38;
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
    const [tall, wide] = [high * 0.86, high * 0.43];
    ctx.save();
    ctx.translate(w / 2 + sway * w * 0.46, high / 2 + Math.sin(t * 0.6) * 4);
    ctx.rotate(sway * 0.16);
    const body = new Path2D();
    body.roundRect(-wide / 2, -tall / 2, wide, tall, wide * 0.15);
    ctx.save();
    ctx.clip(body);
    ctx.fillStyle = '#0d1530';
    ctx.fill(body);
    // Back to the sky's own position, so the stars stay put while the phone moves.
    ctx.rotate(-sway * 0.16);
    ctx.translate(-(w / 2 + sway * w * 0.46), -(high / 2 + Math.sin(t * 0.6) * 4));
    ctx.strokeStyle = 'rgb(150 175 240 / 0.85)';
    ctx.lineWidth = 1.3;
    lines.forEach((line) => { ctx.beginPath(); line.forEach(([a, b]) => ctx.lineTo(x(a), y(b))); ctx.stroke(); });
    sky(true);
    ctx.fillStyle = '#ece6d8';
    ctx.font = '500 13px "Anek Latin Variable", sans-serif';
    names.forEach(([name, ra, dec]) => { const [a, b] = at(ra, dec); dot(a, b, 3.4); ctx.fillText(name, x(a) + 8, y(b) - 7); });
    ctx.fillStyle = '#a9bdf5';
    ctx.font = '600 15px "Anek Latin Variable", sans-serif';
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

/** Resolves when the person is done, with true if they want to go to Astro Walk. */
export function welcome(): Promise<boolean> {
  return new Promise((resolve) => {
    let step = 0;
    let release = () => {};
    const disc = skyDisc();
    const phone = phoneDemo();
    const stage = h('div', { class: 'tour-stage' });
    const copy = h('div', { class: 'tour-copy' });
    const el = h('section', { class: 'tour', role: 'dialog', 'aria-label': 'Welcome to Unite' }, stage, copy,
      h('button', { type: 'button', class: 'link tour-skip', onclick: () => finish(false) }, 'Skip'));

    const finish = (toSky: boolean) => {
      release();
      phone.stop();
      update({ welcomed: true });
      setWelcoming(false);
      el.classList.add('is-done');
      window.setTimeout(() => el.remove(), 350);
      resolve(toSky);
    };
    const go = (next: number) => {
      release();
      step = next;
      // Android's back button returns to the step before.
      release = step ? pushBack(() => go(step - 1)) : () => {};
      render();
    };
    const primary = (label: string, onclick: (event: Event) => void) => h('button', { type: 'button', class: 'button button-primary button-wide', onclick }, label);
    const second = (label: string, onclick: () => void) => h('button', { type: 'button', class: 'button button-wide tour-second', onclick }, label);

    const placeFacts = () => {
      const plan = planNight(new Date(), 0, getState().place);
      const cell = (term: string, value: string) => h('div', {}, h('dt', {}, term), h('dd', {}, value));
      return h('dl', { class: 'trio' }, cell('Place', placeLabel(getState().place)),
        cell('Sunset', plan.sunset ? formatTime(plan.sunset) : 'None'), cell('Dark from', plan.dark ? formatTime(plan.dark.start) : 'Never'));
    };

    const steps: (() => { stage: Child; title: string; text: string; body?: Child; actions: Child[] })[] = [
      () => ({ stage: null, title: 'The Moon tonight', text: 'Swipe it to see the nights ahead.', actions: [primary('Next', () => go(1))] }),
      () => {
        const known = getState().place.source !== 'default';
        disc.show();
        const city = h('select', { 'aria-label': 'Choose a city', onchange: () => {
          const found = cities.find((c) => c.name === city.value);
          if (found) { update({ place: { lat: found.lat, lon: found.lon, name: found.name, source: 'manual' } }); render(); }
        } }, h('option', { value: '' }, known ? 'Choose another city' : 'Choose a city'), cities.map((c) => h('option', {}, c.name)));
        const locate = async (event: Event) => {
          const button = event.currentTarget as HTMLButtonElement;
          button.disabled = true;
          button.textContent = 'Finding you…';
          const found = await locateDevice();
          if (step !== 1 || !el.isConnected) return;
          if (!found) toast('Couldn’t find you. Choose the nearest city instead.');
          render();
        };
        return {
          stage: disc.el, title: known ? 'Your sky tonight' : 'Where are you?',
          text: known ? 'Every star here is above you once it’s dark.' : 'The sky is different everywhere. Your place stays on this phone.',
          body: [known ? placeFacts() : null, city],
          actions: known ? [primary('Next', () => go(2))] : [primary('Use my location', (event) => void locate(event)), second('Not now', () => go(2))],
        };
      },
      () => {
        phone.start();
        return { stage: phone.el, title: 'Point and find', text: 'Hold your phone up in Astro Walk. It names what’s in front of you.', actions: [primary('Next', () => go(3))] };
      },
      () => {
        const now = new Date();
        const events = upcomingSkyEvents(now, getState().place).filter((e) => e.target && e.date.getTime() > now.getTime() - DAY_MS / 2).slice(0, 4);
        const on = getState().alerts.events;
        const remind = async () => {
          if (await askToAlert()) {
            update({ alerts: { ...getState().alerts, events: true } });
            await planAlerts();
            toast('We’ll remind you at 6:30 that evening');
          } else toast('You can turn reminders on later in Settings');
          render();
        };
        return {
          stage: h('ul', { class: 'tour-events' }, events.map((event) => h('li', {}, h('span', { class: 'event-art' }, eventArt(event)),
            h('span', {}, h('strong', {}, event.title), h('span', {}, formatDay(event.date)))))),
          title: 'What’s coming up', text: 'Showers, eclipses and close meetings, worked out for your place.',
          actions: [primary('Open Astro Walk', () => finish(true)), second('See tonight', () => finish(false)),
            canAlert() && hasPro() && !on ? h('button', { type: 'button', class: 'link tour-remind', onclick: () => void remind() }, 'Remind me of these') : null],
        };
      },
    ];

    function render() {
      const { stage: picture, title, text, body, actions } = steps[step]();
      if (step !== 2) phone.stop();
      el.dataset.step = String(step);
      const heading = h('h1', { tabindex: '-1' }, title);
      // The same picture stays put while only the words change.
      if (picture !== stage.firstChild) stage.replaceChildren(...(picture ? [picture as Node] : []));
      copy.replaceChildren(progress(step, steps.length), heading, h('p', {}, text));
      if (body) copy.append(h('div', { class: 'tour-body' }, body));
      copy.append(h('div', { class: 'tour-actions' }, actions));
      heading.focus({ preventScroll: true });
    }
    setWelcoming(true);
    document.body.append(el);
    render();
  });
}
