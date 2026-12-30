/** Plays the sound of Perseus A, a black hole, and draws how loud it is from start to end. NASA's recording is used just as they made it. */
import { h, icon } from '../lib/dom';
import { feel } from '../lib/touch';

/** How loud each third of a second is, out of 100, measured from the file. After these 30 seconds it only fades away. */
const LEVELS = [45, 44, 40, 49, 52, 42, 29, 37, 41, 61, 85, 100, 82, 90, 59, 50, 43, 20, 36, 50, 34, 29, 29, 31, 31, 22, 30, 36, 38, 40, 43, 41, 28, 24, 29, 38, 51, 48, 28, 19, 25, 44, 67, 58, 41, 40, 57, 51, 70, 54, 34, 25, 29, 42, 41, 46, 51, 54, 51, 59, 35, 26, 28, 23, 21, 22, 17, 23, 33, 23, 24, 19, 18, 13, 19, 28, 34, 48, 55, 81, 62, 48, 41, 42, 42, 48, 51, 56];
const HEARD = 30;
const LENGTH = 34;
/** From 0 to 1, gliding between the levels. */
export function loudnessAt(seconds: number): number {
  if (seconds < 0 || seconds >= LENGTH) return 0;
  const at = seconds / HEARD * LEVELS.length - 0.5;
  const i = Math.floor(at);
  const level = (n: number) => (n >= LEVELS.length ? 0 : LEVELS[Math.max(0, n)]);
  const t = at - i;
  return (level(i) + (level(i + 1) - level(i)) * t * t * (3 - 2 * t)) / 100;
}
const clock = (seconds: number) => `0:${String(Math.min(59, Math.max(0, Math.floor(seconds)))).padStart(2, '0')}`;

/** Whether this build has the sound. Without it there is no player. */
export const HAS_SOUND = !!import.meta.env.VITE_PERSEUS;

