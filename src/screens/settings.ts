import { App } from '@capacitor/app';
import catalogueLicence from '../data/d3-celestial-licence.txt?raw';
import { h, icon, type Child } from '../lib/dom';
import { outLink } from '../lib/browser';
import { formatDay } from '../lib/format';
import { clearCache, clearEverything } from '../lib/storage';
import { feel } from '../lib/touch';
import { planAlerts } from '../pro/alerts';
import { bringBack, fileName, momentsFile, readMoments } from '../pro/moments-file';
import { share } from '../ui/keepsake';
import { toast } from '../ui/toast';
import { openTray } from '../ui/tray';
import { openAlerts } from './alerts';
import { openReceipts } from './framed';
import { openPlace } from './place';
import { HAS_SOUND } from '../ui/sound-wave';
import { moonReport } from '../ui/moon-globe';
import { SITE } from '../lib/site';
import { updateNow, updateWaiting } from '../lib/update';
import { getState, placeLabel, subscribe, update, wantsClouds } from '../lib/store';
import { cloudBetween, FORECASTER, FORECAST_SENDS, loadClouds, pretendCloudy, pretending } from '../pro/clouds';
import { canSwitchPro, hasPass, hasPro, SELLING, showPlans, switchPro } from '../pro/access';
import { canFrame } from '../pro/orders';
import { switchRow } from '../ui/list';
import { openPanel } from '../ui/panel';
import { HOUR_MS } from '../astro/ephemeris';

/** A topic: its name, then its rows together on a panel of their own. */
const group = (name: string, ...rows: Child[]) => h('section', {}, h('h2', {}, name), h('ul', { class: 'settings-group' }, rows));
const row = (name: Child, value: Child, onclick: () => void) => h('li', {}, h('button', { type: 'button', class: 'settings-row', onclick }, h('span', {}, name), h('span', { class: 'settings-value' }, value), icon('next')));
const linkRow = (name: string, url: string) => h('li', {}, outLink(url, { class: 'settings-row' }, h('span', {}, name), h('span'), icon('leave')));

/** The switch, and what came of it: tonight's clouds, or a way to try again. */
function cloudRow() {
  const state = h('div', { class: 'settings-state', role: 'status' });
  const el = h('li', {}, switchRow('Cloud forecast', FORECAST_SENDS, getState().clouds, (on) => { update({ clouds: on }); void paint(); }), state);
  let asked = 0;
  async function paint() {
    const mine = ++asked;
    const { place } = getState();
    if (!wantsClouds()) { state.replaceChildren(); return; }
    state.replaceChildren('Checking…');
    const found = await loadClouds(place);
    if (mine !== asked) return;
    const now = new Date();
    const cover = found && cloudBetween(found.data, now, new Date(now.getTime() + 3 * HOUR_MS));
    state.replaceChildren(...(cover == null ? ['Couldn’t get the forecast', h('button', { type: 'button', class: 'link', onclick: () => void paint() }, 'Try again')]
      : [`${Math.round(cover * 100)}% cloud over the next 3 hours`]));
  }
  void paint();
  return { el, paint };
}

