import { constellationAt } from '../astro/ephemeris';
import { h } from '../lib/dom';
import { formatTime } from '../lib/format';
import { getState, skyTime } from '../lib/store';
import { openInExplore } from '../lib/open-sky';
import { canExplore } from './explore';
import { libraryEntry, type SkyObject } from '../sky/catalogue';
import { equatorialOf, magnitudeOf, passageOf } from '../sky/object';
import { STORIES } from '../indian/stories';
import { openStory, storyOf } from './indian-sky';
import { satelliteDetail } from './satellite';

const row = (label: string, value: string) => h('div', {}, h('dt', {}, label), h('dd', {}, value));

/** What the card in Astro Walk unfolds to. */
export function objectDetail(object: SkyObject): HTMLElement[] {
  if (object.norad) return satelliteDetail(object.norad);
  const { place } = getState();
  const date = skyTime();
  const entry = libraryEntry(object);
  const story = storyOf(object.name);
  const at = equatorialOf(object, date, place);
  const mag = magnitudeOf(object, date);
  const listed = new Set(entry?.facts.map(([label]) => label));
  const buttons = [
    canExplore(object) ? h('button', { type: 'button', class: 'button', onclick: () => openInExplore(object.name) }, 'See it in 3D') : null,
    story ? h('button', { type: 'button', class: 'button', onclick: () => openStory(STORIES.find((s) => s.sky === story.sky)!) }, 'Its story') : null,
  ].filter((b) => !!b);

  const words = entry?.summary ?? describeUnlisted(object);

  return [
    ...(words ? [h('p', {}, words)] : []),
    ...(buttons.length ? [h('div', { class: 'fold-buttons' }, buttons)] : []),
    h('dl', { class: 'facts' },
      row('Highest', formatTime(passageOf(object, date, place).transit)),
      entry?.facts.map(([label, value]) => row(label, value)),
      mag != null && !listed.has('Magnitude') ? row('Brightness', `Magnitude ${mag.toFixed(1)}`) : null,
      object.kind !== 'constellation' && !listed.has('Constellation') ? row('Constellation', constellationAt(at)) : null,
      row('Right ascension', `${(at.ra / 15).toFixed(2)} h`),
      row('Declination', `${at.dec.toFixed(1)}°`))];
}

/** Only what the card doesn't say already. */
function describeUnlisted({ kind, name, alias, mag }: SkyObject): string {
  if (kind === 'constellation') return alias && alias !== name ? `Also called ${alias}.` : '';
  if (kind === 'point') return 'The point in the sky the meteors seem to stream from.';
  return kind === 'star' && mag != null && mag > 6 ? 'Too faint for the naked eye.' : '';
}
