import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import '@fontsource-variable/anek-latin/standard.css';
import '@fontsource-variable/anek-devanagari/standard.css';
import './styles/inter.css';
import './styles/base.css';
import './styles/screens.css';
import './styles/sky.css';
import './styles/explore.css';
import { bestViewing } from './astro/night';
import type { SkyEvent } from './astro/sky-events';
import { goBack, pushBack } from './lib/back';
import { readClock } from './lib/clock';
import { followDevice, nameDevice } from './lib/location';
import { setOpened, whenStill } from './lib/opened';
import { h, icon, type IconName } from './lib/dom';
import { setExploreOpener, setHomeOpener, setSkyOpener } from './lib/open-sky';
import { getState, subscribe } from './lib/store';
import { feel } from './lib/touch';
import { prepareGold } from './ui/gold';
import { startWidgets } from './lib/widgets';
import { openEvent, openEvents } from './screens/events';
import { exploreScreen } from './screens/explore';
import { openPlans } from './screens/plans';
import { openPlace } from './screens/place';
import { welcome } from './screens/welcome';
import { skyScreen, type SkyOptions } from './screens/sky';
import { homeScreen } from './screens/home';
import { newsScreen } from './screens/news';
import { findByName, type SkyObject } from './sky/catalogue';
import { directionOf } from './sky/object';
import { canSwitchPro, checkPro, hasPro, PASS, SELLING, setGivenListener, setPlansOpener, watchPayments } from './pro/access';
import { checkArrived, onAlertTap, planAlerts, refreshLaunches } from './pro/alerts';
import { onOrbits, refreshOrbits } from './space/satellites';
import { playIntro } from './ui/intro';
import { pager } from './ui/pages';
import { toast } from './ui/toast';
import { updateBanner } from './ui/update-banner';

type Tab = 'home' | 'explore' | 'news' | 'sky';
/** Astro Walk fills the screen, so it has a round button of its own beside these. */
const TABS: [Tab, string, IconName][] = [['home', 'Home', 'home'], ['explore', 'Explore', 'planet'], ['news', 'News', 'news']];

let current: Tab = 'home';
/** Where Astro Walk was opened from. */
let under: Exclude<Tab, 'sky'> = 'home';
let releaseTab = () => {};

void nameDevice();
const sky = skyScreen(() => show(under));
const eventActions = { openSkyEvent };
const home = homeScreen({
  openSky: ({ time, target }) => openSky({ time, target: target ? findByName(target) : null }),
  openEvent: (event) => openEvent(event, eventActions),
  showEvents: () => openEvents(eventActions),
  showNews: () => show('news'),
});
const explore = exploreScreen();
const news = newsScreen();
setSkyOpener(openSky);
setPlansOpener(openPlans);
setGivenListener((id) => {
  feel('success');
  toast(id === PASS ? 'Your 7 days of Pro have started.' : 'You have Unite Pro. Thank you.');
  window.dispatchEvent(new Event('given'));
});
watchPayments();
setExploreOpener((name, then) => { closePanels(); show('explore'); explore.enter(name, then); });

/** Plays an icon's short movement, from the start each time. */
function play(sign: SVGSVGElement) {
  sign.classList.remove('is-moving');
  void sign.getBoundingClientRect();
  sign.classList.add('is-moving');
}
const walkIcon = icon('sky');

const tabBar = h('div', { class: 'tab-bar clear-glass' }, h('i', { class: 'tab-mark' }), TABS.map(([tab, label, name]) =>
  h('button', { type: 'button', 'data-tab': tab, onclick: () => { if (tab !== current) feel('tick'); show(tab); } }, icon(name), h('span', {}, label))));
const newer = updateBanner();
const dock = h('nav', { class: 'dock', 'aria-label': 'Main' }, newer.el, tabBar,
  h('button', { type: 'button', class: 'dock-walk clear-glass', 'aria-label': 'Astro Walk', onclick: () => openSky({ time: current === 'home' ? home.skyTime() : undefined }) }, walkIcon));
// With very large text the words may not fit side by side. The icons then stand alone, and screen readers still say the names.
const fitTabs = () => {
  tabBar.classList.remove('is-tight');
  tabBar.classList.toggle('is-tight', tabBar.scrollWidth > tabBar.clientWidth || [...tabBar.querySelectorAll('span')].some((s) => s.scrollWidth > s.parentElement!.clientWidth));
};
// As the finger lands, so it is under way before the page changes.
dock.addEventListener('pointerdown', (e) => {
  const sign = (e.target as Element).closest('button')?.querySelector<SVGSVGElement>('.icon');
  if (sign) play(sign);
});
new ResizeObserver(fitTabs).observe(dock);
void document.fonts?.ready.then(fitTabs);

const pages = { home: home.el, explore: explore.el, news: news.el, sky: sky.el };
const { bring, go } = pager([home.el, explore.el, news.el], sky.el);

