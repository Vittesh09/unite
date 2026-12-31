/** What someone with Pro has: each thing opens from here, and says where it lives, so next time they find it there. */
import { Capacitor } from '@capacitor/core';
import { h, icon, type Child } from '../lib/dom';
import { openInExplore, openInSky } from '../lib/open-sky';
import { ADS } from '../lib/native-ads';
import type { Feature } from '../pro/features';
import { openAlerts } from './alerts';
import { openDarkPlaces } from './dark-places';
import { openPasses } from './passes';
import { openTelescope } from './telescope';

/** The picture, its name, where it lives, and the way in. */
const THINGS: [Feature, string, string, () => void][] = [
  ['walk', 'Full sky walk', 'Astro Walk', () => openInSky({ walk: true })],
  ['stars', 'All constellations', 'Explore', () => openInExplore('Cygnus', 'list')],
  ['inside', 'Inside the planets', 'Explore', () => openInExplore('Jupiter', 'inside')],
  ['deep', 'Deep-sky objects', 'Explore', () => openInExplore('Sombrero Galaxy (M104)')],
  ['passes', 'Station passes', 'Home, Best nights', openPasses],
  ['skies', 'Darker skies', 'Home', () => void openDarkPlaces()],
  ['telescope', 'Telescope planner', 'Astro Walk, View', openTelescope],
  ['reminders', 'More reminders', 'Home, bell', openAlerts],
];
/** Nothing to open: these are simply so, everywhere. */
const ALWAYS = ['No label on posters', ...(ADS && Capacitor.getPlatform() !== 'ios' ? ['No ads'] : [])];

export const yours = (...after: Child[]) => h('div', { class: 'yours' },
  h('h2', {}, 'All yours'),
  h('ul', { class: 'yours-grid' }, THINGS.map(([name, what, where, open]) => h('li', {}, h('button', { type: 'button', class: 'yours-item', onclick: open },
    name === 'reminders' ? h('span', { class: 'pro-look-icon' }, icon('bell')) : h('img', { src: `images/pro/${name}.webp`, alt: '' }),
    h('strong', {}, what), h('small', {}, where))))),
  h('ul', { class: 'yours-always' }, ALWAYS.map((what) => h('li', {}, icon('check'), what))),
  after);
