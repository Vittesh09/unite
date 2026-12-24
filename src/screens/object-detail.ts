import { constellationAt } from '../astro/ephemeris';
import { h } from '../lib/dom';
import { describeDirection, formatTime } from '../lib/format';
import { getState, skyTime } from '../lib/store';
import { openInExplore } from '../lib/open-sky';
import { canExplore } from './explore';
import { libraryEntry, type SkyObject } from '../sky/catalogue';
import { directionOf, equatorialOf, magnitudeOf, passageOf } from '../sky/object';
import { spinningMoon } from '../ui/moon-spin';
import { objectArt } from '../ui/object-art';
import { openPanel } from '../ui/panel';
import { STORIES } from '../indian/stories';
import { openStory, storyOf } from './indian-sky';
import { openSatellite } from './satellite';

const row = (label: string, value: string) => h('div', {}, h('dt', {}, label), h('dd', {}, value));

export function openObjectDetail(object: SkyObject) {
  if (object.norad) {
    openSatellite(object.norad);
    return;
  }
  const { place } = getState();
  const date = skyTime();
  const entry = libraryEntry(object);
  const story = storyOf(object.name);
  const at = equatorialOf(object, date, place);
  const passage = passageOf(object, date, place);
  const mag = magnitudeOf(object, date);
  const listed = new Set(entry?.facts.map(([label]) => label));

  openPanel(object.name,
    object.name === 'Moon' ? spinningMoon() : objectArt(object, 'art-hero'),
    h('p', { class: 'lead' }, entry?.summary ?? describeUnlisted(object, constellationAt(at))),
    story ? h('div', {}, h('h2', {}, `${story.name}  ${story.hindi}`), h('p', { class: 'story-text' }, story.story),
      h('button', { type: 'button', class: 'button button-line', onclick: () => openStory(STORIES.find((s) => s.sky === story.sky)!) }, 'Watch the story')) : null,
    canExplore(object) ? h('button', { type: 'button', class: 'button button-line', onclick: () => openInExplore(object.name) }, 'See it in 3D') : null,
    h('h2', {}, 'From your location'),
    h('dl', { class: 'facts' },
      row(`At ${formatTime(date)}`, describeDirection(directionOf(object, date, place))),
      passage.rise ? row('Next rises', formatTime(passage.rise)) : null,
      row('Next highest', formatTime(passage.transit)),
      passage.set ? row('Next sets', formatTime(passage.set)) : null),
    h('h2', {}, 'Facts'),
    h('dl', { class: 'facts' },
      entry?.facts.map(([label, value]) => row(label, value)),
      mag != null && !listed.has('Magnitude') ? row('Brightness', `Magnitude ${mag.toFixed(1)}`) : null,
      object.kind !== 'constellation' && !listed.has('Constellation') ? row('Constellation', constellationAt(at)) : null,
      row('Right ascension', `${(at.ra / 15).toFixed(2)} h`),
      row('Declination', `${at.dec.toFixed(1)}°`)));
}

function describeUnlisted(object: SkyObject, constellation: string): string {
  if (object.kind === 'constellation') return `A constellation${object.alias && object.alias !== object.name ? `, also called ${object.alias}` : ''}${object.hindi ? `. In Hindi it is ${object.hindi}` : ''}.`;
  if (object.kind === 'deep-sky') return `A ${object.type.toLowerCase()} in ${constellation}.`;
  if (object.kind === 'point') return 'The point in the sky the meteors seem to stream from.';
  return `A star in ${constellation}${object.mag != null && object.mag > 6 ? ', too faint for the naked eye' : ''}.`;
}
