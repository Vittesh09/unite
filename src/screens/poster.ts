import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { h, icon } from '../lib/dom';
import { cities, timeIn } from '../lib/cities';
import { getState, placeLabel, update } from '../lib/store';
import { guardScreen, onScreenshot } from '../lib/screen-guard';
import { buy, hasAllPosters, POSTER, SELLING, showPlans, storePrices } from '../pro/access';
import { drawPoster, isDaytime, PRINT, STYLES, type Poster, type StyleName } from '../pro/poster';
import { openPanel } from '../ui/panel';
import { toast } from '../ui/toast';

const HERE = 'Where I am now';
const pad = (n: number) => String(n).padStart(2, '0');

/** Hands the picture to the phone's share sheet, where it can be saved, printed or sent. */
async function sharePicture(canvas: HTMLCanvasElement) {
  const blob = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve, 'image/png'); });
  if (!blob) throw new Error('No picture');
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(blob);
    h('a', { href: url, download: 'unite-sky-poster.png' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  const { uri } = await Filesystem.writeFile({ path: 'unite-sky-poster.png', data, directory: Directory.Cache });
  // Closing the share sheet without choosing anything isn't a failure.
  await Share.share({ files: [uri] }).catch((e: unknown) => { if (!/cancel/i.test(String((e as Error)?.message ?? e))) throw e; });
}

/** Repeats the word across the picture, so a photo of the screen is no use as a print. */
function watermark(canvas: HTMLCanvasElement, ink: string) {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-0.5);
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.font = `500 ${width * 0.05}px "Anek Latin Variable", sans-serif`;
  for (let row = -6; row <= 6; row += 1) for (let column = -3; column <= 3; column += 1) {
    ctx.fillText('Unite preview', (column + (row % 2) / 2) * width * 0.44, row * width * 0.15);
  }
}

