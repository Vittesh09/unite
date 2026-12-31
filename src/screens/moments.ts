/** Moments: bring back the sky of one night, watch it return, and keep it as a poster and a wallpaper. */
import { Capacitor } from '@capacitor/core';
import { h, icon, iconButton } from '../lib/dom';
import type { City } from '../lib/cities';
import { clockCycle } from '../lib/format';
import { pushBack } from '../lib/back';
import { DAY_MS } from '../astro/ephemeris';
import { breath } from '../lib/opened';
import { goHome } from '../lib/open-sky';
import { getState, placeLabel, subscribe } from '../lib/store';
import { hasPro, SELLING, withPro } from '../pro/access';
import { canFrame, rupees, SIZES } from '../pro/orders';
import { asPoster, forget, keep, KINDS, asTime, knowsTime, madeName, momentDay, momentTime, savedFor, type Kind, type Moment } from '../pro/moments';
import { lagnaOf, nightFacts } from '../pro/night-facts';
import { drawPoster, madeWith, STYLES, type StyleName } from '../pro/poster';
import { fact, lineButton, second } from '../ui/list';
import { rail, railItem } from '../ui/rail';
import { sharePrint, shareWallpaper } from '../ui/keepsake';
import { pickCity } from '../ui/city-picker';
import { openPanel } from '../ui/panel';
import { openTray } from '../ui/tray';
import { onHold } from '../lib/hold';
import { feel } from '../lib/touch';
import { makeRewind, REWIND_LENGTH } from '../ui/rewind';
import { toast } from '../ui/toast';
import { proMark } from '../ui/pro-mark';
import { framed, openFrame, openFramed } from './framed';

const [FIRST_DAY, LAST_DAY] = ['1900-01-01', '2100-12-31'];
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
  void inTurn(() => drawPoster(whole, 210, { ...asPoster(moment), title: '' }, undefined, breath)).then(() => canvas.getContext('2d')!.drawImage(whole, 21, 21, 168, 168, 0, 0, 168, 168)).catch(() => {});
  return canvas;
}

/** A kept night's disc is drawn once, until the night itself changes. */
const discs = new WeakMap<Moment, HTMLCanvasElement>();
function discOf(moment: Moment) {
  let canvas = discs.get(moment);
  if (!canvas) discs.set(moment, canvas = disc(moment));
  return canvas;
}

const removeNight = (id: string) => { toast('Moment removed', forget(id)); };

/** Asks before a night goes. */
function askRemove(m: Moment, then: () => void) {
  feel('warning');
  const close = openTray('Remove this night?', h('div', { class: 'ask-what' }, h('strong', {}, asPoster(m).title || madeName(m.kind)), second(momentDay(m))),
    h('div', { class: 'button-pair' },
      h('button', { type: 'button', class: 'button button-outline', onclick: () => close() }, 'Keep it'),
      h('button', { type: 'button', class: 'button button-danger', onclick: () => { close(); then(); } }, icon('trash'), 'Remove it')));
}

