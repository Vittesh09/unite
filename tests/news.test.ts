import { describe, expect, it, vi } from 'vitest';
import { allNews, balanced, brief, comingLaunches, isAboutIndia, isForEveryone, olderNews, rocketOf, isAboutSpacex, isCompany, isLaunchCompany, toArticle, together, type Article, type RawArticle } from '../src/space/news';

const raw = (more: Partial<RawArticle>): RawArticle => ({ title: 'A story', url: 'https://example.com/a', news_site: 'NASA', summary: 'One sentence.', published_at: '2026-12-20T10:00:00Z', image_url: 'https://www.nasa.gov/a.jpg', ...more });

describe('which headlines belong', () => {
  it('SpaceX: rockets and satellites, not money or politics', () => {
    for (const yes of ['Starship Demonstrates Full Reusability on Flight 16', 'Live coverage: SpaceX to launch classified payload for the U.S. Space Force', 'Falcon 9 set to launch Cygnus XL to ISS on CRS NG-25 mission', 'The FCC has authorized SpaceX to deploy 1 million satellites', 'NASA to Cover 35th SpaceX Resupply Mission Space Station Departure']) expect(isAboutSpacex(yes), yes).toBe(true);
    for (const no of ['SpaceX and Tesla abandon merger, can\'t agree on how much Tesla is worth', 'Incoming House chair threatens SpaceX funding over Ukraine controversy', 'Danish Soldiers Are Sneaking Starlink Terminals into Greenland', 'SpaceX IPO: what we know', 'Ariane 6 lifts off']) expect(isAboutSpacex(no), no).toBe(false);
  });
  it('India: its space work, not Indiana, the ocean or dance', () => {
    for (const yes of ['Skyroot Aerospace reaches orbit on first Vikram-1 launch', 'India’s PSLV launch fails during ascent, 16 satellites lost', 'US-India Satellite Captures Time-lapse Video', 'ESA and ISRO extend and broaden cooperation agreement', 'Indian startup Aule Space enters satellite servicing market']) expect(isAboutIndia(yes), yes).toBe(true);
    for (const no of ['Prometheus starts work on new Indiana solid rocket motor campus', 'Indian dance mudras yield advanced synergies for robotic hand control', 'Satellite sees storm over the Indian Ocean', 'Disrobing the asteroid belt']) expect(isAboutIndia(no), no).toBe(false);
  });
  it('companies: Bellatrix the thruster maker, not the star', () => {
    for (const yes of ['India’s Bellatrix raises $20 million following overseas expansion drive', 'Bellatrix and TelePIX plan 2028 air-breathing VLEO imaging demonstration', 'Pixxel and the hyperspectral opportunities']) expect(isCompany(yes), yes).toBe(true);
    for (const no of ['Bellatrix may have a hidden companion', 'Orion’s shoulders: Betelgeuse and Bellatrix']) expect(isCompany(no), no).toBe(false);
  });
});

describe('the other launch companies', () => {
  it('are known by their whole names, without money or politics', () => {
    for (const yes of ['Rocket Lab launches its 80th Electron', 'Blue Origin lands New Glenn’s booster again', 'ULA’s Vulcan lifts off from Florida', 'Firefly Aerospace returns Alpha to flight']) expect(isLaunchCompany(yes), yes).toBe(true);
    for (const no of ['Rocket Lab raises $1 billion', 'Regulators clear a new spectrum plan', 'Fireflies seen from the space station', 'Vulcan, the planet that never was']) expect(isLaunchCompany(no), no).toBe(false);
  });
});

