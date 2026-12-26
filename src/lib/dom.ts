export type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, unknown>;

/** Create an element. Text is always set as text, so data can never inject markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value as EventListener);
    else if (key === 'style') for (const [k, v] of Object.entries(value as Record<string, string>)) el.style.setProperty(k, v);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  append(el, children);
  return el;
}

export function append(el: Element, children: Child[]) {
  for (const child of children) {
    if (child == null || child === false) continue;
    if (Array.isArray(child)) append(el, child);
    else el.append(child instanceof Node ? child : String(child));
  }
}

/** A ring in three parts: across the front, up the right side, and back in from the left. The rest is behind the planet. */
const RING = ['M2 12A10 3 0 0 0 22 12', 'M22 12A10 3 0 0 0 16.900 9.380', 'M7.100 9.380A10 3 0 0 0 2 12'];
const ICONS = {
  cloud: '<path d="M7 18.5h10a4 4 0 0 0 .6-7.95A5.8 5.8 0 0 0 6.5 9.3 4.65 4.65 0 0 0 7 18.5z"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.3 10.8v5.4M13.7 10.8v5.4"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
  up: '<path d="M12 20V5M5.5 11.5L12 5l6.5 6.5"/>',
  layers: '<path d="M12 4l8 4.5-8 4.5-8-4.5L12 4z"/><path d="M4 13l8 4.5 8-4.5"/>',
  point: '<rect x="7.5" y="7" width="9" height="14" rx="1.8"/><path d="M12 4V1.5M8 4.5L6.5 2.5M16 4.5l1.5-2"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  place: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  events: '<rect x="4" y="6" width="16" height="14" rx="2"/><path d="M8 3.5v4M16 3.5v4M4 11h16"/>',
  /** Astro Walk, everywhere it is named: a phone tilted up to a star. */
  sky: '<g class="move-phone"><rect x="4.6" y="9.2" width="8.4" height="13.2" rx="2" transform="rotate(24 8.8 15.8)"/></g><path class="move-star" d="M17 1.5Q17.67 5.53 21.7 6.2Q17.67 6.87 17 10.9Q16.33 6.87 12.3 6.2Q16.33 5.53 17 1.5Z" fill="currentColor" stroke="none"/><circle cx="9.3" cy="4.2" r=".9" fill="currentColor" stroke="none"/><circle cx="20.6" cy="14.2" r=".9" fill="currentColor" stroke="none"/>',
  time: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  replay: '<circle cx="12" cy="12" r="10.5"/><path d="M10 7.8v8.4l6.6-4.2z" fill="currentColor"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
  zoomIn: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5M11 8.5v5M8.5 11h5"/>',
  zoomOut: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5M8.5 11h5"/>',
  lines: '<path d="M5 18l5-7 5 3 4-9"/><circle cx="5" cy="18" r="1.4"/><circle cx="10" cy="11" r="1.4"/><circle cx="15" cy="14" r="1.4"/><circle cx="19" cy="5" r="1.4"/>',
  milkyway: '<circle cx="3.5" cy="19.5" r=".9" fill="currentColor" stroke="none"/><circle cx="6.2" cy="16.2" r="1.3" fill="currentColor" stroke="none"/><circle cx="7.6" cy="20" r=".8" fill="currentColor" stroke="none"/><circle cx="9.4" cy="17.2" r="1.1" fill="currentColor" stroke="none"/><circle cx="9.2" cy="13" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="14.4" r="1.5" fill="currentColor" stroke="none"/><circle cx="12.6" cy="10.4" r="1.1" fill="currentColor" stroke="none"/><circle cx="15.2" cy="11.8" r="1" fill="currentColor" stroke="none"/><circle cx="15.4" cy="7.4" r="1.4" fill="currentColor" stroke="none"/><circle cx="18" cy="9.2" r=".9" fill="currentColor" stroke="none"/><circle cx="18.6" cy="4.8" r="1.1" fill="currentColor" stroke="none"/><circle cx="21" cy="6.6" r=".8" fill="currentColor" stroke="none"/><circle cx="5" cy="12.6" r=".6" fill="currentColor" stroke="none"/><circle cx="18.6" cy="14.4" r=".6" fill="currentColor" stroke="none"/>',
  ground: '<path d="M2 18.5h20M3.500 18.500c2-5.500 4-8 6-8s3.500 2.500 5 5.500M12.800 13c1.200-1.700 2.300-2.500 3.300-2.500 1.700 0 3.200 2.700 4.400 8"/>',
  dsos: '<ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-30 12 12)"/><circle cx="12" cy="12" r="1.6"/>',
  galaxy: '<circle cx="12" cy="12" r="1.500" fill="currentColor"/><path d="M12 7.800c3 0 4.700 2 4.700 4.400 0 4.300-4 7.300-8.700 6.300M12 16.200c-3 0-4.700-2-4.700-4.400 0-4.300 4-7.300 8.700-6.300"/>',
  grid: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c-5 5-5 12 0 17M12 3.5c5 5 5 12 0 17"/>',
  hindi: '<path d="M4 6h16M15 6v13M5.5 9.5c3-1.8 5 .2 3.4 2.2 2.8.3 2.6 4.4-.4 4.4-1.6 0-2.7-.9-3-2M9.5 12.5H15"/>',
  satellites: '<path d="M9 15l6-6M7.5 10.5l6 6M3.5 9.5l3-3 4 4-3 3zM13.5 19.5l3-3 4 4-3 3z" transform="translate(0 -2)"/><path d="M15 5.5a4 4 0 0 1 3.5 3.5"/>',
  rocket: '<path d="M12 2.5c3.2 2.7 4.5 6 4.5 9.5l-1.5 4.5H9L7.5 12c0-3.5 1.3-6.8 4.5-9.5z"/><circle cx="12" cy="9.5" r="1.8"/><path d="M7.7 12.5L5 16v3l4-2.5M16.3 12.5L19 16v3l-4-2.5M12 19v2.5"/>',
  planet: '<g transform="rotate(-24 12 12)"><path d="M6.620 12.400A5.400 5.400 0 1 1 17.380 12.400Q12 13.800 6.620 12.400zM8.870 16.400A5.400 5.400 0 0 0 15.130 16.400Q12 17 8.870 16.400z" stroke="none"/><path d="M6.620 12.400A5.400 5.400 0 1 1 17.380 12.400M8.870 16.400A5.400 5.400 0 0 0 15.130 16.400" fill="none" stroke-linecap="butt"/>'
    + '<g class="move-tilt" fill="none"><g class="move-dim">' + RING.map((d) => `<path d="${d}"/>`).join('') + '</g>' + RING.map((d, i) => `<path class="move-sweep is-${i}" d="${d}" pathLength="1" opacity="0"/>`).join('') + '</g></g>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300L7 7M17 17l1.700 1.700M18.700 5.300L17 7M7 17l-1.700 1.700"/>',
  torch: '<path d="M7 9.500h10l-2.500 4V21h-5v-7.500zM7 9.500V7h10v2.500M12 15.500v1.500M12 4V2M7.500 4.200L6.300 2.700M16.500 4.200l1.200-1.500"/>',
  camera: '<path d="M4 8h3.500L9 5.500h6L16.500 8H20v11H4z"/><circle cx="12" cy="13" r="3.500"/>',
  figures: '<circle cx="11.500" cy="4.800" r="2.300"/><path d="M11.500 7.500v6.500M5 6.500l2.500 4 4-1 4.500 1.500M11.500 14L8 21M11.500 14l4 3v4M17 5.500c3 3 3 8 0 11"/>',
  sound: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>',
  mute: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>',
  share: '<path d="M12 15V3.500M7.500 7.500L12 3l4.500 4.500M5 12v8h14v-8"/>',
  leave: '<path d="M10 5H5v14h14v-5M13.5 4.500H19.500V10.500M19 5l-8.500 8.500"/>',
  bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  book: '<path d="M5 4.500h11.500A1.500 1.500 0 0 1 18 6v13.500H6.500A1.500 1.500 0 0 1 5 18zM8.500 9h6M8.500 12.500h6"/>',
  scope: '<path d="M4 11.500l11-6 2.500 5-11 5.500zM17 6.500l2.500-1 1.500 3-2.500 1.500M11 13.500L8 20.500M12 13.500l3.500 7"/>',
  home: '<path class="move-house" d="M4 11.500L12 4.500l8 7M18 10v9.500h-3.300v-5.900H9.300v5.900H6V10"/><g fill="none"><path class="move-walls" d="M6 10v9.500h3.300v-5.900h5.400v5.900H18V10" pathLength="1" opacity="0"/><path class="move-roof" d="M20 11.500L12 4.500l-8 7" pathLength="1" opacity="0"/></g>',
  // Chosen, it is solid, with the lines cut out. In the bar one gives way to the other.
  news: '<g class="news-open"><path d="M4 5h12.500v12a2.500 2.500 0 0 0 2.500 2.500H6.500A2.500 2.500 0 0 1 4 17zM16.500 9H21v8a2.500 2.500 0 0 1-2 2.500"/><path class="move-print" d="M7.200 8.500h6"/><path class="move-print is-1" d="M7.200 12h6"/><path class="move-print is-2" d="M7.200 15.500h3.500"/></g>'
    + '<g class="news-solid" fill="currentColor" fill-rule="evenodd" stroke="none"><path d="M4.250 4.150h11.300a1.100 1.100 0 0 1 1.100 1.100v15.100H6.500A3.350 3.350 0 0 1 3.150 17V5.250a1.100 1.100 0 0 1 1.100-1.100zM7.200 7.7h6a.8.8 0 0 1 0 1.600h-6a.8.8 0 0 1 0-1.600zM7.200 11.2h6a.8.8 0 0 1 0 1.600h-6a.8.8 0 0 1 0-1.600zM7.200 14.7h3.5a.8.8 0 0 1 0 1.600h-3.5a.8.8 0 0 1 0-1.600zM18.150 8.150h2.600a1.100 1.100 0 0 1 1.100 1.100V17a3.350 3.350 0 0 1-3.700 3.330z"/><path class="move-ink is-0" d="M6.200 7.5h8v2h-8z" opacity="0"/><path class="move-ink is-1" d="M6.200 11.0h8v2h-8z" opacity="0"/><path class="move-ink is-2" d="M6.200 14.5h5.5v2h-5.5z" opacity="0"/></g>',
  picture: '<rect x="5" y="3" width="14" height="18" rx="1.500"/><circle cx="12" cy="10" r="4"/><path d="M9 17.500h6"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9L3.5 9.7l5.9-.8z"/>',
  night: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
} as const;
export type IconName = keyof typeof ICONS;

export function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icon');
  svg.innerHTML = ICONS[name];
  return svg;
}

export const iconButton = (name: IconName, label: string, onclick: () => void, cls = '') =>
  h('button', { type: 'button', class: `icon-button ${cls}`, 'aria-label': label, onclick }, icon(name));
