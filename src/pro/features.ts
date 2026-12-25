/** Everything Pro opens. The tray shows a picture of the one that was tapped, so nobody buys without seeing what they get. */
export const FEATURES = {
  walk: { title: 'Walk the whole sky, every night', picture: true },
  stars: { title: 'Fly through all 88 constellations', picture: true },
  deep: { title: 'Open 200 more deep-sky wonders', picture: true },
  inside: { title: 'See inside every planet', picture: true },
  passes: { title: 'Catch the space station overhead', picture: true },
  skies: { title: 'Find any sky, from Bortle 1 to 9', picture: true },
  telescope: { title: 'Plan a night with your telescope', picture: true },
  reminder: { title: 'Get a reminder before it happens', picture: false },
  reminders: { title: 'Hear about more of the sky', picture: false },
  posters: { title: 'Posters without “Made with Unite”', picture: true },
} as const;
export type Feature = keyof typeof FEATURES;