describe('the one list of everything', () => {
  it('takes in every country and the sky, not money, politics or press notices', () => {
    for (const yes of ['ESA to Launch European Crew Capsule Call as Early as February 2027', 'China details its path to a crewed Moon landing before 2030', 'JAXA’s MMX Enroute to Mars To Return Samples of Phobos', 'Hubble Reveals the Darker Side of Star Formation', 'Euclid breaks own quasar record by 40 million years', 'PLD Space Completes Key MIURA 5 Engine and Integrated Stage Tests',
      'Emergency spacewalk begins to replace failed space station coolant pump', 'Gaia unveils two-billion-star map of our galaxy and beyond', 'First images from Roman space telescope unveiled', 'India’s Bellatrix raises $20 million following overseas expansion drive']) expect(isForEveryone(yes), yes).toBe(true);
    for (const no of ['French Space Minister Surprised by Abrupt Removal of MaiaSpace CEO', 'SENATE CLEARS NASA AUTHORIZATION, NOW TO THE PRESIDENT', 'Italian Regulator Suspends Review of ICEYE’s €2 Billion Avio Takeover Bid', 'NASA Invites Media to Boeing’s Starliner Launch', 'China’s iSpace raises first batch of series E funding for reusable rocketry',
      'What’s Happening in Space Policy December 13-19, 2026', 'Facing congressional inquiries, SpaceX details its restrictions on Starlink in Ukraine', 'NASA Awards Moon Base Transportation Engineering Support Contract']) expect(isForEveryone(no), no).toBe(false);
  });
  it('lets no publisher fill a day, and keeps the sky before office news', () => {
    const a = (title: string, i: number, site = 'NASA'): Article => ({ title, url: `https://e.com/${title}${i}`, site, summary: '', date: `2026-12-18T${20 - i}:00:00Z` });
    const list = [...Array.from({ length: 8 }, (_, i) => a(`Office note ${i}`, i)), a('Webb finds an early galaxy', 9), a('One from Europe', 10, 'ESA'), a('One from Europe', 11, 'ESA')];
    const kept = balanced(list);
    expect(kept.filter((s) => s.site === 'NASA')).toHaveLength(5);
    expect(kept.map((s) => s.title)).toContain('Webb finds an early galaxy');
    expect(kept.filter((s) => s.site === 'ESA')).toHaveLength(1);
    expect(kept).toEqual(list.filter((s) => kept.includes(s)));
  });
  it('asks without a topic, and for older ones from where the last list ended', async () => {
    const asked: URL[] = [];
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(new URL(url));
      const full = asked.length === 1;
      return { ok: true, json: async () => ({ results: Array.from({ length: full ? 80 : 3 }, (_, i) => raw({ title: `Star ${i}`, url: `https://e.com/${asked.length}/${i}`, news_site: `Site ${i}`, published_at: `2026-12-${String(26 - Math.floor(i / 8)).padStart(2, '0')}T10:00:00Z` })) }) };
    });
    const first = (await allNews())!;
    expect(first.data).toHaveLength(80);
    expect([...asked[0].searchParams.keys()].sort()).toEqual(['limit', 'ordering']);
    const more = await olderNews(first.next!);
    expect(asked[1].searchParams.get('published_at_lt')).toBe('2026-12-17T10:00:00Z');
    expect(more).toMatchObject({ next: null });
    vi.unstubAllGlobals();
  });
  it('knows whose rocket it is', () => {
    expect(['Ariane 62', 'Vega-C', 'H3-30', 'KAIROS', 'Long March 12', 'Smart Dragon 3', 'Falcon 9', 'Starship V3', 'Electron', 'New Glenn', 'Vulcan VC4S', 'Atlas V 551', 'Firefly Alpha', 'Vikram-1', 'Soyuz 2.1a'].map(rocketOf))
      .toEqual(['Europe', 'Europe', 'Japan', 'Japan', 'China', 'China', 'SpaceX', 'SpaceX', 'Rocket Lab', 'Blue Origin', 'ULA', 'ULA', 'Firefly', 'Skyroot', undefined]);
  });
});

