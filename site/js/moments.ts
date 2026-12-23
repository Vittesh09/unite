/** Bring back a night: choose it, watch the sky turn back to it, then share a link that does the same for someone else. */
import { DAY_MS } from '../../src/astro/ephemeris';
import { cities } from '../../src/lib/cities';
import { h } from '../../src/lib/dom';
import { fact } from '../../src/ui/list';
import { asPoster, KINDS, knowsTime, momentTime, UNKNOWN_TIME, type Kind, type Moment } from '../../src/pro/moments';
import { nightFacts } from '../../src/pro/night-facts';
import { posterCode } from '../../src/pro/orders';
import { drawPoster, isDaytime, STYLES, watermark, type StyleName } from '../../src/pro/poster';
import { makeRewind, REWIND_LENGTH } from '../../src/ui/rewind';
import { cityCalled, fillCities, isKind, kinds, momentFromLink, sample } from './shared';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const form = $<HTMLFormElement>('form');
const words = $<HTMLInputElement>('#words');
const date = $<HTMLInputElement>('#date');
const time = $<HTMLInputElement>('#time');
const place = $<HTMLSelectElement>('#city');
const stage = $('.stage');
const after = $('.after');
const note = $('.after-note');
const styles = $('.swatches');

let kind: Kind = 'met';
/** The night on show, once one has been chosen. */
let shown: Moment | null = null;
/** Each new picture or film cancels the one before it. */
let turn = 0;
let stopFilm = () => {};

const kindsBox = $('.kinds');
kindsBox.append(h('div', { class: 'kinds-row' }, kinds.map((k) => h('label', {}, h('input', { type: 'radio', name: 'kind', value: k, onchange: () => choose(k) }), h('span', {}, KINDS[k].name)))));

function choose(next: Kind) {
  const info = KINDS[next];
  // Words the person typed are kept. Ones that came with the last kind are not.
  if (words.value === KINDS[kind].words) words.value = info.words;
  kind = next;
  kindsBox.querySelector<HTMLInputElement>(`[value=${next}]`)!.checked = true;
  $('label[for=words]').textContent = info.ask;
  $('label[for=date]').textContent = next === 'baby' ? 'Born on' : 'Date';
  // A birth needs its own minute, so nothing is filled in that could be taken for it.
  if (next === 'baby' && !shown && time.value === UNKNOWN_TIME) time.value = '';
  if (next !== 'baby' && !time.value) time.value = '21:00';
  time.required = next !== 'baby';
  $('label[for=time]').textContent = next === 'baby' ? 'Time, if known' : 'Time';
  words.placeholder = info.hint;
  if (!shown) void still(sample(next, cityCalled(place.value)), 'An example');
}

async function still(m: Moment, label: string) {
  stopFilm();
  const mine = ++turn;
  const canvas = h('canvas', { role: 'img', 'aria-label': `${label}: ${asPoster(m).title || KINDS[m.kind].name}` });
  try { await drawPoster(canvas, 1080, asPoster(m)); } catch { if (mine === turn) note.textContent = 'Couldn’t load the stars. Check your connection and try again.'; return; }
  if (mine !== turn) return;
  if (shown) watermark(canvas, STYLES[m.style].ink);
  stage.replaceChildren(canvas);
}

