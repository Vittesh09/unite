import { iconButton } from '../lib/dom';

/** The one way to go and look at something in the real sky: the same round sign, at the top right, on every page. */
export const findButton = (label: string, onclick: () => void) => iconButton('sky', label, onclick, 'find-sky glass');
