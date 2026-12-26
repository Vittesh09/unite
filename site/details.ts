/**
 * What the website says about the business, in one place. Anything left empty shows as a marked gap while working on
 * the site, and stops it being built. Most are only needed once framed prints are on sale. This repository is public, and so is everything here.
 */
import { SITE } from '../src/lib/site';

/**
 * The site opens small: Home, Support, Privacy and Terms, there to show the app and send people to it.
 * Turn this on to bring back the pages in LATER: making a Moment, prices and framed prints. Opening orders brings them back too.
 */
export const EVERYTHING = false;
export const LATER = ['moments', 'prints', 'pricing', 'refunds', 'shipping'];

export const details = {
  site: SITE,
  updated: '26 December 2026',
  termsUpdated: '24 December 2026',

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

  /** Store pages, once the app is out. Until then the site says it is coming, in plain words. A link here turns that label into the store's own badge. Google's still has to be saved as static/stores/google-play-badge.png, from play.google.com/intl/en_us/badges. */
  appStore: '',
  playStore: '',

  /** Kept equal to the prices in the app by tests/site.test.ts. */
  forever: '₹299', pass: '₹49', large: '₹1,500', small: '₹1,150',
};

/** Before the app is out: `false` shows plain phones of our own drawing, `true` the stores' real icons, which both companies keep for apps people can already get. */
export const REAL_ICONS = false;

export const GAPS: Partial<Record<keyof typeof details, string>> = {
  owner: 'business name', email: 'email address', phone: 'phone number', address: 'postal address', courts: 'city',
  makeTime: 'time to make a print', deliveryTime: 'delivery time', cancelWindow: 'time to cancel', damageWindow: 'time to report damage',
};
