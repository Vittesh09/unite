/** Moments: bring back the sky of one night, watch it return, and keep it as a poster, a video and a wallpaper. */
import { Capacitor } from '@capacitor/core';
import { h, icon } from '../lib/dom';
import { cities } from '../lib/cities';
import { clockCycle } from '../lib/format';
import { pushBack } from '../lib/back';
import { DAY_MS } from '../astro/ephemeris';
import { getState, placeLabel, subscribe, update } from '../lib/store';
import { guardScreen, onScreenshot } from '../lib/screen-guard';
import { buy, hasGift, KEEPSAKES, storePrices, STORE, whyNot } from '../pro/access';
import { canFrame, rupees, SIZES } from '../pro/orders';
import { asPoster, boughtFor, keep, KINDS, knowsTime, momentDay, momentTime, UNKNOWN_TIME, type Kind, type Moment, type Part } from '../pro/moments';
import { lagnaOf, nightFacts } from '../pro/night-facts';
import { drawPoster, isDaytime, STYLES, watermark, type StyleName } from '../pro/poster';
import { fact, lineButton } from '../ui/list';
import { canMakeVideo, filmMoment, sharePrint, shareVideo, shareWallpaper } from '../ui/keepsake';
import { openPanel } from '../ui/panel';
import { makeRewind, REWIND_LENGTH } from '../ui/rewind';
import { toast } from '../ui/toast';
import { framed, openFrame, openFramed } from './framed';

const HERE = 'Where I am now';
const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Posters are drawn one at a time with a breath between, so a page full of them never holds up a tap. */
let queue = Promise.resolve();
const inTurn = (draw: () => Promise<unknown>) => {
  const mine = queue.then(() => new Promise((resolve) => { setTimeout(resolve, 40); })).then(draw);
  queue = mine.then(() => {}, () => {});
  return mine;
};

/** The sky alone, as a small round picture. */
function disc(moment: Moment) {
  const canvas = h('canvas', { class: 'moment-disc', 'aria-hidden': 'true', width: 168, height: 168 });
  const whole = h('canvas');
  void inTurn(() => drawPoster(whole, 210, { ...asPoster(moment), title: '' })).then(() => canvas.getContext('2d')!.drawImage(whole, 21, 21, 168, 168, 0, 0, 168, 168)).catch(() => {});
  return canvas;
}

function blank(kind: Kind): Moment {
  const { place } = getState();
  const { words, style, sample } = KINDS[kind];
  return {
    id: `${Date.now()}`, kind, title: words, date: sample[0], time: sample[1], place: { lat: place.lat, lon: place.lon },
    placeName: place.name || place.source === 'default' ? placeLabel(place) : 'From here', zone: Intl.DateTimeFormat().resolvedOptions().timeZone, style, names: false, parts: [],
  };
}

/** What each kind of night could look like, for the posters at the top of the page. */
const example = (kind: Kind): Moment => { const m = blank(kind); return { ...m, timeSet: true, title: m.title || (kind === 'baby' ? '' : KINDS[kind].hint) }; };

