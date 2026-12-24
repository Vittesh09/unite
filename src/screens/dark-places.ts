/** Well-known dark places, and what you gain by going: the same sky from a city and from there. */
import places from '../data/dark-places.json';
import { DAY_MS, HOUR_MS, horizonFrame, type LatLon } from '../astro/ephemeris';
import { dot, everyStar, Scene, type Vec, type View } from '../indian/scene';
import { leaves, outLink } from '../lib/browser';
import { distanceKm } from '../lib/cities';
import { h } from '../lib/dom';
import { compassPoint, formatTime } from '../lib/format';
import { getState, placeLabel, update } from '../lib/store';
import { hasPro, withPro } from '../pro/access';
import { bortleAt, FAINTEST, loadDarkness, SKY_WORDS, STARS } from '../pro/darkness';
import { bestNight, outlooks } from '../pro/outlook';
import { openPanel } from '../ui/panel';
import { bortleScale } from '../ui/heat';
import { rail } from '../ui/rail';
import { toast } from '../ui/toast';

const RAD = Math.PI / 180;
const fullDay = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
/** The faintest stars drawn. Eyes reach about 3.8 under city lights. In the dark they reach about 7, and the ones beyond that make up the glow of the Milky Way. */
const CITY = 3.8;
const DARK = 8;

/** Its score: from people who have been, where they differ from the map. */
export const bortleOf = (p: LatLon & { bortle?: number }) => p.bortle ?? bortleAt(p);
/** Nearest first. */
export const darkSpots = (from: LatLon) => places.map((p) => ({ ...p, km: distanceKm(from, p) })).sort((a, b) => a.km - b.km);
/** Why the ones beyond the nearest ask for Pro. */
export const DARKER = 'Find a darker sky anywhere';
type Spot = ReturnType<typeof darkSpots>[number];

/** Faces the part of the sky with the most stars, which is where the Milky Way stands. */
async function richest(place: LatLon, at: Date): Promise<View & { az: number }> {
  const { N, E, Z } = horizonFrame(at, place);
  const stars = await everyStar();
  const views = Array.from({ length: 12 }, (_, i) => {
    const az = i * 30;
    const level = N.map((n, k) => n * Math.cos(az * RAD) + E[k] * Math.sin(az * RAD));
    const f = level.map((x, k) => x * Math.cos(42 * RAD) + Z[k] * Math.sin(42 * RAD)) as Vec;
    const u = Z.map((x, k) => x * Math.cos(42 * RAD) - level[k] * Math.sin(42 * RAD)) as Vec;
    return { az, f, u, fov: 62, count: stars.reduce((sum, s) => sum + Number(dot(s.at, f) > 0.9), 0) };
  });
  return views.reduce((a, b) => (b.count > a.count ? b : a));
}

