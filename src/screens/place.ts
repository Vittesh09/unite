/** Where the sky is for: where the phone is now, or a city. A small tray, so setting it never means going through Settings. */
import { Capacitor } from '@capacitor/core';
import { cities } from '../lib/cities';
import { h, icon } from '../lib/dom';
import { locateDevice, locationAllowed, useCity, whyNotFound } from '../lib/location';
import { loadTowns, searchTowns, type Town } from '../lib/towns';
import { openPhoneSettings } from '../lib/phone-settings';
import { getState, placeLabel } from '../lib/store';
import { toast } from '../ui/toast';
import { openTray } from '../ui/tray';
import { openSettings } from './settings';

/** `first` is right after the welcome, when nothing has been chosen yet. */
export function openPlace(first = false) {
  const { place } = getState();
  const using = place.source === 'device';
  const ready = using ? 'Refresh my location' : 'Use my current location';
  let open = true;
  let finding = false;
  let failed = false;
  let blocked: 'app' | 'phone' | null = null;

  const said = h('p', { class: 'quiet place-said', role: 'status' });
  const words = h('span');
  const here = h('button', { type: 'button', class: `button button-wide place-here ${using ? 'button-line' : 'button-primary'}`, onclick: () => (blocked ? openPhoneSettings(blocked) : void find()) }, icon('place'), words);
  const inUse = h('p', { class: 'place-using' }, icon('check'), placeLabel(place));
  const paint = () => {
    inUse.hidden = place.source === 'default' || failed;
    words.textContent = finding ? 'Finding you…' : blocked ? 'Turn on location' : ready;
    here.classList.toggle('is-busy', finding);
    here.setAttribute('aria-disabled', String(finding));
  };

  async function find() {
    if (finding) return;
    finding = true;
    blocked = null;
    failed = false;
    said.textContent = '';
    paint();
    // Someone who closes the tray or picks a city while waiting has changed their mind.
    const found = await locateDevice(() => open);
    if (!open) return;
    if (found) { done(`Using ${placeLabel(getState().place)}`); return; }
    const why = await whyNotFound();
    finding = false;
    failed = true;
    // Only a phone has settings that Unite can open.
    blocked = why === 'unknown' || !Capacitor.isNativePlatform() ? null : why;
    said.textContent = blocked ? '' : using ? 'Couldn’t find you. Still using your last location.' : why === 'unknown' ? 'Couldn’t find you. Try again, or pick a city.' : 'Location is off. Pick a city.';
    paint();
  }

  // Back from the phone's settings with location turned on, it carries on by itself.
  const returned = async () => { if (!document.hidden && blocked && await locationAllowed() && open && blocked) void find(); };
  document.addEventListener('visibilitychange', returned);

  const list = h('ul', { class: 'finder place-cities', hidden: true });
  const none = h('div', { class: 'place-none', role: 'status' });
  const box = h('input', { type: 'search', 'aria-label': 'Search cities', placeholder: 'Search cities', autocomplete: 'off', enterkeyhint: 'search', onfocus: () => fill(), oninput: () => fill() });
  const row = (city: Pick<Town, 'name' | 'lat' | 'lon'> & Partial<Town>) => {
    const mine = place.source === 'manual' && place.name === city.name && Math.abs(place.lat - city.lat) < 0.5;
    return h('li', {}, h('button', { type: 'button', 'aria-current': mine ? 'true' : null, onclick: () => { useCity(city); done(`Using ${city.name}`); } }, h('span', {}, h('strong', {}, city.name), city.shared ? h('small', {}, city.region) : null), mine ? icon('check') : null));
  };
  // The tray stays small until someone wants a city. Then the list is there above the keyboard.
  function fill() {
    list.hidden = false;
    const found = box.value.trim() ? searchTowns(box.value) : cities;
    list.replaceChildren(...found.map(row));
    none.replaceChildren(...(found.length ? [] : [h('p', { class: 'quiet' }, 'Not in the list'),
      h('button', { type: 'button', class: 'button button-line', onclick: () => { close(); openSettings(); } }, 'Enter coordinates')]));
  }

  paint();
  void loadTowns().then(() => { if (open && box.value) fill(); });
  // The first time, a city is one tap away beside the button, and the search box comes with it.
  const city = h('button', { type: 'button', class: 'button button-line button-wide', onclick: () => { city.hidden = true; box.hidden = false; box.focus(); } }, 'Choose a city');
  city.hidden = !first;
  box.hidden = first;
  const close = openTray(first ? 'Where are you?' : 'Your location',
    first ? h('p', { class: 'quiet' }, 'The sky is different everywhere.') : null, inUse, h('div', { class: 'place-ask' }, here, city, said), box, none, list);
  close.onclose = () => { open = false; document.removeEventListener('visibilitychange', returned); };

  function done(message: string) {
    close();
    toast(message);
    // Tonight has been drawn again, so the button that opened this is a new one.
    document.querySelector<HTMLElement>('.tonight .place')?.focus({ preventScroll: true });
  }
}
