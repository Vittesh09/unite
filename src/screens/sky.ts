import { constellationAt, moonInfo, sunAltitude, type Direction } from '../astro/ephemeris';
import { bestViewing, planNight } from '../astro/night';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { pushBack } from '../lib/back';
import { keepAwake } from '../lib/phone-settings';
import { h, icon, iconButton, type IconName } from '../lib/dom';
import { compassPoint, daysBetween, formatDay, formatTime } from '../lib/format';
import { locateDevice } from '../lib/location';
import { getState, placeLabel, skyTime, subscribe, update, type Layers } from '../lib/store';
import { bodies, search, type SkyObject } from '../sky/catalogue';
import { nextStep, seenWith, worthFinding } from '../sky/guide';
import { directionOf, equatorialOf, passageOf } from '../sky/object';
import { stateOf } from '../space/satellites';
import { Pointing } from '../sky/pointing';
import { SkyView } from '../sky/sky-view';
import { FREE_STOPS, hush, noteFor, planWalk, say } from '../sky/walk';
import { hasPro, showPlans, withPro } from '../pro/access';
import { objectArt } from '../ui/object-art';
import { timeRuler } from '../ui/time-ruler';
import { slideIn, slideOut } from '../ui/slide';
import { toast } from '../ui/toast';
import { openObjectDetail } from './object-detail';
import { keepNight } from './moments';
import { openLog, openTelescope } from './pro-tools';

const LAYERS: [keyof Layers, string, IconName][] = [
  ['lines', 'Lines', 'lines'], ['figures', 'Figures', 'figures'], ['milkyway', 'Milky Way', 'milkyway'],
  ['dsos', 'Galaxies', 'galaxy'], ['satellites', 'Satellites', 'satellites'], ['hindi', 'Hindi', 'hindi'],
  ['atmosphere', 'Daylight', 'sun'], ['ground', 'Ground', 'ground'], ['grid', 'Grid', 'grid'],
];
const WIDE_FOV = 75;
const FIND_FOV: Record<SkyObject['kind'], number> = { body: 50, star: 50, constellation: 80, 'deep-sky': 30, satellite: 65, point: 65 };
/** Playing covers ten minutes of sky every second, so a night passes in about a minute. */
const PLAY_RATE = 600;

export interface SkyOptions { time?: Date | null; target?: SkyObject | null; /** Telescope view to ring, in degrees. */ finder?: number | null }

