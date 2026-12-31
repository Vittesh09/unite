import { nextSolarEclipse } from '../astro/solar-eclipse';
import { bodyPassage, DAY_MS, moonInfo, nextPhases } from '../astro/ephemeris';
import { tonightLine } from '../astro/tonight-line';
import { noonBefore, planNight, type BodyTrack, type NightPlan } from '../astro/night';
import { skyEventsGently, type SkyEvent } from '../astro/sky-events';
import { h, type Child, icon, iconButton } from '../lib/dom';
import { compassPoint, formatDay, formatTime } from '../lib/format';
import { breath, opened } from '../lib/opened';
import { getState, placeLabel, subscribe } from '../lib/store';
import { hasPro, SELLING, showPlans, withPro } from '../pro/access';
import { anyAlerts } from '../pro/alerts';
import { loadClouds, type Clouds, cloudWords } from '../pro/clouds';
import { moonNakshatra } from '../pro/nakshatra';
import { bestNight, NIGHTS, nightWords, outlook, outlooks, rateNight, STARS, type Outlook, type Rating } from '../pro/outlook';
import { scoreNight } from '../pro/planner';
import { findPasses } from '../space/orbits';
import { ISS, onOrbits, orbit, satelliteById } from '../space/satellites';
import { lines, second as apart } from '../ui/list';
import { drawMoon } from '../ui/moon-disc';
import { moonTime } from '../ui/moon-time';
import { openPanel } from '../ui/panel';
import { quotesFooter } from '../ui/quotes';
import { bortleTag } from '../ui/heat';
import { offerClouds } from '../ui/cloud-tray';
import { rail, railItem, sectionHead } from '../ui/rail';
import { proMark } from '../ui/pro-mark';
import { openAlerts } from './alerts';
import { bortleAt } from '../pro/darkness';
import { byScore, darkSpots, loadSpots } from '../pro/spots';
import { darkEntry } from './dark-entry';
import { openDarkPlaces } from './dark-places';
import { openEclipse } from './eclipse';
import { eventArt } from './events';
import { openNakshatras, signOf } from './indian-sky';
import { momentsSection } from './moments';
import { newsRow } from './news';
import { openPasses } from './passes';
import { openPlace } from './place';
import { openSettings } from './settings';

const dayMonth = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const longDay = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
const dayName = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const shortDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric' });
const fullDay = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
/** One to four stars filled in, so a night can be judged at a glance and without colour. */
/** One colour for each step, with the word and the filled dots saying the same. */
const rate = (rating: Rating) => `rate-${STARS[rating]}`;
const starMark = (rating: Rating) => h('span', { class: `star-mark ${rate(rating)}`, 'aria-hidden': 'true' }, Array.from({ length: 4 }, (_, i) => h('i', { class: i < STARS[rating] ? 'is-lit' : '' })));
const sentence = (text: string) => text[0].toUpperCase() + text.slice(1);

export interface HomeActions {
  openSky(options: { time: Date | null; target?: string }): void;
  openEvent(event: SkyEvent): void;
  showEvents(): void;
  showNews(): void;
}