/** Everything about a kept night that can be changed. Each change is kept, and passed on, as it is made. */
function editMoment(moment: Moment, { changed, remove }: { changed?: (m: Moment) => void; remove?: () => void } = {}) {
  let m = moment;
  let typing = 0;
  const change = (patch: Partial<Moment>) => { m = keep({ ...m, ...patch }); changed?.(m); };
  const field = (text: string, input: HTMLElement) => h('div', { class: 'field' }, h('label', { for: input.id }, text), input);
  const words = h('input', { id: 'moment-title', maxlength: 40, autocomplete: 'off', value: m.title });
  const date = h('input', { id: 'moment-day', type: 'date', min: FIRST_DAY, max: LAST_DAY, value: m.date });
  const time = h('input', { id: 'moment-clock', type: 'time', value: knowsTime(m) ? m.time : '' });
  const where = h('button', { type: 'button', id: 'moment-where', class: 'field-pick', 'aria-haspopup': 'dialog', onclick: () => pickCity(m.kind === 'baby' ? 'Birthplace' : 'Place', (city) => {
    change({ place: { lat: city.lat, lon: city.lon }, placeName: city.name, zone: city.zone, noPlace: undefined });
    where.textContent = city.name;
  }) }, m.noPlace ? 'Add place' : m.placeName);
  const names = h('input', { type: 'checkbox', class: 'switch', role: 'switch', checked: m.names, onchange: () => change({ names: names.checked }) });
  const keepWords = () => { window.clearTimeout(typing); if (words.value !== m.title) change({ title: words.value }); };
  words.oninput = () => { window.clearTimeout(typing); typing = window.setTimeout(keepWords, 300); };
  // A night always has a date, so an empty or half-typed one is left alone, and the real one comes back.
  date.onchange = () => { if (date.value && date.validity.valid) change({ date: date.value }); };
  date.onblur = () => { date.value = m.date; };
  // Cleared, it goes back to a night whose time isn't known.
  onTime(time, () => { if (time.value !== (knowsTime(m) ? m.time : '')) change(asTime(time.value)); });
  const close = openTray('Edit', h('div', { class: 'moment-edit' },
    field(KINDS[m.kind].ask, words),
    h('div', { class: 'moment-when' }, field(m.kind === 'baby' ? 'Born on' : 'Date', date), field('Time', time)),
    field(m.kind === 'baby' ? 'Birthplace' : 'Place', where),
    h('label', { class: 'switch-row' }, h('span', {}, 'Constellation names'), names),
    h('div', { class: 'button-pair' },
      remove ? h('button', { type: 'button', class: 'button button-danger', onclick: () => { keepWords(); askRemove(m, () => { close(); remove(); }); } }, icon('trash'), 'Remove it') : null,
      h('button', { type: 'button', class: 'button button-primary', onclick: () => close() }, 'Done'))));
  close.onclose = keepWords;
}

/**
 * An iPhone fills in the time now as soon as its wheel opens on an empty field. If that is still there when the wheel
 * closes, nobody chose it, so the field is emptied again. Other phones say so only once something is chosen.
 */
function onTime(input: HTMLInputElement, chosen: () => void) {
  let opened = '';
  if (Capacitor.getPlatform() === 'ios') input.addEventListener('focus', () => { opened = input.value ? '' : new Date().toTimeString().slice(0, 5); });
  input.addEventListener('change', () => { if (!opened) chosen(); });
  input.addEventListener('blur', () => {
    if (!opened) return;
    if (input.value === opened) input.value = '';
    opened = '';
    chosen();
  });
}

function blank(kind: Kind): Moment {
  const { place } = getState();
  const { words, style, sample } = KINDS[kind];
  return {
    id: `${Date.now()}`, kind, title: words, date: sample[0], time: sample[1], place: { lat: place.lat, lon: place.lon },
    placeName: placeLabel(place), zone: Intl.DateTimeFormat().resolvedOptions().timeZone, style, names: false,
  };
}

/** What each kind of night could look like, for the posters at the top of the page. */
export const example = (kind: Kind): Moment => { const m = blank(kind); return { ...m, timeSet: true, title: m.title || (kind === 'baby' ? '' : KINDS[kind].hint) }; };

