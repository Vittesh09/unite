/**
 * What the website says about the business, in one place. Anything left empty shows on the page as a marked gap,
 * and the build lists it. Fill these in before the site goes live. This repository is public, and so is everything here.
 */
import { SITE } from '../src/lib/site';

export const details = {
  site: SITE,
  updated: '22 December 2026',

  /** Who runs Unite, as it should appear on policies. */
  owner: '',
  email: 'hello@vittesh.com',
  phone: '',
  address: '',
  /** The city whose courts settle a dispute. */
  courts: '',

  /** For framed prints, written to fit the sentence: "3 to 5 working days", "7 days", "24 hours". */
  makeTime: '',
  deliveryTime: '',
  cancelWindow: '',
  damageWindow: '',

  /** Store pages, once the app is out. Until then the site says it is coming. */
  appStore: '',
  playStore: '',

  /** Kept equal to the prices in the app by tests/site.test.ts. */
  forever: '₹999', pass: '₹79', set: '₹129', poster: '₹49', video: '₹99', large: '₹1,500', small: '₹1,150',
};

export const GAPS: Partial<Record<keyof typeof details, string>> = {
  owner: 'business name', email: 'email address', phone: 'phone number', address: 'postal address', courts: 'city',
  makeTime: 'time to make a print', deliveryTime: 'delivery time', cancelWindow: 'time to cancel', damageWindow: 'time to report damage',
};
