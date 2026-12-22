/** Reminders: one bell for each event, and switches for whole kinds. */
import { iconButton } from '../lib/dom';
import { getState, placeLabel, update, type Alerts } from '../lib/store';
import { withPro } from '../pro/access';
import { askToAlert, bellKey, canAlert, planAlerts } from '../pro/alerts';
import type { SkyEvent } from '../astro/sky-events';
import { switchRow } from './list';
import { toast } from './toast';

async function allowed(): Promise<boolean> {
  if (await askToAlert()) return true;
  toast(canAlert() ? 'Allow notifications for Unite in your phone’s settings first.' : 'Reminders work in the phone app.');
  return false;
}

export function bell(event: SkyEvent) {
  const key = bellKey(event);
  const isOn = () => getState().alerts.events || getState().bells.includes(key);
  const button = iconButton('bell', `Remind me: ${event.title}`, () => withPro('Get a reminder before it happens', () => void turn()), 'bell');
  const paint = () => button.setAttribute('aria-pressed', String(isOn()));
  async function turn() {
    if (getState().alerts.events) { toast('Reminders are on for every event. Change that in Settings.'); return; }
    const on = !isOn();
    if (on && !(await allowed())) return;
    const others = getState().bells.filter((b) => b !== key);
    update({ bells: on ? [...others, key] : others });
    paint();
    await planAlerts();
    toast(on ? 'We’ll remind you at 6:30 that evening' : 'Reminder removed');
  }
  paint();
  return button;
}

export const alertSwitch = (key: keyof Alerts, label: string, hint: string) => switchRow(label, hint, getState().alerts[key], (on, input) => {
  const set = async () => {
    if (on && !(await allowed())) { input.checked = false; return; }
    update({ alerts: { ...getState().alerts, [key]: on } });
    await planAlerts();
    toast(on ? `Reminders are on for ${placeLabel(getState().place)}` : 'Reminders are off');
  };
  input.checked = false;
  withPro('Get a reminder before it happens', () => { input.checked = on; void set(); });
});