const openCredits = () => openPanel('Credits', h('div', { class: 'credits' },
  h('p', {}, 'Milky Way panorama: ESO/S. Brunier, CC BY 4.0, with its stars softened. Planets: NASA/JPL-Caltech, with Jupiter from Cassini (Space Science Institute, PIA07782), Venus from Mariner 10 (PIA23791), Mercury from MESSENGER (Johns Hopkins APL/Arizona State University/Carnegie Institution of Washington, PIA15160 to PIA15163 and PIA17230), Mars from Viking (USGS Astrogeology) and Neptune from Voyager 2 (PIA01492), toned to match how they look to the eye.'),
  h('p', {}, 'Vikram on the Moon, seen by the Pragyan rover: ISRO, Chandrayaan-3 gallery, isro.gov.in, cropped. Perseverance and Ingenuity on Mars: NASA/JPL-Caltech/MSSS, PIA24542, cropped. Falcon 9 carrying cargo to the space station: NASA/John Kraus, NHQ20261013_admin_0003, cropped. Unite is an independent app. It isn’t connected with or endorsed by ISRO, NASA, SpaceX or any company it names.'),
  h('p', {}, `Satellite orbits: CelesTrak. Launches and headlines: Launch Library 2 and Spaceflight News by The Space Devs, with each story credited to its publisher. Weather: ${FORECASTER}, CC BY 4.0${FORECASTER === 'Open-Meteo' ? '' : ', hours filled in between'}. Names of towns: GeoNames, CC BY 4.0, shortened. Night lights: NASA Earth Observatory images by Joshua Stevens, using Suomi NPP VIIRS data from Miguel Román, NASA GSFC.`),
  h('p', {}, 'Astronomy Engine © Don Cross, MIT licence. Anek © The Anek Project Authors (Ek Type) and Inter © The Inter Project Authors, SIL Open Font License 1.1. Icons: Hugeicons © Hugeicons, MIT licence. Capacitor © Drifty Co., MIT licence. satellite.js © Shashwat Kandadai and contributors, MIT licence.'),
  h('p', {}, 'Star, constellation and deep-sky catalogue from d3-celestial:'), h('pre', {}, catalogueLicence),
  h('p', {}, 'Distances in Explore are from Wikidata, free for anyone to use (CC0). Its views are drawn from measurements and models, with depth squeezed to fit. They aren’t photos.'),
  h('p', {}, `${HAS_SOUND ? 'The black hole’s sound: NASA/CXC/SAO/K. Arcand, SYSTEM Sounds (M. Russo, A. Santaguida), made from X-ray data of the Perseus galaxy cluster (NASA/CXC/Univ. of Cambridge/C. Reynolds et al.). ' : ''}The black hole’s view is worked out from general relativity for one that doesn’t spin. The colours of its gas are ours.`),
  h('p', {}, 'The other exotic objects are illustrations too, drawn from what is known of each, with sizes, colours and speeds changed to fit. Photos: Perseus NASA/CXC/IoA/A. Fabian et al. Crab Nebula NASA and ESA, Acknowledgment: J. Hester (ASU) and M. Weisskopf (NASA/MSFC). 3C 273 NASA/CXC/SAO/H. Marshall et al. Sirius NASA/SAO/CXC. Eta Carinae NASA, ESA and the Hubble SM4 ERO Team. All cropped.'),
  h('p', {}, 'Bortle scores are estimates from NASA’s 2016 night lights. Nakshatras use the Lahiri ayanamsa, as in India’s national calendar. What is said of them is tradition, and texts differ. Their gods and natures here follow the Brihat Samhita, and the stars are ones traditionally linked to them.')));

const nights = (n: number) => `${n} ${n === 1 ? 'Moment' : 'Moments'}`;
const saveMoments = () => share(new Blob([momentsFile(getState().moments)], { type: 'application/json' }), fileName(new Date())).catch(() => toast('Couldn’t save them. Free up some space and try again.'));

/** Asks before everything goes, with a way to keep the Moments first. */
function askDelete() {
  feel('warning');
  const { length } = getState().moments;
  const close = openTray('Delete everything?',
    h('p', {}, `${length ? `${nights(length)}, your` : 'Your'} location, reminders and settings. This can’t be undone. What you bought stays.`),
    h('div', { class: 'button-pair' },
      length ? h('button', { type: 'button', class: 'button button-outline', onclick: () => void saveMoments() }, 'Save Moments')
        : h('button', { type: 'button', class: 'button button-outline', onclick: () => close() }, 'Keep it'),
      h('button', { type: 'button', class: 'button button-danger', onclick: async (event: Event) => {
        (event.currentTarget as HTMLButtonElement).disabled = true;
        await clearEverything(planAlerts);
        location.reload();
      } }, icon('trash'), 'Delete it')));
}