/** The Moments tab: posters to swipe through, then your own, then what it costs to keep one. */
export function momentsScreen() {
  const kinds = Object.keys(KINDS) as Kind[];
  let here = 0;
  let drawn = false;
  const posters = kinds.map((kind) => {
    const canvas = h('canvas', { 'aria-hidden': 'true' });
    return { canvas, el: h('button', { type: 'button', class: 'sample', onclick: () => openForm(kind) },
      h('span', { class: 'poster-stage' }, canvas), h('strong', {}, KINDS[kind].name), h('span', {}, KINDS[kind].detail)) };
  });
  const row = h('div', { class: 'samples', role: 'group', 'aria-label': 'Kinds of night' }, posters.map((p) => p.el));
  const mark = () => posters.forEach((p, i) => p.el.classList.toggle('is-here', i === here));
  row.addEventListener('scroll', () => {
    const middle = row.scrollLeft + row.clientWidth / 2;
    const away = posters.map(({ el: p }) => Math.abs(p.offsetLeft + p.offsetWidth / 2 - middle));
    const next = away.indexOf(Math.min(...away));
    if (next !== here) { here = next; mark(); }
  }, { passive: true });
  mark();

  const yours = h('section', { class: 'moment-list' });
  const paintYours = () => {
    const { moments } = getState();
    yours.hidden = !moments.length;
    yours.replaceChildren(h('h2', {}, 'Yours'), h('ul', { class: 'event-list' }, moments.map((m) =>
      lineButton(disc(m), asPoster(m).title || KINDS[m.kind].name, `${momentDay(m)}, ${m.placeName}`, () => openMoment(m)))));
  };
  const costs = h('section');
  const paintCosts = (found = new Map<string, string>()) => costs.replaceChildren(h('h2', {}, 'Watching is free'),
    h('p', { class: 'quiet' }, hasGift() ? 'Your Pro comes with one Moment to keep.' : 'Pay once, only for what you want to keep.'),
    h('dl', { class: 'facts' }, KEEPSAKES.map((k) => fact(k.name === 'All three' ? k.note : k.name, found.get(k.id) ?? k.price)),
      canFrame() ? fact('Framed, delivered in India', `From ${rupees(Math.min(...SIZES.map((s) => s.price)))}`) : null));

  const el = h('main', { class: 'screen moments', 'aria-label': 'Moments' },
    h('h1', {}, 'Bring back the sky of one night'), row,
    h('button', { type: 'button', class: 'button button-primary button-wide', onclick: () => openForm(kinds[here]) }, 'Choose your night'),
    yours, costs);
  subscribe((_, changed) => {
    if (changed.has('moments')) paintYours();
    if (changed.has('pro') || changed.has('giftUsed') || changed.has('reviewUntil')) paintCosts();
  });

  /** Once Unite is quiet, or when someone gets here first. */
  function prepare() {
    if (drawn) return;
    drawn = true;
    paintCosts();
    void Promise.all(posters.map(({ canvas }, i) => inTurn(() => drawPoster(canvas, 640, asPoster(example(kinds[i])))))).catch(() => { drawn = false; });
    paintYours();
  }
  let priced = false;
  return {
    el, prepare,
    enter() {
      prepare();
      if (priced) return;
      priced = true;
      void storePrices().then((found) => { if (found.size) paintCosts(found); });
    },
  };
}

/** From Astro Walk: keeps the night being looked at. */
export function keepNight(night: Date) {
  openPanel('Keep this night', h('ul', { class: 'event-list moment-list' }, (Object.keys(KINDS) as Kind[]).map((kind) =>
    lineButton(disc(blank(kind)), KINDS[kind].name, KINDS[kind].detail, () => openForm(kind, night)))));
}

function openForm(kind: Kind, night?: Date) {
  const info = KINDS[kind];
  const m = blank(kind);
  const first = night ?? new Date(Date.now() - (kind === 'baby' ? 0 : 365 * DAY_MS));
  const words = h('input', { id: 'moment-words', maxlength: 40, autocomplete: 'off', value: info.words, placeholder: info.hint });
  const date = h('input', { id: 'moment-date', type: 'date', min: '1900-01-01', max: '2100-12-31', value: dayOf(first) });
  const time = h('input', { id: 'moment-time', type: 'time', value: night ? `${pad(night.getHours())}:${pad(night.getMinutes())}` : '' });
  const where = h('select', { id: 'moment-place' }, h('option', {}, HERE), cities.map((c) => h('option', {}, c.name)));
  const error = h('p', { class: 'error', role: 'alert' });
  const field = (text: string, input: HTMLElement, wide = false) => h('div', { class: `field ${wide ? 'is-wide' : ''}` }, h('label', { for: input.id }, text), input);
  openPanel(info.name, h('form', {
    class: 'place-form moment-form',
    onsubmit: (event: Event) => {
      event.preventDefault();
      if (!date.value) { error.textContent = 'Choose a date.'; return; }
      error.textContent = '';
      const city = cities.find((c) => c.name === where.value);
      const wanted: Moment = {
        ...m, title: words.value, date: date.value, time: time.value || UNKNOWN_TIME, ...(time.value ? { timeSet: true } : { noTime: true }),
        ...(city ? { place: { lat: city.lat, lon: city.lon }, placeName: city.name, zone: city.zone } : getState().place.source === 'default' ? { noPlace: true } : {}),
      };
      const mine = boughtFor(wanted);
      void playRewind(mine ? { ...mine, title: words.value } : wanted).then((seen) => { if (seen) openMoment(mine ? keep({ ...mine, title: words.value }) : wanted); });
    },
  }, field(info.ask, words, true), field(kind === 'baby' ? 'Born on' : 'Date', date), field('Time, if known', time), field(kind === 'baby' ? 'Birthplace' : 'Place', where, true), error,
  h('button', { type: 'submit', class: 'button button-primary button-wide' }, 'Bring back that sky'),
  h('p', { class: 'quiet is-wide' }, kind === 'baby' ? 'The name and birth details stay on your phone.' : 'The real stars, worked out for that minute and place.')));
}

