import data from '../data/missions.json';
import { h } from '../lib/dom';
import { compassPoint } from '../lib/format';
import { openInSky } from '../lib/open-sky';
import { getState } from '../lib/store';
import { findByName } from '../sky/catalogue';
import { loadNews, loadPrevious, loadUpcoming } from '../space/news';
import { isStation, satellites, stateOf } from '../space/satellites';
import { fact, lineButton, lines, second, whileShown } from '../ui/list';
import { spinningMoon } from '../ui/moon-spin';
import { rail, railItem } from '../ui/rail';
import { findButton } from '../ui/find';
import { openPanel } from '../ui/panel';
import { rockets, slim } from '../ui/rockets';
import { agencyPhoto, launchSection, newsSection } from './agency';
import { openSatellite } from './satellite';

type Mission = (typeof data.missions)[number];
const isro = satellites.filter((s) => !isStation(s.norad));

export function openMission(mission: Mission) {
  openPanel(mission.name,
    mission.site ? spinningMoon(mission.site) : null,
    h('p', { class: 'lead' }, mission.story),
    h('dl', { class: 'facts' }, fact('Status', mission.state), mission.facts.map(([label, value]) => fact(label, value))),
    mission.norad ? h('button', { type: 'button', class: 'button button-primary', onclick: () => openSatellite(mission.norad!) }, 'Where it is now') : null,
    mission.target ? findButton(`Find ${mission.target === 'Mars' ? 'Mars' : `the ${mission.target}`} in the sky`, () => openInSky({ target: findByName(mission.target!) })) : null);
}

const SHAPES: Record<string, [width: number, fairing: number, boosters?: [offset: number, width: number, height: number][]]> = {
  LVM3: [4, 5, [[-3.7, 3.2, 26], [3.7, 3.2, 26]]],
  'GSLV Mk II': [2.8, 4, [[-2.7, 2.1, 19.7], [2.7, 2.1, 19.7]]],
  PSLV: [2.8, 3.2, [[-2, 1, 12], [2, 1, 12]]],
  SSLV: [2, 2.4],
};
const ISRO_ROCKETS = data.rockets.map((r) => ({ ...r, parts: slim(r.height, ...SHAPES[r.name]) }));

export function openIsro() {
  const above = h('div', {});

  const satelliteLine = (s: (typeof satellites)[number]) => {
    const state = stateOf(s.norad, new Date(), getState().place);
    return lineButton(null, s.name, lines(s.job, !state ? null : second(state.alt > 0 ? `${Math.round(state.alt)}° high in the ${compassPoint(state.az)}` : 'Below your horizon')), () => openSatellite(s.norad));
  };
  function fillAbove() {
    const { place } = getState();
    const now = new Date();
    const up = isro.map((s) => ({ s, alt: stateOf(s.norad, now, place)?.alt ?? -90 })).filter((x) => x.alt > 0).sort((a, b) => b.alt - a.alt);
    above.replaceChildren(
      h('p', { class: 'summary' }, up.length ? `${up.length} Indian satellite${up.length === 1 ? ' is' : 's are'} above you now` : 'None above you right now'),
      h('ul', { class: 'event-list' }, up.slice(0, 3).map(({ s }) => satelliteLine(s))),
      h('button', { type: 'button', class: 'button', onclick: () => openPanel('ISRO satellites', h('ul', { class: 'event-list' }, isro.map(satelliteLine))) }, 'All satellites'));
  }

  openPanel('ISRO',
    agencyPhoto('images/vikram.webp', 'The Vikram lander standing on the Moon', 'ISRO'),
    launchSection('Next launches', loadUpcoming, loadPrevious),
    h('section', {}, h('h2', {}, 'Passing over you'), above),
    h('section', {}, h('h2', {}, 'Missions'), rail('ISRO missions', data.missions.map((m) => railItem(null, m.name, m.state, () => openMission(m), 'is-wide')))),
    rockets(ISRO_ROCKETS),
    newsSection('News', loadNews, 'india', 'https://www.isro.gov.in/', 'ISRO’s website'),
    h('section', {}, h('h2', {}, 'The journey'), rail('ISRO’s journey', data.milestones.map(([year, line]) => h('div', { class: 'spot' }, h('b', {}, year), h('span', {}, line))))));
  whileShown(above, 15_000, fillAbove);
}
