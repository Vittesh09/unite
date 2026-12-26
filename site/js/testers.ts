/** The strip that asks for testers: sends one address to us, and stays away once it is closed or answered. */
const strip = document.querySelector<HTMLElement>('.testers')!;
const form = strip.querySelector('form')!;
const field = form.querySelector<HTMLInputElement>('#tester')!;
const send = form.querySelector<HTMLButtonElement>('[type=submit]')!;
const note = form.querySelector('p')!;

const remember = () => { try { localStorage.setItem('testers', 'closed'); } catch { /* It comes back next time. */ } };

form.querySelector('.testers-open')!.addEventListener('click', () => { strip.classList.add('is-open'); field.focus(); });
strip.querySelector('.testers-close')!.addEventListener('click', () => { remember(); strip.hidden = true; });

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (send.disabled) return;
  send.disabled = true;
  try {
    const reply = await fetch('/testers', { method: 'POST', body: new URLSearchParams(new FormData(form) as unknown as Record<string, string>) });
    if (!reply.ok) throw new Error(String(reply.status));
    remember();
    strip.classList.add('is-done');
    form.replaceChildren(note);
    note.textContent = 'Thank you. We’ll email you.';
  } catch {
    send.disabled = false;
    note.innerHTML = 'That didn’t send. <a href="mailto:hello@vittesh.com?subject=Testing%20Unite">Email us instead</a>';
  }
});
