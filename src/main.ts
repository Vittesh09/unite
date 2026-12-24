import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import '@fontsource-variable/anek-latin/standard.css';
import '@fontsource-variable/anek-devanagari/standard.css';
import './styles/base.css';
import './styles/screens.css';
import './styles/sky.css';
import './styles/explore.css';
import { bestViewing } from './astro/night';
import type { SkyEvent } from './astro/sky-events';
import { goBack, pushBack } from './lib/back';
import { readClock } from './lib/clock';
import { followDevice, nameDevice } from './lib/location';
import { h, icon, type IconName } from './lib/dom';
import { setExploreOpener, setSkyOpener, setWelcomeOpener } from './lib/open-sky';
import { getState, subscribe } from './lib/store';
import { openEvent, openEvents } from './screens/events';
import { exploreScreen } from './screens/explore';
import { momentsScreen } from './screens/moments';
import { openPlans } from './screens/plans';
import { openPlace } from './screens/place';
import { setWelcoming, welcome } from './screens/welcome';
import { skyScreen, type SkyOptions } from './screens/sky';
import { tonightScreen } from './screens/tonight';
import { findByName, type SkyObject } from './sky/catalogue';
import { directionOf } from './sky/object';
import { checkPro, PASS, setGivenListener, setPlansOpener } from './pro/access';
import { onAlertTap, planAlerts } from './pro/alerts';
import { onOrbits, refreshOrbits } from './space/satellites';
import { playIntro } from './ui/intro';
import { pager } from './ui/pages';
import { toast } from './ui/toast';

type Tab = 'tonight' | 'moments' | 'explore' | 'sky';
/** Astro Walk fills the screen, so it has a round button of its own beside these. */
const TABS: [Tab, string, IconName][] = [['tonight', 'Tonight', 'moon'], ['moments', 'Moments', 'star'], ['explore', 'Explore', 'planet']];

let current: Tab = 'tonight';
let home: Exclude<Tab, 'sky'> = 'tonight';
let releaseTab = () => {};

void nameDevice();
const sky = skyScreen(() => show(home));
const eventActions = { openSkyEvent, openSkyAt: (time: Date) => openSky({ time }) };
const tonight = tonightScreen({
  openSky: ({ time, target }) => openSky({ time, target: target ? findByName(target) : null }),
  openEvent: (event) => openEvent(event, eventActions),
  showEvents: () => openEvents(eventActions),
  showMoments: () => show('moments'),
  showMissions: () => { show('explore'); explore.showMissions(); },
});
const moments = momentsScreen();
const explore = exploreScreen();
setSkyOpener(openSky);
setPlansOpener(openPlans);
setGivenListener((id) => {
  toast(id === PASS ? 'Your 7 days of Pro have started.' : id.includes('_pro_') ? 'You have Unite Pro. Thank you.' : 'Your payment went through. Your Moment is ready.');
  window.dispatchEvent(new Event('given'));
});
setExploreOpener((name) => { closePanels(); show('explore'); explore.enter(name); });

const tabBar = h('div', { class: 'tab-bar clear-glass' }, h('i', { class: 'tab-mark' }), TABS.map(([tab, label, name]) =>
  h('button', { type: 'button', 'data-tab': tab, onclick: () => show(tab) }, icon(name), h('span', {}, label))));
const dock = h('nav', { class: 'dock', 'aria-label': 'Main' }, tabBar,
  h('button', { type: 'button', class: 'dock-walk clear-glass', 'aria-label': 'Astro Walk', onclick: () => openSky({ time: current === 'tonight' ? tonight.skyTime() : undefined }) }, icon('sky')));
// With very large text the words may not fit side by side. The icons then stand alone, and screen readers still say the names.
const fitTabs = () => {
  tabBar.classList.remove('is-tight');
  tabBar.classList.toggle('is-tight', tabBar.scrollWidth > tabBar.clientWidth || [...tabBar.querySelectorAll('span')].some((s) => s.scrollWidth > s.parentElement!.clientWidth));
};
new ResizeObserver(fitTabs).observe(dock);
void document.fonts?.ready.then(fitTabs);

