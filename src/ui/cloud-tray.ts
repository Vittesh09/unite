/** Asks before the forecast is first fetched, since that sends roughly where someone is. */
import { h } from '../lib/dom';
import { update } from '../lib/store';
import { FORECAST_SENDS } from '../pro/clouds';
import { openTray } from './tray';

export function offerClouds() {
  const close = openTray('Cloud forecast',
    h('p', {}, FORECAST_SENDS),
    h('button', { type: 'button', class: 'button button-primary', onclick: () => { update({ clouds: true }); close(); } }, 'Turn on'));
}
