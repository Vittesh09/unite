/** Settles once the opening has finished, or right away when there is none. Whatever is heavy and can't be seen yet waits for it, so the opening stays smooth. */
let settle = () => {};
export const opened = new Promise<void>((resolve) => { settle = resolve; });
export const setOpened = () => settle();

/** Settles once the Moon on Home is on screen. Its map is large, and the opening waits for it. */
let drawn = () => {};
export const moonDrawn = new Promise<void>((resolve) => { drawn = resolve; });
export const setMoonDrawn = () => drawn();