describe('what may be shown', () => {
  it('keeps NASA’s words and pictures, and only the headline from others', () => {
    expect(toArticle(raw({}))).toMatchObject({ summary: 'One sentence.', image: 'https://www.nasa.gov/a.jpg' });
    expect(toArticle(raw({ news_site: 'SpaceNews' }))).toMatchObject({ site: 'SpaceNews', summary: '', image: undefined });
    expect(toArticle(raw({ news_site: 'Arstechnica' })).site).toBe('Ars Technica');
  });
  it('leaves out NASA’s logo, other hosts, and the picture of the day', () => {
    for (const image_url of ['https://blogs.nasa.gov/x/nasa-logo-web-rgb.png', 'https://www.nasa.gov/x/nasa_meatball_large.jpg', 'https://notnasa.gov/a.jpg', 'http://www.nasa.gov/a.jpg', 'https://assets.science.nasa.gov/x/apod/y.jpg', undefined]) expect(toArticle(raw({ image_url })).image, image_url).toBeUndefined();
    expect(toArticle(raw({ title: 'APOD: 2026 December 22 – Stars Dance' }))).toMatchObject({ title: 'Picture of the day: Stars Dance', summary: '', image: undefined });
  });
});

describe('a short version in whole sentences', () => {
  it('drops the sentence that was cut off', () => {
    expect(brief('Curiosity broke a record. Since landing in 2012, the rover has operated for 5,112 days, which is one more […]')).toBe('Curiosity broke a record.');
    expect(brief('Curiosity broke a record. It took a selfie. And then […]')).toBe('Curiosity broke a record. It took a selfie.');
  });
  it('knows a short form from the end of a sentence', () => {
    expect(brief('The pad opens no earlier than 6 a.m. EST Monday, Dec. 28, at the U.S. Space Center. It is ready. More […]')).toBe('The pad opens no earlier than 6 a.m. EST Monday, Dec. 28, at the U.S. Space Center. It is ready.');
    expect(brief('The first is set for 7 a.m. EST on Thursday, Dec. 24, with coverage […]')).toBe('');
  });
  it('stops at sixty words, and says nothing when one sentence is longer', () => {
    const ten = 'One two three four five six seven eight nine ten.';
    expect(brief(Array(8).fill(ten).join(' ')).split(' ')).toHaveLength(60);
    expect(brief(`${Array(70).fill('word').join(' ')}.`)).toBe('');
  });
  it('copes with nothing, quotes and stray labels', () => {
    expect(brief('')).toBe('');
    expect(brief('no end here')).toBe('');
    expect(brief('3 min read “It works.” The team cheered! Then […]')).toBe('“It works.” The team cheered!');
  });
});

describe('several lists as one', () => {
  const a = (url: string, date: string): Article => ({ title: url, url, site: 'NASA', summary: '', date });
  const live = (data: Article[], fresh = true) => ({ data, fresh, at: new Date('2026-12-23') });
  it('puts the newest first and each story once', () => {
    const all = together([live([a('x', '2026-01-01'), a('y', '2026-03-01')]), live([a('x', '2026-01-01'), a('z', '2026-02-01')])])!;
    expect(all.data.map((s) => s.url)).toEqual(['y', 'z', 'x']);
    expect(all.fresh).toBe(true);
  });
  it('shows what it has when a list is missing, and says so', () => {
    expect(together([null, live([a('x', '2026-01-01')])])).toMatchObject({ fresh: false, data: [{ url: 'x' }] });
    expect(together([live([], false), live([])])).toMatchObject({ fresh: false, data: [] });
    expect(together([null, null])).toBeNull();
  });
});

describe('what launches next', () => {
  it('puts everyone together, soonest first, without any that have flown or are secret', async () => {
    const saved = (key: string) => ({ launches: [['Later', 9], ['Flown', -1]], 'launches.nasa': [['Sooner', 2]], 'launches.world': [['Galileo L15', 5, 'Ariane 62'], ['Unknown Payload', 1, 'Long March 4B'], ['Starlink', 1, 'Falcon 9']] } as Record<string, [string, number, string?][]>)[key.replace('unite.live.', '')];
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => JSON.stringify({ at: Date.now(), data: saved(key).map(([name, days, rocket = '']) => ({ name, rocket, net: new Date(Date.now() + days * 86_400_000).toISOString(), precision: 'Day', status: 'Go' })) }),
      setItem: () => {},
    });
    expect((await comingLaunches()).map((l) => [l.name, l.whose])).toEqual([['Sooner', 'NASA'], ['Galileo L15', 'Europe'], ['Later', 'ISRO']]);
    vi.unstubAllGlobals();
  });
});