const pages = { tonight: tonight.el, moments: moments.el, explore: explore.el, sky: sky.el };
const { bring, go } = pager([tonight.el, moments.el, explore.el], sky.el);

function show(tab: Tab, options?: SkyOptions) {
  if (current === 'sky' && tab !== 'sky') sky.leave();
  if (current === 'explore') explore.leave();
  releaseTab();
  // Back returns to where Astro Walk was opened from, and from the other tabs to Tonight.
  releaseTab = tab === 'tonight' ? () => {} : pushBack(() => show(tab === 'sky' ? home : 'tonight'));
  current = tab;
  if (tab !== 'sky') home = tab;
  bring(pages[tab]);
  // Astro Walk covers the bar, which waits beneath it.
  dock.inert = tab === 'sky';
  if (tab !== 'sky') {
    dock.hidden = false;
    tabBar.style.setProperty('--at', String(TABS.findIndex(([t]) => t === tab)));
  }
  tabBar.querySelectorAll('button').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (tab === 'sky') sky.enter(options);
  if (tab === 'moments') moments.enter();
  if (tab === 'explore') explore.enter();
  void go(pages[tab], {
    still: (on) => { if (tab === 'explore') explore.still(on); },
    done: () => { dock.hidden = tab === 'sky'; },
  });
}

function closePanels() { document.querySelectorAll(':is(.panel, .tray-layer):not(.is-leaving)').forEach(() => goBack()); }

function openSky(options: SkyOptions) {
  closePanels();
  show('sky', options);
}

function startWelcome() {
  // The sky needs a place, so that is the first thing asked for afterwards.
  void welcome().then((whole) => { if (whole && getState().place.source === 'default') openPlace(true); });
}
setWelcomeOpener(() => { closePanels(); show('tonight'); startWelcome(); });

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
// Reminders depend on where you are and on fresh orbits.
subscribe((_, changed) => { if (changed.has('place')) void planAlerts(); });
onOrbits(() => void planAlerts());
// A tap on a notification shows what it was about. A pass that is about to start is shown live.
onAlertTap(({ date, target, pass }) => {
  if (pass) openSky({ time: Math.abs(date - Date.now()) < 20 * 60_000 ? null : new Date(date), target: findByName(String(target)) });
  else openSkyEvent({ date: new Date(date), target: target as SkyEvent['target'] });
});
// Times follow the phone's 12 or 24-hour clock, also when that is changed while Unite waits.
const clockCheck = () => void readClock(() => window.dispatchEvent(new Event('clock')));
clockCheck();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  clockCheck();
  // Back from a payment app, perhaps with a payment that has now gone through.
  if (getState().awaiting.length) void checkPro();
});
// Coming back after a while, perhaps somewhere else: passes are worked out again for here and now.
let checked = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || Date.now() - checked < 30 * 60_000) return;
  checked = Date.now();
  void followDevice().then(refreshOrbits).then(planAlerts);
});

document.addEventListener('keydown', (event) => { if (event.key === 'Escape') goBack(); });
document.body.append(tonight.el, moments.el, explore.el, sky.el, dock);
show('tonight');
// Nothing heavy runs during the opening, so it stays smooth.
const firstVisit = !getState().welcomed;
setWelcoming(firstVisit);
void playIntro(firstVisit).then(() => {
  if (firstVisit) startWelcome();
  // Once Tonight has settled, get the sky ready behind it.
  window.setTimeout(() => sky.prepare(), 1500);
  window.setTimeout(() => moments.prepare(), 3500);
  window.setTimeout(() => explore.prepare(), 5000);
  // Fresh orbits and reminders can wait until the person has something to look at.
  window.setTimeout(() => { void followDevice(); void refreshOrbits(); void planAlerts(); void checkPro(); }, 6000);
});

if (Capacitor.getPlatform() === 'android') {
  void App.addListener('backButton', () => { if (!goBack()) void App.exitApp(); });
  registerPlugin<{ refresh(): Promise<void> }>('MoonWidget').refresh().catch(() => {});
}