/** On Home: posters to swipe through, one for each kind of night, then the ones already made. */
export function momentsSection() {
  const kinds = Object.keys(KINDS) as Kind[];
  let drawn = false;
  const posters = kinds.map((kind) => {
    const canvas = h('canvas', { 'aria-hidden': 'true' });
    return { canvas, el: h('button', { type: 'button', class: 'sample', onclick: () => openForm(kind) },
      h('span', { class: 'poster-stage' }, canvas), h('strong', {}, KINDS[kind].name)) };
  });
  const yours = h('div', { class: 'your-nights', hidden: true });
  // While editing, a tap changes a night instead of opening it. Holding one does the same at any time.
  let editing = false;
  const edit = h('button', { type: 'button', class: 'link', onclick: () => { editing = !editing; paintYours(); } });
  const row = rail('Your moments', []);
  yours.append(h('div', { class: 'section-head' }, h('h3', {}, 'Your moments'), edit), row);
  function paintYours() {
    const { moments } = getState();
    yours.hidden = !moments.length;
    editing &&= !!moments.length;
    edit.textContent = editing ? 'Done' : 'Edit';
    row.replaceChildren(...moments.map((m) => {
      const name = asPoster(m).title || madeName(m.kind);
      const change = () => editMoment(m, { remove: () => removeNight(m.id) });
      const item = railItem([discOf(m), editing ? h('i', { class: 'night-edit' }, icon('edit')) : null], name, second(momentDay(m)), () => (editing ? change() : openMoment(m)));
      onHold(item, change);
      if (editing) item.setAttribute('aria-label', `Edit ${name}, ${momentDay(m)}`);
      return item;
    }));
  }
  const el = h('section', { class: 'moments' }, h('h2', {}, 'Save your moments'), rail('Kinds of night', posters.map((p) => p.el), 'samples'), yours);
  subscribe((_, changed) => { if (changed.has('moments')) paintYours(); });

  return {
    el,
    /** The real sky of each night over where the person is, so it is drawn again when they move. */
    draw() {
      if (!drawn) { drawn = true; paintYours(); }
      posters.forEach(({ canvas }, i) => { void inTurn(async () => {
        // Drawn out of sight, so nobody sees the stars arrive a few at a time.
        const whole = h('canvas');
        await drawPoster(whole, 640, asPoster(example(kinds[i])), undefined, breath);
        canvas.width = whole.width;
        canvas.height = whole.height;
        canvas.getContext('2d')!.drawImage(whole, 0, 0);
        whole.width = whole.height = 0;
      }).catch(() => {}); });
    },
  };
}

/** From Astro Walk: keeps the night being looked at. */
export function keepNight(night: Date) {
  openPanel('Make a poster', h('ul', { class: 'event-list moment-list' }, (Object.keys(KINDS) as Kind[]).map((kind) =>
    lineButton(disc(blank(kind)), KINDS[kind].name, KINDS[kind].detail, () => openForm(kind, night)))));
}

function openForm(kind: Kind, night?: Date) {
  const info = KINDS[kind];
  const m = blank(kind);
  const first = night ?? new Date(Date.now() - (kind === 'baby' ? 0 : 365 * DAY_MS));
  const words = h('input', { id: 'moment-words', maxlength: 40, autocomplete: 'off', value: info.words, placeholder: info.hint });
  const date = h('input', { id: 'moment-date', type: 'date', min: FIRST_DAY, max: LAST_DAY, value: dayOf(first) });
  const time = h('input', { id: 'moment-time', type: 'time', value: night ? `${pad(night.getHours())}:${pad(night.getMinutes())}` : '' });
  onTime(time, () => {});
  let city: City | null = null;
  const where = h('button', { type: 'button', id: 'moment-place', class: 'field-pick', 'aria-haspopup': 'dialog', onclick: () => pickCity(kind === 'baby' ? 'Birthplace' : 'Place', (found) => { city = found; where.textContent = found.name; }) }, HERE);
  const error = h('p', { class: 'error', role: 'alert' });
  const field = (text: string, input: HTMLElement, wide = false) => h('div', { class: `field ${wide ? 'is-wide' : ''}` }, h('label', { for: input.id }, text), input);
  const close = openPanel(info.name, h('form', {
    class: 'place-form moment-form',
    onsubmit: (event: Event) => {
      event.preventDefault();
      time.blur();
      if (!date.value) { error.textContent = 'Choose a date.'; return; }
      error.textContent = '';
      const wanted: Moment = {
        ...m, title: words.value, date: date.value, ...asTime(time.value),
        ...(city ? { place: { lat: city.lat, lon: city.lon }, placeName: city.name, zone: city.zone } : getState().place.source === 'default' ? { noPlace: true } : {}),
      };
      const mine = savedFor(wanted);
      const night = mine ? { ...mine, title: words.value } : wanted;
      void playRewind(night).then((seen) => { if (!seen) return; feel('firm'); openMoment(keep(night), true); close(); });
    },
  }, field(info.ask, words, true), field(kind === 'baby' ? 'Born on' : 'Date', date), field('Time, if known', time), field(kind === 'baby' ? 'Birthplace' : 'Place', where, true), error,
  h('button', { type: 'submit', class: 'button button-primary button-wide' }, 'Bring back that sky')));
}