/** Plays the rewind over everything. False if it was backed out of, so the form is still there. */
async function playRewind(moment: Moment): Promise<boolean> {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
  const mine = !!boughtFor(moment);
  const stage = h('section', { class: 'rewind', role: 'dialog', 'aria-modal': 'true', 'aria-label': `The sky turning back to ${momentDay(moment)}` });
  document.body.append(stage);
  guardScreen(!mine);
  const height = stage.clientHeight;
  const width = Math.min(stage.clientWidth, height * 0.7);
  const sharp = Math.min(devicePixelRatio, 2);
  return new Promise((resolve) => {
    let over = false;
    let free = () => {};
    const end = (seen: boolean) => {
      if (over) return;
      over = true;
      release();
      resolve(seen);
      // The page underneath is in place before this one lifts.
      stage.classList.add('is-leaving');
      window.setTimeout(() => { stage.remove(); free(); }, 350);
      if (!seen) guardScreen(false);
    };
    const release = pushBack(() => end(false));
    const skip = h('button', { type: 'button', class: 'link rewind-skip', onclick: () => end(true) }, 'Skip');
    stage.append(skip);
    skip.focus({ preventScroll: true });
    makeRewind(moment, Math.round(width * sharp), Math.round(height * sharp), { finish: (picture) => { if (!mine) watermark(picture, STYLES[moment.style].ink); } }).then((film) => {
      free = film.free;
      if (over) { free(); return; }
      film.canvas.style.width = `${width}px`;
      stage.prepend(film.canvas);
      let last = 0;
      let t = 0;
      const step = (now: number) => {
        if (over) return;
        // A stutter slows it down instead of skipping ahead.
        t += last ? Math.min(0.05, (now - last) / 1000) : 0;
        last = now;
        film.draw(t);
        if (t < REWIND_LENGTH) requestAnimationFrame(step); else end(true);
      };
      requestAnimationFrame(step);
    }).catch(() => end(true));
  });
}