function show(tab: Tab, options?: SkyOptions) {
  // Astro Walk covers its own button as it opens, so that icon moves again on the way back.
  if (current === 'sky' && tab !== 'sky') { sky.leave(); play(walkIcon); }
  if (current === 'explore') explore.leave();
  if (current === 'news') news.leave();
  releaseTab();
  // Back returns to where Astro Walk was opened from, and from the other tabs to Home.
  releaseTab = tab === 'home' ? () => {} : pushBack(() => show(tab === 'sky' ? under : 'home'));
  current = tab;
  if (tab !== 'sky') under = tab;
  bring(pages[tab]);
  // Astro Walk covers the bar, which waits beneath it.
  dock.inert = tab === 'sky';
  if (tab !== 'sky') {
    dock.hidden = false;
    newer.home(tab === 'home');
    tabBar.style.setProperty('--at', String(TABS.findIndex(([t]) => t === tab)));
  }
  tabBar.querySelectorAll('button').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (tab === 'sky') sky.enter(options);
  if (tab === 'explore') explore.enter();
  if (tab === 'news') news.enter();
  void go(pages[tab], {
    still: (on) => { if (tab === 'explore') explore.still(on); },
    done: () => { dock.hidden = tab === 'sky'; },
  });
}

function closePanels() { document.querySelectorAll(':is(.panel, .tray-layer):not(.is-leaving)').forEach(() => goBack()); }

setHomeOpener(() => {
  closePanels();
  if (current !== 'home') show('home');
});

function openSky(options: SkyOptions) {
  closePanels();
  show('sky', options);
}

function openSkyEvent({ date, target }: Pick<SkyEvent, 'date' | 'target'>) {
  const object: SkyObject | null = typeof target === 'string' ? findByName(target)
    : target ? { kind: 'point', type: 'Meteor shower', ...target } : null;
  // An eclipse of the Sun is the one event to see at its exact moment in daylight.
  const { place } = getState();
  const time = object && target !== 'Sun' ? bestViewing(date, place, (at) => directionOf(object, at, place)) : date;
  openSky({ time, target: object });
}

const applyNightMode = () => document.documentElement.classList.toggle('night', getState().nightMode);
subscribe((_, changed) => { if (changed.has('nightMode')) applyNightMode(); });
applyNightMode();

/** Hides the Pro marks for someone who has it. A pass can run out while Unite is closed or in the background. */
const applyPro = () => document.documentElement.classList.toggle('has-pro', hasPro());
subscribe(applyPro);
document.addEventListener('visibilitychange', applyPro);
applyPro();
// Reminders depend on where you are and on fresh orbits.
subscribe((_, changed) => { if (changed.has('place')) void planAlerts(); });
onOrbits(() => void planAlerts());
// A tap on a notification shows what it was about. A pass that is about to start is shown live.
onAlertTap(({ date, target, pass }) => {
  if (pass) openSky({ time: Math.abs(date - Date.now()) < 20 * 60_000 ? null : new Date(date), target: findByName(String(target)) });
  else openSkyEvent({ date: new Date(date), target: target as SkyEvent['target'] });
});
// Times follow the phone's 12 or 24-hour clock, also when that is changed while Unite waits.
const clockCheck = () => readClock(() => window.dispatchEvent(new Event('clock')));
// Home is drawn again if it differs, so the opening waits for the answer.
const clockKnown = clockCheck();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  void clockCheck();
  // Back from a payment app, perhaps with a payment that has now gone through.
  if (getState().awaiting.length) void checkPro();
});
// Coming back after a while, perhaps somewhere else: passes are worked out again for here and now.
let checked = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || Date.now() - checked < 30 * 60_000) return;
  checked = Date.now();
  void followDevice().then(refreshOrbits).then(refreshLaunches).then(planAlerts);
});

document.addEventListener('keydown', (event) => { if (event.key === 'Escape') goBack(); });
document.body.append(home.el, explore.el, news.el, sky.el, dock);
show('home');
// Nothing heavy runs during the opening, so it stays smooth.
// Test versions can play it again from Settings.
const again = canSwitchPro && !!sessionStorage.getItem('first');
sessionStorage.removeItem('first');
const firstVisit = again || !getState().welcomed;
const tour = firstVisit ? welcome(home.moon) : null;
void playIntro(firstVisit, Promise.all([tour?.ready, clockKnown])).then(async () => {
  setOpened();
  void checkArrived();
  // The sky needs a place, so that is the first thing asked for afterwards.
  if (await tour?.begin() && getState().place.source === 'default') openPlace(true);
  // Once Home has settled, get the sky ready behind it.
  whenStill(1500, () => sky.prepare());
  window.setTimeout(() => void newer.seek(), 3000);
  whenStill(5000, () => explore.prepare());
  whenStill(3500, () => { if (SELLING && !hasPro()) prepareGold(); });
  // Fresh orbits and reminders can wait until the person has something to look at.
  whenStill(6000, () => { void followDevice(); void refreshOrbits(); void planAlerts(); void refreshLaunches().then(planAlerts); void checkPro(); });
});

if (Capacitor.getPlatform() === 'android') {
  void App.addListener('backButton', () => { if (!goBack()) void App.exitApp(); });
}
if (Capacitor.isNativePlatform()) startWidgets();
