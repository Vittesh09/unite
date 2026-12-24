import catalogueLicence from '../data/d3-celestial-licence.txt?raw';
import { h } from '../lib/dom';
import { openWelcome } from '../lib/open-sky';
import { locateDevice, useCity } from '../lib/location';
import { formatDay } from '../lib/format';
import { openAlerts } from './alerts';
import { openReceipts } from './framed';
import { SITE } from '../lib/site';
import { getState, isValidPlace, placeLabel, update } from '../lib/store';
import { FORECASTER } from '../pro/clouds';
import { hasPass, SELLING, showPlans } from '../pro/access';
import { pickCity } from '../ui/city-picker';
import { lastRun, playIntro } from '../ui/intro';
import { lineButton, switchRow } from '../ui/list';
import { openPanel } from '../ui/panel';
import { toast } from '../ui/toast';

export function openSettings(at?: 'clouds') {
  const { place, nightMode, clouds } = getState();
  const forecast = switchRow('Cloud forecast', `Counts clouds in the night score. Sends your area, to about 10 km, ${FORECASTER === 'Open-Meteo' ? 'to' : 'through our relay to'} ${FORECASTER}`, clouds, (on) => update({ clouds: on }));
  const field = (name: string, label: string, value: number, hint: string) => {
    const input = h('input', { name, id: name, inputmode: 'text', value, required: true, autocomplete: 'off', 'aria-describedby': `${name}-hint` });
    return { input, el: h('div', { class: 'field' }, h('label', { for: name }, label), input, h('small', { id: `${name}-hint` }, hint)) };
  };
  const lat = field('lat', 'Latitude', place.lat, 'North is positive, −90 to 90');
  const lon = field('lon', 'Longitude', place.lon, 'East is positive, −180 to 180');
  const error = h('p', { class: 'error', role: 'alert' });
  const parse = (input: HTMLInputElement) => (input.value.trim() ? Number(input.value.trim().replace('−', '-').replace(',', '.')) : NaN);

  const city = h('button', { type: 'button', id: 'city', class: 'field-pick', 'aria-haspopup': 'dialog', onclick: () => pickCity('Your city', (found) => {
    useCity(found);
    close();
    toast(`Using ${found.name}`);
  }) }, place.source === 'manual' && place.name ? place.name : 'Choose a city');

  const close = openPanel('Settings',
    h('h2', {}, 'Location'),
    h('p', {}, place.source === 'default'
      ? `Using ${placeLabel(place)} until you choose a place. Rise and set times depend on it.`
      : `Using ${placeLabel(place)}. ${clouds ? 'Only your rough area leaves this phone, for the cloud forecast.' : 'It stays on this device.'}`),
    h('button', {
      type: 'button', class: 'button button-primary',
      onclick: async (event: Event) => {
        const button = event.currentTarget as HTMLButtonElement;
        button.disabled = true;
        const found = await locateDevice();
        button.disabled = false;
        if (found) {
          close();
          toast(`Using ${placeLabel(getState().place)}`);
        } else error.textContent = 'Your location isn’t available. Allow location access in your phone’s settings, or enter it below.';
      },
    }, 'Use my location'),
    h('div', { class: 'field' }, h('label', { for: 'city' }, 'Or pick a city'), city),
    h('details', {}, h('summary', {}, 'Enter coordinates instead'), h('form', {
      class: 'place-form', novalidate: true,
      onsubmit: (event: Event) => {
        event.preventDefault();
        const next = { lat: parse(lat.input), lon: parse(lon.input) };
        if (!isValidPlace(next.lat, next.lon)) {
          error.textContent = 'Enter a latitude from −90 to 90 and a longitude from −180 to 180.';
          return;
        }
        update({ place: { ...next, source: 'manual' } });
        close();
        toast('Location saved');
      },
    }, lat.el, lon.el, h('button', { type: 'submit', class: 'button' }, 'Save location'))),
    error,
    h('p', { class: 'quiet' }, 'Times are shown in your phone’s time zone.'),

    h('h2', {}, 'Nights'), forecast,

    h('h2', {}, 'Notifications'),
    h('ul', { class: 'event-list' }, lineButton(null, 'Satellites, events and launches', Object.values(getState().alerts).some(Boolean) ? 'On' : 'Off', openAlerts)),

    h('h2', {}, 'Display'),
    h('label', { class: 'switch-row' },
      h('span', {}, 'Red night mode', h('small', {}, 'Keeps your eyes adjusted to the dark')),
      h('input', {
        type: 'checkbox', class: 'switch', role: 'switch', checked: nightMode,
        onchange: (event: Event) => update({ nightMode: (event.target as HTMLInputElement).checked }),
      })),

    h('h2', {}, 'Unite Pro'),
    h('ul', { class: 'event-list' }, lineButton(null, !SELLING ? 'What’s in Pro' : getState().pro ? 'You have Pro' : hasPass() ? 'Your 7-day pass' : 'See the plans', !SELLING ? 'Free while it’s being built' : getState().pro ? 'Thank you' : hasPass() ? `Until ${formatDay(new Date(getState().passUntil))}` : 'Or restore a purchase', () => showPlans()),
      lineButton(null, 'Orders and receipts', 'No sign-in needed', openReceipts)),

    h('h2', {}, 'About'),
    h('ul', { class: 'event-list' }, lineButton(null, 'Watch the opening', 'Stars, then the Unite sign', () => {
      close();
      document.querySelector('.tonight')?.scrollTo(0, 0);
      void playIntro(true);
    }), lineButton(null, 'See the introduction', 'Three short steps', () => openWelcome())),
    lastRun() ? h('p', { class: 'quiet' }, `Test version. Last opening: ${lastRun()}.`) : null,
    h('p', { class: 'button-row' }, h('a', { class: 'link', href: `${SITE}/privacy`, target: '_blank', rel: 'noopener noreferrer' }, 'Privacy'), h('a', { class: 'link', href: `${SITE}/support`, target: '_blank', rel: 'noopener noreferrer' }, 'Help and contact')),
    h('p', { class: 'quiet' }, 'The sky works offline. News, launches and clouds need a connection.'),
    h('details', {}, h('summary', {}, 'Credits and notices'),
      h('p', {}, 'Milky Way panorama: ESO/S. Brunier, CC BY 4.0, with its stars softened.'),
      h('p', {}, 'Vikram on the Moon, seen by the Pragyan rover: ISRO, Chandrayaan-3 gallery, isro.gov.in, cropped. Perseverance and Ingenuity on Mars: NASA/JPL-Caltech/MSSS, PIA24542, cropped. Neither agency has endorsed Unite.'),
      h('p', {}, `Satellite orbits: CelesTrak. Launches and headlines: The Space Devs, with each story credited to its publisher. Weather: ${FORECASTER}, CC BY 4.0${FORECASTER === 'Open-Meteo' ? '' : ', hours filled in between'}. Names of towns: GeoNames, CC BY 4.0, shortened. Night lights: NASA Earth Observatory images by Joshua Stevens, using Suomi NPP VIIRS data from Miguel Román, NASA GSFC.`),
      h('p', {}, 'Astronomy Engine © Don Cross, MIT licence. Anek © The Anek Project Authors (Ek Type), SIL Open Font License 1.1. Capacitor © Drifty Co., MIT licence. satellite.js © Shashwat Kandadai and contributors, MIT licence.'),
      h('p', {}, 'Star, constellation and deep-sky catalogue from d3-celestial:'), h('pre', {}, catalogueLicence),
      h('p', {}, 'Distances in Explore are from Wikidata, free for anyone to use (CC0).')));
  if (at) forecast.scrollIntoView({ block: 'center' });
}
