import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { details } from '../site/details';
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

  it('lists every page for search engines', () => {
    const map = read('static/sitemap.xml');
    pages.filter((p) => !['404.html', 'order.html'].includes(p)).forEach((p) => expect(map).toContain(`${details.site}/${p === 'index.html' ? '' : p.replace('.html', '')}</loc>`));
  });
});