export function soundWave() {
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  const button = h('button', { type: 'button', class: 'icon-button', onclick: () => { feel('tick'); if (playing) pause(); else void play(); } });
  const slider = h('div', { class: 'wave-line', role: 'slider', tabindex: '0', 'aria-label': 'Place in the sound', 'aria-valuemin': '0', 'aria-valuemax': String(HEARD) }, canvas);
  const time = h('span', { class: 'wave-time' });
  const el = h('div', { class: 'wave', role: 'group', 'aria-label': 'The sound of Perseus A' },
    h('div', { class: 'wave-head' }, h('h2', {}, 'The sound of Perseus A'), time),
    h('div', { class: 'wave-row' }, button, slider),
    h('p', { class: 'wave-what' }, 'Real waves from this black hole, raised 57 and 58 octaves so we can hear them'),
    h('p', { class: 'wave-from' }, 'NASA/CXC/SAO/K. Arcand, SYSTEM Sounds (M. Russo, A. Santaguida)'));

  let context: AudioContext | null = null;
  let buffer: Promise<AudioBuffer> | null = null;
  let source: AudioBufferSourceNode | null = null;
  let playing = false;
  /** Where it is when paused, and where it began when not. */
  let at = 0;
  let begun = 0;
  let asked = 0;
  let frame = 0;
  let flow = 0;
  let last = 0;
  const now = () => (playing && context ? Math.min(LENGTH, at + Math.max(0, context.currentTime - begun)) : at);

  function paint() {
    const [width, height] = [slider.clientWidth, slider.clientHeight];
    if (!width) return;
    const ratio = Math.min(devicePixelRatio || 1, 3);
    const [w, t] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== w || canvas.height !== t) [canvas.width, canvas.height] = [w, t];
    const ink = canvas.getContext('2d')!;
    ink.setTransform(ratio, 0, 0, ratio, 0, 0);
    ink.clearRect(0, 0, width, height);
    const style = getComputedStyle(el);
    const here = Math.min(1, now() / HEARD) * width;
    const middle = height / 2;
    // Its height is the real loudness. The number of waves is only for looks: there are thousands.
    const waves = width / 7.5;
    const line = (from: number, to: number, color: string, alpha: number, thick: number) => {
      if (to <= from) return;
      ink.beginPath();
      for (let x = from; ; x = Math.min(to, x + 0.75)) {
        const edge = Math.min(1, x / 6, (width - x) / 6);
        // Where it is playing, the wave stands a little taller.
        const near = playing ? 1 + 0.35 * Math.exp(-(((x - here) / 14) ** 2)) : 1;
        const y = middle + Math.sin(x / width * waves * Math.PI * 2 - flow) * Math.min(1, (0.05 + 0.8 * loudnessAt(x / width * HEARD)) * near) * edge * (middle - 2);
        if (x === from) ink.moveTo(x, y); else ink.lineTo(x, y);
        if (x >= to) break;
      }
      ink.globalAlpha = alpha;
      ink.strokeStyle = color;
      ink.lineWidth = thick;
      ink.lineJoin = 'round';
      ink.stroke();
    };
    line(here, width, style.getPropertyValue('--haze').trim(), 0.6, 1.25);
    line(0, here, style.getPropertyValue('--red-light').trim(), 1, 1.75);
    ink.globalAlpha = 1;
    if (now() > 0 || playing) { ink.fillStyle = style.getPropertyValue('--moonlight').trim(); ink.fillRect(Math.min(width - 2, Math.max(0, here - 1)), 2, 2, height - 4); }
  }
  function label() {
    const seconds = Math.min(HEARD, now());
    const text = clock(playing || seconds > 0 ? seconds : HEARD);
    if (time.textContent !== text) { time.textContent = text; slider.setAttribute('aria-valuenow', String(Math.floor(seconds))); slider.setAttribute('aria-valuetext', `${Math.floor(seconds)} seconds`); }
  }
  function mark() {
    button.replaceChildren(icon(playing ? 'pause' : 'play'));
    button.setAttribute('aria-label', playing ? 'Pause' : 'Play the sound');
    label();
    paint();
  }
  function tick(moment: number) {
    frame = requestAnimationFrame(tick);
    if (now() >= LENGTH - 0.02) { stop(); return; }
    flow += Math.min(0.05, (moment - last) / 1000) * 5;
    last = moment;
    label();
    paint();
  }
  function silence() {
    asked += 1;
    cancelAnimationFrame(frame);
    if (source) { source.onended = null; try { source.stop(); } catch { /* It never began. */ } source.disconnect(); source = null; }
  }
  async function play(from = at >= HEARD ? 0 : at) {
    silence();
    const mine = asked;
    context ??= new AudioContext();
    const made = context;
    void made.resume();
    buffer ??= fetch('sound/perseus.m4a').then((r) => r.arrayBuffer()).then((data) => made.decodeAudioData(data)).catch((e) => { buffer = null; throw e; });
    let sound: AudioBuffer;
    try { sound = await buffer; } catch { return; }
    // Something else was pressed while it loaded.
    if (mine !== asked) return;
    source = made.createBufferSource();
    source.buffer = sound;
    const volume = made.createGain();
    volume.gain.setValueAtTime(0, made.currentTime);
    volume.gain.linearRampToValueAtTime(1, made.currentTime + (from ? 0.5 : 0.04));
    source.connect(volume).connect(made.destination);
    at = from;
    begun = made.currentTime;
    source.start(0, from);
    playing = true;
    last = performance.now();
    mark();
    frame = requestAnimationFrame(tick);
  }
  function pause() {
    const here = now();
    silence();
    playing = false;
    at = here;
    mark();
  }
  function stop() { silence(); playing = false; at = 0; mark(); }
  function seek(to: number) {
    const next = Math.max(0, Math.min(HEARD - 0.1, to));
    if (playing) void play(next); else { at = next; label(); paint(); }
  }

  // A finger along the wave moves it, and it plays on from where the finger lifts.
  let resume = false;
  const under = (event: PointerEvent) => { const box = slider.getBoundingClientRect(); return (event.clientX - box.left) / box.width * HEARD; };
  slider.addEventListener('pointerdown', (event) => { slider.setPointerCapture(event.pointerId); resume = playing; if (playing) pause(); seek(under(event)); });
  slider.addEventListener('pointermove', (event) => { if (slider.hasPointerCapture(event.pointerId)) seek(under(event)); });
  const lift = () => { if (resume) void play(); resume = false; };
  slider.addEventListener('pointerup', lift);
  slider.addEventListener('pointercancel', lift);
  slider.addEventListener('keydown', (event) => { const by = { ArrowLeft: -2, ArrowRight: 2 }[event.key]; if (by) { event.preventDefault(); seek(now() + by); } });
  // Nothing plays on while Unite is out of sight.
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) pause(); });
  new ResizeObserver(() => paint()).observe(slider);
  mark();
  return { el, stop, loud: () => (playing ? loudnessAt(now()) : 0) };
}
