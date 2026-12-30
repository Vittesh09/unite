/** Notifications: one bell for each event, and switches for whole kinds. */
import { iconButton } from '../lib/dom';
import { getState, update, type Alerts } from '../lib/store';
import { withPro } from '../pro/access';
import { askToAlert, bellKey, canAlert, isCovered, planAlerts } from '../pro/alerts';
import type { SkyEvent } from '../astro/sky-events';
import { switchRow } from './list';
import { feel } from '../lib/touch';
import { toast } from './toast';

/** Asks where the person is, then carries on. */
let askPlace: (then: () => void) => void = (then) => then();
export const setPlaceAsker = (ask: typeof askPlace) => { askPlace = ask; };

async function allowed(): Promise<boolean> {
  if (await askToAlert()) return true;
  toast(canAlert() ? 'Allow notifications for Unite in your phone’s settings first.' : 'Notifications work in the phone app.');
  return false;
}

export function bell(event: SkyEvent) {
  const key = bellKey(event);
  const isOn = () => isCovered(event) || getState().bells.includes(key);
  const button = iconButton('bell', `Remind me: ${event.title}`, () => {
    if (isCovered(event)) toast('Already on, in Notifications');
    else withPro('reminder', () => void turn());
  }, 'bell');
  const paint = () => button.setAttribute('aria-pressed', String(isOn()));
  async function turn() {
    const on = !isOn();
    if (on && !(await allowed())) return;
    const others = getState().bells.filter((b) => b !== key);
    update({ bells: on ? [...others, key] : others });
    paint();
    feel(on ? 'firm' : 'tick');
    await planAlerts();
    toast(on ? event.start ? 'We’ll remind you the evening before, and as it starts' : 'We’ll remind you at 6:30 that evening' : 'Reminder removed');
  }
  paint();
  return button;
}

export async function setAlerts(patch: Partial<Alerts>): Promise<boolean> {
  if (Object.values(patch).some(Boolean) && !(await allowed())) return false;
  update({ alerts: { ...getState().alerts, ...patch } });
  await planAlerts();
  return true;
}

export const alertSwitch = (key: keyof Alerts, label: string, hint: string) => switchRow(label, hint, getState().alerts[key], (on, input) => {
  const set = async () => { input.checked = await setAlerts({ [key]: on }) ? on : !on; };
  if (on && key === 'stations' && getState().place.source === 'default') {
    input.checked = false;
    askPlace(() => void set());
  } else void set();
});
