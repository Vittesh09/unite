/**
 * The night at the foot of every page: stars that blink, a shooting star now and then, and hills along the horizon.
 * It leans a little with the pointer, and a tap on the sky sends a shooting star. A drawing, not the real sky.
 */
interface Star { x: number; y: number; size: number; depth: number; pace: number; phase: number; colour: string }
interface Streak { x: number; y: number; angle: number; length: number; born: number; life: number }

const COLOURS = ['#ece6d8', '#ece6d8', '#dfe6ff', '#c4d2ff', '#ffdcb0'];
/** About 24 pictures a second is plenty for slow blinking, and easy on a battery. It runs faster only while touched. */
const REST_MS = 42;

/** The same hills and stars each time, so the page doesn't look different on every visit. */
function dice(seed: number) {
  let s = seed;
  return () => { s = (s * 1_664_525 + 1_013_904_223) % 4_294_967_296; return s / 4_294_967_296; };
}

export function nightFooter(foot: HTMLElement) {
  const canvas = foot.querySelector('canvas')!;
  const ground = foot.querySelector<HTMLElement>('.foot-ground')!;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let [width, height, horizon] = [0, 0, 0];
  let stars: Star[] = [];
  let streaks: Streak[] = [];
  let backdrop: HTMLCanvasElement | null = null;
  let hills: HTMLCanvasElement | null = null;
  let running = false;
  let last = 0;
  let nextStreak = 0;
  const lean = { x: 0, toX: 0, y: 0, toY: 0 };
  /** Drawn faster until then, so leaning looks smooth. */
  let busy = 0;

  // A soft glow for each colour, made once and stamped under the brighter stars.
  const glows = new Map(COLOURS.map((colour) => {
    const el = document.createElement('canvas');
    el.width = el.height = 64;
    const c = el.getContext('2d')!;
    const light = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    [[0, 'aa'], [0.18, '4d'], [0.5, '12'], [1, '00']].forEach(([at, alpha]) => light.addColorStop(at as number, colour + alpha));
    c.fillStyle = light;
    c.fillRect(0, 0, 64, 64);
    return [colour, el];
  }));

  const layer = (sharp: number) => {
    const el = document.createElement('canvas');
    el.width = Math.round(width * sharp);
    el.height = Math.round(height * sharp);
    const c = el.getContext('2d')!;
    c.scale(sharp, sharp);
    return [el, c] as const;
  };

  function build() {
    width = foot.clientWidth;
    height = foot.clientHeight;
    if (!width || !height) return;
    const sharp = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * sharp);
    canvas.height = Math.round(height * sharp);
    ctx!.setTransform(sharp, 0, 0, sharp, 0, 0);
    horizon = height - ground.offsetHeight + parseFloat(getComputedStyle(ground).paddingTop) * 0.55;
    const roll = dice(27);

    // The sky's own glow and its faintest stars never change, so they are drawn once.
    const [back, b] = layer(sharp);
    const glow = b.createLinearGradient(0, 0, 0, horizon);
    glow.addColorStop(0, '#000');
    glow.addColorStop(0.45, '#060a18');
    glow.addColorStop(0.82, '#101a38');
    glow.addColorStop(1, '#2b3150');
    b.fillStyle = glow;
    b.fillRect(0, 0, width, height);
    // A band of dust for the Milky Way.
    const slope = -Math.min(0.62, height / width * 0.7);
    for (let i = 0; i < Math.min(3200, width * 2.4); i += 1) {
      const x = roll() * width;
      const y = horizon * 0.42 + (x - width / 2) * slope + (roll() + roll() + roll() - 1.5) * horizon * 0.24;
      if (y > horizon) continue;
      b.globalAlpha = (0.08 + roll() * 0.3) * Math.min(1, Math.max(0, y) / 90);
      b.fillStyle = COLOURS[Math.floor(roll() * COLOURS.length)];
      b.fillRect(x, y, 1, 1);
    }
    backdrop = back;

    const count = Math.round(Math.min(340, Math.max(110, width * horizon / 3600)));
    stars = Array.from({ length: count }, () => {
      const bright = roll() ** 7;
      return {
        x: roll() * width, y: 14 + roll() * (horizon - 10), size: 0.55 + roll() * 0.55 + bright * 1.5, depth: 0.25 + roll() * 0.75, pace: 0.5 + roll() * 1.7, phase: roll() * 7,
        colour: COLOURS[Math.floor(roll() * COLOURS.length)],
      };
    });

    const [front, f] = layer(sharp);
    const ridge = (top: number, rise: number, waves: number[], colour: string) => {
      f.fillStyle = colour;
      f.beginPath();
      f.moveTo(0, height);
      for (let x = 0; x <= width + 3; x += 3) {
        const at = x / 1000;
        const hill = waves.reduce((sum, w, i) => sum + Math.sin(at * w + i * 1.9 + w) / (i + 1), 0);
        f.lineTo(x, top - hill * rise);
      }
      f.lineTo(width, height);
      f.fill();
      return (x: number) => top - waves.reduce((sum, w, i) => sum + Math.sin(x / 1000 * w + i * 1.9 + w) / (i + 1), 0) * rise;
    };
    ridge(horizon - 14, 20, [2.3, 5.1, 9.7], '#151b30');
    ridge(horizon + 14, 15, [1.7, 4.3, 11], '#0b0f1d');
    const near = ridge(horizon + 40, 8, [1.2, 3.9, 8], '#04060c');
    // Firs stand in loose groups along the nearest ridge.
    for (let x = -10; x < width + 10; x += 4 + roll() * 15) {
      if (Math.sin(x / 71) + Math.sin(x / 29) * 0.6 < -0.25 + roll() * 0.7) continue;
      const tall = 12 + roll() * 24;
      const foot = near(x) + 3;
      f.beginPath();
      f.moveTo(x, foot - tall);
      for (let tier = 1; tier <= 3; tier += 1) { f.lineTo(x + tall * 0.075 * tier, foot - tall * (1 - tier / 3)); f.lineTo(x + tall * 0.04 * tier, foot - tall * (1 - tier / 3)); }
      for (let tier = 3; tier >= 1; tier -= 1) { f.lineTo(x - tall * 0.04 * tier, foot - tall * (1 - tier / 3)); f.lineTo(x - tall * 0.075 * tier, foot - tall * (1 - tier / 3)); }
      f.fill();
    }
    hills = front;
  }

  function shoot(now: number, x = width * (0.15 + Math.random() * 0.7), y = horizon * (0.08 + Math.random() * 0.3)) {
    const left = x > width / 2;
    streaks.push({ x, y, angle: left ? Math.PI - 0.35 - Math.random() * 0.3 : 0.35 + Math.random() * 0.3, length: Math.min(420, 180 + width * 0.18), born: now, life: 900 });
    if (streaks.length > 4) streaks.shift();
  }

  function paint(now: number) {
    if (!backdrop || !hills) return;
    const c = ctx!;
    const seconds = now / 1000;
    c.globalAlpha = 1;
    c.drawImage(backdrop, 0, 0, width, height);
    for (const s of stars) {
      const x = s.x + lean.x * s.depth;
      const y = s.y + lean.y * s.depth;
      const blink = still.matches ? 0.75 : 0.62 + 0.38 * Math.sin(seconds * s.pace + s.phase) * Math.min(1, 0.55 + s.depth * 0.5);
      const light = Math.min(1, blink);
      c.fillStyle = s.colour;
      if (s.size > 1.35) {
        const wide = s.size * 7;
        c.globalAlpha = light;
        c.drawImage(glows.get(s.colour)!, x - wide, y - wide, wide * 2, wide * 2);
      }
      c.globalAlpha = light;
      c.beginPath();
      c.arc(x, y, s.size, 0, 7);
      c.fill();
    }
    streaks = streaks.filter((s) => now - s.born < s.life);
    for (const s of streaks) {
      const t = (now - s.born) / s.life;
      const head = s.length * (1 - (1 - t) ** 2);
      const tail = Math.max(0, head - s.length * 0.45);
      const at = (d: number): [number, number] => [s.x + Math.cos(s.angle) * d, s.y + Math.sin(s.angle) * d];
      const trail = c.createLinearGradient(...at(tail), ...at(head));
      trail.addColorStop(0, 'rgb(236 230 216 / 0)');
      trail.addColorStop(1, '#fff');
      c.globalAlpha = Math.sin(Math.PI * Math.min(1, t * 1.05));
      c.strokeStyle = trail;
      c.lineWidth = 2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(...at(tail));
      c.lineTo(...at(head));
      c.stroke();
    }
    c.globalAlpha = 1;
    c.drawImage(hills, lean.x * -0.15, 0, width, height);
    // Leaning shifts the hills a little, so the ground runs past both sides.
    c.fillStyle = '#04060c';
    c.fillRect(0, horizon + 60, width, height);
  }

  const frame = (now: number) => {
    if (!running) return;
    requestAnimationFrame(frame);
    if (now - last < (now < busy || streaks.length ? 15 : REST_MS)) return;
    last = now;
    lean.x += (lean.toX - lean.x) * 0.06;
    lean.y += (lean.toY - lean.y) * 0.06;
    if (now > nextStreak) { if (nextStreak) shoot(now); nextStreak = now + 4500 + Math.random() * 6000; }
    paint(now);
  };
  let visible = false;
  const settle = () => {
    const run = visible && !document.hidden && !still.matches;
    if (run && !running) { running = true; nextStreak = performance.now() + 1200; requestAnimationFrame(frame); }
    if (!run) running = false;
    if (still.matches) { lean.x = lean.y = lean.toX = lean.toY = 0; streaks = []; paint(0); }
  };

  foot.addEventListener('pointermove', (event) => {
    if (still.matches || event.pointerType !== 'mouse') return;
    const box = foot.getBoundingClientRect();
    busy = performance.now() + 1500;
    lean.toX = (0.5 - (event.clientX - box.left) / width) * 26;
    lean.toY = (0.5 - (event.clientY - box.top) / height) * 14;
  });
  foot.addEventListener('pointerleave', () => { busy = performance.now() + 900; lean.toX = lean.toY = 0; });
  // A click is only sent for a real tap, so scrolling past sets nothing off.
  foot.addEventListener('click', (event) => {
    if (still.matches || (event.target as Element).closest('a')) return;
    const box = foot.getBoundingClientRect();
    const y = event.clientY - box.top;
    if (y < horizon) shoot(performance.now(), event.clientX - box.left, y);
  });
  still.addEventListener('change', settle);
  document.addEventListener('visibilitychange', settle);
  new ResizeObserver(() => { build(); if (!running) paint(0); }).observe(foot);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; settle(); }).observe(foot);
}
