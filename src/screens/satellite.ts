import { h } from '../lib/dom';
import { compassPoint, describeDirection, formatDay, formatTime, relativeDay } from '../lib/format';
import { openInSky } from '../lib/open-sky';
import { getState } from '../lib/store';
import { findByName } from '../sky/catalogue';
import { findPasses, stationMagnitude, type Pass } from '../space/orbits';
import { isStation, orbit, orbitEpoch, satelliteById, standardMagnitude, stateOf } from '../space/satellites';
import { fact, lineButton, whileShown } from '../ui/list';
import { openPanel } from '../ui/panel';
import { dateBlock } from './events';

const minutes = (pass: Pass) => {
  const seconds = Math.round((pass.end.getTime() - pass.start.getTime()) / 1000);
  return seconds < 90 ? `${Math.max(10, Math.round(seconds / 10) * 10)} seconds` : `${Math.round(seconds / 60)} minutes`;
};

export const passLine = (norad: number, pass: Pass) => {
  const mag = isStation(norad) ? stationMagnitude(pass.peak, standardMagnitude(norad)) : null;
  const bright = mag == null ? '' : mag < -2.5 ? ' Very bright.' : mag < -1 ? ' Bright.' : '';
  return `${minutes(pass)}, from ${compassPoint(pass.from.az)} to ${compassPoint(pass.to.az)}, ${Math.round(pass.peak.alt)}° up at best.${bright}`;
};

export const passRow = (norad: number, pass: Pass) => lineButton(dateBlock(pass.start), `${relativeDay(pass.start)} at ${formatTime(pass.start)}`, passLine(norad, pass),
  () => openInSky({ time: pass.start, target: findByName(satelliteById(norad).name) }));

export function openSatellite(norad: number) {
  const satellite = satelliteById(norad);
  const { place } = getState();
  const now = new Date();
  const live = h('dl', { class: 'facts' });
  const station = isStation(norad);
  const all = findPasses(orbit(norad), place, now, station ? 10 : 2);
  const passes = (station ? all.filter((p) => p.visible) : all).slice(0, 6);
  const first = stateOf(norad, now, place);
  const fixed = !!first && first.height > 30_000;

  openPanel(satellite.name,
    h('p', { class: 'lead' }, satellite.about),
    h('h2', {}, 'Right now'), live,
    h('button', { type: 'button', class: 'button button-primary', onclick: () => openInSky({ time: null, target: findByName(satellite.name) }) }, 'Show in Astro Walk'),
    fixed
      ? [h('h2', {}, 'From your location'), h('p', {}, 'It circles as fast as Earth turns, so it stays in about the same part of your sky. It is far too faint to see by eye.')]
      : [h('h2', {}, station ? 'When you can see it' : 'Next passes'),
        passes.length ? h('ul', { class: 'event-list' }, passes.map((pass) => passRow(norad, pass)))
          : h('p', {}, station ? 'No visible passes in the next 10 days. They come in runs, so check again next week.' : 'It doesn’t come over in the next two days.'),
        h('p', { class: 'quiet' }, station ? 'It looks like a bright star gliding steadily across the sky. It doesn’t blink.' : 'These satellites are small. Most need binoculars and a dark sky, and only show while sunlight reaches them.'),
        h('p', { class: 'quiet' }, `Worked out from the orbit measured on ${formatDay(orbitEpoch())}. Times can drift if that is more than a week or two ago.`)]);

  whileShown(live, 1000, () => {
    const state = stateOf(norad, new Date(), place);
    if (!state) return;
    live.replaceChildren(fact('In your sky', describeDirection(state)),
      fact('Distance from you', `${Math.round(state.range).toLocaleString()} km`),
      fact('Height above Earth', `${Math.round(state.height).toLocaleString()} km`),
      fact('Light', state.sunlit ? 'In sunlight' : 'In Earth’s shadow'),
      fact('Run by', satellite.owner));
  });
}
