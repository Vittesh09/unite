/** Draws the near side of the Moon lit for a given phase, from a real albedo map. */
const TEXTURE_URL = 'images/moon.webp';
let texture: Promise<HTMLImageElement> | null = null;

function loadTexture() {
  texture ??= new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = TEXTURE_URL;
  });
  return texture;
}

/**
 * @param angle Degrees the Moon is ahead of the Sun, 0 to 360.
 * @param southern Turn the disc upside down, as seen from the southern hemisphere.
 */
export async function drawMoon(canvas: HTMLCanvasElement, cssSize: number, angle: number, southern: boolean) {
  const image = await loadTexture();
  const size = Math.round(cssSize * Math.min(window.devicePixelRatio || 1, 2.5));
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  if (southern) {
    ctx.translate(size, size);
    ctx.rotate(Math.PI);
  }
  ctx.drawImage(image, 0, 0, size, size);
  const pixels = ctx.getImageData(0, 0, size, size);
  const data = pixels.data;

  const phase = angle * Math.PI / 180;
  const sunX = Math.sin(phase) * (southern ? -1 : 1);
  const sunZ = -Math.cos(phase);
  const radius = size / 2;
  for (let y = 0; y < size; y += 1) {
    const ny = (y + 0.5 - radius) / radius;
    for (let x = 0; x < size; x += 1) {
      const nx = (x + 0.5 - radius) / radius;
      const r2 = nx * nx + ny * ny;
      if (r2 >= 1) continue;
      // The Moon barely darkens towards its edge, so keep the lit side flat and only soften the terminator.
      const light = Math.min(1, Math.max(0, nx * sunX + Math.sqrt(1 - r2) * sunZ) * 2.4);
      const level = 0.045 + 1.2 * Math.sqrt(light);
      const i = (y * size + x) * 4;
      data[i] *= level;
      data[i + 1] *= level * 0.985;
      data[i + 2] *= level * 0.95;
    }
  }
  ctx.putImageData(pixels, 0, 0);
}
