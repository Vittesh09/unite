/** For Home: how dark the sky is where you are, with the light around it. */
import { h, icon } from '../lib/dom';
import { getState, placeLabel } from '../lib/store';
import { bortleAt, SKY_WORDS, STARS } from '../pro/darkness';
import { bortleOf, darkSpots } from './dark-places';
import { bortleScale, heatGlow } from '../ui/heat';

/** Null where there is no score. Call it once the scores are read. */
export function darkEntry(open: () => void) {
  const { place } = getState();
  const score = bortleAt(place);
  const [near] = darkSpots(place);
  const [short] = near.name.split(', ');
  return score && h('button', { type: 'button', class: 'dark-entry', onclick: open }, heatGlow(place),
    h('span', { class: 'dark-entry-words' }, h('strong', {}, `Bortle ${score}`), h('span', {}, `${SKY_WORDS[score]}, ${placeLabel(place)}`), h('span', { class: 'quiet' }, `Up to ${STARS[score].toLocaleString()} stars`)),
    bortleScale(score),
    score > 2 ? h('span', { class: 'dark-near' }, h('span', {}, h('small', {}, 'Best near you'), h('strong', {}, short), h('small', {}, `${Math.round(near.km).toLocaleString()} km away, Bortle ${bortleOf(near)}`)), icon('next')) : null);
}
