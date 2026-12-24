/** When the space stations cross the sky, each drawn on the sky it crosses. */
import { horizonFrame } from '../astro/ephemeris';
import { Scene, spotOf, type Beat, type Vec } from '../indian/scene';
import { h } from '../lib/dom';
import { compassPoint, formatTime, relativeDay } from '../lib/format';
import { openInSky } from '../lib/open-sky';
import { getState } from '../lib/store';
import { findByName } from '../sky/catalogue';
import { findPasses, satelliteState, type Pass } from '../space/orbits';
import { ISS, orbit, satelliteById, TIANGONG } from '../space/satellites';
import { openPanel } from '../ui/panel';
import { rail } from '../ui/rail';
import { openAlerts } from './alerts';
import { passLine } from './satellite';

const RAD = Math.PI / 180;
const NAMES: Record<number, string> = { [ISS]: 'Space station', [TIANGONG]: 'Tiangong' };

/** The whole sky as you see it lying down, with the way to face at the bottom, so the pass begins in front of you. */
function beatFor(norad: number, pass: Pass): Beat {
  const { place } = getState();
  const { N, E, Z } = horizonFrame(pass.peak.time, place);
  const toward = (az: number, alt: number) => N.map((n, i) => (n * Math.cos(az * RAD) + E[i] * Math.sin(az * RAD)) * Math.cos(alt * RAD) + Z[i] * Math.sin(alt * RAD)) as Vec;
  const ahead = toward(pass.from.az, 0);
  const view = { f: Z as Vec, u: ahead.map((x) => -x) as Vec, fov: 184 };
  const long = pass.end.getTime() - pass.start.getTime();
  const path = Array.from({ length: 25 }, (_, i) => satelliteState(orbit(norad), new Date(pass.start.getTime() + long * i / 24), place))
    .filter((s) => s !== null).map((s) => spotOf(toward(s.az, s.alt)));
  return { say: '', view: () => view, layers: [
    { kind: 'names', of: (['North', 'East', 'South', 'West'] as const).map((name, i) => [spotOf(toward(i * 90, 9)), name, 'middle']) },
    { kind: 'glide', path, seconds: 6 }] };
}

export function openPasses() {
  const { place } = getState();
  const now = new Date();
  const passes = [ISS, TIANGONG].flatMap((norad) => findPasses(orbit(norad), place, now, 10).filter((p) => p.visible).slice(0, 6).map((pass) => ({ norad, pass })))
    .sort((a, b) => +a.pass.start - +b.pass.start).slice(0, 10);
  const remind = h('button', { type: 'button', class: 'button button-line', onclick: openAlerts }, 'Remind me');
  if (!passes.length) {
    openPanel('Station passes', h('h2', {}, 'None you can see in the next 10 days'), remind);
    return;
  }
  const scene = new Scene(0.5);
  const when = h('h2');
  const who = h('p');
  const how = h('p', { class: 'quiet' });
  let chosen = passes[0];
  const picks = passes.map((p) => h('button', { type: 'button', class: 'spot', onclick: () => choose(p) },
    h('span', {}, relativeDay(p.pass.start)), h('strong', {}, formatTime(p.pass.start)), h('span', {}, NAMES[p.norad])));
  function choose(p: typeof chosen) {
    chosen = p;
    picks.forEach((b, i) => b.setAttribute('aria-pressed', String(passes[i] === p)));
    when.textContent = `${relativeDay(p.pass.start)}, ${formatTime(p.pass.start)}`;
    who.textContent = `${NAMES[p.norad]}. Face ${compassPoint(p.pass.from.az)}.`;
    how.textContent = passLine(p.norad, p.pass);
    scene.show(beatFor(p.norad, p.pass));
  }
  const close = openPanel('Station passes', h('div', { class: 'pass-page' },
    h('div', { class: 'dome' }, scene.canvas),
    h('div', { class: 'pass-words', 'aria-live': 'polite' }, when, who, how,
      h('div', { class: 'button-row' }, h('button', { type: 'button', class: 'button button-primary', onclick: () => openInSky({ time: chosen.pass.start, target: findByName(satelliteById(chosen.norad).name) }) }, 'See it in Astro Walk'), remind)),
    rail('Choose a pass', picks)));
  close.onclose = () => scene.stop();
  choose(chosen);
  void scene.ready().catch(() => {}).then(() => { if (scene.canvas.isConnected) scene.start(); });
}
