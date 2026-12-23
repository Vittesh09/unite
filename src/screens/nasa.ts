import missions from '../data/nasa.json';
import { h } from '../lib/dom';
import { openInExplore } from '../lib/open-sky';
import { loadNasaNews, loadNasaUpcoming } from '../space/news';
import { fact } from '../ui/list';
import { rail, railItem } from '../ui/rail';
import { openPanel } from '../ui/panel';
import { agencyPhoto, launchSection, newsSection } from './agency';

export const openNasaMission = (m: (typeof missions)[number]) => openPanel(m.name,
  h('p', { class: 'lead' }, m.story),
  h('dl', { class: 'facts' }, fact('Status', m.state), m.facts.map(([label, value]) => fact(label, value))),
  m.look ? h('button', { type: 'button', class: 'button button-line', onclick: () => openInExplore(m.look!) }, `See ${['Moon', 'Sun'].includes(m.look) ? `the ${m.look}` : m.look} in 3D`) : null);

export const openNasa = () => openPanel('NASA',
  agencyPhoto('images/perseverance.webp', 'The Perseverance rover on Mars, with the small Ingenuity helicopter behind it', 'NASA/JPL-Caltech/MSSS'),
  newsSection('Latest', loadNasaNews, 'nasa', 'https://www.nasa.gov/', 'NASA’s website'),
  launchSection('Next launches', loadNasaUpcoming, null),
  h('section', {}, h('h2', {}, 'Missions'), rail('NASA missions', missions.map((m) => railItem(null, m.name.replace(' Space Telescope', ''), m.state, () => openNasaMission(m), 'is-wide')))),
  h('p', { class: 'quiet' }, 'Unite is an independent app. NASA has not endorsed it.'));
