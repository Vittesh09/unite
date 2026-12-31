/** The private companies that build rockets and satellites, in India and elsewhere. No logos, and the picture is NASA's own. */
import { leaves, outLink } from '../lib/browser';
import { h, icon } from '../lib/dom';
import { companyNews, loadPrivateUpcoming, loadSpacexUpcoming, spacexNews } from '../space/news';
import { openPanel } from '../ui/panel';
import { rockets, SPACEX_ROCKETS } from '../ui/rockets';
import { agencyPhoto, launchSection, newsSection } from './agency';

type Company = readonly [name: string, what: string, url: string];
const ABROAD: Company[] = [
  ['Rocket Lab', 'Electron and Neutron', 'https://rocketlabcorp.com/'],
  ['Blue Origin', 'New Glenn and New Shepard', 'https://www.blueorigin.com/news'],
  ['ULA', 'Vulcan and Atlas V', 'https://www.ulalaunch.com/'],
  ['Firefly', 'Alpha, and Moon landers', 'https://fireflyspace.com/news/'],
];
const INDIA: Company[] = [
  ['Skyroot', 'Rockets, Hyderabad', 'https://skyroot.in/newsroom'],
  ['Agnikul', 'Rockets, Chennai', 'https://agnikul.in/media'],
  ['Pixxel', 'Earth-watching satellites, Bengaluru', 'https://www.pixxel.space/blogs'],
  ['Dhruva Space', 'Satellites, Hyderabad', 'https://www.dhruvaspace.com/news'],
];

const falcon = () => agencyPhoto('images/falcon-9.webp', 'A Falcon 9 rocket climbing at night', 'NASA/John Kraus');
const words = (name: string, what: string) => h('span', { class: 'event-text' }, h('strong', {}, name), h('span', {}, what));
const line = ([name, what, url]: Company) => h('li', {}, outLink(url, { class: 'event' }, words(name, what), leaves()));

export const openSpacex = () => openPanel('SpaceX',
  falcon(),
  launchSection('Next launches', loadSpacexUpcoming, null),
  rockets(SPACEX_ROCKETS),
  newsSection('News', spacexNews, 'spacex'));

export const openCompanies = () => openPanel('Private space companies',
  falcon(),
  launchSection('Next launches', loadPrivateUpcoming, null),
  h('section', {}, h('h2', {}, 'Companies'), h('ul', { class: 'event-list' },
    h('li', {}, h('button', { type: 'button', class: 'event', onclick: openSpacex }, words('SpaceX', 'Falcon 9, Falcon Heavy and Starship'), icon('next'))), ABROAD.map(line))),
  h('section', {}, h('h2', {}, 'From India'), h('ul', { class: 'event-list' }, INDIA.map(line))),
  newsSection('News', companyNews, 'companies'));
