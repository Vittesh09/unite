/** What the Indian calendar says about a Moment, in the words the app and the website both show. */
import { DAY_MS, moonInfo } from '../astro/ephemeris';
import { timeIn } from '../lib/cities';
import { lagna, vaar, type Named } from './lagna';
import { knowsTime, momentTime, type Moment } from './moments';
import { birthStar } from './nakshatra';

const QUARTERS = ['First', 'Second', 'Third', 'Fourth'];
const both = ({ name, hindi }: { name: string; hindi: string }) => `${name}, ${hindi}`;
const sign = ({ name, english }: Named) => `${name}, ${english}`;

/** The lagna as one line, or what is missing before there can be one. */
export function lagnaOf(m: Moment): { value: string; note: string } | { needs: 'time' | 'place' } {
  if (m.noPlace) return { needs: 'place' };
  if (!knowsTime(m)) return { needs: 'time' };
  const found = lagna(momentTime(m), m.place);
  if (!found) return { value: 'None', note: 'This far north or south, some signs never rise.' };
  const oldBombay = m.date < '1955-03-15' && Math.hypot(m.place.lat - 19.076, m.place.lon - 72.878) < 0.4;
  return { value: sign(found.sign), note: oldBombay ? 'Until 1955 many Mumbai clocks ran 39 minutes behind Indian time. If yours did, add 39 minutes.'
    : found.near ? `Very close to ${sign(found.near)}. Check the exact minute.` : '' };
}

export interface NightFacts { title: string; facts: [label: string, value: string][]; notes: string[] }

export function nightFacts(m: Moment): NightFacts {
  const at = momentTime(m);
  const birth = m.kind === 'baby';
  const known = knowsTime(m);
  const { day, traditional } = vaar(m.date, m.zone, m.place, known && !m.noPlace ? at : undefined);
  const facts: NightFacts['facts'] = [['Day', `${day.english}, ${day.name}`]];
  const notes: string[] = [];
  const moon = () => { const { name, lit } = moonInfo(at); facts.push(['Moon', `${name}, ${Math.round(lit * 100)}% lit`]); };
  const title = birth ? 'Birth star' : 'By the Indian calendar';

  if (!known) {
    const start = timeIn(m.zone, m.date, '00:00').getTime();
    const [first, last] = [birthStar(new Date(start)), birthStar(new Date(start + DAY_MS - 60_000))].map((b) => b.nakshatra);
    facts.push(['Nakshatra', first === last ? both(first) : `${first.name} or ${last.name}`]);
    moon();
    notes.push(birth ? 'Add the birth time to see the lagna, or rising sign, and the sound for a name.' : 'Add the time to see the lagna, or rising sign.');
    return { title, facts, notes };
  }

  const { nakshatra, quarter, sound } = birthStar(at);
  const rising = m.noPlace ? null : lagna(at, m.place);
  facts.push(['Nakshatra', both(nakshatra)]);
  if (birth) facts.push(['Quarter', QUARTERS[quarter]], ['Name sound', sound.join(', ')]);
  if (rising) facts.push(['Lagna', rising.near ? `${sign(rising.sign)}, or ${sign(rising.near)}` : `${sign(rising.sign)}, ${rising.sign.hindi}`]);
  moon();

  if (traditional) notes.push(`This was before sunrise, so by tradition it was still ${traditional.english}, ${traditional.name}.`);
  if (rising?.near) notes.push(`The lagna, or rising sign, changed from ${(rising.before ? rising.near : rising.sign).name} to ${(rising.before ? rising.sign : rising.near).name} within ten minutes of this time, so check the exact minute.`);
  if (!rising && !m.noPlace) notes.push('This far north or south, some signs never rise, so there is no lagna to show.');
  if (birth) {
    // The quarter lasts about six hours, so a birth time that is a little out can matter.
    const close = [-20, 20].some((minutes) => birthStar(new Date(at.getTime() + minutes * 60_000)).quarter !== quarter);
    notes.push(close ? 'The quarter changed within 20 minutes of this time, so check it against the birth record.' : 'By tradition a name begins with this sound. Families differ, so ask yours.');
  }
  return { title, facts, notes };
}
