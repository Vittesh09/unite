import { h } from '../lib/dom';
import { compassPoint, describeDirection, formatDay, formatTime, relativeDay } from '../lib/format';
import { openInSky } from '../lib/open-sky';
import { getState } from '../lib/store';
import { findByName } from '../sky/catalogue';
import { findPasses, stationMagnitude, type Pass } from '../space/orbits';
import { isStation, orbit, orbitEpoch, satelliteById, standardMagnitude, stateOf } from '../space/satellites';
import { fact, lineButton, lines, second, whileShown } from '../ui/list';
import { findButton } from '../ui/find';
import { openPanel } from '../ui/panel';
import { dateBlock } from './events';

const minutes = (pass: Pass) => {
  const seconds = Math.round((pass.end.getTime() - pass.start.getTime()) / 1000);
  return seconds < 90 ? `${Math.max(10, Math.round(seconds / 10) * 10)} seconds` : `${Math.round(seconds / 60)} minutes`;
};

/** What a pass is like: how long, how bright, and where it goes. */
export const passFacts = (norad: number, pass: Pass) => {
  const mag = isStation(norad) ? stationMagnitude(pass.peak, standardMagnitude(norad)) : null;
  return {
    long: minutes(pass), bright: mag == null || mag >= -1 ? null : mag < -2.5 ? 'Very bright' : 'Bright',
    way: `From ${compassPoint(pass.from.az)} to ${compassPoint(pass.to.az)}`, height: `${Math.round(pass.peak.alt)}° up at best`,
  };
};

const passDetail = (norad: number, pass: Pass) => { const f = passFacts(norad, pass); return lines(f.long, f.bright, second(f.way), f.height); };

export const passRow = (norad: number, pass: Pass) => lineButton(dateBlock(pass.start), `${relativeDay(pass.start)} at ${formatTime(pass.start)}`, passDetail(norad, pass),
  () => openInSky({ time: pass.start, target: findByName(satelliteById(norad).name) }));

/** The same in short, for the card in Astro Walk. */
export function satelliteDetail(norad: number): HTMLElement[] {
  const satellite = satelliteById(norad);
  const { place } = getState();
  const now = new Date();
  const station = isStation(norad);
  const state = stateOf(norad, now, place);
  const high = !!state && state.height > 30_000;
  const passes = high ? [] : findPasses(orbit(norad), place, now, station ? 10 : 2).filter((p) => p.visible || !station).slice(0, 3);
  return [
    h('p', {}, satellite.about),
    ...(passes.length ? [h('ul', { class: 'event-list' }, passes.map((pass) => passRow(norad, pass)))] : []),
    h('dl', { class: 'facts' },
      high ? fact('By eye', 'Too faint') : null,
      state ? fact('Height above Earth', `${Math.round(state.height).toLocaleString()} km`) : null,
      fact('Run by', satellite.owner))];
}

export function openSatellite(norad: number) {
  const satellite = satelliteById(norad);
  const { place } = getState();
  const now = new Date();
  const direction = h('span', {});
  const live = h('dl', { class: 'facts' });
  const station = isStation(norad);
  const all = findPasses(orbit(norad), place, now, station ? 10 : 2);
  const passes = (station ? all.filter((p) => p.visible) : all).slice(0, 6);
  const first = stateOf(norad, now, place);
  const fixed = !!first && first.height > 30_000;

  openPanel(satellite.name,
    h('p', { class: 'lead' }, direction),
    findButton('Find it in the sky', () => openInSky({ time: null, target: findByName(satellite.name) })),
    fixed
      ? h('p', {}, 'Too faint to see by eye.')
      : [h('h2', {}, station ? 'When you can see it' : 'Next passes'),
        passes.length ? h('ul', { class: 'event-list' }, passes.map((pass) => passRow(norad, pass)))
          : h('p', {}, station ? 'None in the next 10 days.' : 'None in the next two days.')],
    h('details', {}, h('summary', {}, 'More'), h('p', {}, satellite.about), live));

  whileShown(live, 1000, () => {
    const state = stateOf(norad, new Date(), place);
    if (!state) return;
    const here = `${describeDirection(state)} right now`;
    if (direction.textContent !== here) direction.textContent = here;
    live.replaceChildren(fact('Distance from you', `${Math.round(state.range).toLocaleString()} km`),
      fact('Height above Earth', `${Math.round(state.height).toLocaleString()} km`),
      fact('Light', state.sunlit ? 'In sunlight' : 'In Earth’s shadow'),
      fact('Run by', satellite.owner),
      fact('Orbit measured', formatDay(orbitEpoch())));
  });
}
