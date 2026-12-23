/** Other people's pages, opened over Unite rather than in another app, so that closing one comes straight back. */
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { h, icon, type Child } from './dom';

/** An ordinary link, which a browser follows by itself. On a phone it opens in the phone's own browser sheet. */
export function outLink(url: string, props: Record<string, unknown>, ...content: Child[]) {
  return h('a', {
    ...props, href: url, target: '_blank', rel: 'noopener noreferrer',
    onclick: (event: Event) => {
      if (!Capacitor.isNativePlatform()) return;
      event.preventDefault();
      void Browser.open({ url, toolbarColor: '#10131d' }).catch(() => window.open(url, '_blank', 'noopener'));
    },
  }, content);
}

/** The sign that a link leaves for someone else's page. */
export const leaves = () => icon('leave');
