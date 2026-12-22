/** Home is a plain page. The only thing to run is the short film of a night coming back, and only while it can be seen. */
import './page';

const film = document.querySelector<HTMLVideoElement>('.film video')!;
const still = matchMedia('(prefers-reduced-motion: reduce)');
let near = false;
const settle = () => {
  if (near && !still.matches) film.play().catch(() => {});
  else film.pause();
  // Back to the finished picture for anyone who would rather nothing moved.
  if (still.matches && film.currentTime) film.load();
};
new IntersectionObserver(([entry]) => { near = entry.isIntersecting; settle(); }, { threshold: 0.2 }).observe(film);
still.addEventListener('change', settle);