export function openDarkPlaces(name?: string) {
  const near = darkSpots(getState().place);
  const spots = near.slice(0, Math.max(10, near.findIndex((p) => p.name === name) + 1));
  const now = new Date();
  const eyes = { faintest: CITY };
  const [city, dark] = [new Scene(0.5, eyes), new Scene(0.5, { faintest: DARK })];
  const title = h('h2');
  const far = h('p');
  const score = h('p');
  const scale = h('div');
  const best = h('p');
  const note = h('p', { class: 'quiet' });
  const there = h('span', { class: 'is-dark' });
  const facing = h('p', { class: 'quiet' });
  const links = h('div', { class: 'button-row' });
  const yours = h('span', { class: 'is-city' }, 'A big city');
  const compare = h('div', { class: 'compare' }, dark.canvas, h('div', { class: 'compare-city' }, city.canvas), h('i'),
    yours, there,
    h('input', { type: 'range', min: 0, max: 100, value: 50, 'aria-label': 'Compare a city sky with a dark one', oninput: (e: Event) => {
      const cut = Number((e.target as HTMLInputElement).value);
      compare.style.setProperty('--cut', `${cut}%`);
      // A name goes once its side is too narrow to hold it.
      compare.classList.toggle('is-most-dark', cut < 38);
      compare.classList.toggle('is-most-city', cut > 62);
    } }));
  // The nearest is free, to see what a dark sky would give.
  const picks = spots.map((p, i) => h('button', { type: 'button', class: 'spot', onclick: () => { if (i) withPro(DARKER, () => void choose(p)); else void choose(p); } },
    h('b', {}, Math.round(p.km).toLocaleString(), h('small', {}, 'km')), h('strong', {}, p.name.split(', ')[0]), h('span', {}, p.name.split(', ')[1] ?? ''), i ? h('span', { class: 'alert-pro' }) : null));
  let asked = 0;
  /** The bright side is the sky where you are, unless that is dark already. */
  const home = loadDarkness().then(() => {
    const score = bortleAt(getState().place);
    if (!score || score < 6) return;
    eyes.faintest = FAINTEST[score];
    yours.textContent = `${placeLabel(getState().place)}, Bortle ${score}`;
  }).catch(() => {});

  async function choose(p: Spot) {
    const mine = ++asked;
    const [short] = p.name.split(',');
    picks.forEach((b, i) => {
      b.setAttribute('aria-pressed', String(spots[i] === p));
      const tag = b.querySelector('.alert-pro');
      if (tag) tag.textContent = hasPro() ? '' : 'Pro';
    });
    title.textContent = short;
    there.textContent = short;
    far.textContent = `${Math.round(p.km).toLocaleString()} km away in a straight line`;
    note.textContent = p.note;
    void loadDarkness().catch(() => {}).then(() => { const b = mine === asked && bortleOf(p); if (b) { score.textContent = `Bortle ${b}. ${SKY_WORDS[b]}, up to ${STARS[b].toLocaleString()} stars.`; scale.replaceChildren(bortleScale(b, bortleAt(getState().place))); } });
    const nights = outlooks(now, p, null);
    const pick = bestNight(nights, now);
    const night = nights[pick ?? 0];
    const day = new Date(now.getTime() + (pick ?? 0) * DAY_MS);
    best.textContent = pick == null ? 'No dark night in the next two weeks' : `Best night: ${pick ? fullDay.format(day) : 'tonight'}${night.from && night.to ? `, ${formatTime(night.from)} to ${formatTime(night.to)}` : ''}`;
    links.replaceChildren(
      outLink(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`, { class: 'button button-line' }, 'Open in Maps', leaves()),
      h('button', { type: 'button', class: 'button button-line', onclick: () => withPro('Plan your night from a dark place', () => {
        update({ place: { lat: p.lat, lon: p.lon, source: 'manual', name: short } });
        toast(`Times now use ${short}. Change it back in Settings.`);
      }) }, 'Plan from here'));
    const at = night.from ? new Date(night.from.getTime() + HOUR_MS) : new Date(night.date.getTime() + 9 * HOUR_MS);
    const view = await richest(p, at).catch(() => null);
    if (!view || mine !== asked) return;
    facing.textContent = `The sky there at ${formatTime(at)}, facing ${compassPoint(view.az)}. City lights hide the rest.`;
    await home;
    await Promise.all([city.ready(), dark.ready()]);
    for (const scene of [city, dark]) { scene.show({ say: '', view: () => view, layers: [] }); scene.start(); }
  }
  const close = openPanel('Darker skies', h('div', { class: 'dark-page' }, compare, rail('Choose a place', picks),
    h('div', { class: 'dark-words', 'aria-live': 'polite' }, title, score, scale, far, best, note, links), facing,
    h('p', { class: 'quiet' }, 'Scores are estimates from NASA’s 2016 night lights. Check access, permits and roads before you travel.')));
  close.onclose = () => { asked += 1; city.stop(); dark.stop(); };
  void choose(spots.find((p) => p.name === name) ?? spots[0]);
}
