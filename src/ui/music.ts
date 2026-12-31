/**
 * The music of the first visit. It starts with the opening's first frame, runs on quietly under the welcome pages, and fades as Home appears.
 * It stays silent when the phone is on silent or vibrate, and when something else is already playing. Composed in scripts/music.
 */
import { Capacitor } from '@capacitor/core';
import { h, icon } from '../lib/dom';
import { phone } from '../lib/phone-settings';

/** The quiet part, in seconds. It repeats, and its end runs smoothly into its start. */
const LOOP = 18;
const LOOP_END = 50;
const LEVEL = 0.8;

let context: AudioContext | null = null;
let volume: GainNode | null = null;
let buffer: AudioBuffer | null = null;
let source: AudioBufferSourceNode | null = null;
let loading: Promise<void> | null = null;
let begunAt = 0;
let settled = false;
let over = false;
let muted = false;
const buttons = new Set<HTMLElement>();

/** A phone that is on silent stays silent. Android is asked, and an iPhone mutes this kind of sound by itself. A web page can't know, so there it doesn't play. */
async function load() {
  if (!Capacitor.isNativePlatform()) return;
  const apple = Capacitor.getPlatform() === 'ios';
  const { quiet } = await phone.quiet().catch(() => ({ quiet: true }));
  if (quiet) return;
  // The kind that keeps to the switch for silent, on an iPhone from iOS 17. Earlier ones do so anyway.
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (apple && session) session.type = 'ambient';
  const made = new AudioContext();
  const data = await (await fetch(`sound/opening.${apple ? 'm4a' : 'ogg'}`)).arrayBuffer();
  buffer = await made.decodeAudioData(data);
  if (over) { void made.close(); return; }
  // An iPhone may hold it back until it is asked to run.
  if (apple) void made.resume().catch(() => {});
  context = made;
  volume = context.createGain();
  volume.connect(context.destination);
  // The opening doesn't wait for ever. Music that comes after it began joins in where the picture is.
  if (settled) start(LOOP, 1.5);
  else if (begunAt) start((performance.now() - begunAt) / 1000, 0.5);
}

function start(from: number, rise: number) {
  if (!context || !volume || !buffer) return;
  source?.stop();
  source = context.createBufferSource();
  Object.assign(source, { buffer, loop: true, loopStart: LOOP, loopEnd: LOOP_END });
  source.connect(volume);
  const now = context.currentTime;
  volume.gain.cancelScheduledValues(now);
  volume.gain.setValueAtTime(rise ? 0 : LEVEL, now);
  if (rise) volume.gain.linearRampToValueAtTime(muted ? 0 : LEVEL, now + rise);
  source.start(now, from);
  buttons.forEach((b) => { b.hidden = false; });
}

/** Changes the loudness from wherever it is, without a click. */
function glide(to: number, seconds: number) {
  if (!context || !volume) return;
  const now = context.currentTime;
  const from = volume.gain.value;
  volume.gain.cancelScheduledValues(now);
  volume.gain.setValueAtTime(from, now);
  volume.gain.linearRampToValueAtTime(to, now + seconds);
}

// Nothing plays on while Unite is out of sight.
document.addEventListener('visibilitychange', () => {
  if (!context || over) return;
  void (document.hidden ? context.suspend() : context.resume());
});

export const music = {
  /** Settles once it can start at once, or once it is clear that it won't play. */
  ready: () => (loading ??= load().catch(() => { context = null; })),
  /** With the first frame of the opening. A phone takes a moment to sound what it is given, so it starts that much further in. */
  begin() {
    begunAt = performance.now();
    if (!context || over) return;
    start(Math.min(0.2, context.outputLatency || context.baseLatency || 0), 0);
  },
  /** The opening is over. If it was skipped, the loud part gives way to the quiet one. */
  settle() {
    if (over || (begunAt && performance.now() - begunAt > 9000)) return;
    settled = true;
    if (!context) return;
    glide(0, 0.4);
    window.setTimeout(() => { if (!over) start(LOOP, 1.5); }, 420);
  },
  end() {
    over = true;
    glide(0, 1.6);
    buttons.forEach((b) => b.remove());
    buttons.clear();
    const old = context;
    window.setTimeout(() => { source?.stop(); void old?.close(); context = null; source = null; buffer = null; }, 1800);
  },
};

/** A small speaker in the corner, there only while there is something to hear. */
export function soundButton() {
  const button = h('button', { type: 'button', class: 'icon-button sound-button', 'aria-label': 'Sound', 'aria-pressed': 'true', hidden: true, onclick: () => {
    muted = !muted;
    button.setAttribute('aria-pressed', String(!muted));
    button.replaceChildren(icon(muted ? 'mute' : 'sound'));
    glide(muted ? 0 : LEVEL, 0.25);
  } }, icon('sound'));
  buttons.add(button);
  return button;
}
