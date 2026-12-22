import { h } from '../lib/dom';
import { moonGlobe, type MoonGlobe } from './moon-globe';

const RAD = Math.PI / 180;
let globe: MoonGlobe | null = null;

export interface MoonSite { name: string; lat: number; lon: number }

/** The whole globe, far side included, to turn with a finger. Opens on `site` when there is one. */
export function spinningMoon(site?: MoonSite) {
  const moon = (globe ??= moonGlobe());
  let [yaw, pitch] = [site?.lon ?? 0, site ? site.lat * 0.55 : 0];
  const pin = site && h('span', { class: 'moon-pin' }, h('span', {}, site.name));
  const side = h('p', { class: 'quiet' });
  const spin = (dx: number, dy: number) => {
    yaw -= dx * 0.4;
    pitch = Math.max(-85, Math.min(85, pitch + dy * 0.4));
    const lon = ((yaw + 180) % 360 + 360) % 360 - 180;
    side.textContent = Math.abs(lon) < 90 ? 'Near side, the half we always see. Drag to turn it.' : 'Far side, never seen from Earth';
    moon.turn(yaw, pitch);
    if (!site || !pin) return;
    const [lat, turn, tilt] = [site.lat * RAD, (site.lon - yaw) * RAD, pitch * RAD];
    const x = Math.cos(lat) * Math.sin(turn);
    const y = Math.cos(tilt) * Math.sin(lat) - Math.sin(tilt) * Math.cos(lat) * Math.cos(turn);
    const facing = Math.sin(tilt) * Math.sin(lat) + Math.cos(tilt) * Math.cos(lat) * Math.cos(turn);
    pin.hidden = facing < 0.05;
    pin.style.left = `${50 + x * 49}%`;
    pin.style.top = `${50 - y * 49}%`;
  };
  const el = h('div', { class: 'moon-spin', role: 'img', 'aria-label': site ? `Moon globe with ${site.name} marked` : 'Moon globe', tabindex: '0' }, moon.el, pin);
  el.addEventListener('pointerdown', (event) => el.setPointerCapture(event.pointerId));
  el.addEventListener('pointermove', (event) => { if (el.hasPointerCapture(event.pointerId)) spin(event.movementX, event.movementY); });
  el.addEventListener('keydown', (event) => {
    const by = { ArrowLeft: [-25, 0], ArrowRight: [25, 0], ArrowUp: [0, -25], ArrowDown: [0, 25] }[event.key];
    if (by) { event.preventDefault(); spin(by[0], by[1]); }
  });
  spin(0, 0);
  return h('div', { class: 'moon-figure' }, el, side);
}
