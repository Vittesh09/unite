import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', async (original) => ({ ...(await original<object>()), Capacitor: { getPlatform: () => 'ios', isNativePlatform: () => true } }));
vi.mock('../src/lib/phone-settings', () => ({ phone: { quiet: async () => ({ quiet: false }) } }));

const begun: number[] = [];
let arrive = () => {};
let now = 1000;

beforeEach(() => {
  vi.resetModules();
  begun.length = 0;
  now = 1000;
  const level = { value: 0, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} };
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('document', { addEventListener() {}, hidden: false });
  vi.stubGlobal('window', { setTimeout: (run: () => void) => { run(); } });
  vi.stubGlobal('fetch', async () => ({ arrayBuffer: () => new Promise<void>((resolve) => { arrive = resolve; }) }));
  vi.stubGlobal('AudioContext', class {
    currentTime = 0;
    destination = {};
    async resume() {}
    async decodeAudioData() { return {}; }
    createGain() { return { gain: level, connect() {} }; }
    createBufferSource() { return { connect() {}, stop() {}, start: (_: number, from: number) => { begun.push(from); } }; }
  });
});

const load = async () => {
  const { music } = await import('../src/ui/music');
  const ready = music.ready();
  await new Promise((resolve) => { setTimeout(resolve); });
  return { music, ready };
};

it('plays from the first frame when it is ready in time', async () => {
  const { music, ready } = await load();
  arrive();
  await ready;
  expect(begun).toEqual([]);
  music.begin();
  expect(begun).toEqual([0]);
});

it('joins in where the picture is when it comes late', async () => {
  const { music, ready } = await load();
  music.begin();
  now += 300;
  arrive();
  await ready;
  expect(begun).toEqual([0.3]);
});

it('goes straight to its quiet part when the opening was skipped before it came', async () => {
  const { music, ready } = await load();
  music.begin();
  now += 1000;
  music.settle();
  arrive();
  await ready;
  expect(begun).toEqual([18]);
});
