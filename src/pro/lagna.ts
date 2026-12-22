/** The lagna, or rising sign, and the vaar, or weekday, of a moment in the Indian tradition. */
import { AstroTime, Body, RotateVector, Rotation_EQJ_ECT, SearchRiseSet, Vector } from 'astronomy-engine';
import { horizonFrame, observerAt, type LatLon } from '../astro/ephemeris';
import { timeIn } from '../lib/cities';
import { ayanamsa } from './nakshatra';

export interface Named { name: string; hindi: string; english: string }
const named = (rows: string) => rows.split('|').map((row): Named => { const [name, hindi, english] = row.split(','); return { name, hindi, english }; });

export const RASHIS = named('Mesha,मेष,Aries|Vrishabha,वृषभ,Taurus|Mithuna,मिथुन,Gemini|Karka,कर्क,Cancer|Simha,सिंह,Leo|Kanya,कन्या,Virgo'
  + '|Tula,तुला,Libra|Vrishchika,वृश्चिक,Scorpio|Dhanu,धनु,Sagittarius|Makara,मकर,Capricorn|Kumbha,कुम्भ,Aquarius|Meena,मीन,Pisces');
export const VAARS = named('Ravivar,रविवार,Sunday|Somvar,सोमवार,Monday|Mangalvar,मंगलवार,Tuesday|Budhvar,बुधवार,Wednesday|Guruvar,गुरुवार,Thursday|Shukravar,शुक्रवार,Friday|Shanivar,शनिवार,Saturday');

const RAD = Math.PI / 180;
/** Past the polar circles some signs never rise and the rest jump about, so there is no lagna people agree on. */
const POLAR = 66.5;

/** Degrees along the sidereal zodiac of the point rising in the east. Uses the same ayanamsa as the nakshatra. */
export function rising(date: Date, place: LatLon): number {
  const time = new AstroTime(date);
  const turn = Rotation_EQJ_ECT(time);
  const { E, Z } = horizonFrame(date, place);
  const ecliptic = ([x, y, z]: readonly number[]) => RotateVector(turn, new Vector(x, y, z, time));
  const [east, up] = [ecliptic(E), ecliptic(Z)];
  // The zodiac crosses the horizon at two opposite points. The one on the eastern side is rising.
  const side = Math.sign(-up.y * east.x + up.x * east.y) || 1;
  return ((Math.atan2(up.x * side, -up.y * side) / RAD - ayanamsa(date)) % 360 + 360) % 360;
}

const signAt = (time: number, place: LatLon) => RASHIS[Math.floor(rising(new Date(time), place) / 30)];

/** The rising sign, and the one next to it when it changes within ten minutes. Null inside the polar circles. */
export function lagna(date: Date, place: LatLon): { sign: Named; near: Named | null; before: boolean } | null {
  if (Math.abs(place.lat) > POLAR) return null;
  const at = date.getTime();
  const sign = signAt(at, place);
  // The closer change is the one that matters.
  for (let minutes = 1; minutes <= 10; minutes += 1) for (const way of [-1, 1]) {
    const near = signAt(at + way * minutes * 60_000, place);
    if (near !== sign) return { sign, near, before: way < 0 };
  }
  return { sign, near: null, before: false };
}

/** The weekday on the calendar there, and the traditional one when the Sun had not yet risen: that day runs from sunrise to sunrise. */
export function vaar(day: string, zone: string, place: LatLon, date?: Date): { day: Named; traditional: Named | null } {
  const index = new Date(`${day}T12:00:00Z`).getUTCDay();
  const sunrise = date && SearchRiseSet(Body.Sun, observerAt(place), +1, timeIn(zone, day, '00:00'), 1)?.date;
  return { day: VAARS[index], traditional: sunrise && date < sunrise ? VAARS[(index + 6) % 7] : null };
}
