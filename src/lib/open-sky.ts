import type { SkyOptions } from '../screens/sky';

let sky: (options: SkyOptions) => void = () => {};
let explore: (name: string) => void = () => {};

/** Lets any screen open Astro Walk or Explore without knowing about the others. */
export const setSkyOpener = (open: typeof sky) => { sky = open; };
export const openInSky = (options: SkyOptions) => sky(options);
export const setExploreOpener = (open: typeof explore) => { explore = open; };
export const openInExplore = (name: string) => explore(name);

let startWelcome = () => {};
export const setWelcomeOpener = (open: () => void) => { startWelcome = open; };
export const openWelcome = () => startWelcome();
