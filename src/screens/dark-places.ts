/** Well-known dark places, and what you gain by going: the same sky from a city and from there. */
import { DAY_MS, HOUR_MS, horizonFrame, type LatLon } from '../astro/ephemeris';
import { dot, everyStar, Scene, type Vec, type View } from '../indian/scene';
import { leaves, outLink } from '../lib/browser';
import { h } from '../lib/dom';
import { formatTime } from '../lib/format';
import { getState, placeLabel } from '../lib/store';
import { bortleAt, FAINTEST, SKY_WORDS, STARS } from '../pro/darkness';
import { bestNight, outlooks } from '../pro/outlook';
import { byScore, countryFor, darkSpots, loadSpots, spotsScoring, type Spot } from '../pro/spots';
import { withPro } from '../pro/access';
import { lines } from '../ui/list';
import { openPanel } from '../ui/panel';
import { bortlePicker, bortleTag } from '../ui/heat';
import { proMark } from '../ui/pro-mark';
import { rail, sectionHead } from '../ui/rail';

const RAD = Math.PI / 180;
const fullDay = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
/** The faintest stars drawn. Eyes reach about 3.8 under city lights. In the dark they reach about 7, and the ones beyond that make up the glow of the Milky Way. */
const CITY = 3.8;
const DARK = 8;

export const mapsUrl = (p: LatLon) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;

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

export async function openDarkPlaces(name?: string) {
  await loadSpots();
  const near = darkSpots(getState().place, 99);
  if (!near.length) return;
  /** The nearest few, darkest first. */
  const around = byScore(near.slice(0, Math.max(10, near.findIndex((p) => p.name === name) + 1)));
  const country = countryFor(getState().place) ?? '';
  let spots = around;
  let picks: HTMLElement[] = [];
  const now = new Date();
  const eyes = { faintest: CITY };
  const theirs = { faintest: DARK };
  const [city, dark] = [new Scene(0.5, eyes), new Scene(0.5, theirs)];
  const title = h('h2');
  const far = h('p');
  const score = h('p', { class: 'dark-score' });
  const scale = h('div');
  const list = h('div');
  const best = h('p');
  const note = h('p', { class: 'dark-note' });
  const there = h('span', { class: 'is-dark' });
  const links = h('div', { class: 'button-row' });
  const yours = h('span', { class: 'is-city' }, 'A big city');
  const compare = h('div', { class: 'compare' }, h('div', { class: 'compare-there' }, dark.canvas), h('div', { class: 'compare-city' }, city.canvas), h('i'),
    yours, there,
    h('input', { type: 'range', min: 0, max: 100, value: 50, 'aria-label': 'Compare a city sky with a dark one', oninput: (e: Event) => {
      const cut = Number((e.target as HTMLInputElement).value);
      compare.style.setProperty('--cut', `${cut}%`);
      // A name goes once its side is too narrow to hold it.
      compare.classList.toggle('is-most-dark', cut < 38);
      compare.classList.toggle('is-most-city', cut > 62);
    } }));
  let asked = 0;
  /** The bright side is the sky where you are, unless that is dark already. */
  const mineIs = bortleAt(getState().place);
  if (mineIs && mineIs > 5) {
    eyes.faintest = FAINTEST[mineIs];
    yours.textContent = `${placeLabel(getState().place)}, Bortle ${mineIs}`;
  }

  /** The nearest places, or those with one score. Tapping the lit number again goes back to the nearest. */
  let only: number | null = null;
  function showList(score: number | null, first?: Spot) {
    only = score;
    spots = score ? spotsScoring(getState().place, score) : around;
    picks = spots.map((p) => h('button', { type: 'button', class: 'spot', onclick: () => void choose(p) },
      h('b', {}, Math.round(p.km).toLocaleString(), h('small', {}, 'km')), h('strong', {}, p.name), h('span', {}, p.region), bortleTag(p.bortle)));
    const row = rail('Choose a place', picks);
    list.replaceChildren(sectionHead(score ? `Bortle ${score}` : 'Near you', score ? 'Show all' : undefined, () => showList(null, near[0])), row);
    for (const part of [far, best, links]) part.hidden = !spots.length;
    if (spots.length) {
      const chosen = first ?? spots[0];
      void choose(chosen);
      const pick = picks[spots.indexOf(chosen)];
      row.scrollLeft = pick.offsetLeft - (row.clientWidth - pick.offsetWidth) / 2;
      return;
    }
    // Nothing moves, so the scale stays under the thumb.
    asked += 1;
    row.replaceChildren(h('p', { class: 'dark-none' }, `Not available in ${['UK', 'USA', 'United Arab Emirates'].includes(country) ? `the ${country}` : country}`));
    note.hidden = true;
    describe(`Bortle ${score}`, score!);
  }
  /** What a score means: in words, on the scale and in the picture. */
  function describe(name: string, bortle: number) {
    title.textContent = name;
    there.textContent = name;
    score.replaceChildren(...lines(name === `Bortle ${bortle}` ? null : `Bortle ${bortle}`, SKY_WORDS[bortle], `Up to ${STARS[bortle].toLocaleString()} stars`));
    paintScale(bortle);
    // A brighter place has fewer stars, and a glow of its own.
    theirs.faintest = bortle > 4 ? FAINTEST[bortle] : DARK;
    compare.style.setProperty('--glow', String(Math.max(0, bortle - 4) / 5));
  }
  const paintScale = (lit: number) => scale.replaceChildren(bortlePicker(lit, (n) => withPro('skies', () => (only === n ? showList(null, near[0]) : showList(n))), mineIs));

  async function choose(p: Spot) {
    const mine = ++asked;
    picks.forEach((b, i) => b.setAttribute('aria-pressed', String(spots[i] === p)));
    far.textContent = `${Math.round(p.km).toLocaleString()} km away`;
    note.textContent = p.note ?? '';
    note.hidden = !p.note;
    describe(p.name, p.bortle);
    const nights = outlooks(now, p, null);
    const pick = bestNight(nights, now);
    const night = nights[pick ?? 0];
    const day = new Date(now.getTime() + (pick ?? 0) * DAY_MS);
    best.textContent = pick == null ? 'No dark night in the next two weeks' : `Best night: ${pick ? fullDay.format(day) : 'tonight'}${night.from && night.to ? `, ${formatTime(night.from)} to ${formatTime(night.to)}` : ''}`;
    links.replaceChildren(outLink(mapsUrl(p), { class: 'button button-line' }, 'Open in Maps', leaves()));
    const at = night.from ? new Date(night.from.getTime() + HOUR_MS) : new Date(night.date.getTime() + 9 * HOUR_MS);
    const view = await richest(p, at).catch(() => null);
    if (!view || mine !== asked) return;
    await Promise.all([city.ready(), dark.ready()]);
    for (const scene of [city, dark]) { scene.show({ say: '', view: () => view, layers: [] }); scene.start(); }
  }
  const words = h('div', { class: 'dark-words', 'aria-live': 'polite' }, title, far, score,
    h('div', { class: 'dark-find' }, h('p', {}, 'Find a sky', proMark()), scale), best, note, links);
  const close = openPanel('Darker skies', h('div', { class: 'dark-page' },
    compare, list, words));
  close.onclose = () => { asked += 1; city.stop(); dark.stop(); };
  showList(null, near.find((p) => p.name === name) ?? near[0]);
}