/** Plays the rewind over everything. False if it was backed out of, so the form is still there. */
async function playRewind(moment: Moment): Promise<boolean> {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
  const stage = h('section', { class: 'rewind', role: 'dialog', 'aria-modal': 'true', tabindex: '-1', 'aria-label': `The sky turning back to ${momentDay(moment)}` });
  document.body.append(stage);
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
      // It stays a little longer, unseen, for a tap that was meant for Skip: the bin is right under it.
      window.setTimeout(() => { stage.remove(); free(); }, 800);
    };
    const release = pushBack(() => end(false));
    const skip = h('button', { type: 'button', class: 'link rewind-skip', onclick: () => end(true) }, 'Skip');
    stage.append(skip);
    // Not Skip itself: after typing, the phone would draw a ring around it.
    stage.focus({ preventScroll: true });
    makeRewind(moment, Math.round(width * sharp), Math.round(height * sharp), { finish: (picture) => { if (!hasPro()) madeWith(picture, moment.style); } }).then((film) => {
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

/** `made` just now: finishing shows it in its place on Home. */
function openMoment(moment: Moment, made = false) {
  let m = moment;
  let ticket = 0;
  let busy = false;
  const canvas = h('canvas', { role: 'img', 'aria-label': 'Your poster' });
  const note = h('p', { class: 'quiet moment-note', 'aria-live': 'polite' });
  const styles = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Colours' });
  const deal = h('div', { class: 'moment-deal' });
  const label = h('button', { type: 'button', class: 'link', onclick: () => withPro('posters', () => {}) }, 'Remove “Made with Unite”', proMark());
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
  /** Keeps what was added, and says what it made of the lagna. */
  function saved(patch: Partial<Moment>) {
    change(patch);
    paintNight();
    const rising = lagnaOf(m);
    said.textContent = 'needs' in rising ? 'Saved' : `Lagna, ${rising.value}`;
    night.querySelector<HTMLElement>('.moment-ask button')?.focus();
  }
  /**
   * Stands where the lagna will be. The phone's own picker lies over the button, unseen, so a tap opens it straight away.
   * An iPhone reports every turn of its wheel, so the lagna is only filled in once the picker closes.
   * It also starts the wheel at the time now, which nobody chose: closing it untouched adds nothing.
   */
  function asker(what: 'time' | 'place') {
    const label = what === 'time' ? 'Add time' : 'Add place';
    if (what === 'place') {
      return h('span', { class: 'moment-ask' }, h('button', { type: 'button', class: 'button button-line', onclick: () => pickCity('Place', (city) => saved({ place: { lat: city.lat, lon: city.lon }, placeName: city.name, zone: city.zone, noPlace: undefined })) }, label));
    }
    const field = h('input', { type: 'time', tabindex: '-1', 'aria-hidden': 'true', 'aria-label': label });
    // Screen readers meet the button, and then the picker once it is open.
    const open = () => { opened = new Date().toTimeString().slice(0, 5); field.removeAttribute('aria-hidden'); field.focus(); try { field.showPicker(); } catch { /* Focus alone opens it on older phones. */ } };
    let changed = false;
    let opened = '';
    let done = false;
    const save = () => {
      if (done || !field.value) return;
      done = true;
      saved(asTime(field.value));
    };
    const wheel = Capacitor.getPlatform() === 'ios';
    field.addEventListener('click', open);
    field.addEventListener('change', () => { changed = true; if (!wheel) save(); });
    field.addEventListener('blur', () => {
      if (wheel && field.value === opened) field.value = '';
      if (changed && field.value) save(); else { changed = false; field.setAttribute('aria-hidden', 'true'); }
    });
    return h('span', { class: 'moment-ask' }, h('button', { type: 'button', class: 'button button-line', onclick: open }, label), field);
  }

  /** The poster, and the framed one, as the night is now. */
  function shown() {
    void paint();
    if (canFrame()) deal.replaceChildren(wall());
  }
  const change = (patch: Partial<Moment>) => { m = keep({ ...m, ...patch }); shown(); };

  async function paint() {
    const mine = ++ticket;
    const next = h('canvas');
    try { await drawPoster(next, 900, asPoster(m)); } catch { note.textContent = 'Couldn’t draw the stars. Close this page and open it again.'; return; }
    if (mine !== ticket) return;
    if (!hasPro()) madeWith(next, m.style);
    canvas.width = next.width;
    canvas.height = next.height;
    canvas.getContext('2d')!.drawImage(next, 0, 0);
    note.textContent = '';
  }
  const paintStyles = () => styles.replaceChildren(...(Object.keys(STYLES) as StyleName[]).map((name) => h('button', {
    type: 'button', 'aria-pressed': String(name === m.style), onclick: () => { change({ style: name }); paintStyles(); },
  }, h('i', { style: { background: STYLES[name].disc[0], 'border-color': STYLES[name].quiet } }), name)));

  /** One job at a time, with its button saying what is happening. */
  const maker = (name: string, working: string, look: string, task: () => Promise<unknown>) => {
    const button: HTMLButtonElement = h('button', { type: 'button', class: `button ${look}`, onclick: async () => {
      if (busy) return;
      busy = true;
      button.textContent = working;
      await new Promise((resolve) => { setTimeout(resolve, 30); });
      try { await task(); } catch { toast('Couldn’t make it. Keep Unite open, free up some space and try again.'); }
      button.textContent = name;
      busy = false;
    } }, name);
    return button;
  };
  const files = h('div', { class: 'moment-files' }, maker('Share poster', 'Making it…', 'button-outline', () => sharePrint(m)), maker('Wallpaper', 'Making it…', 'button-outline', () => shareWallpaper(m)));

  function renderDeal() {
    label.hidden = !SELLING || hasPro();
    deal.replaceChildren(...(canFrame() ? [wall()] : []));
    deal.hidden = !canFrame();
  }

  /** The one thing here that arrives by post. */
  function wall() {
    const frames = getState().frames.filter((f) => f.moment === m.id);
    return h('section', {}, h('h2', {}, 'On your wall'),
      h('button', { type: 'button', class: 'wall-entry', onclick: () => openFramed(m, renderDeal) }, framed(m, 300),
        h('span', {}, h('strong', {}, 'Framed and delivered'), h('span', {}, `From ${rupees(Math.min(...SIZES.map((s) => s.price)))}`))),
      frames.length ? h('ul', { class: 'event-list' }, frames.map((f) => lineButton(null, `${SIZES.find((s) => s.id === f.size)!.name} framed print`, 'Page, receipt and poster code', () => openFrame(f)))) : null);
  }

  const remove = iconButton('trash', 'Remove this moment', () => askRemove(m, () => { close(); removeNight(m.id); }), 'find-sky');
  const edit = () => editMoment(m, { changed: (next) => { m = next; shown(); paintNight(); } });
  onHold(canvas, edit);
  // It was kept as soon as it was made, so this only has to show where it is.
  function done() {
    goHome();
    if (!made) return;
    document.querySelector('.your-nights')?.scrollIntoView({ block: 'center' });
    toast('Saved in Your moments');
  }
  const close = openPanel(madeName(m.kind), remove,
    h('div', { class: 'moment-page' },
      h('div', { class: 'moment-look' }, h('div', { class: 'poster-stage' }, canvas), note,
        h('div', { class: 'moment-tools' },
          h('button', { type: 'button', class: 'replay', onclick: () => void playRewind(m) }, icon('replay'), 'Replay'),
          h('button', { type: 'button', class: 'replay', 'aria-haspopup': 'dialog', onclick: edit }, icon('edit'), 'Edit')),
        files, styles, label),
      night, said,
      deal),
    h('div', { class: 'panel-end' }, h('button', { type: 'button', class: 'button button-primary button-wide', onclick: done }, 'Done')));
  // Pro takes the label off, also when its payment finished late.
  const stopWatching = subscribe((_, changed) => { if (changed.has('pro') || changed.has('passUntil') || changed.has('reviewUntil') || changed.has('adUntil')) { renderDeal(); void paint(); } });
  close.onclose = stopWatching;
  paintNight();
  paintStyles();
  renderDeal();
  void paint();
}
