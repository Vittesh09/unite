import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { details, EVERYTHING, LATER } from '../site/details';
import { KEEPSAKES, PASS, PLANS } from '../src/pro/access';
import { rupees, SIZES } from '../src/pro/orders';

const pages = readdirSync('site').filter((f) => f.endsWith('.html'));
const read = (file: string) => readFileSync(`site/${file}`, 'utf8');

describe('the website', () => {
  it('shows the same prices as the app', () => {
    const plan = (pass: boolean) => PLANS.find((p) => (p.id === PASS) === pass)!.price;
    const [set, poster, video] = KEEPSAKES.map((k) => k.price);
    const [large, small] = SIZES.map((s) => rupees(s.price));
    expect(details).toMatchObject({ forever: plan(false), pass: plan(true), set, poster, video, large, small });
  });

  it('has a page behind every link', () => {
    const all = [...pages.map(read), ...readdirSync('site/parts').map((f) => read(`parts/${f}`))].join('\n');
    const links = [...all.matchAll(/<a [^>]*href="\/([a-z]*)[^"]*"/g)].map((m) => `${m[1] || 'index'}.html`);
    expect(links.length).toBeGreaterThan(10);
    expect(links.filter((l) => !pages.includes(l))).toEqual([]);
  });

  it('leaves nothing to be added on the privacy and support pages', () => {
    const asked = ['privacy.html', 'support.html'].flatMap((p) => [...read(p).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]));
    expect(asked).toContain('email');
    expect(asked.filter((key) => !details[key as keyof typeof details])).toEqual([]);
  });

  it('says framed prints aren’t on sale wherever a detail about them is missing', () => {
    const closed = pages.filter((p) => p !== 'order.html').map((p) => read(p).replace(/<!-- if open -->[\s\S]*?<!-- end -->/g, '')).join('\n');
    const asked = [...closed.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).filter((key) => key in details);
    expect(asked.filter((key) => !details[key as keyof typeof details] && !/Store$/.test(key))).toEqual([]);
  });
});

describe.skipIf(EVERYTHING)('the small website, as built', () => {
  const out = mkdtempSync(join(tmpdir(), 'unite-site-'));
  let built: string[] = [];
  const text = (file: string) => readFileSync(join(out, file), 'utf8');
  beforeAll(() => {
    execFileSync('npx', ['vite', 'build', '--config', 'site/vite.config.mts', '--outDir', out, '--logLevel', 'error'], { env: { ...process.env, VITE_ORDERS: '' } });
    built = readdirSync(out).filter((f) => f.endsWith('.html')).sort();
  }, 30_000);
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it('has only the pages needed before launch, and tells search engines about them', () => {
    expect(built).toEqual(['404.html', 'index.html', 'privacy.html', 'support.html', 'terms.html']);
    expect([...text('sitemap.xml').matchAll(/<loc>.*?\.com\/(\w*)<\/loc>/g)].map((m) => m[1]).sort()).toEqual(['', 'privacy', 'support', 'terms']);
  });

  it('links to nothing that is left out, and to every file it uses', () => {
    for (const page of built) {
      const used = [...text(page).matchAll(/(?:href|src|poster)="\/([^"#]*)/g)].map((m) => m[1]);
      expect(used.filter((u) => LATER.includes(u))).toEqual([]);
      expect(used.filter((u) => !existsSync(join(out, u || 'index.html')) && !existsSync(join(out, `${u}.html`)))).toEqual([]);
      expect(text(page)).not.toMatch(/\{\{|<!-- (if|end)|class="gap"/);
    }
  });

  it.skipIf(details.appStore || details.playStore)('uses no store icons before the app is in the stores', () => {
    expect(text('index.html').match(/Coming soon/g)).toHaveLength(2);
    expect(text('index.html')).not.toContain('/stores/');
    expect(existsSync(join(out, 'stores'))).toBe(false);
  });

  it('has nothing to fill in, and draws nothing before its styles', () => {
    for (const page of built) {
      expect(text(page)).not.toMatch(/<(input|select|textarea|form|button)\b/);
      expect(text(page)).toMatch(/<link rel="stylesheet"[^>]*href="\/assets\//);
      expect(text(page)).toMatch(/<link rel="preload"[^>]*as="font"/);
    }
    expect(existsSync(join(out, 'sky')) || existsSync(join(out, 'images'))).toBe(false);
  });
});