function openMoment(moment: Moment) {
  let m = boughtFor(moment) ?? moment;
  let ticket = 0;
  let chosen = '';
  let busy = false;
  const prices = new Map<string, string>();
  const has = (part: Part) => m.parts.includes(part);
  const canvas = h('canvas', { role: 'img', 'aria-label': 'Your poster' });
  const note = h('p', { class: 'quiet moment-note', 'aria-live': 'polite' });
  const styles = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Colours' });
  const deal = h('div', { class: 'moment-deal' });
  const words = h('input', { id: 'moment-title', maxlength: 40, autocomplete: 'off', value: m.title });
  const names = h('input', { type: 'checkbox', class: 'switch', role: 'switch', checked: m.names });

  const night = h('div', { class: 'moment-night' });
  const said = h('p', { class: 'sr-only', role: 'status' });
  /** When and where, then the birth star, the Moon and the lagna. What is missing is a button in its own row. */
  function paintNight() {
    const { title, facts, notes } = nightFacts(m);
    const known = Object.fromEntries(facts);
    const rising = lagnaOf(m);
    const clock = knowsTime(m) ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', hourCycle: clockCycle(), timeZone: m.zone }).format(momentTime(m)) : '';
    const date = new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', dateStyle: 'long' }).format(new Date(`${m.date}T12:00:00Z`));
    const where = m.noPlace ? '' : m.placeName;
    const rows = (...labels: string[]) => labels.filter((label) => known[label]).map((label) => fact(label, known[label]));
    night.replaceChildren(
      h('dl', { class: 'facts' }, rows('Day'), fact('Date', date), clock || where ? fact([clock && 'Time', where && 'place'].filter(Boolean).join(' and ').replace(/^p/, 'P'), [clock, where].filter(Boolean).join(', ')) : null),
      h('section', {}, h('h2', {}, title),
        h('dl', { class: 'facts' }, rows('Nakshatra', 'Moon'),
          h('div', { class: 'moment-lagna' }, h('dt', {}, 'Lagna (rising sign)'), h('dd', {}, 'needs' in rising ? asker(rising.needs) : rising.value)),
          rows('Quarter', 'Name sound')),
        // The lagna has a shorter note of its own.
        ['note' in rising ? rising.note : '', ...notes.filter((n) => !n.includes('lagna'))].filter(Boolean).map((n) => h('p', { class: 'quiet' }, n))));
  }
  /**
   * Stands where the lagna will be. The phone's own picker lies over the button, unseen, so a tap opens it straight away.
   * An iPhone reports every turn of its wheel, so the lagna is only filled in once the picker closes.
   * It also starts the wheel at the time now, which nobody chose: closing it untouched adds nothing.
   */
  function asker(what: 'time' | 'place') {
    const label = what === 'time' ? 'Add time' : 'Add place';
    const field = what === 'time' ? h('input', { type: 'time', tabindex: '-1', 'aria-hidden': 'true', 'aria-label': label })
      : h('select', { tabindex: '-1', 'aria-hidden': 'true', 'aria-label': label }, h('option', { value: '', disabled: true, selected: true }, 'Choose a place'), cities.map((c) => h('option', {}, c.name)));
    // Screen readers meet the button, and then the picker once it is open.
    const open = () => { opened = new Date().toTimeString().slice(0, 5); field.removeAttribute('aria-hidden'); field.focus(); try { field.showPicker(); } catch { /* Focus alone opens it on older phones. */ } };
    let changed = false;
    let opened = '';
    let done = false;
    const save = () => {
      if (done || !field.value) return;
      done = true;
      const city = what === 'place' && cities.find((c) => c.name === field.value);
      change(city ? { place: { lat: city.lat, lon: city.lon }, placeName: city.name, zone: city.zone, noPlace: undefined } : { time: field.value, timeSet: true, noTime: undefined });
      paintNight();
      const rising = lagnaOf(m);
      said.textContent = 'needs' in rising ? 'Saved' : `Lagna, ${rising.value}`;
      night.querySelector<HTMLElement>('.moment-ask button')?.focus();
    };
    const wheel = Capacitor.getPlatform() === 'ios' && what === 'time';
    field.addEventListener('click', open);
    field.addEventListener('change', () => { changed = true; if (!wheel) save(); });
    field.addEventListener('blur', () => {
      if (wheel && field.value === opened) field.value = '';
      if (changed && field.value) save(); else { changed = false; field.setAttribute('aria-hidden', 'true'); }
    });
    return h('span', { class: 'moment-ask' }, h('button', { type: 'button', class: 'button button-line', onclick: open }, label), field);
  }

  const change = (patch: Partial<Moment>) => {
    m = { ...m, ...patch };
    if (m.parts.length) keep(m);
    void paint();
    if (canFrame()) deal.lastElementChild?.replaceWith(wall());
  };

  async function paint() {
    const mine = ++ticket;
    const next = h('canvas');
    try { await drawPoster(next, 900, asPoster(m)); } catch { note.textContent = 'Couldn’t draw the stars. Close this page and open it again.'; return; }
    if (mine !== ticket) return;
    if (!has('print')) watermark(next, STYLES[m.style].ink);
    canvas.width = next.width;
    canvas.height = next.height;
    canvas.getContext('2d')!.drawImage(next, 0, 0);
    note.textContent = knowsTime(m) && isDaytime(momentTime(m), m.place) ? 'It was light at this hour. These stars were up there, hidden by the day.' : '';
  }
  const paintStyles = () => styles.replaceChildren(...(Object.keys(STYLES) as StyleName[]).map((name) => h('button', {
    type: 'button', 'aria-pressed': String(name === m.style), onclick: () => { change({ style: name }); paintStyles(); },
  }, h('i', { style: { background: STYLES[name].disc[0], 'border-color': STYLES[name].quiet } }), name)));

  function got(parts: readonly Part[]) {
    // Kept before anything is made, so a failed download never costs a second payment.
    m = keep(m, parts);
    renderDeal();
    void paint();
    canvas.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  async function pay(button: HTMLButtonElement) {
    const item = KEEPSAKES.find((k) => k.id === chosen)!;
    button.disabled = true;
    const result = await buy(item.id, m);
    button.disabled = false;
    if (result !== 'paid') { toast(whyNot(result)); return; }
    got(item.parts);
    toast(STORE === 'practice' ? 'Practice purchase. Nothing was charged.' : 'It’s yours.');
  }

  /** One job at a time, with its line saying what is happening. */
  async function make(event: Event, working: string, task: () => Promise<unknown>) {
    if (busy) return;
    busy = true;
    const line = (event.currentTarget as HTMLElement).querySelector('.event-text span')!;
    const before = line.textContent;
    const others = [...deal.querySelectorAll<HTMLButtonElement>('.event')].filter((b) => b !== event.currentTarget);
    others.forEach((b) => { b.disabled = true; });
    line.textContent = working;
    await new Promise((resolve) => { setTimeout(resolve, 30); });
    try { await task(); } catch { toast('Couldn’t make it. Keep Unite open, free up some space and try again.'); }
    line.textContent = before;
    others.forEach((b) => { b.disabled = false; });
    busy = false;
  }

  const download = (title: string, detail: string, working: string, task: () => Promise<unknown>) =>
    h('li', {}, h('button', { type: 'button', class: 'event', onclick: (e: Event) => void make(e, working, task) },
      h('span', { class: 'event-text' }, h('strong', {}, title), h('span', {}, detail)), icon('share')));

  function renderDeal() {
    guardScreen(!has('print'));
    const left = KEEPSAKES.filter((k) => !k.parts.some(has) && (canMakeVideo() || !(k.parts as readonly Part[]).includes('video')));
    chosen = left.some((k) => k.id === chosen) ? chosen : left[0]?.id ?? '';
    const pick = h('button', { type: 'button', class: 'button button-primary button-wide', onclick: (e: Event) => void pay(e.currentTarget as HTMLButtonElement) });
    const label = () => { const k = left.find((x) => x.id === chosen); if (k) pick.textContent = `Buy once for ${prices.get(k.id) ?? k.price}`; };
    label();
    const files = [
      has('print') && download('Poster', 'For printing, up to 28 by 37 cm', 'Making the print…', () => sharePrint(m)),
      has('video') && canMakeVideo() && download('Video', 'Twelve seconds, for sharing', 'Getting ready…', () => film(m)),
      has('print') && has('video') && download('Wallpaper', 'For your phone', 'Making the wallpaper…', () => shareWallpaper(m)),
    ];
    deal.replaceChildren(
      ...(m.parts.length ? [h('section', {}, h('h2', {}, 'Yours to keep'), h('ul', { class: 'event-list' }, files))] : []),
      ...(left.length ? [h('section', { class: 'moment-buy' },
        hasGift() && !m.parts.length ? h('div', { class: 'moment-gift' }, h('p', {}, 'Your Pro comes with one Moment.'), h('button', { type: 'button', class: 'button button-line button-wide', onclick: () => { update({ giftUsed: true }); got(['print', 'video']); } }, 'Use it for this night')) : null,
        h('fieldset', { class: 'plans' }, h('legend', {}, m.parts.length ? 'Add to it' : 'Keep this night'), left.map((k) => h('label', { class: 'plan' },
          h('input', { type: 'radio', name: 'keepsake', value: k.id, checked: k.id === chosen, onchange: () => { chosen = k.id; label(); } }),
          h('span', {}, h('b', {}, k.name), h('small', {}, k.note)), h('span', { class: 'plan-price' }, h('strong', {}, prices.get(k.id) ?? k.price))))),
        pick,
        h('p', { class: 'quiet poster-terms' }, 'One payment for this night. No watermark, and you can still change the words and colours.'))] : []),
      ...(canFrame() ? [wall()] : []));
  }

  /** The one thing here that arrives by post. */
  function wall() {
    const frames = getState().frames.filter((f) => f.moment === m.id);
    return h('section', {}, h('h2', {}, 'On your wall'),
      h('button', { type: 'button', class: 'wall-entry', onclick: () => openFramed(m, renderDeal) }, framed(m, 300),
        h('span', {}, h('strong', {}, 'Framed and delivered'), h('span', {}, `From ${rupees(Math.min(...SIZES.map((s) => s.price)))}`))),
      frames.length ? h('ul', { class: 'event-list' }, frames.map((f) => lineButton(null, `${SIZES.find((s) => s.id === f.size)!.name} framed print`, 'Page, receipt and poster code', () => openFrame(f)))) : null);
  }

  let typing = 0;
  words.oninput = () => { window.clearTimeout(typing); typing = window.setTimeout(() => change({ title: words.value }), 300); };
  names.onchange = () => change({ names: names.checked });
  const close = openPanel(KINDS[m.kind].name,
    h('div', { class: 'moment-page' },
      h('div', { class: 'moment-look' }, h('div', { class: 'poster-stage' }, canvas), styles, note,
        h('button', { type: 'button', class: 'replay', onclick: () => void playRewind(m).then(() => guardScreen(!has('print'))) }, icon('replay'), 'Replay')),
      night, said,
      deal,
      h('section', {}, h('h2', {}, 'Change it'),
        h('div', { class: 'field' }, h('label', { for: 'moment-title' }, KINDS[m.kind].ask), words),
        h('label', { class: 'switch-row' }, h('span', {}, 'Constellation names'), names))));
  // A payment that finished late has been added to the kept copy.
  const arrived = () => { m = boughtFor(m) ?? m; renderDeal(); void paint(); };
  window.addEventListener('given', arrived);
  const stopWatching = onScreenshot(() => { if (!has('print')) toast('Screenshots are off for previews. Buy it once to download it.'); });
  close.onclose = () => {
    stopWatching();
    window.removeEventListener('given', arrived);
    guardScreen(false);
    if (typing && words.value !== m.title && m.parts.length) keep({ ...m, title: words.value });
  };
  paintNight();
  paintStyles();
  renderDeal();
  void paint();
  void storePrices().then((found) => { if (found.size) { found.forEach((price, id) => prices.set(id, price)); renderDeal(); } });
}

/** Films the Moment in front of the person, then hands it over when they ask: phones only share straight after a tap. */
async function film(m: Moment) {
  const stopper = new AbortController();
  const status = h('p', { role: 'status' }, 'Filming your sky. Keep Unite open.');
  const picture = h('div', { class: 'film-stage' });
  const act = h('button', { type: 'button', class: 'button button-line' }, 'Cancel');
  const el = h('section', { class: 'film', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Making your video' }, picture, status, act);
  document.body.append(el);
  act.focus();
  let leave = () => {};
  const left = new Promise<void>((resolve) => { leave = () => { stopper.abort(); resolve(); }; });
  const release = pushBack(() => leave());
  act.onclick = () => leave();
  try {
    const video = await filmMoment(m, (canvas) => picture.replaceChildren(canvas), stopper.signal);
    if (!video) return;
    status.textContent = 'Your video is ready.';
    const give = h('button', { type: 'button', class: 'button button-primary', onclick: () => void shareVideo(video).catch(() => toast('Couldn’t save the video. Free up some space and try again.')) }, 'Save or share');
    act.textContent = 'Done';
    act.before(give);
    give.focus();
    await left;
  } finally {
    release();
    el.remove();
  }
}
