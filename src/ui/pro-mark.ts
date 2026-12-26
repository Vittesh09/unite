import { h } from '../lib/dom';

/** An asterisk after what needs Pro. The tray says the rest once it is tapped. The page hides every mark once someone has it. */
export const proMark = () => h('span', { class: 'pro-mark' }, h('span', { 'aria-hidden': 'true' }, '*'), h('span', { class: 'sr-only' }, ' Pro'));
