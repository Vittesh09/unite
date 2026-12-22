import { DAY_MS, moonInfo } from '../../src/astro/ephemeris';
import { planNight } from '../../src/astro/night';
import { upcomingSkyEvents } from '../../src/astro/sky-events';
import { timeIn, type City } from '../../src/lib/cities';
import { h } from '../../src/lib/dom';
import { compassPoint } from '../../src/lib/format';
import { getState } from '../../src/lib/store';
import { asPoster, KINDS } from '../../src/pro/moments';
import { moonNakshatra } from '../../src/pro/nakshatra';
import { drawPoster } from '../../src/pro/poster';
import { findByName, type SkyObject } from '../../src/sky/catalogue';
import { SkyView } from '../../src/sky/sky-view';
import { moonTime } from '../../src/ui/moon-time';
import { cityCalled, fillCities, kinds, sample, whenNear } from './shared';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const picker = $<HTMLSelectElement>('#city');
fillCities(picker);
let city: City = cityCalled(picker.value);

const clock = (date: Date) => new Intl.DateTimeFormat('en-IN', { timeZone: city.zone, hour: 'numeric', minute: '2-digit' }).format(date);
const dayName = (date: Date) => new Intl.DateTimeFormat('en-IN', { timeZone: city.zone, weekday: 'long', day: 'numeric', month: 'long', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }).format(date);

/* The Moon, which can be swiped through the nights ahead */
const line = $('.rise-line');
const say = (days: number, more = '') => {
  const date = new Date(Date.now() + days * DAY_MS);
  const { name, lit } = moonInfo(date);
  line.textContent = `${days < 0.5 ? 'Tonight' : dayName(date)}: ${name.toLowerCase()}, ${Math.round(lit * 100)}% lit. ${more}`;
};
const moon = moonTime({
  onMove: (_, days) => say(days),
  onSettle(days) {
    const { dark } = planNight(new Date(), days, city);
    say(days, dark ? `Fully dark from ${clock(dark.start)}.` : 'It never gets fully dark.');
  },
});
$('.rise-moon').append(moon.el);

/* Astro Walk itself */
let view: SkyView | null = null;
const nineTonight = () => timeIn(city.zone, new Intl.DateTimeFormat('en-CA', { timeZone: city.zone }).format(new Date()), '21:00');
const tip = $('.walk-tip');
const go = $('.walk-go');
const NAMED = ['Moon', 'Venus', 'Jupiter', 'Saturn', 'Mars', 'Sirius', 'Orion', 'Pleiades', 'Scorpius', 'Arcturus', 'Vega', 'Crux'];
let touched = false;

function meet(object: SkyObject | null) {
  touched = true;
  view!.select(object);
  if (!object) { tip.textContent = 'Drag to look around'; return; }
  const { alt, az } = view!.directionOf(object);
  tip.textContent = `${object.name}, ${alt < 0 ? 'below the horizon' : `${Math.round(alt)}° up in the ${compassPoint(az)}`}`;
}
function setSky() {
  if (!view) return;
  view.select(null);
  view.setScene(nineTonight(), city);
  // Open on a shape people know, a little to one side of the middle.
  const known = ['Orion', 'Scorpius', 'Crux', 'Cygnus'].map(findByName).find((o) => o && view!.directionOf(o).alt > 20);
  const at = known ? view.directionOf(known) : { az: 180, alt: 30 };
  view.lookAt({ az: at.az + 6, alt: Math.min(48, at.alt - 6) });
  tip.textContent = 'Drag to look around';
  const up = NAMED.map(findByName).filter((o): o is SkyObject => !!o && view!.directionOf(o).alt > 10).slice(0, 6);
  go.replaceChildren(...up.map((o) => h('button', { type: 'button', class: 'button button-line', onclick: () => { meet(o); view!.flyTo(o, 46); } }, o.name)));
}
whenNear($('.walk-sky'), () => {
  const box = $('.walk-sky');
  try { view = new SkyView(); } catch { box.replaceChildren(h('p', { class: 'walk-none' }, 'This browser can’t draw the star map. The app can.')); return; }
  // Old orbits would put satellites in the wrong place, and only the app fetches new ones.
  view.setLayers({ ...getState().layers, satellites: false });
  view.onSelect = meet;
  view.canvas.addEventListener('pointerdown', () => { touched = true; });
  // The wheel belongs to the page here.
  view.el.addEventListener('wheel', (event) => event.stopPropagation(), { capture: true, passive: true });
  box.prepend(view.el);
  setSky();
  let shown = false;
  const drift = () => {
    if (!shown || touched || calm) return;
    view!.lookAt({ az: view!.camera.az + 0.025, alt: view!.camera.alt });
    requestAnimationFrame(drift);
  };
  new IntersectionObserver(([entry]) => {
    shown = entry.isIntersecting;
    if (shown) { view!.start(); drift(); } else view!.stop();
  }).observe(box);
});

/* The four kinds of night */
const row = $('.nights-row');
const posters = kinds.map((kind) => ({ kind, canvas: h('canvas', { 'aria-hidden': 'true' }) }));
row.append(...posters.map(({ kind, canvas }) => h('a', { href: `/moments#${kind}` }, canvas, h('strong', {}, KINDS[kind].name), h('span', {}, KINDS[kind].detail))));
whenNear(row, () => void (async () => { for (const { kind, canvas } of posters) await drawPoster(canvas, 720, asPoster(sample(kind))); })().catch(() => {}));

/* What it would tell you next, and where the Moon is tonight */
function tell() {
  const now = new Date();
  const next = upcomingSkyEvents(now, city, 200).filter((e) => e.date > now);
  const best = [...next.filter((e) => e.priority === 1), ...next.filter((e) => e.priority === 2)].slice(0, 3).sort((a, b) => a.date.getTime() - b.date.getTime());
  $('.tell-list').replaceChildren(...best.map((e) => h('li', { class: 'glass' }, h('strong', {}, e.title), h('time', { datetime: e.date.toISOString() }, dayName(e.date)), h('span', {}, e.detail))));
  const { nakshatra } = moonNakshatra(nineTonight());
  $('.india-name').textContent = nakshatra.hindi;
  $('.india-now').textContent = `Tonight the Moon is in ${nakshatra.name}. Unite has all 27 nakshatras and their stories, constellation names in Hindi, and every ISRO launch and satellite.`;
}

function show() {
  city = cityCalled(picker.value);
  moon.reset(new Date(), city.lat < 0);
  moon.goTo(0);
  setSky();
  tell();
}
picker.addEventListener('change', show);
show();
