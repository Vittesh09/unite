import type { SkyOptions } from '../screens/sky';

let sky: (options: SkyOptions) => void = () => {};
let explore: (name: string, then?: 'inside' | 'list') => void = () => {};
let home: () => void = () => {};

/** Lets any screen open Astro Walk, Explore or Home without knowing about the others. */
export const setSkyOpener = (open: typeof sky) => { sky = open; };
export const openInSky = (options: SkyOptions) => sky(options);
export const setExploreOpener = (open: typeof explore) => { explore = open; };
export const openInExplore = (name: string, then?: 'inside' | 'list') => explore(name, then);
export const setHomeOpener = (open: typeof home) => { home = open; };
/** Closes whatever is open and shows Home. */
export const goHome = () => home();