export function openPoster(night = new Date()) {
  const canvas = h('canvas', { role: 'img', 'aria-label': 'Preview of your sky poster' });
  const title = h('input', { id: 'poster-title', maxlength: 40, autocomplete: 'off', value: 'The night we met' });
  const date = h('input', { id: 'poster-date', type: 'date', min: '1900-01-01', max: '2100-12-31', value: `${night.getFullYear()}-${pad(night.getMonth() + 1)}-${pad(night.getDate())}` });
  const time = h('input', { id: 'poster-time', type: 'time', value: '21:00' });
  const where = h('select', { id: 'poster-place' }, h('option', {}, HERE), cities.map((c) => h('option', {}, c.name)));
  const names = h('input', { type: 'checkbox', class: 'switch', role: 'switch' });
  const note = h('p', { class: 'quiet', 'aria-live': 'polite' });
  let style: StyleName = 'Midnight';
  let ticket = 0;

  function design(): Poster {
    const { place } = getState();
    const city = cities.find((c) => c.name === where.value);
    const zone = city?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    return {
      date: timeIn(zone, date.value || '2000-01-01', time.value || '21:00'), place: city ?? place, zone,
      placeName: city?.name ?? (place.name || place.source === 'default' ? placeLabel(place) : 'From here'), title: title.value, style, names: names.checked,
    };
  }
  /** A bought poster stays bought while its words and colours change. */
  const key = () => { const { date: at, place } = design(); return `${at.getTime()} ${place.lat.toFixed(2)} ${place.lon.toFixed(2)}`; };
  const isMine = () => {
    const [time, lat, lon] = key().split(' ').map(Number);
    // Half a degree of give, so a poster bought at home is still yours after walking down the road.
    return hasAllPosters() || getState().posters.some((bought) => { const [t, a, b] = bought.split(' ').map(Number); return t === time && Math.abs(a - lat) < 0.5 && Math.abs(b - lon) < 0.5; });
  };

  const save = h('button', { type: 'button', class: 'button button-primary button-wide poster-save', onclick: () => void finish() });
  let price = POSTER.price;
  const label = () => { save.replaceChildren(...(isMine() ? [icon('share'), 'Download the print'] : [`Buy once for ${price}`]));
    offer.hidden = isMine() || !SELLING;
    terms.textContent = isMine() ? 'This poster is yours. Change its words and colours, and download it as often as you like.'
      : 'One payment for this date and place. No watermark, and you can still change the words and colours.';
    guardScreen(!isMine());
  };
  const terms = h('p', { class: 'quiet poster-terms' });
  const offer = h('button', { type: 'button', class: 'button button-line button-wide', onclick: () => showPlans('Make as many posters as you like') }, 'Or get every poster with Pro');

  async function paint() {
    const mine = ++ticket;
    const poster = design();
    // Draw off to the side, so a slow picture never replaces a newer one.
    const next = h('canvas');
    try { await drawPoster(next, 900, poster); } catch { note.textContent = 'Couldn’t draw the stars. Close this page and open it again.'; return; }
    if (mine !== ticket) return;
    if (!isMine()) watermark(next, STYLES[poster.style].ink);
    canvas.width = next.width;
    canvas.height = next.height;
    canvas.getContext('2d')!.drawImage(next, 0, 0);
    note.textContent = isDaytime(poster.date, poster.place) ? 'It was light at this hour. These stars were up there, hidden by the day.' : '';
    label();
  }

  async function finish() {
    save.disabled = true;
    try {
      if (!isMine()) {
        const bought = key();
        const result = await buy(POSTER.id);
        if (result !== 'paid') {
          toast(!Capacitor.isNativePlatform() ? 'Posters can be bought in the phone app' : result === 'waiting' ? 'Your payment is still going through'
            : result === 'cancelled' ? 'Nothing was charged' : 'Couldn’t reach the store. Nothing was charged.');
          return;
        }
        // Kept before the print is made, so a failed download never costs a second payment.
        update({ posters: [...getState().posters, bought] });
        void paint();
      }
      save.textContent = 'Making the print…';
      await new Promise((resolve) => { setTimeout(resolve, 30); });
      const print = h('canvas');
      await drawPoster(print, PRINT.width, design());
      await sharePicture(print);
      print.width = print.height = 0;
    } catch {
      toast('Couldn’t make the print. Free up some space on your phone and try again.');
    } finally {
      save.disabled = false;
      label();
    }
  }

  const styles = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Colours' });
  const paintStyles = () => styles.replaceChildren(...(Object.keys(STYLES) as StyleName[]).map((name) => h('button', {
    type: 'button', 'aria-pressed': String(name === style), onclick: () => { style = name; paintStyles(); void paint(); },
  }, h('i', { style: { background: STYLES[name].disc[0], 'border-color': STYLES[name].quiet } }), name)));
  const field = (text: string, input: HTMLElement, wide = false) => h('div', { class: `field ${wide ? 'is-wide' : ''}` }, h('label', { for: input.id }, text), input);
  let typing = 0;
  title.oninput = () => { window.clearTimeout(typing); typing = window.setTimeout(() => void paint(), 250); };
  [date, time, where, names].forEach((input) => { input.onchange = () => void paint(); });

  const close = openPanel('Sky poster',
    h('p', { class: 'lead' }, 'The real stars over any place, on any date.'),
    h('div', { class: 'poster-stage' }, canvas), styles, note,
    h('div', { class: 'place-form' }, field('Words', title, true), field('Date', date), field('Time', time), field('Place', where, true)),
    h('label', { class: 'switch-row' }, h('span', {}, 'Constellation names'), names),
    save, terms, offer,
    h('p', { class: 'quiet' }, `A ${PRINT.width} by ${PRINT.height} picture, sharp up to 28 by 37 cm. Print it at any photo shop.`));
  const stopWatching = onScreenshot(() => { if (!isMine()) toast('Screenshots are off for previews. Buy it once to download it.'); });
  close.onclose = () => { stopWatching(); guardScreen(false); };
  paintStyles();
  label();
  void paint();
  void storePrices().then((found) => { price = found.get(POSTER.id) ?? price; label(); });
}
