/* ============================================================
   Splash — hold the first paint until the display face is ready
   Two things must be true before the page is shown:
     1. Cormorant is loaded, or the hero pops in a fallback face
     2. one frame has painted, so there is no white flash
   A slow or broken network must not trap the visitor: there is a hard
   ceiling, and the splash removes itself on the first error.
   ============================================================ */

const MAX_WAIT = 1400; // ms — never hold longer than this
const MIN_SHOW = 560; // ms — long enough to read as intentional

export function splash() {
  const el = document.getElementById('splash');
  if (!el) return Promise.resolve();

  const start = performance.now();
  const fonts = document.fonts
    ? Promise.all([
      document.fonts.load('600 1em "Cormorant Garamond"'),
      document.fonts.load('700 1em Manrope'),
    ]).catch(() => null)
    : Promise.resolve(null);

  const timeout = new Promise((resolve) => setTimeout(resolve, MAX_WAIT));

  return Promise.race([fonts, timeout]).then(() => new Promise((resolve) => {
    const wait = Math.max(0, MIN_SHOW - (performance.now() - start));
    setTimeout(() => {
      el.classList.add('is-done');
      // take it out of the tree once the fade finishes, so it cannot trap focus
      const done = () => { el.remove(); resolve(); };
      el.addEventListener('transitionend', done, { once: true });
      setTimeout(done, 900); // transitionend can be skipped by a hidden tab
    }, wait);
  }));
}
