/** The website: plain HTML pages that share the app's sky. `npm run site` to work on it, `npm run site:build` to make it. */
import { cpSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { details, GAPS } from './details';

const here = import.meta.dirname;
const pages = readdirSync(here).filter((f) => f.endsWith('.html'));
const part = (name: string) => readFileSync(resolve(here, 'parts', `${name}.html`), 'utf8');

/** Puts the shared parts and the details from details.ts into each page, so everything reads without scripts. */
const fill = (): Plugin => ({
  name: 'unite-site',
  transformIndexHtml: {
    order: 'pre',
    handler(html, { path }) {
      const slug = path.replace(/^\//, '').replace(/(index)?\.html$/, '');
      const gaps = new Set<string>();
      const filled = html
        .replace('<!-- head -->', () => part('head')).replace('<!-- header -->', () => part('header')).replace('<!-- footer -->', () => part('footer'))
        .replace(/\{\{path\}\}/g, slug)
        .replace(/\{\{stores\}\}/g, () => {
          const links = [details.appStore && `<a class="button button-primary" href="${details.appStore}">Get it on the App Store</a>`,
            details.playStore && `<a class="button button-primary" href="${details.playStore}">Get it on Google Play</a>`].filter(Boolean);
          return links.join('') || '<p class="soon">Coming soon to iPhone and Android.</p>';
        })
        .replace(/\{\{(\w+)\}\}/g, (_, key: keyof typeof details) => {
          if (!(key in details)) throw new Error(`${path} asks for {{${key}}}, which is not in details.ts`);
          if (key === 'email' && details.email) return `<a href="mailto:${details.email}">${details.email}</a>`;
          if (details[key]) return details[key];
          gaps.add(key);
          return `<mark class="gap">${GAPS[key] ?? key} to be added</mark>`;
        })
        // The page someone is on is marked in the menu.
        .replace(new RegExp(`(<a )(href="/${slug}")(?=[^>]*data-menu)`, 'g'), slug ? '$1aria-current="page" $2' : '$1$2');
      if (gaps.size) console.warn(`  ${slug || 'home'} still needs: ${[...gaps].map((g) => GAPS[g as keyof typeof details] ?? g).join(', ')}`);
      return filled;
    },
  },
});

export default defineConfig({
  root: here,
  base: '/',
  publicDir: resolve(here, '../public'),
  plugins: [fill(), { name: 'static-files', closeBundle: () => cpSync(resolve(here, 'static'), resolve(here, '../site-dist'), { recursive: true }) }],
  build: { outDir: resolve(here, '../site-dist'), emptyOutDir: true, target: 'es2022', rolldownOptions: { input: pages.map((p) => resolve(here, p)) } },
  server: { port: 5180, strictPort: true, fs: { allow: [resolve(here, '..')] } },
});