export function homeScreen(actions: HomeActions) {
  const top = h('header', { class: 'top' });
  /** Solid once something is being watched for. */
  const bell = iconButton('bell', 'Notifications', openAlerts);
  const paintBell = () => bell.setAttribute('aria-pressed', String(anyAlerts()));
  paintBell();
  /** The way to Unite Pro. Gone for good once someone has it. */
  const gold = h('button', { type: 'button', class: 'top-gold', onclick: showPlans }, h('span', {}, 'Get Pro'));
  const offer = () => { gold.hidden = !SELLING || hasPro(); };
  const date = h('span', {});
  const back = h('button', { type: 'button', class: 'hero-back underlined', hidden: true, onclick: () => moon.goTo(0) }, 'Tonight');
  const stage = h('div', { class: 'moon-stage' });
  const line = h('h1', {});
  const where = h('p', { class: 'hero-where' });
  const indian = h('button', { type: 'button', class: 'hero-nakshatra' });
  const cloudy = h('div', { class: 'hero-cloud' });
  // These rows stay in place while the night changes, so they keep where they were scrolled to.
  const nights = rail('Choose a night', [], 'nights');
  const nightsHead = h('div');
  const phases = rail('Jump to a phase', [], 'phases');
  const up = h('section');
  const best = rail('Best nights for stars', [], 'best-nights');
  const bestLine = h('p', { class: 'best-line' });
  const coming = h('section');
  const darker = h('section');
  const bortle = h('section');
  const facts = h('dl', { class: 'facts' });
  const chosen = h('h2');
  const moments = momentsSection();
  const news = newsRow(() => el, actions.showNews);
  const el: HTMLElement = h('main', { class: 'screen tonight', 'aria-label': 'Home' }, top, stage,
    h('div', { class: 'hero-line', 'aria-live': 'polite' }, h('p', { class: 'hero-date' }, date, back), line, where, indian, cloudy),
    moments.el, up, h('section', {}, sectionHead('Best nights for stars'), bestLine, best), bortle, coming, news.el, quotesFooter());

  /** When, how dark and where: everything about a night and the ones around it. */
  const openPlan = () => openPanel('Best nights',
    h('div', { class: 'plan-night' },
      h('section', {}, nightsHead, nights),
      h('section', {}, chosen, facts),
      h('section', {}, h('h2', {}, 'The Moon ahead'), phases),
      darker,
      h('button', { type: 'button', class: 'button button-wide', onclick: () => withPro('passes', openPasses) }, 'Space station passes', proMark())));

  const showDarker = () => void openDarkPlaces();

  let now = new Date();
  let days = 0;
  let plan: NightPlan;
  let moonPath: ReturnType<typeof bodyPassage>;
  let clouds: Clouds | null = null;
  /** Asked for, and it didn't come. */
  let cloudless = false;
  let week: Outlook[] = [];
  let later = 0;
  let turn = 0;
  const moon = moonTime({
    onMove(at, offset) {
      const whole = Math.round(offset);
      back.hidden = whole === 0;
      // The day turns with the Moon. The sentence follows once it rests.
      if (offset !== days) date.textContent = whole ? dayName.format(at) : 'Tonight';
    },
    onSettle(offset) {
      // Turning the Moon wrote over the day, so it is put back even when it comes to rest where it was.
      if (offset === days) { renderAnswer(); return; }
      days = offset;
      renderNight();
    },
  });
  stage.append(moon.el);

  const label = (offset: number) => (offset === 0 ? 'Tonight' : offset === 1 ? 'Tomorrow night' : formatDay(new Date(now.getTime() + offset * DAY_MS)));
  const cell = (term: string, value: Child, onclick?: () => void) => h('div', {}, h('dt', {}, term), h('dd', {}, onclick ? h('button', { type: 'button', class: 'trio-link', onclick }, value) : value));

  /** One answer to "should I go out?", in two words and a time. The numbers behind it are in the plan. */
  function renderAnswer() {
    const night = (week[days] as Outlook | undefined) ?? outlook(scoreNight(now, days, getState().place), clouds);
    const covered = night.cloud != null && night.cloud > 0.7;
    const said = tonightLine(now, days, getState().place, formatTime);
    // In the dark it is about this moment. Before that it is about the evening ahead, and never a bare time, which nobody could place.
    const day = days ? dayName.format(said.time ?? new Date(now.getTime() + days * DAY_MS)) : said.time ? 'Tonight' : longDay.format(now);
    date.textContent = said.live ? 'Right now' : said.time && !said.timed && !covered ? `${day}, after dark` : day;
    line.textContent = covered ? 'Clouds are in the way' : said.title;
    where.textContent = covered ? '' : said.where ?? '';
    fitLine();
    renderCloud(night.cloud);
    const mansion = moonNakshatra(new Date(now.getTime() + days * DAY_MS));
    const words = `Moon in ${mansion.nakshatra.name} nakshatra`;
    if (indian.textContent !== words) {
      indian.replaceChildren(signOf(mansion.index), h('span', {}, words), icon('next'));
      indian.onclick = () => openNakshatras(mansion.index);
    }
    const { rise, set } = moonPath;
    chosen.textContent = label(days);
    const { name, lit } = plan.moon;
    const score = bortleAt(getState().place);
    facts.replaceChildren(
      cell('Moon', `${name}, ${Math.min(name === 'Full Moon' ? 100 : 99, Math.round(lit * 100))}% lit`),
      cell('Sunset', plan.sunset ? formatTime(plan.sunset) : 'None'),
      cell('Dark from', plan.dark ? formatTime(plan.dark.start) : 'Never'),
      cell('For stars', h('span', { class: rate(rateNight(night, now)) }, rateNight(night, now))),
      ...(night.cloud == null ? [] : [cell('Clouds', `${Math.round(night.cloud * 100)}%`)]),
      ...(score ? [cell('Sky here', `Bortle ${score}`, showDarker)] : []),
      cell('Moonrise', rise ? formatTime(rise) : 'None'),
      cell('Moonset', set ? formatTime(set) : 'None'),
      cell('Nakshatra', mansion.nakshatra.name, () => openNakshatras(mansion.index)));
    nights.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === days)));
  }

  /** The sentence takes two lines at most: two pixels smaller at a time, though never so small that it stops being the title. */
  function fitLine() {
    line.style.fontSize = '';
    if (!line.clientWidth) return;
    const full = parseFloat(getComputedStyle(line).fontSize);
    const least = Math.max(24, full * 0.7);
    for (let size = full; line.clientHeight > size * 2.5 && size - 2 >= least;) line.style.fontSize = `${size -= 2}px`;
  }

  /** The way to bring the forecast and then the forecast itself, in one place, so nothing moves when it comes. */
  function renderCloud(cover?: number | null) {
    const button = (text: string, onclick: () => void) => h('button', { type: 'button', class: 'button button-line', onclick }, icon('cloud'), text);
    const now = !getState().clouds ? button('Add clouds', offerClouds)
      : cloudless ? button('Try clouds again', () => void fillClouds())
        : cover != null ? h('p', {}, icon('cloud'), cloudWords(cover)) : null;
    if (cloudy.textContent !== (now?.textContent ?? '')) cloudy.replaceChildren(...(now ? [now] : []));
  }

  /** Small Moons one after the other, with a breath between. */
  let moons = Promise.resolve();
  const moonByMoon = (paint: () => Promise<void>) => {
    const mine = moons.then(paint);
    moons = mine.then(breath, breath);
    return mine;
  };

  /** The two weeks ahead, a night at a time. */
  async function fillNights() {
    const [from, { place }] = [now, getState()];
    const ahead: Outlook[] = [];
    while (ahead.length < NIGHTS) {
      ahead.push(outlook(scoreNight(from, ahead.length, place), clouds));
      await breath();
      if (now !== from) return;
    }
    renderNights(ahead);
  }

  function renderNights(ready?: Outlook[]) {
    const { place, clouds: wanted } = getState();
    week = ready ?? outlooks(now, place, clouds);
    nightsHead.replaceChildren(sectionHead('Two weeks ahead', wanted ? undefined : 'Add clouds', offerClouds));
    renderBest();
    nights.replaceChildren(...week.map((n, i) => {
      const at = new Date(now.getTime() + i * DAY_MS);
      const mini = h('canvas', { 'aria-hidden': 'true' });
      const paint = () => drawMoon(mini, 30, moonInfo(at).angle, place.lat < 0);
      void (ready ? moonByMoon(paint) : paint()).catch(() => {});
      return h('button', {
        type: 'button', class: 'pick', 'aria-label': `${label(i)}, ${rateNight(n, now).toLowerCase()} for stars`, onclick: () => moon.goTo(i),
      }, h('span', {}, i ? weekday.format(at) : 'Today'), mini, starMark(rateNight(n, now)));
    }));
  }

  /** Opens the plan with one night already chosen. */
  function openNight(night: number) {
    if (night !== days) {
      days = night;
      renderNight();
      moon.goTo(night);
    }
    openPlan();
    nights.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  /** Each night says when, quietly, then how good it is, then why. */
  function renderBest() {
    const top = bestNight(week, now);
    bestLine.textContent = top == null ? 'No dark night in the next two weeks' : `Best: ${top ? fullDay.format(new Date(now.getTime() + top * DAY_MS)) : 'tonight'}`;
    best.replaceChildren(...week.map((n, i) => {
      const rating = rateNight(n, now);
      return h('button', { type: 'button', class: `night-item ${i === top ? 'is-best' : ''}`, onclick: () => openNight(i) },
        h('span', {}, i ? shortDay.format(new Date(now.getTime() + i * DAY_MS)) : 'Tonight'), h('strong', { class: rate(rating) }, rating), starMark(rating), h('span', { class: 'is-second' }, nightWords(n, now, formatTime)));
    }));
  }

  const planetItem = ({ name, best }: BodyTrack) => railItem(h('img', { src: `images/${name.toLowerCase()}.webp`, alt: '' }), name,
    lines(apart(best!.alt > 60 ? 'Overhead' : sentence(compassPoint(best!.az))), formatTime(best!.time)), () => actions.openSky({ time: best!.time, target: name }));

  function renderUp() {
    const { place } = getState();
    // Orbits drift, so a pass is only worth giving for the days ahead.
    const pass = days < 10 ? findPasses(orbit(ISS), place, plan.start, 1).find((p) => p.visible && p.start < plan.end && p.start > now) : null;
    const items = plan.tracks.slice(1).map(planetItem);
    if (pass) {
      items.push(railItem(h('span', { class: 'rail-glyph' }, icon('satellites')), 'Space station',
        lines(apart(sentence(compassPoint(pass.from.az))), formatTime(pass.start)),
        () => actions.openSky({ time: pass.start, target: satelliteById(ISS).name })));
    }
    up.replaceChildren(sectionHead(days ? 'Up that night' : 'Up tonight'), h('p', { class: 'up-day' }, fullDay.format(new Date(now.getTime() + days * DAY_MS))),
      items.length ? rail('What is up', items) : h('p', { class: 'quiet' }, 'No bright planets this night'));
  }

  /** The next eclipse of the Sun, once it is near and high enough to see. */
  function eclipseItem() {
    const e = nextSolarEclipse(now, getState().place);
    const near = e.heights[1] >= 0 && e.covered >= 0.02 && e.peak.getTime() - now.getTime() < 400 * DAY_MS;
    return near ? railItem(h('i', { class: 'bitten-sun' }), `${e.kind} solar eclipse`, lines(`${Math.round(e.covered * 100)}% covered`, apart(formatDay(e.peak))), openEclipse, 'is-wide') : null;
  }

  /** Two months of phases. */
  function renderPhases() {
    const first = nextPhases(now);
    const second = nextPhases(new Date(first[3].date.getTime() + DAY_MS));
    phases.replaceChildren(...[...first, ...second].map(({ name, angle, date: at }) => {
      const mini = h('canvas', { 'aria-hidden': 'true' });
      void moonByMoon(() => drawMoon(mini, 52, angle, getState().place.lat < 0)).catch(() => {});
      return railItem(mini, name.replace(/.* quarter/, 'Half Moon'), apart(dayMonth.format(at)), () => moon.goTo((at.getTime() - now.getTime()) / DAY_MS));
    }));
  }

  async function renderComing() {
    const from = now;
    // Phases have their own row above.
    const events = (await skyEventsGently(from, getState().place, breath)).filter((e) => !e.id.startsWith('quarter-') && !e.id.startsWith('solar-')).slice(0, 5);
    if (now !== from) return;
    coming.replaceChildren(sectionHead('Coming up', 'All events', actions.showEvents),
      rail('Coming events', [...events.map((e) => railItem(eventArt(e), e.title, /sun(set|rise)$/.test(e.short) ? lines(apart(dayMonth.format(e.date)), e.short) : lines(e.short, apart(dayMonth.format(e.date))), () => actions.openEvent(e), 'is-wide')), eclipseItem()]));
  }

  function renderBortle() {
    // The plan has the score too, and may have been filled in first.
    void loadSpots().then(() => {
      const entry = darkEntry();
      bortle.replaceChildren(...(entry ? [sectionHead('How dark is your sky?'), entry] : []));
      renderAnswer();
    }).catch(() => bortle.replaceChildren());
  }

  function renderDarker() {
    void loadSpots().then(() => {
      const spots = byScore(darkSpots(getState().place, 6));
      darker.replaceChildren(...(spots.length ? [sectionHead('Darker skies', 'See all', showDarker),
        rail('Dark places nearby', spots.map((p) => h('button', { type: 'button', class: 'spot', onclick: () => openDarkPlaces(p.name) },
          h('b', {}, Math.round(p.km).toLocaleString(), h('small', {}, 'km')), h('strong', {}, p.name), h('span', {}, p.region), bortleTag(p.bortle))))] : []));
    }).catch(() => darker.replaceChildren());
  }

  function renderNight() {
    const { place } = getState();
    plan = planNight(now, days, place);
    moonPath = bodyPassage('Moon', noonBefore(now, days, place), place);
    renderAnswer();
    renderUp();
  }

  async function fillClouds() {
    const { place, clouds: wanted } = getState();
    const live = wanted ? await loadClouds(place) : null;
    if (getState().place !== place) return;
    clouds = live?.data ?? null;
    cloudless = !!wanted && !clouds;
    renderNights();
    renderAnswer();
  }

  function reset() {
    const { place } = getState();
    now = new Date();
    days = 0;
    offer();
    top.replaceChildren(
      h('button', { type: 'button', class: 'place', 'aria-haspopup': 'dialog', onclick: () => openPlace() }, icon('place'), placeLabel(place),
        place.source === 'default' ? h('span', { class: 'button button-line place-hint' }, 'Set yours') : null),
      gold, bell, iconButton('settings', 'Settings', () => openSettings()));
    moon.reset(now, place.lat < 0);
    week = outlooks(now, place, clouds, 1);
    renderNight();
    // Everything lower down takes real working out, so it follows once the top is on screen, a piece at a time.
    window.clearTimeout(later);
    const mine = ++turn;
    const rest = [fillNights, renderAnswer, renderComing, renderPhases, renderBortle, renderDarker, () => { if (getState().clouds) void fillClouds(); }, () => news.fill()];
    const fill = async () => { for (const piece of rest) { await piece(); await breath(); if (mine !== turn) return; } };
    void opened.then(() => { if (mine === turn) later = window.setTimeout(() => void fill(), 200); });
  }

  subscribe((_, changed) => {
    if (changed.has('place')) { clouds = null; cloudless = false; reset(); moments.draw(); return; }
    if (changed.has('clouds')) void fillClouds();
    if (changed.has('alerts') || changed.has('bells')) paintBell();
    if (changed.has('pro') || changed.has('passUntil') || changed.has('adUntil') || changed.has('reviewUntil')) { offer(); renderNights(); renderNight(); renderDarker(); }
  });
  window.addEventListener('clock', reset);
  onOrbits(() => renderUp());
  // Keep up with the clock, unless the person is looking at another night.
  window.setInterval(() => {
    if (document.hidden || days || el.hidden) return;
    if (Date.now() - now.getTime() > 10 * 60_000) {
      const { scrollTop } = el;
      reset();
      el.scrollTop = scrollTop;
    }
  }, 60_000);

  // The words wrap differently once the screen's width or the lettering is known.
  let fitted = 0;
  new ResizeObserver(() => { if (el.clientWidth !== fitted) { fitted = el.clientWidth; fitLine(); } }).observe(el);
  void document.fonts.ready.then(fitLine);

  reset();
  // Drawing a sky of stars can wait for the first quiet moment.
  void opened.then(() => { window.setTimeout(moments.draw, 300); });
  /** Astro Walk opens on the night being looked at. For tonight it works out the best time itself. */
  const skyTime = () => (days ? plan.dark?.start ?? plan.sunset ?? plan.start : undefined);
  return { el, skyTime, moon };
}
