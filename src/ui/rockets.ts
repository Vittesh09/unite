/** An agency's rockets side by side at one scale: 1 unit is 1 metre. Outlines are simplified, heights are the agencies' own. */
import { h } from '../lib/dom';

type Part = [cls: 'body' | 'side' | 'top', path: string];
export interface Rocket { name: string; height: number; line: string; parts: Part[] }

/** A tube from `foot` to `top`, with a rounded nose. */
export const tube = (x: number, width: number, foot: number, top: number, nose = 0) => {
  const [l, r] = [x - width / 2, x + width / 2];
  return nose ? `M${l} ${-foot}V${-(top - nose)}Q${l} ${-(top - nose / 3)} ${x} ${-top}Q${r} ${-(top - nose / 3)} ${r} ${-(top - nose)}V${-foot}Z` : `M${l} ${-foot}V${-top}H${r}V${-foot}Z`;
};
/** One width changing to another. */
export const cone = (wide: number, narrow: number, foot: number, top: number) => `M${-wide / 2} ${-foot}L${-narrow / 2} ${-top}H${narrow / 2}L${wide / 2} ${-foot}Z`;
/** The same on the other side. */
const both = (path: (side: 1 | -1) => string) => path(-1) + path(1);

/** A slim rocket with a wider cover on top. */
export function slim(height: number, width: number, fairing: number, boosters: [offset: number, width: number, height: number][] = []): Part[] {
  const [f, w] = [fairing / 2, width / 2];
  return [
    ['body', tube(0, width, 0, height * 0.8, 1)],
    ['top', `M${-f} ${-height * 0.78}L${-f} ${-height * 0.9}Q${-f} ${-height * 0.97} 0 ${-height}Q${f} ${-height * 0.97} ${f} ${-height * 0.9}V${-height * 0.78}L${w} ${-height * 0.74}H${-w}Z`],
    ...boosters.map(([x, wide, tall]): Part => ['side', tube(x, wide, 0, tall, wide * 1.3)]),
  ];
}

export const NASA_ROCKETS: Rocket[] = [
  { name: 'SLS', height: 98, line: 'NASA’s Moon rocket now. It sends over 27 tonnes towards the Moon, and carried Artemis I and II.', parts: [
    ['body', tube(0, 8.4, 0, 65)], ['body', cone(8.4, 5.1, 65.4, 73)], ['body', tube(0, 5.1, 73, 80)],
    ['top', cone(5.1, 1.2, 80.5, 87) + tube(0, 0.9, 87, 98, 1.5)], ['side', both((s) => tube(s * 6.3, 3.7, 0, 54, 5))]] },
  { name: 'Saturn V', height: 111, line: 'Took astronauts to the Moon from 1968 to 1972, with up to 43.5 tonnes at a time.', parts: [
    ['body', tube(0, 10.1, 0, 42) + tube(0, 10.1, 42.6, 67)], ['body', cone(10.1, 6.6, 67.5, 73) + tube(0, 6.6, 73, 85)],
    ['side', both((s) => `M${s * 5} 0L${s * 9} 0L${s * 7.6} -7L${s * 5} -11Z`)],
    ['top', cone(6.6, 3.9, 85.5, 93.5) + tube(0, 3.9, 93.5, 98) + cone(3.9, 0.9, 98, 101.5) + tube(0, 0.8, 101.5, 111, 1.2)]] },
  { name: 'Shuttle', height: 56, line: 'Flew 135 times from 1981 to 2011, and landed on a runway to fly again.', parts: [
    ['top', tube(0, 8.4, 9, 56, 11)], ['side', both((s) => tube(s * 6.4, 3.7, 0, 45.5, 5))],
    ['body', 'M-2.7 -5V-34Q-2.6 -39.5 0 -41.5Q2.6 -39.5 2.7 -34V-26L5 -19L11.9 -10V-7.2L2.7 -6V-5ZM-2.7 -26L-5 -19L-11.9 -10V-7.2L-2.7 -6Z']] },
  { name: 'Redstone', height: 25, line: 'Carried the first American in space, Alan Shepard, on 5 May 1961.', parts: [
    ['body', tube(0, 1.8, 0, 18)], ['side', both((s) => `M${s * 0.9} 0H${s * 1.9}L${s * 0.9} -3Z`)],
    ['top', cone(1.9, 0.8, 18.3, 20.6) + tube(0, 0.5, 20.6, 25, 0.6)]] },
];

export const SPACEX_ROCKETS: Rocket[] = [
  { name: 'Falcon 9', height: 70, line: 'Up to 22.8 tonnes to low orbit. Its first stage lands and flies again.', parts: slim(70, 3.7, 5.2) },
  { name: 'Falcon Heavy', height: 70, line: 'Three Falcon 9 boosters together, for up to 63.8 tonnes to low orbit. Carried Europa Clipper.', parts: slim(70, 3.7, 5.2, [[-4.25, 3.7, 46], [4.25, 3.7, 46]]) },
  { name: 'Starship', height: 124, line: 'The largest ever flown. Over 100 tonnes to low orbit, and both halves are made to fly again.', parts: [
    ['body', tube(0, 9, 0, 71.5) + tube(0, 9, 72.5, 107)], ['side', both((s) => `M${s * 4.5} -75H${s * 8}V-83L${s * 4.5} -89ZM${s * 4.5} -107L${s * 7} -108V-112L${s * 4.2} -114.5Z`)],
    ['top', 'M-4.5 -107.5Q-4.4 -118 0 -124Q4.4 -118 4.5 -107.5Z']] },
];

const NS = 'http://www.w3.org/2000/svg';

export function rockets(list: Rocket[]) {
  // Every picture has the same frame, so they all share one scale.
  const tall = Math.max(...list.map((r) => r.height));
  const wide = tall * 0.3;
  const picture = (rocket: Rocket) => {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `${-wide / 2} ${-tall - 1} ${wide} ${tall + 1}`);
    svg.setAttribute('aria-hidden', 'true');
    rocket.parts.forEach(([cls, d]) => {
      const el = document.createElementNS(NS, 'path');
      el.setAttribute('d', d);
      el.setAttribute('class', `rocket-${cls}`);
      svg.append(el);
    });
    return svg;
  };
  const about = h('p', { 'aria-live': 'polite' });
  const buttons = list.map((rocket) => h('button', { type: 'button', class: 'rocket', onclick: () => pick(rocket) },
    picture(rocket), h('strong', {}, rocket.name), h('span', {}, `${rocket.height} m`)));
  const pick = (rocket: Rocket) => {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(list[i] === rocket)));
    about.textContent = rocket.line;
  };
  pick(list[0]);
  const row = h('div', { class: 'rockets' }, buttons);
  row.style.gridTemplateColumns = `repeat(${list.length}, minmax(0, 1fr))`;
  return h('section', {}, h('h2', {}, 'Rockets, side by side'), h('div', {}, row, about));
}