export function skyScreen(onExit: () => void) {
  const timeText = h('strong');
  const headingText = h('span');
  const backToNow = h('span', { class: 'sky-back', hidden: true }, 'Back to now');
  /** Shows the time. A tap chooses another, or comes back to now from one. */
  const timeButton = h('button', { type: 'button', class: 'sky-time', onclick: () => {
    if (!getState().time) { openSheet('time'); return; }
    stopPlaying?.();
    update({ time: null });
    refreshHud();
  } }, timeText, headingText, backToNow);
  const reticle = h('button', { type: 'button', class: 'reticle', hidden: true });
  const card = h('section', { class: 'object-card glass', hidden: true, 'aria-live': 'polite' });
  const sheet = h('section', { class: 'sheet glass', hidden: true, role: 'dialog', tabindex: '-1' });
  const tonightButton = h('button', { type: 'button', class: 'button sky-prompt', hidden: true });
  const followButton = h('button', { type: 'button', class: 'button sky-prompt', hidden: true, onclick: () => void follow() }, icon('point'), 'Follow my phone');
  const guideArrow = h('span', { class: 'guide-arrow' }, icon('up'));
  const guideText = h('strong');
  const guide = h('div', { class: 'guide', hidden: true, role: 'status' }, guideArrow, guideText);
  const welcome = h('section', { class: 'welcome glass', hidden: true, 'aria-label': 'How Astro Walk works' });
  const tool = (name: IconName, label: string, onclick: () => void) =>
    h('button', { type: 'button', class: 'tool', onclick }, icon(name), h('span', {}, label));
  const toolbar = h('div', { class: 'toolbar', role: 'toolbar', 'aria-label': 'Sky tools' },
    tool('time', 'Time', () => openSheet('time')), tool('layers', 'View', () => openSheet('layers')));
  const stage = h('div', { class: 'sky-stage' });
  const el = h('main', { class: 'sky', hidden: true, 'aria-label': 'Astro Walk' },
    stage, reticle, guide,
    h('header', { class: 'sky-top' }, iconButton('back', 'Leave Astro Walk', onExit), timeButton, iconButton('search', 'Find', () => openSheet('search'))),
    h('div', { class: 'sky-bottom' }, followButton, tonightButton, card, toolbar, sheet), welcome);

  /** Up from below, and down again. What is on its way out can't be tapped, and leaves its room to what comes next. */
  const raise = (el: HTMLElement) => { el.classList.remove('is-leaving'); el.inert = false; el.hidden = false; slideIn(el); };
  const lower = (el: HTMLElement) => {
    if (el.hidden || el.inert) return;
    el.inert = true;
    el.classList.add('is-leaving');
    slideOut(el, undefined, () => { el.hidden = true; el.classList.remove('is-leaving'); });
  };

  let view: SkyView | null = null;
  let selected: SkyObject | null = null;
  let aimed: SkyObject | null = null;
  let releaseCard = () => {};
  let cardOpen = false;
  let sheetOpen = false;
  let welcomeOpen = false;
  let releaseSheet = () => {};
  let askedForLocation = false;
  /** Between entering and leaving. The page itself stays a moment longer, to fade. */
  let here = false;
  /** False once the device turns out to have no motion sensors. */
  let canFollow = typeof DeviceOrientationEvent !== 'undefined' && navigator.maxTouchPoints > 0;
  /** Set while the phone is followed without being asked, when failing quietly is kinder. */
  let quiet = false;
  let hudTimer = 0;
  let playFrame = 0;
  let walk: { stops: SkyObject[]; at: number } | null = null;
  let onTime: ((date: Date) => void) | null = null;
  let stopPlaying: (() => void) | null = null;

  const pointing = new Pointing(
    (direction) => { view?.aim(direction); paintGuide(direction); },
    (reason) => {
      setPointing(false);
      if (reason === 'unsupported') canFollow = false;
      paintControls();
      if (quiet) return;
      toast(reason === 'denied'
        ? 'Motion access is off. Allow it in your phone’s settings, or drag the sky.'
        : 'This device can’t sense where it points. Drag the sky instead.');
    },
  );

  function engine(): SkyView {
    if (view) return view;
    const { place, layers } = getState();
    view = new SkyView();
    view.setLayers(layers);
    view.setScene(skyTime(), place);
    view.lookAt({ az: place.lat < 0 ? 0 : 180, alt: 17 });
    view.onSelect = (object) => (object ? select(object, false) : clearSelection());
    // Dragging means wanting to look around by hand, so let go of the phone's direction.
    view.onGrab = () => { if (pointing.active) { setPointing(false); paintControls(); } };
    stage.append(view.el);
    return view;
  }

  /* Time */

  function refreshScene() {
    const date = skyTime();
    const { place } = getState();
    view?.setScene(date, place);
    timeText.textContent = formatTime(date);
    onTime?.(date);
  }

  function refreshHud() {
    if (!view) return;
    const date = skyTime();
    const days = daysBetween(new Date(), date);
    const { time } = getState();
    const line = `${!time ? 'Now' : !days ? 'Today' : days === 1 ? 'Tomorrow' : formatDay(date)}, facing ${compassPoint(view.camera.az)}`;
    if (!time) refreshScene();
    if (headingText.textContent !== line) headingText.textContent = line;
    backToNow.hidden = !time;
    const name = `${timeText.textContent}, ${line}. ${time ? 'Back to now' : 'Choose a time'}`;
    const { left, bottom, width } = timeButton.getBoundingClientRect();
    view.keepClear = { x: left, y: 0, w: width, h: bottom };
    if (timeButton.getAttribute('aria-label') !== name) timeButton.setAttribute('aria-label', name);
    if (selected && cardOpen) paintCardFacts(selected);
    paintControls();
    if (!pointing.active || selected) return;
    const next = view.pick({ x: view.camera.width / 2, y: view.camera.height / 2 }, 46);
    if (next?.name === aimed?.name) return;
    aimed = next;
    reticle.replaceChildren(aimed ? h('span', {}, aimed.name) : '');
    reticle.setAttribute('aria-label', aimed ? `Show ${aimed.name}` : 'Nothing in the centre');
  }

  tonightButton.append(icon('moon'), 'See tonight’s sky');
  tonightButton.onclick = () => {
    const plan = planNight(skyTime(), 0, getState().place);
    update({ time: plan.dark?.start ?? plan.sunset ?? plan.start });
    refreshHud();
  };

  /** Shows only what makes sense right now, so there is never more than one thing asking to be tapped. */
  function paintControls() {
    const busy = cardOpen || sheetOpen || welcomeOpen;
    toolbar.hidden = busy;
    // One suggestion at a time: a sky with stars in it comes first.
    tonightButton.hidden = busy || !!playFrame || !getState().layers.atmosphere || sunAltitude(skyTime(), getState().place) < -5;
    followButton.hidden = busy || !tonightButton.hidden || !canFollow || pointing.active;
  }

  function setPlaying(on: boolean) {
    cancelAnimationFrame(playFrame);
    playFrame = 0;
    if (!on) return;
    let last = performance.now();
    const step = (now: number) => {
      const seconds = Math.min(0.1, Math.max(0, now - last) / 1000);
      last = now;
      playFrame = requestAnimationFrame(step);
      update({ time: new Date(skyTime().getTime() + seconds * PLAY_RATE * 1000) });
    };
    playFrame = requestAnimationFrame(step);
  }

  /* Pointing */

  function setPointing(on: boolean) {
    reticle.hidden = !on || !!selected;
    if (!on) guide.hidden = true;
    aimed = null;
    reticle.replaceChildren();
    if (!on) pointing.stop();
    // Nobody touches a phone held up to the sky, and it would soon go dark.
    keepAwake(on);
  }

  /** Must run straight from a tap, because iOS only allows motion access then. */
  async function follow(silently = false) {
    quiet = silently;
    await pointing.start();
    if (!pointing.active) return;
    if (!here) { pointing.stop(); return; }
    setPointing(true);
    if (view && view.camera.fov < 40) view.zoomTo(WIDE_FOV);
    if (selected) showSelected(selected);
    paintControls();
  }

  /** Leads to the chosen object, one movement at a time. */
  function paintGuide(direction: Direction) {
    if (!selected || !cardOpen) { guide.hidden = true; return; }
    const target = directionOf(selected, skyTime(), getState().place);
    if (target.alt < 0) { guide.hidden = true; return; }
    const step = nextStep(direction, target, !guide.hidden && guide.classList.contains('is-found'));
    const first = step.found && !guide.classList.contains('is-found');
    guide.hidden = false;
    guide.classList.toggle('is-found', step.found);
    if (first) {
      void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
      if (walk) say(`This is ${spoken(selected)}. ${noteFor(selected) ?? ''}`);
    }
    guideArrow.style.rotate = `${step.turn}deg`;
    const text = step.found ? `There’s ${selected.name}` : step.text;
    if (guideText.textContent !== text) guideText.textContent = text;
  }

  function showWelcome() {
    const done = (start: boolean) => {
      update({ walkSeen: true });
      welcomeOpen = false;
      lower(welcome);
      paintControls();
      if (start) void follow();
    };
    welcome.replaceChildren(
      h('h2', {}, 'Hold your phone up to the sky'),
      h('p', {}, 'The screen shows what’s in that direction, and moves as you do.'),
      h('p', {}, 'To find something, tap the search icon at the top. An arrow leads you to it.'),
      h('button', { type: 'button', class: 'button button-primary', onclick: () => done(true) }, 'Start'),
      h('button', { type: 'button', class: 'link', onclick: () => done(false) }, 'Look around by hand'));
    welcomeOpen = true;
    raise(welcome);
    paintControls();
  }
  reticle.addEventListener('click', () => { if (aimed) select(aimed, true); });

  /* The chosen object */

  const warning = h('p', { class: 'error', hidden: true }, 'Never look at it directly.');
  const facts = h('dl', { class: 'object-where' });
  /** Rise and set searches are slow next to a frame, so each is kept for a minute of sky time. */
  let known: { name: string; minute: number; passage: ReturnType<typeof passageOf> } | null = null;
  let cardUp: boolean | null = null;

  function paintCardFacts(object: SkyObject) {
    const { place } = getState();
    const date = skyTime();
    const direction = directionOf(object, date, place);
    const up = direction.alt > 0;
    const minute = Math.floor(date.getTime() / 60_000);
    if (known?.name !== object.name || known.minute !== minute) known = { name: object.name, minute, passage: passageOf(object, date, place) };
    const next = up ? known.passage.set : known.passage.rise;
    const dark = sunAltitude(date, place) < -6;
    const tool = dark ? seenWith(object, date) : '';
    const cells: [string, string][] = [
      ...(up ? [['Look', direction.alt >= 75 ? 'Straight up' : compassPoint(direction.az)], ['Height', `${Math.round(direction.alt)}°`]] : [['Now', 'Below horizon']]) as [string, string][],
      ...(up && tool ? [['With', tool]] : []) as [string, string][],
      [up ? 'Sets' : object.norad ? 'Next pass' : 'Rises', next ? formatTime(next) : up ? 'Never' : 'Not here'],
    ];
    const key = cells.flat().join();
    if (facts.dataset.key !== key) {
      facts.dataset.key = key;
      facts.replaceChildren(...cells.map(([term, value]) => h('div', {}, h('dt', {}, term), h('dd', {}, value))));
    }
    warning.hidden = object.name !== 'Sun';
    // Rising or setting while the card is open changes what can be done with it.
    if (cardUp !== null && cardUp !== up) paintActions(object, up);
    cardUp = up;
  }

  const actions = h('div', { class: 'object-actions' });
  let zoomed = false;
  function paintActions(object: SkyObject, up: boolean) {
    const close = zoomFov(object);
    const { place } = getState();
    const main = !up && !object.norad && known?.passage.rise
      ? h('button', {
        type: 'button', class: 'button button-primary',
        onclick: () => { update({ time: bestViewing(known?.passage.rise ?? skyTime(), place, (at) => directionOf(object, at, place)) }); showSelected(object); },
      }, 'Show when it’s up')
      : up && canFollow && !pointing.active && object.name !== 'Sun'
        ? h('button', { type: 'button', class: 'button button-primary', onclick: () => void follow() }, icon('point'), 'Guide me to it') : null;
    const zoom = close ? h('button', {
      type: 'button', class: main ? 'plain' : 'button button-primary',
      onclick: () => {
        zoomed = !zoomed;
        // A hand-held phone is too shaky for a close-up.
        if (pointing.active) setPointing(false);
        view!.select(object);
        view!.flyTo(object, zoomed ? close : FIND_FOV[object.kind]);
        paintActions(object, up);
      },
    }, zoomed ? 'Zoom out' : 'Zoom in') : null;
    const lead = main ?? zoom;
    const more = h('button', { type: 'button', class: lead ? 'plain' : 'button button-primary', onclick: () => openObjectDetail(object) }, 'Details');
    const quietly = [more, zoom].filter((b): b is HTMLButtonElement => !!b && b !== lead && (b !== more || !!lead));
    actions.replaceChildren(lead ?? more, ...(quietly.length || object.name !== 'Sun' ? [h('div', { class: 'object-more' }, quietly, object.name === 'Sun' ? null : seenButton(object))] : []));
  }

  /** One tap adds it to the log, and another takes it out again. */
  function seenButton(object: SkyObject) {
    const today = () => getState().log.find((s) => s.object === object.name && !daysBetween(new Date(s.date), new Date()));
    const button = h('button', { type: 'button', class: 'plain', onclick: () => {
      const entry = today();
      const { log, place } = getState();
      update({ log: entry ? log.filter((s) => s !== entry) : [{ id: crypto.randomUUID(), date: new Date().toISOString(), object: object.name, place: placeLabel(place), notes: '' }, ...log] });
      paint();
      toast(entry ? 'Taken out of your sightings' : 'Added to your sightings');
    } });
    const paint = () => {
      const on = !!today();
      button.replaceChildren(...(on ? [icon('check'), 'Seen'] : ['Seen it?']));
      button.setAttribute('aria-pressed', String(on));
    };
    paint();
    return button;
  }

  function describe(object: SkyObject): string {
    if (object.norad) return `${object.type}${stateOf(object.norad, skyTime(), getState().place)?.sunlit ? ', in sunlight' : ', in Earth’s shadow'}`;
    if (object.name === 'Moon') return moonInfo(skyTime()).name;
    if (object.name.startsWith('Star in ')) return 'Unnamed star';
    if (object.kind === 'constellation') return object.hindi ? `Constellation, ${object.hindi}` : 'Constellation';
    return `${object.type} in ${constellationAt(equatorialOf(object, skyTime(), getState().place))}`;
  }

  function zoomFov(object: SkyObject): number | null {
    if (object.name === 'Sun') return null;
    const radius = view!.radiusOf(object);
    if (radius) return radius * (object.name === 'Saturn' ? 13 : object.name === 'Jupiter' ? 26 : 6);
    if (object.kind === 'deep-sky') return Math.max(1.5, Math.min(12, object.size! / 60 * 5));
    return null;
  }

  const spoken = (object: SkyObject) => object.name.replace(/ \(.*/, '');

  /* The guided walk */

  function startWalk() {
    const stops = planWalk(skyTime(), getState().place);
    if (!stops.length) return;
    walk = { stops, at: 0 };
    select(stops[0], true);
  }

  function nextStop() {
    if (!walk) return;
    if (walk.at + 1 >= walk.stops.length) {
      const seen = walk.stops.length;
      clearSelection();
      toast(`That’s the walk. You’ve met ${seen} things in tonight’s sky.`);
      return;
    }
    if (walk.at + 1 >= FREE_STOPS && !hasPro()) { showPlans('Walk the whole sky, every night'); return; }
    walk.at += 1;
    select(walk.stops[walk.at], true);
  }

  function paintStop(object: SkyObject) {
    const { stops, at } = walk!;
    const aloud = iconButton('sound', 'Read aloud', () => {
      update({ aloud: !getState().aloud });
      aloud.setAttribute('aria-pressed', String(getState().aloud));
      say(`${spoken(object)}. ${noteFor(object) ?? ''}`);
    }, 'aloud');
    aloud.setAttribute('aria-pressed', String(getState().aloud));
    const last = at + 1 === stops.length;
    card.replaceChildren(
      h('div', { class: 'walk-steps', role: 'img', 'aria-label': `Stop ${at + 1} of ${stops.length}` }, stops.map((_, i) => h('i', { class: i <= at ? 'is-done' : '' }))),
      h('div', { class: 'object-main' },
        h('div', { class: 'object-text' }, h('h2', { class: 'walk-name' }, spoken(object))), aloud, iconButton('close', 'End the walk', clearSelection)),
      facts, h('p', { class: 'walk-note' }, noteFor(object)),
      h('div', { class: 'object-actions' },
        h('button', { type: 'button', class: 'button button-primary', onclick: nextStop }, last ? 'Finish' : 'Next stop'),
        canFollow && !pointing.active ? h('div', { class: 'object-more' }, h('button', { type: 'button', class: 'plain', onclick: () => void follow() }, 'Use my phone')) : null));
    // By hand the sky has already travelled there, so there is no moment of finding to wait for.
    if (!pointing.active) say(`${spoken(object)}. ${noteFor(object) ?? ''}`);
  }

  function select(object: SkyObject, travel: boolean) {
    if (walk && walk.stops[walk.at] !== object) { walk = null; hush(); }
    const sky = engine();
    closeSheet();
    selected = object;
    guide.classList.remove('is-found');
    zoomed = false;
    sky.select(object);
    // While the phone is followed the arrow leads there. Otherwise the sky travels to it.
    if (!pointing.active) {
      if (travel) sky.flyTo(object, Math.min(FIND_FOV[object.kind], Math.max(FIND_FOV[object.kind] * (object.kind === 'constellation' ? 1 : 0.6), sky.camera.fov)));
      else if (sky.camera.fov > 25) sky.flyTo(object, sky.camera.fov);
    }
    showSelected(object);
    if (!cardOpen) {
      cardOpen = true;
      raise(card);
      releaseCard = pushBack(clearSelection);
    }
    paintControls();
  }

  function showSelected(object: SkyObject) {
    reticle.hidden = true;
    cardUp = null;
    card.classList.toggle('is-walk', !!walk);
    if (walk) { paintCardFacts(object); paintStop(object); return; }
    paintCardFacts(object);
    paintActions(object, cardUp ?? true);
    card.replaceChildren(
      h('div', { class: 'object-main' }, objectArt(object),
        h('div', { class: 'object-text' }, h('h2', {}, object.name), h('p', {}, describe(object))),
        iconButton('close', 'Close', clearSelection)),
      facts, warning, actions);
  }

  function clearSelection() {
    walk = null;
    hush();
    releaseCard();
    releaseCard = () => {};
    if (selected && view && view.camera.fov < 8) view.zoomTo(50);
    selected = null;
    cardOpen = false;
    lower(card);
    guide.hidden = true;
    reticle.hidden = !pointing.active;
    view?.select(null);
    paintControls();
  }

  /* Sheets */

  function closeSheet() {
    releaseSheet();
    releaseSheet = () => {};
    onTime = null;
    stopPlaying = null;
    setPlaying(false);
    sheetOpen = false;
    lower(sheet);
    paintControls();
  }

  function openSheet(kind: 'search' | 'layers' | 'time') {
    closeSheet();
    if (kind !== 'time') clearSelection();
    else { cardOpen = false; lower(card); releaseCard(); releaseCard = () => {}; }
    const [title, body] = { search: searchSheet, layers: layersSheet, time: timeSheet }[kind]();
    sheet.setAttribute('aria-label', title);
    sheet.className = `sheet glass sheet-${kind}`;
    sheet.replaceChildren(h('header', { class: 'sheet-head' }, h('h2', {}, title), iconButton('close', 'Close', closeSheet)), body);
    sheetOpen = true;
    raise(sheet);
    paintControls();
    releaseSheet = pushBack(closeSheet);
    // The list comes first. The keyboard waits until someone wants to type.
    sheet.focus({ preventScroll: true });
  }

  function searchSheet(): [string, HTMLElement] {
    const results = h('ul', { class: 'results' });
    const { place } = getState();
    const where = (object: SkyObject) => {
      const { alt, az } = directionOf(object, skyTime(), place);
      return alt > 75 ? 'overhead' : alt > 0 ? compassPoint(az) : 'below horizon';
    };
    const row = (object: SkyObject) => h('li', {}, h('button', { type: 'button', onclick: () => select(object, true) },
      objectArt(object) ?? h('span', { class: 'art art-plain' }, icon(object.kind === 'constellation' ? 'lines' : object.kind === 'satellite' ? 'satellites' : 'dsos')),
      h('span', {}, object.name.replace('International Space Station', 'Space Station'), object.type === object.name ? null : h('small', {}, object.type)), h('small', { class: 'result-where' }, where(object))));
    /** Before anything is typed: the walk, and what is up. */
    const suggest = () => {
      const stops = planWalk(skyTime(), place).length;
      const up = worthFinding(skyTime(), place, 12).map(({ object }) => object);
      results.replaceChildren(...[
        stops > 2 ? h('li', {}, h('button', { type: 'button', class: 'result-walk', onclick: () => { closeSheet(); startWalk(); } },
          h('span', { class: 'art art-plain' }, icon('sky')), h('span', {}, 'Guided walk'), h('small', { class: 'result-where' }, `${stops} stops`))) : null,
        h('li', { class: 'results-head' }, h('h3', {}, up.length ? 'Up now' : 'Sun, Moon and planets')),
        ...(up.length ? up : bodies).map(row)].filter((li): li is HTMLLIElement => !!li));
    };
    const show = (query: string) => {
      if (!query) { suggest(); return; }
      const found = search(query);
      results.replaceChildren(...(found.length ? found.map(row) : [h('li', { class: 'no-results' }, `Nothing called “${query}”. Try a planet, a bright star or a constellation.`)]));
    };
    const input = h('input', {
      type: 'search', placeholder: 'Planet, star or constellation', 'aria-label': 'Search the sky',
      autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search',
      oninput: () => show(input.value.trim()),
    });
    suggest();
    return ['Find', h('form', {
      onsubmit: (event: Event) => {
        event.preventDefault();
        const [first] = search(input.value);
        if (first) select(first, true);
      },
    }, input, results)];
  }

  /** A line that is ticked when it is on. */
  function choice(name: IconName, label: string, isOn: () => boolean, set: (on: boolean) => void | Promise<void>) {
    const button = h('button', { type: 'button', role: 'switch', class: 'view-row', onclick: async () => { await set(!isOn()); paint(); } }, icon(name), h('span', {}, label), icon('check'));
    const paint = () => button.setAttribute('aria-checked', String(isOn()));
    paint();
    return h('li', {}, button);
  }

  /** A round picture that fills in and gets a tick when it is on. */
  function layer([key, label, name]: (typeof LAYERS)[number]) {
    const button = h('button', { type: 'button', role: 'switch', class: 'view-layer', onclick: () => { update({ layers: { ...getState().layers, [key]: !getState().layers[key] } }); paint(); } },
      h('span', { class: 'view-disc' }, icon(name), h('i', {}, icon('check'))), h('span', {}, label));
    const paint = () => button.setAttribute('aria-checked', String(getState().layers[key]));
    paint();
    return h('li', {}, button);
  }

  async function setCamera(on: boolean) {
    const sky = engine();
    if (!on) { sky.closeCamera(); return; }
    try {
      await sky.openCamera();
      // Names only line up with the real sky at the real time.
      update({ time: null });
      closeSheet();
      if (canFollow && !pointing.active) void follow(true);
    } catch { toast('The camera isn’t available. Allow it for Unite in your phone’s settings.'); }
  }

  function layersSheet(): [string, HTMLElement] {
    const link = (name: IconName, label: string, open: () => void) => h('li', {}, h('button', { type: 'button', class: 'view-row', onclick: open }, icon(name), h('span', {}, label), icon('next')));
    return ['View', h('div', { class: 'view-sheet' },
      h('ul', {},
        choice('camera', 'Camera', () => !!view?.cameraOn, setCamera),
        choice('torch', 'Red light', () => getState().nightMode, (on) => update({ nightMode: on }))),
      h('h3', {}, 'In the sky'),
      h('ul', { class: 'view-layers' }, LAYERS.map(layer)),
      h('h3', {}, 'Your nights'),
      h('ul', {},
        link('picture', 'Make a poster', () => keepNight(skyTime())),
        link('night', 'Sightings', openLog),
        link('scope', 'Telescope', () => withPro('Plan a night with your telescope', openTelescope))))];
  }

  function timeSheet(): [string, HTMLElement] {
    const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString();
    const clock = h('input', { type: 'time', 'aria-label': 'Time' });
    const day = h('input', { type: 'date', 'aria-label': 'Date' });
    const halt = () => { setPlaying(false); paintPlay(); };
    stopPlaying = halt;
    const ruler = timeRuler(getState().place, (time) => { halt(); update({ time }); });
    const play = h('button', { type: 'button', class: 'plain play', onclick: () => { setPlaying(!playFrame); paintPlay(); } });
    const paintPlay = () => play.replaceChildren(icon(playFrame ? 'pause' : 'play'), playFrame ? 'Pause' : 'Play');
    paintPlay();
    const step = (by: number, label: string) => h('button', { type: 'button', class: 'plain', 'aria-label': label, onclick: () => {
      const time = new Date(skyTime());
      time.setDate(time.getDate() + by);
      update({ time });
    } }, by < 0 ? icon('back') : null, 'Day', by > 0 ? icon('next') : null);
    const pick = () => {
      const date = new Date(`${day.value}T${clock.value}`);
      if (Number.isNaN(date.getTime())) return;
      halt();
      update({ time: date });
    };
    clock.onchange = pick;
    day.onchange = pick;
    onTime = (date) => {
      ruler.set(date);
      const [on, at] = [local(date).slice(0, 10), local(date).slice(11, 16)];
      if (document.activeElement !== clock) clock.value = at;
      if (document.activeElement !== day) day.value = on;
    };
    onTime(skyTime());
    return ['Time', h('div', { class: 'time-sheet' },
      h('div', { class: 'time-exact' }, clock, day),
      ruler.el,
      h('div', { class: 'time-row' }, step(-1, 'Day before'), play, step(1, 'Day after')))];
  }

  subscribe((state, changed) => {
    if (!view || !here) return;
    if (changed.has('layers')) view.setLayers(state.layers);
    if (changed.has('time') || changed.has('place')) refreshScene();
  });

  return {
    el,
    /** Builds the sky ahead of time, so opening it later is instant. */
    prepare() { engine(); },
    enter({ time, target, finder = null }: SkyOptions = {}) {
      here = true;
      const { place, walkSeen } = getState();
      // Opened by day with nothing in mind, show the night to come: an empty blue sky helps nobody.
      const early = time === undefined && !target && sunAltitude(new Date(), place) > -6;
      if (early) {
        const plan = planNight(new Date(), 0, place);
        const night = plan.dark?.start ?? plan.sunset;
        if (night && night > new Date()) {
          update({ time: night });
          toast('It’s still light, so this is tonight’s sky.');
        }
      } else if (time !== undefined) update({ time });
      if (canFollow && !target) {
        if (walkSeen) void follow(true);
        else showWelcome();
      }
      const sky = engine();
      refreshScene();
      sky.start();
      hudTimer = window.setInterval(refreshHud, 250);
      update({ finder });
      sky.setFinder(finder);
      if (target && finder) {
        select(target, false);
        sky.flyTo(target, finder * 2.6);
      } else if (target) select(target, true);
      else if (sky.camera.fov < 20) sky.zoomTo(WIDE_FOV);
      refreshHud();
      if (!askedForLocation && getState().place.source === 'default') {
        askedForLocation = true;
        void locateDevice().then((found) => { if (!found) toast(`Showing the sky over ${placeLabel(getState().place)}. Set your location in Settings.`); });
      }
    },
    leave() {
      here = false;
      setPointing(false);
      welcomeOpen = false;
      lower(welcome);
      closeSheet();
      clearSelection();
      window.clearInterval(hudTimer);
      view?.stop();
      view?.closeCamera();
      update({ time: null });
    },
  };
}