async function play(m: Moment) {
  stopFilm();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { await still(m, 'Your night'); return; }
  const mine = ++turn;
  const sharp = Math.min(devicePixelRatio, 2);
  const width = Math.round(stage.clientWidth * sharp);
  try {
    const film = await makeRewind(m, width, Math.round(width * 4 / 3), { finish: (picture) => watermark(picture, STYLES[m.style].ink) });
    if (mine !== turn) { film.free(); return; }
    let over = false;
    const end = () => { if (!over) { over = true; film.free(); } };
    stopFilm = end;
    const skip = h('button', { type: 'button', class: 'link skip-film', onclick: () => void still(m, 'Your night') }, 'Skip');
    film.canvas.setAttribute('role', 'img');
    film.canvas.setAttribute('aria-label', 'The sky turning back to your night');
    let last = 0;
    let t = 0;
    film.draw(0);
    stage.replaceChildren(film.canvas, skip);
    await new Promise<void>((done) => {
      const step = (now: number) => {
        if (over) { done(); return; }
        // A stutter slows it down instead of skipping ahead.
        t += last ? Math.min(0.05, (now - last) / 1000) : 0;
        last = now;
        film.draw(t);
        if (t < REWIND_LENGTH) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
    if (mine === turn) await still(m, 'Your night');
  } catch { if (mine === turn) await still(m, 'Your night'); }
}

function present(m: Moment, film = true) {
  shown = m;
  after.hidden = false;
  note.textContent = m.noTime ? 'Without a birth time, this is the sky at nine that night.' : isDaytime(momentTime(m), m.place) ? 'It was light at this hour. These stars were up there, hidden by the day.' : '';
  // The night stays in the address, so a reload or a bookmark brings it back.
  history.replaceState(null, '', `#${posterCode(m)}`);
  $<HTMLAnchorElement>('#frame-it').href = `/prints#${posterCode(m)}`;
  const birth = $('.birth');
  const { title, facts, notes } = nightFacts(m);
  // The app has a button for this. Here the time is asked for in the form above.
  if (!knowsTime(m)) notes.push(m.kind === 'baby' ? 'Add the birth time to see the lagna, or rising sign, and the sound for a name.' : 'Add the time to see the lagna, or rising sign.');
  birth.hidden = false;
  birth.querySelector('h2')!.textContent = title;
  birth.querySelector('dl')!.replaceChildren(...facts.map(([label, value]) => fact(label, value)));
  birth.querySelector('.birth-notes')!.replaceChildren(...notes.map((n) => h('p', { class: 'quiet' }, n)));
  styles.replaceChildren(...(Object.keys(STYLES) as StyleName[]).map((s) => h('button', { type: 'button', 'aria-pressed': String(s === m.style), onclick: () => present({ ...m, style: s }, false) },
    h('i', { style: { background: STYLES[s].disc[0], 'border-color': STYLES[s].quiet } }), s)));
  void (film ? play(m) : still(m, 'Your night'));
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const city = cityCalled(place.value);
  // A night from a link keeps its own place unless another is picked.
  const where = shown && place.value === shown.placeName ? shown : { place: { lat: city.lat, lon: city.lon }, placeName: city.name, zone: city.zone };
  present({
    id: '', kind, title: words.value, date: date.value, time: time.value || UNKNOWN_TIME, ...(time.value ? { timeSet: true } : { noTime: true }), place: where.place, placeName: where.placeName, zone: where.zone,
    style: shown?.kind === kind ? shown.style : KINDS[kind].style, names: false, parts: [],
  });
  stage.scrollIntoView({ block: 'center', behavior: 'smooth' });
});

$('#again').addEventListener('click', () => { if (shown) { void play(shown); stage.scrollIntoView({ block: 'center', behavior: 'smooth' }); } });
$('#share').addEventListener('click', async (event) => {
  const button = event.currentTarget as HTMLButtonElement;
  const url = location.href;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    await navigator.share({ title: asPoster(shown!).title || 'The sky of one night', url }).catch(() => {});
    return;
  }
  try { await navigator.clipboard.writeText(url); button.textContent = 'Link copied'; } catch { button.textContent = 'Copy it from the address bar'; }
  setTimeout(() => { button.textContent = 'Share this sky'; }, 2500);
});

function open() {
  const linked = momentFromLink();
  const asked = location.hash.slice(1);
  if (!linked) { choose(isKind(asked) ? asked : kind); return; }
  shown = linked;
  if (!cities.some((c) => c.name === linked.placeName)) place.prepend(h('option', {}, linked.placeName));
  place.value = linked.placeName;
  choose(linked.kind);
  words.value = linked.title;
  date.value = linked.date;
  time.value = linked.noTime ? '' : linked.time;
  present(linked);
}

fillCities(place);
words.value = KINDS[kind].words;
date.value = new Date(Date.now() - 365 * DAY_MS).toISOString().slice(0, 10);
time.value = '21:00';
addEventListener('hashchange', open);
open();
