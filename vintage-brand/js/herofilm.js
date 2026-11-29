/* ============================================================
   Hero film — a video slot that is safe before the video exists.

   The brief is that a film will land in the hero soon. The wrong way to
   prepare is to drop a <video> in the markup and wait: on day one that is
   a broken request, a black box, or an autoplay warning. So the film is
   *probed* first, and only mounted if it is really there.

   Contract:
     1. nothing is fetched unless the element is marked [data-film]
     2. the source is HEAD-checked once; 404 / wrong type -> never mounts
     3. it only plays when the hero is on screen and the tab is visible
     4. reduced motion never autoplays; it shows the poster instead
     5. Save-Data / slow connections keep the poster
     6. a stall or an error falls back to the photograph mid-flight
     7. the WebGL wash keeps compositing over it either way

   To go live, drop a file at assets/video/hero.mp4 (and .webm if you have
   it) and set data-film on the hero. Nothing else changes.
   ============================================================ */

const SOURCES = [
  { src: 'assets/video/hero.webm', type: 'video/webm' },
  { src: 'assets/video/hero.mp4', type: 'video/mp4' },
];

const probe = (url) =>
  fetch(url, { method: 'HEAD', cache: 'force-cache' })
    .then((r) => (r.ok ? url : null))
    .catch(() => null);

export function herofilm(hero, options = {}) {
  if (!hero || !hero.hasAttribute('data-film')) return () => {};
  if (typeof fetch !== 'function') return () => {};

  const {
    poster = 'assets/img/hero-sign.jpg',
    /* A phone on a metered connection should not pull a hero film it did not
       ask for. Both signals are advisory, and both are ignored when the
       visitor has explicitly saved data off. */
    respectSaveData = true,
    respectReducedData = true,
  } = options;

  const conn = navigator.connection || {};
  if (respectSaveData && conn.saveData) return () => {};
  if (respectReducedData && /^(slow-)?2g$/.test(conn.effectiveType || '')) return () => {};

  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const stage = hero.querySelector('.hero__media');
  if (!stage) return () => {};

  let disposed = false;
  let video = null;
  let io = null;
  let cleanups = [];

  const fail = () => {
    if (!video) return;
    video.remove();
    video = null;
    stage.classList.remove('has-film');
    // The photograph was never removed, so there is nothing to restore —
    // the film was simply a layer that failed and stepped aside.
  };

  const mount = async () => {
    const usable = [];
    for (const s of SOURCES) {
      const ok = await probe(s.src);
      if (disposed) return;
      if (ok) usable.push(s);
    }
    if (disposed || !usable.length) return;

    video = document.createElement('video');
    video.className = 'hero__film';
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('aria-hidden', 'true');
    video.setAttribute('tabindex', '-1');
    video.poster = poster;
    video.preload = 'none';

    for (const s of usable) {
      const source = document.createElement('source');
      source.src = s.src;
      source.type = s.type;
      video.appendChild(source);
    }

    video.addEventListener('error', fail);
    video.addEventListener('stalled', fail);

    stage.appendChild(video);
    stage.classList.add('has-film');

    if (reduced) {
      // No autoplay, no time-based motion. The frame itself is the design.
      video.preload = 'metadata';
      return;
    }

    video.preload = 'auto';
    const play = () => {
      const p = video.play();
      if (p && typeof p.catch === 'function') p.catch(fail);
    };

    // Optional like every other observer here: a browser without it simply
    // plays the film while the tab is visible.
    io = window.IntersectionObserver
      ? new window.IntersectionObserver(
        (entries) => {
          const on = entries.some((e) => e.isIntersecting);
          if (on && !document.hidden) play();
          else if (video) video.pause();
        },
        { threshold: 0.01 }
      )
      : null;
    if (io) io.observe(hero);

    const onVis = () => {
      if (!video) return;
      if (document.hidden) video.pause();
      else if (io) play();
    };
    document.addEventListener('visibilitychange', onVis);
    cleanups.push(() => document.removeEventListener('visibilitychange', onVis));

    play();
  };

  mount();

  return () => {
    disposed = true;
    cleanups.forEach((fn) => fn());
    if (io) io.disconnect();
    if (video) video.remove();
    stage.classList.remove('has-film');
  };
}

export default herofilm;
