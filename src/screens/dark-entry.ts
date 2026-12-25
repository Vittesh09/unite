/** For Home: how dark the sky is where you are, with the light around it, and the best place nearby. */
import { h, icon } from '../lib/dom';
import { getState, placeLabel } from '../lib/store';
import { bortleAt, SKY_WORDS, STARS } from '../pro/darkness';
import { darkSpots, type Spot } from '../pro/spots';
import { bortleScale, bortleTag, heatGlow } from '../ui/heat';
import { openDarkPlaces } from './dark-places';

const away = (km: number) => (km < 1 ? 'Here' : `${Math.round(km).toLocaleString()} km`);

/** Null where there is no score. Call it once the scores and towns are read. */
export function darkEntry() {
  const { place } = getState();
  const score = bortleAt(place);
  if (!score) return null;
  const near = darkSpots(place, 1)[0] as Spot | undefined;
  return h('div', { class: 'dark-entry' }, heatGlow(place),
    h('div', { class: 'dark-entry-words' }, h('strong', {}, `Bortle ${score}`), h('span', {}, `${SKY_WORDS[score]}, ${placeLabel(place)}`), h('span', { class: 'quiet' }, `Up to ${STARS[score].toLocaleString()} stars`)),
    bortleScale(score),
    near ? h('button', { type: 'button', class: 'dark-near', onclick: () => openDarkPlaces() }, h('span', {}, h('small', {}, score > 2 ? 'Best near you' : 'Another dark sky'), h('strong', {}, near.name), h('small', {}, `${away(near.km)} away`), bortleTag(near.bortle)), icon('next')) : null);
}