/** What Unite keeps on this phone, and what can be done with it. */
function dataRows() {
  const list = h('ul', { class: 'settings-group' });
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const picked = file.files?.[0];
    if (!picked) return;
    // A file of Moments is a few kilobytes. Something huge is something else.
    const found = picked.size < 5_000_000 ? readMoments(await picked.text().catch(() => '')) : null;
    file.value = '';
    if (!found?.length) { toast('There are no Moments in that file'); return; }
    const back = bringBack(found);
    if (back) feel('firm');
    toast(back ? `${nights(back)} brought back` : 'Those Moments are already here');
  } });
  const paint = () => {
    const { length } = getState().moments;
    list.replaceChildren(...[
      length ? row('Save Moments to a file', String(length), () => void saveMoments()) : null,
      row('Bring Moments back', '', () => file.click()),
      row('Clear cache', '', () => void clearCache().then(() => toast('Cache cleared'), () => toast('Couldn’t clear all of it. Try again.'))),
      row('Delete everything', '', askDelete)].filter((li) => li !== null));
    list.lastElementChild!.classList.add('is-danger');
  };
  paint();
  return { el: h('section', {}, h('h2', {}, 'Your data'), list, file), paint };
}

export function openSettings() {
  const data = dataRows();
  const forecast = cloudRow();
  const where = h('span');
  const paintPlace = () => { where.textContent = placeLabel(getState().place); };
  paintPlace();
  const plans = h('ul', { class: 'settings-group' });
  const paintPlans = () => {
    const { pro, passUntil } = getState();
    const coin = (metal = '') => h('i', { class: `coin ${metal}`, 'aria-hidden': 'true' });
    const [name, value]: [Child, string] = !SELLING ? ['What’s in Pro', ''] : pro ? [[coin(), 'Your Pro'], 'Forever'] : hasPass() ? [[coin('is-silver'), 'Your 7 days'], `Until ${formatDay(new Date(passUntil))}`] : ['See the plans', ''];
    plans.replaceChildren(...[row(name, value, () => showPlans()),
      canFrame() ? row('Orders and receipts', '', openReceipts) : null,
      canSwitchPro ? h('li', {}, switchRow('Pro unlocked (test only)', null, hasPro(), switchPro)) : null,
      canSwitchPro ? h('li', {}, switchRow('Cloudy tonight (test only)', null, pretending(), (on) => { pretendCloudy(on); update({ clouds: true }); })) : null,
      canSwitchPro ? row('First opening (test only)', '', () => { sessionStorage.setItem('first', '1'); location.reload(); }) : null,
      canSwitchPro ? row('Moon (test only)', [/Chrome\/\d+/.exec(navigator.userAgent)?.[0], ...moonReport].join(', '), () => paintPlans()) : null].filter((li) => li !== null));
  };
  paintPlans();
  const alerts = h('span');
  const paintAlerts = () => { alerts.textContent = Object.values(getState().alerts).some(Boolean) ? 'On' : 'Off'; };
  paintAlerts();

  const version = h('span', { class: 'settings-value' });
  const versionRow = h('li', { class: 'settings-row', hidden: true }, h('span', {}, 'Version'), version);
  // Only the phone's app knows its own number.
  void App.getInfo().then((info) => { version.textContent = `${info.version} (${info.build})`; versionRow.hidden = false; }, () => {});
  // Closing the banner on Home doesn't change this, so there is always a way to a newer one.
  void updateWaiting().then((waiting) => {
    if (!waiting) return;
    versionRow.className = '';
    versionRow.replaceChildren(h('button', { type: 'button', class: 'settings-row', onclick: updateNow },
      h('span', {}, 'Version', version), h('strong', { class: 'settings-update' }, 'Update available'), icon('next')));
  });

  const close = openPanel('Settings', h('div', { class: 'settings' },
    group('Your sky', row('Location', where, () => openPlace()), forecast.el),
    group('App', row('Notifications', alerts, openAlerts),
      h('li', {}, switchRow('Red night mode', null, getState().nightMode, (on) => update({ nightMode: on })))),
    h('section', {}, h('h2', {}, 'Unite Pro'), plans),
    data.el,
    group('About', linkRow('Privacy', `${SITE}/privacy`), linkRow('Help and contact', `${SITE}/support`), row('Credits', '', openCredits), versionRow)));
  close.onclose = subscribe((_, changed) => {
    if (changed.has('place')) { paintPlace(); void forecast.paint(); }
    if (changed.has('alerts')) paintAlerts();
    if (changed.has('moments')) data.paint();
    if (changed.has('pro') || changed.has('passUntil') || changed.has('reviewUntil')) paintPlans();
  });
}
