/** The strip that asks for testers: sends one address to us, and stays away once it is closed or answered. */
const strip = document.querySelector<HTMLElement>('.testers')!;
const form = strip.querySelector('form')!;
const field = form.querySelector<HTMLInputElement>('#tester')!;
const send = form.querySelector<HTMLButtonElement>('[type=submit]')!;
const note = form.querySelector('p')!;

const remember = () => { try { localStorage.setItem('testers', 'closed'); } catch { /* It comes back next time. */ } };

form.querySelector('.testers-open')!.addEventListener('click', () => { strip.classList.add('is-open'); field.focus(); });
strip.querySelector('.testers-close')!.addEventListener('click', () => { remember(); strip.hidden = true; });

let sending = false;
/** Join turns into three moving dots at the same width, and says so to screen readers. The address stays where it is. */
function wait(on: boolean) {
  sending = on;
  send.classList.toggle('is-waiting-reply', on);
  send.setAttribute('aria-disabled', String(on));
  field.readOnly = on;
  if (!on) return;
  clear();
  note.append(Object.assign(document.createElement('span'), { className: 'sr-only', textContent: 'Sending' }));
}

/** Says what went wrong below the field, until something is typed. */
function wrong(words: string, atField = false) {
  note.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 5.8v5M10 13.9v.1" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg><span>${words}</span>`;
  strip.classList.add('is-wrong');
  if (atField) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
}
function clear() {
  strip.classList.remove('is-wrong');
  field.removeAttribute('aria-invalid');
  note.textContent = '';
}
field.addEventListener('input', () => { if (strip.classList.contains('is-wrong')) clear(); });

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sending) return;
  if (!field.validity.valid) { wrong(field.value ? 'Check your email address' : 'Add your email address', true); return; }
  wait(true);
  try {
    const reply = await fetch('/testers', { method: 'POST', body: new URLSearchParams(new FormData(form) as unknown as Record<string, string>), signal: AbortSignal.timeout(30_000) });
    if (!reply.ok) throw new Error(String(reply.status));
    remember();
    strip.classList.add('is-done');
    form.replaceChildren(note);
    note.textContent = 'Thank you. We’ll email you.';
  } catch {
    wait(false);
    wrong('That didn’t send. <a href="mailto:hello@vittesh.com?subject=Testing%20Unite">Email us instead</a>');
  }
});

export {};
