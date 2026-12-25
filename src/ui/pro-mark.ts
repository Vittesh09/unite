import { h } from '../lib/dom';

/** Marks what needs Pro. The page hides every mark once someone has it. */
export const proMark = () => h('span', { class: 'pro-mark' }, 'Pro');
