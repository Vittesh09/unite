import data from '../data/missions.json';
import { h } from '../lib/dom';
import { compassPoint } from '../lib/format';
import { openInSky } from '../lib/open-sky';
import { getState } from '../lib/store';
import { findByName } from '../sky/catalogue';
import { loadNews, loadPrevious, loadUpcoming } from '../space/news';
import { isStation, satellites, stateOf } from '../space/satellites';
import { fact, lineButton, whileShown } from '../ui/list';
import { spinningMoon } from '../ui/moon-spin';
import { rail, railItem } from '../ui/rail';
import { findButton } from '../ui/find';
import { openPanel } from '../ui/panel';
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

/** The rockets side by side at one scale: 1 unit is 1 metre. Outlines are simplified. */
function rockets() {
  const shapes: Record<string, { width: number; boosters: [offset: number, width: number, height: number][]; fairing: number }> = {
    LVM3: { width: 4, boosters: [[-3.7, 3.2, 26], [3.7, 3.2, 26]], fairing: 5 },
    'GSLV Mk II': { width: 2.8, boosters: [[-2.7, 2.1, 19.7], [2.7, 2.1, 19.7]], fairing: 4 },
    PSLV: { width: 2.8, boosters: [[-2, 1, 12], [2, 1, 12]], fairing: 3.2 },
    SSLV: { width: 2, boosters: [], fairing: 2.4 },
  };
  const body = (x: number, width: number, height: number, nose: number) =>
    `M${x - width / 2} 0V${-(height - nose)}Q${x - width / 2} ${-(height - nose / 3)} ${x} ${-height}Q${x + width / 2} ${-(height - nose / 3)} ${x + width / 2} ${-(height - nose)}V0Z`;
  const picture = (name: string, height: number) => {
    const shape = shapes[name];
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '-8 -53 16 54');
    svg.setAttribute('aria-hidden', 'true');
    const path = (d: string, cls: string) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      el.setAttribute('d', d);
      el.setAttribute('class', cls);
      svg.append(el);
    };
    path(body(0, shape.width, height * 0.8, 1), 'rocket-body');
    path(`M${-shape.fairing / 2} ${-height * 0.78}L${-shape.fairing / 2} ${-height * 0.9}Q${-shape.fairing / 2} ${-height * 0.97} 0 ${-height}Q${shape.fairing / 2} ${-height * 0.97} ${shape.fairing / 2} ${-height * 0.9}V${-height * 0.78}L${shape.width / 2} ${-height * 0.74}H${-shape.width / 2}Z`, 'rocket-top');
    shape.boosters.forEach(([x, width, tall]) => path(body(x, width, tall, width * 1.3), 'rocket-side'));
    return svg;
  };
  const about = h('p', { 'aria-live': 'polite' });
  const buttons = data.rockets.map((rocket) => h('button', { type: 'button', class: 'rocket', onclick: () => pick(rocket.name) },
    picture(rocket.name, rocket.height), h('strong', {}, rocket.name), h('span', {}, `${rocket.height} m`)));
  const pick = (name: string) => {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(data.rockets[i].name === name)));
    about.textContent = data.rockets.find((r) => r.name === name)!.line;
  };
  pick('LVM3');
  return h('div', {}, h('div', { class: 'rockets' }, buttons), about);
}

export function openIsro() {
  const above = h('div', {});

  const satelliteLine = (s: (typeof satellites)[number]) => {
    const state = stateOf(s.norad, new Date(), getState().place);
    return lineButton(null, s.name, `${s.job}. ${!state ? '' : state.alt > 0 ? `Up now, ${Math.round(state.alt)}° high in the ${compassPoint(state.az)}` : 'Below your horizon'}`, () => openSatellite(s.norad));
  };
  function fillAbove() {
    const { place } = getState();
    const now = new Date();
    const up = isro.map((s) => ({ s, alt: stateOf(s.norad, now, place)?.alt ?? -90 })).filter((x) => x.alt > 0).sort((a, b) => b.alt - a.alt);
    above.replaceChildren(
      h('p', { class: 'summary' }, `${up.length} of the ${isro.length} followed here ${up.length === 1 ? 'is' : 'are'} above your horizon.`),
      h('ul', { class: 'event-list' }, up.slice(0, 3).map(({ s }) => satelliteLine(s))),
      h('button', { type: 'button', class: 'button', onclick: () => openPanel('ISRO satellites', h('ul', { class: 'event-list' }, isro.map(satelliteLine)), h('p', { class: 'quiet' }, 'A selection of working and well-known satellites, not every one India has launched. Orbits from CelesTrak.')) }, 'All satellites'));
  }

  openPanel('ISRO',
    agencyPhoto('images/vikram.webp', 'The Vikram lander standing on the Moon', 'ISRO'),
    launchSection('Next launches', loadUpcoming, loadPrevious),
    h('section', {}, h('h2', {}, 'Passing over you'), above),
    h('section', {}, h('h2', {}, 'Missions'), rail('ISRO missions', data.missions.map((m) => railItem(null, m.name, m.state, () => openMission(m), 'is-wide')))),
    h('section', {}, h('h2', {}, 'Rockets, side by side'), rockets()),
    newsSection('News', loadNews, 'india', 'https://www.isro.gov.in/', 'ISRO’s website'),
    h('section', {}, h('h2', {}, 'The journey'), rail('ISRO’s journey', data.milestones.map(([year, line]) => h('div', { class: 'spot' }, h('b', {}, year), h('span', {}, line))))),
    h('p', { class: 'quiet' }, 'Unite is an independent app and isn’t connected with ISRO.'));
  whileShown(above, 15_000, fillAbove);
}
