import { describe, expect, it, vi } from 'vitest';
import { brief, comingLaunches, isAboutIndia, isAboutSpacex, isCompany, toArticle, together, type Article, type RawArticle } from '../src/space/news';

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

describe('what may be shown', () => {
  it('keeps NASA’s words and pictures, and only the headline from others', () => {
    expect(toArticle(raw({}))).toMatchObject({ summary: 'One sentence.', image: 'https://www.nasa.gov/a.jpg' });
    expect(toArticle(raw({ news_site: 'SpaceNews' }))).toMatchObject({ site: 'SpaceNews', summary: '', image: undefined });
    expect(toArticle(raw({ news_site: 'Arstechnica' })).site).toBe('Ars Technica');
  });
  it('leaves out NASA’s logo, other hosts, and the picture of the day', () => {
    for (const image_url of ['https://blogs.nasa.gov/x/nasa-logo-web-rgb.png', 'https://www.nasa.gov/x/nasa_meatball_large.jpg', 'https://notnasa.gov/a.jpg', 'http://www.nasa.gov/a.jpg', 'https://assets.science.nasa.gov/x/apod/y.jpg', undefined]) expect(toArticle(raw({ image_url })).image, image_url).toBeUndefined();
    expect(toArticle(raw({ title: 'APOD: 2026 December 22 – Stars Dance' }))).toMatchObject({ summary: '', image: undefined });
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
  it('puts ISRO and NASA together, soonest first, without any that have flown', async () => {
    const saved = (key: string) => ({ launches: [['Later', 9], ['Flown', -1]], 'launches.nasa': [['Sooner', 2]] } as Record<string, [string, number][]>)[key.replace('unite.live.', '')];
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => JSON.stringify({ at: Date.now(), data: saved(key).map(([name, days]) => ({ name, rocket: '', net: new Date(Date.now() + days * 86_400_000).toISOString(), precision: 'Day', status: 'Go' })) }),
      setItem: () => {},
    });
    expect((await comingLaunches()).map((l) => [l.name, l.whose])).toEqual([['Sooner', 'NASA'], ['Later', 'ISRO']]);
    vi.unstubAllGlobals();
  });
});
