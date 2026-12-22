/** Explore's page for what people have sent up: ISRO first, then NASA. */
import india from '../data/missions.json';
import nasa from '../data/nasa.json';
import { h, icon } from '../lib/dom';
import { launchDate, loadNasaUpcoming, loadUpcoming, type Launch } from '../space/news';
import { dotGlobe } from '../ui/dot-globe';
import { alertSwitch } from '../ui/bells';
import { rail, railItem } from '../ui/rail';
import { openIsro, openMission } from './isro';
import { openNasa, openNasaMission } from './nasa';

/** The world a mission is about, or a small sign for those that stay near Earth. */
const world = (name?: string, crewed = false) => (name ? h('img', { src: `images/${name.toLowerCase()}.webp`, alt: '' })
  : h('span', { class: 'rail-glyph' }, icon(crewed ? 'rocket' : 'satellites')));

export function missionsPage() {
  const portal = (name: string, globe: HTMLElement, open: () => void) => h('button', { type: 'button', class: 'portal', onclick: open }, globe, h('strong', {}, name));
  const launches = h('section', { hidden: true });
  const reminders = h('div');
  const el = h('div', { class: 'missions', hidden: true },
    h('h1', { class: 'sr-only' }, 'Missions'),
    h('div', { class: 'portals' },
      // The pin is where Chandrayaan-3 landed.
      portal('ISRO', dotGlobe({ src: 'images/moon-map.webp', wholeMap: true, colour: '#ece6d8', pin: { lat: -69.4, lon: 32.3 } }), openIsro),
      portal('NASA', dotGlobe({ src: 'images/mars.webp', wholeMap: false, colour: '#ff9d73' }), openNasa)),
    launches,
    h('section', {}, h('h2', {}, 'Missions'), rail('Missions', [
      ...india.missions.map((m) => railItem(world(m.target, m.name === 'Gaganyaan'), m.name, m.state, () => openMission(m), 'is-wide')),
      ...nasa.map((m) => railItem(world(m.look), m.name.replace(' Space Telescope', ''), m.state, () => openNasaMission(m), 'is-wide'))])),
    h('section', {}, h('h2', {}, 'Reminders'), reminders));
  let filled = 0;

  async function fill() {
    if (Date.now() - filled < 10 * 60_000) return;
    filled = Date.now();
    const load = async (get: typeof loadUpcoming, whose: string, open: () => void) => ((await get())?.data ?? [])
      .filter((l) => Date.parse(l.net) > Date.now()).slice(0, 4).map((l) => ({ l, whose, open }));
    const coming = (await Promise.all([load(loadUpcoming, 'ISRO', openIsro), load(loadNasaUpcoming, 'NASA', openNasa)])).flat()
      .sort((a, b) => Date.parse(a.l.net) - Date.parse(b.l.net));
    if (!coming.length) { filled = 0; launches.hidden = true; return; }
    const card = ({ l, whose, open }: { l: Launch; whose: string; open: () => void }) => h('button', { type: 'button', class: 'spot', onclick: open },
      h('span', {}, whose), h('strong', {}, l.name), h('span', {}, launchDate(l)));
    launches.replaceChildren(h('h2', {}, 'Launching next'), rail('Coming launches', coming.map(card)));
    launches.hidden = false;
  }

  return {
    el,
    enter() {
      el.hidden = false;
      reminders.replaceChildren(alertSwitch('launches', 'ISRO launches', '30 minutes before a confirmed one'));
      void fill();
    },
    leave() { el.hidden = true; },
  };
}
