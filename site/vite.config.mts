/** The website: plain HTML pages that share the app's sky. `npm run site` to work on it, `npm run site:build` to make it. */
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { details, EVERYTHING, GAPS, LATER, REAL_ICONS } from './details';

const here = import.meta.dirname;
/** Set VITE_ORDERS=open once framed prints can be bought. Until then pages say they aren't on sale, and the order page is left out. */
const open = process.env.VITE_ORDERS === 'open';
const full = EVERYTHING || open;
const pages = readdirSync(here).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5)).filter((p) => (open || p !== 'order') && (full || !LATER.includes(p)));
const listed = pages.filter((p) => p !== '404' && p !== 'order').map((p) => `  <url><loc>${details.site}/${p === 'index' ? '' : p}</loc></url>\n`).join('');
const part = (name: string) => readFileSync(resolve(here, 'parts', `${name}.html`), 'utf8');

let building = false;

/** Puts the shared parts and the details from details.ts into each page, so everything reads without scripts. */
const fill = (): Plugin => ({
  name: 'unite-site',
  configResolved(config) { building = config.command === 'build'; },
  transformIndexHtml: {
    order: 'pre',
    handler(html, { path }) {
      const slug = path.replace(/^\//, '').replace(/(index)?\.html$/, '');
      const gaps = new Set<string>();
      const filled = html
        .replace('<!-- head -->', () => part('head')).replace('<!-- header -->', () => part('header')).replace('<!-- footer -->', () => part('footer'))
        .replace('<!-- doc-header -->', () => part('doc-header')).replace('<!-- doc-footer -->', () => part('doc-footer'))
        // Pages that are read like paper tell the phone so, for the colour round the page.
        .replace(/(<html[^>]*class="paper"[\s\S]*?theme-color" content=")#000000("[\s\S]*?color-scheme" content=")dark/, '$1#fff8e7$2light')
        .replace(/<!-- if (open|closed|full|small) -->([\s\S]*?)<!-- end -->/g, (_, when: string, text: string) => ({ open, closed: !open, full, small: !full }[when] ? text : ''))
        .replace(/\{\{path\}\}/g, slug)
        .replace(/\{\{stores\}\}/g, () => {
          // Until the app is out these say it is coming, and can't be pressed.
          const store = (name: string, badge: string, icon: string, link: string, camera: string) => (link
            ? `<a class="badge" href="${link}"><img src="/stores/${badge}" alt="${name === 'App Store' ? 'Download on the App Store' : 'Get it on Google Play'}" /></a>`
            : `<span class="store">${REAL_ICONS ? `<img src="/stores/${icon}" alt="" />` : `<svg class="icon" viewBox="0 0 20 26" aria-hidden="true">${camera}</svg>`}<span><b>${name}</b> <small>Coming soon</small></span></span>`);
          return store('App Store', 'app-store-badge.svg', 'app-store.png', details.appStore, '<rect x="3" y="1.500" width="14" height="23" rx="4.200"/><path d="M8.200 5h3.600" stroke-width="2.600"/>') + store('Google Play', 'google-play-badge.png', 'google-play.png', details.playStore, '<rect x="3" y="1.500" width="14" height="23" rx="2"/><circle cx="10" cy="5" r="1" fill="currentColor"/><path d="M6.500 21h7M18.600 8v4"/>');
        })
        .replace(/\{\{(\w+)\}\}/g, (_, key: keyof typeof details) => {
          if (!(key in details)) throw new Error(`${path} asks for {{${key}}}, which is not in details.ts`);
          if (key === 'email' && details.email) return `<a href="mailto:${details.email}">${details.email}</a>`;
          if (details[key]) return details[key];
          gaps.add(key);
          return `<mark class="gap">${GAPS[key] ?? key} to be added</mark>`;
        })
        // The page someone is on is marked in the menu.
        .replace(new RegExp(`(<a )(href="/${slug}")(?=[^>]*data-menu)`, 'g'), '$1aria-current="page" $2');
      const needs = `${slug || 'home'} still needs: ${[...gaps].map((g) => GAPS[g as keyof typeof details] ?? g).join(', ')}`;
      if (gaps.size && building) throw new Error(`${needs}. Fill them in in site/details.ts.`);
      if (gaps.size) console.warn(`  ${needs}`);
      return filled;
    },
  },
});

/** The one typeface every page starts with is fetched straight away, so words don't change shape after they appear. */
const font: Plugin = {
  name: 'font-first',
  transformIndexHtml: {
    order: 'post',
    handler: (_, { bundle }) => Object.keys(bundle ?? {}).filter((f) => /anek-latin-latin-standard/.test(f))
      .map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${f}`, crossorigin: true }, injectTo: 'head-prepend' as const })),
  },
};

const TYPES: Record<string, string> = { '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.txt': 'text/plain', '.xml': 'application/xml' };
/** Files served as they are: copied into the finished site, and handed out while working on it. */
let out = '';
const staticFiles: Plugin = {
  name: 'static-files',
  configResolved(config) { out = resolve(here, config.build.outDir); },
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const path = (request.url ?? '').split('?')[0];
      const type = TYPES[extname(path)];
      const file = resolve(here, 'static', `.${path}`);
      if (!type || !file.startsWith(resolve(here, 'static')) || !existsSync(file)) { next(); return; }
      response.setHeader('Content-Type', type);
      response.end(readFileSync(file));
    });
  },
  closeBundle() {
    const icons = resolve(here, 'static/stores');
    const used = [details.appStore ? 'app-store-badge.svg' : REAL_ICONS && 'app-store.png', details.playStore ? 'google-play-badge.png' : REAL_ICONS && 'google-play.png'];
    cpSync(resolve(here, 'static'), out, { recursive: true, filter: (file) => !file.startsWith(`${icons}/`) || used.includes(basename(file)) });
    writeFileSync(resolve(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed}</urlset>\n`);
  },
  // A preview answers the way the real host does: pages without .html, and the site's own page for anything missing.
  configurePreviewServer(server) {
    return () => {
      server.middlewares.use((request, response) => {
        const slug = (request.url ?? '').split('?')[0].slice(1).replace(/\.html$/, '') || 'index';
        const found = pages.includes(slug);
        response.statusCode = found ? 200 : 404;
        response.setHeader('Content-Type', 'text/html');
        response.end(readFileSync(resolve(out, `${found ? slug : '404'}.html`)));
      });
    };
  },
};

export default defineConfig({
  root: here,
  appType: 'mpa',
  base: '/',
  // The app's star data and pictures are only needed by the pages that draw a sky.
  publicDir: full ? resolve(here, '../public') : false,
  plugins: [fill(), font, staticFiles],
  build: { outDir: resolve(here, '../site-dist'), emptyOutDir: true, target: 'es2022', rolldownOptions: { input: pages.map((p) => resolve(here, `${p}.html`)) } },
  preview: { port: 5180, strictPort: true },
  server: { port: 5180, strictPort: true, fs: { allow: [resolve(here, '..')] } },
});
