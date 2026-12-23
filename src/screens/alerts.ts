/** Notifications: which kinds, how many, and for where. */
import { Capacitor } from '@capacitor/core';
import type { Priority } from '../astro/sky-events';
import { cities } from '../lib/cities';
import { h } from '../lib/dom';
import { formatTime, relativeDay } from '../lib/format';
import { locateDevice, locationAllowed } from '../lib/location';
import { openPhoneSettings } from '../lib/phone-settings';
import { getState, placeLabel, subscribe, update } from '../lib/store';
import { hasPro, withPro } from '../pro/access';
import { alertLevel, alertsAllowed, alertsOnTime, anyAlerts, askOnTime, canAlert, planAlerts, plannedAlerts } from '../pro/alerts';
import { alertSwitch, setPlaceAsker } from '../ui/bells';
import { openPanel } from '../ui/panel';

const LEVELS: [Priority, string, string][] = [
  [1, 'The big ones', 'Eclipses, meteor showers, high passes'],
  [2, 'Good ones too', 'Adds planets and more passes'],
  [3, 'Everything', 'Adds Moon phases and India’s satellites'],
];

const settingsButton = () => (Capacitor.isNativePlatform()
  ? h('button', { type: 'button', class: 'button button-line', onclick: () => openPhoneSettings() }, 'Open phone settings') : null);

/** A pass seen from one city can be below the horizon in the next, so this comes before the first notification. */
function askPlace(then: () => void) {
  const problem = h('div', { class: 'alert-problem', role: 'alert' });
  const done = () => { close(); then(); };
  const city = h('select', { id: 'alert-city', onchange: () => {
    const found = cities.find((c) => c.name === city.value);
    if (found) { update({ place: { lat: found.lat, lon: found.lon, name: found.name, source: 'manual' } }); done(); }
  } }, h('option', { value: '' }, 'Choose a city'), cities.map((c) => h('option', {}, c.name)));
  const close = openPanel('Where are you?', h('div', { class: 'alerts-page' },
    h('div', { class: 'alert-ask' },
      h('p', {}, 'Satellites pass over some cities and miss others.'),
      h('p', { class: 'quiet' }, getState().clouds ? 'Only your rough area leaves this phone, for the cloud forecast.' : 'Your location stays on this phone.'),
      h('button', { type: 'button', class: 'button button-primary button-wide', onclick: async (event: Event) => {
        const button = event.currentTarget as HTMLButtonElement;
        button.disabled = true;
        button.textContent = 'Finding you…';
        const found = await locateDevice();
        button.disabled = false;
        button.textContent = 'Use my location';
        if (found) done();
        else problem.replaceChildren(h('p', {}, 'Unite can’t see your location. Turn it on in settings, or choose a city.'), settingsButton() ?? '');
      } }, 'Use my location'), problem),
    h('div', { class: 'field' }, h('label', { for: 'alert-city' }, 'Or pick the nearest city'), city)));
}
setPlaceAsker(askPlace);

export function openAlerts() {
  const problems = h('div', { class: 'alert-problems' });
  const where = h('section');
  const next = h('section');

  const levels = h('fieldset', { class: 'plans' }, h('legend', {}, 'How much'), LEVELS.map(([level, name, note]) => {
    const input: HTMLInputElement = h('input', { type: 'radio', name: 'alert-level', value: level, checked: level === alertLevel(), onchange: () => {
      if (level === 1) { set(1); return; }
      // It stays where it was until they have Pro.
      paintLevel();
      withPro('Hear about more of the sky', () => set(level));
    } });
    return h('label', { class: 'plan' }, input, h('span', {}, h('b', {}, name), h('small', {}, note)), h('small', { class: 'alert-pro' }, level > 1 && !hasPro() ? 'Pro' : ''));
  }));
  const set = (level: Priority) => { update({ alertLevel: level }); paintLevel(); void planAlerts(); };
  const paintLevel = () => {
    levels.querySelectorAll('input').forEach((i) => { i.checked = Number(i.value) === alertLevel(); });
    levels.querySelectorAll('.alert-pro').forEach((el, i) => { el.textContent = i && !hasPro() ? 'Pro' : ''; });
  };

  function paint() {
    const { place } = getState();
    where.replaceChildren(h('h2', {}, 'Where'),
      h('p', {}, place.source === 'default' ? 'Not set yet' : place.source === 'device' ? 'Your location' : placeLabel(place)),
      place.source === 'device' ? h('p', { class: 'quiet' }, 'After a trip, open Unite once to update it.') : '',
      ...(place.source === 'device' ? [] : [h('button', { type: 'button', class: 'button button-line', onclick: () => askPlace(() => {}) }, 'Use my location')]));
    const coming = anyAlerts() ? plannedAlerts(new Date()).slice(0, 5) : [];
    next.replaceChildren(h('h2', {}, 'Coming to you'), coming.length
      ? h('ul', { class: 'alert-list' }, coming.map((a) => h('li', {}, h('strong', {}, a.title), h('span', {}, `${relativeDay(a.at)}, ${formatTime(a.at)}`))))
      : h('p', { class: 'quiet' }, anyAlerts() ? 'Nothing in the next few weeks.' : 'Turn one on to see what’s next.'),
      h('p', { class: 'quiet' }, `Quiet from ${formatTime(new Date(2026, 0, 1, 22, 30))} to ${formatTime(new Date(2026, 0, 1, 5, 30))}`));
  }

  /** Settings can be changed outside the app, so this looks again whenever it comes back. */
  async function check() {
    const { place, alerts } = getState();
    const [send, see, onTime] = canAlert() ? await Promise.all([alertsAllowed(), locationAllowed(), alertsOnTime()]) : [true, true, true];
    const found = [
      !send && anyAlerts() ? 'Notifications are off in your phone’s settings.' : '',
      alerts.stations && place.source === 'default' ? 'Passes are for Mumbai until you set your place below.' : '',
      !see && place.source === 'device' ? 'Location is off, so passes are for the last place you were.' : '',
    ].filter(Boolean);
    // These count down to a moment, so late is as bad as never.
    const late = send && !onTime && (alerts.stations || alerts.launches);
    problems.replaceChildren(...(late ? [h('div', { class: 'alert-problem' }, h('p', {}, 'Your phone may deliver these late.'),
      h('button', { type: 'button', class: 'button button-line', onclick: () => void askOnTime().then(check) }, 'Allow on-time alerts'))] : []), ...(found.length ? [h('div', { class: 'alert-problem', role: 'alert' }, found.map((t) => h('p', {}, t)), (!send && anyAlerts()) || (!see && place.source === 'device') ? settingsButton() : null)] : []));
  }

  const back = () => { if (!document.hidden) void check(); };
  document.addEventListener('visibilitychange', back);
  const stop = subscribe((_, changed) => {
    if (changed.has('place') || changed.has('alerts') || changed.has('alertLevel') || changed.has('bells')) { paint(); void check(); }
    if (changed.has('pro') || changed.has('passUntil') || changed.has('adUntil') || changed.has('reviewUntil')) { paintLevel(); paint(); }
  });
  paint();
  void check();
  const close = openPanel('Notifications', h('div', { class: 'alerts-page' }, problems,
    h('section', {}, h('h2', {}, 'Tell me about'),
      alertSwitch('stations', 'Satellites above me', '10 minutes before'),
      alertSwitch('events', 'Sky events', 'Eclipses, meteors and planets'),
      alertSwitch('launches', 'ISRO launches', '30 minutes before')),
    levels, where, next));
  close.onclose = () => { stop(); document.removeEventListener('visibilitychange', back); };
}
