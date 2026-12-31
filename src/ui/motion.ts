/** How everything moves. The same numbers are in `base.css`. The opening keeps its own. */
export const SOFT_MS = 200;
export const OPEN_MS = 300;
/** What leaves is quicker than what arrives. */
export const LEAVE_MS = 240;
/** For a whole page that is worth watching arrive: unhurried, and it settles for a long time. */
export const GRAND = [750, 'cubic-bezier(0.32, 0.72, 0, 1)'] as const;
export const GRAND_LEAVE_MS = 420;
/** Quick to start, gentle to settle. */
export const EASE = 'cubic-bezier(0.25, 0.7, 0.25, 1)';
export const EASE_AWAY = 'cubic-bezier(0.4, 0, 0.9, 0.6)';
