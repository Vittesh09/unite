/** SpaceX, and the private companies building rockets and satellites in India. Names only: their logos and pictures are theirs. */
import { leaves, outLink } from '../lib/browser';
import { h } from '../lib/dom';
import { loadCompanyNews, loadSpacexUpcoming, spacexNews } from '../space/news';
import { openPanel } from '../ui/panel';
import { launchSection, newsSection } from './agency';

const COMPANIES = [
  ['Skyroot', 'Rockets, Hyderabad', 'https://skyroot.in/newsroom'],
  ['Agnikul', 'Rockets, Chennai', 'https://agnikul.in/media'],
  ['Pixxel', 'Earth-watching satellites, Bengaluru', 'https://www.pixxel.space/blogs'],
  ['Dhruva Space', 'Satellites, Hyderabad', 'https://www.dhruvaspace.com/news'],
] as const;

export const openSpacex = () => openPanel('SpaceX',
  launchSection('Next launches', loadSpacexUpcoming, null),
  newsSection('News', spacexNews, 'spacex'),
  h('p', { class: 'quiet' }, 'Unite is an independent app and isn’t connected with SpaceX.'));

export const openCompanies = () => openPanel('India’s space companies',
  newsSection('News', loadCompanyNews, 'india'),
  h('section', {}, h('h2', {}, 'From the companies'), h('ul', { class: 'event-list' }, COMPANIES.map(([name, what, url]) =>
    h('li', {}, outLink(url, { class: 'event' }, h('span', { class: 'event-text' }, h('strong', {}, name), h('span', {}, what)), leaves()))))),
  h('p', { class: 'quiet' }, 'Unite is an independent app and isn’t connected with these companies.'));
