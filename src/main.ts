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
import { h, icon, type IconName } from './lib/dom';
import { setExploreOpener, setSkyOpener, setWelcomeOpener } from './lib/open-sky';
import { getState, subscribe } from './lib/store';
import { openEvent, openEvents } from './screens/events';
import { exploreScreen } from './screens/explore';
import { openPlans } from './screens/plans';
import { setWelcoming, welcome } from './screens/welcome';
import { skyScreen, type SkyOptions } from './screens/sky';
import { tonightScreen } from './screens/tonight';
import { findByName, type SkyObject } from './sky/catalogue';
import { directionOf } from './sky/object';
import { checkPro, setPlansOpener } from './pro/access';
import { planAlerts } from './pro/alerts';
import { onOrbits, refreshOrbits } from './space/satellites';
import { playIntro } from './ui/intro';

type Tab = 'tonight' | 'explore' | 'sky';
/** Astro Walk fills the screen, so it opens from both of these instead of being a third. */
const TABS: [Tab, string, IconName][] = [['tonight', 'Tonight', 'moon'], ['explore', 'Explore', 'planet']];

let current: Tab = 'tonight';
let home: Exclude<Tab, 'sky'> = 'tonight';
let releaseTab = () => {};

const sky = skyScreen(() => show(home));
const eventActions = { openSkyEvent, openSkyAt: (time: Date) => openSky({ time }) };
const tonight = tonightScreen({
  openSky: ({ time, target }) => openSky({ time, target: target ? findByName(target) : null }),
  openEvent: (event) => openEvent(event, eventActions),
  showEvents: () => openEvents(eventActions),
});
const explore = exploreScreen();
setSkyOpener(openSky);
setPlansOpener(openPlans);
setExploreOpener((name) => { closePanels(); show('explore'); explore.enter(name); });

const tabBar = h('nav', { class: 'tab-bar glass', 'aria-label': 'Main' }, TABS.map(([tab, label, name]) =>
  h('button', { type: 'button', 'data-tab': tab, onclick: () => show(tab) }, icon(name), h('span', {}, label))));

function show(tab: Tab, options?: SkyOptions) {
  if (current === 'sky' && tab !== 'sky') sky.leave();
  if (current === 'explore') explore.leave();
  releaseTab();
  // Back returns to where Astro Walk was opened from, and from Explore to Tonight.
  releaseTab = tab === 'tonight' ? () => {} : pushBack(() => show(tab === 'sky' ? home : 'tonight'));
  current = tab;
  if (tab !== 'sky') home = tab;
  tonight.hidden = tab !== 'tonight';
  explore.el.hidden = tab !== 'explore';
  tabBar.hidden = tab === 'sky';
  tabBar.querySelectorAll('button').forEach((b) => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (tab === 'sky') sky.enter(options);
  if (tab === 'explore') explore.enter();
}

function closePanels() { document.querySelectorAll('.panel').forEach(() => goBack()); }

function openSky(options: SkyOptions) {
  closePanels();
  show('sky', options);
}

function startWelcome() {
  void welcome().then((toSky) => { if (toSky) openSky({}); });
}
setWelcomeOpener(() => { closePanels(); show('tonight'); startWelcome(); });

function openSkyEvent({ date, target }: SkyEvent) {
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

document.addEventListener('keydown', (event) => { if (event.key === 'Escape') goBack(); });
document.body.append(tonight, explore.el, sky.el, tabBar);
show('tonight');
// Nothing heavy runs during the opening, so it stays smooth.
const firstVisit = !getState().welcomed;
setWelcoming(firstVisit);
void playIntro(firstVisit).then(() => {
  if (firstVisit) startWelcome();
  // Once Tonight has settled, get the sky ready behind it.
  window.setTimeout(() => sky.prepare(), 1500);
  // Fresh orbits and reminders can wait until the person has something to look at.
  window.setTimeout(() => { void refreshOrbits(); void planAlerts(); void checkPro(); }, 6000);
});

if (Capacitor.getPlatform() === 'android') {
  void App.addListener('backButton', () => { if (!goBack()) void App.exitApp(); });
  registerPlugin<{ refresh(): Promise<void> }>('MoonWidget').refresh().catch(() => {});
}
