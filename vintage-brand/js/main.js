/* ============================================================
   Vintage Juice Point — v3 motion
   GSAP core + ScrollTrigger + SplitText, vendored in /vendor/gsap.
   No CDN, no paid plugins (ScrollSmoother is commercial).
   ============================================================ */
import { gsap } from '../vendor/gsap/gsap-core.js';
import { CSSPlugin } from '../vendor/gsap/CSSPlugin.js';
import { ScrollTrigger } from '../vendor/gsap/ScrollTrigger.js';
import { init as renderContent } from './render.js';
import { load } from './content.js';
import { quote } from './quote.js';
import { splash } from './splash.js';
import { grainient } from './grainient.js';
import { gradientascii } from './gradientascii.js';
import { herofield } from './herofield.js';
import { herofilm } from './herofilm.js';

gsap.registerPlugin(CSSPlugin, ScrollTrigger);

/* Cards and editable copy must exist before ScrollTrigger measures the rail
   or the pinned board, so this runs first, at module scope. */
const CONTENT = renderContent() || load();

const root = document.documentElement;
root.classList.add('js');
window.__vjpMotion = true;

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const E = { expo: 'expo.out', out: 'power3.out' };

/* Wrap each .ln in an inner span so a masked reveal never clips the type,
   and give the heading a real accessible name (the clones are aria-hidden). */
function prepareLines(container) {
  if (!container) return [];
  // Read the sentence from the line elements before wrapping them: joining the
  // raw textContent would run the lines together ("Threewaystotake it").
  const label = gsap.utils
    .toArray('.ln', container)
    .map((ln) => ln.textContent.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' ');

  const lines = gsap.utils.toArray('.ln', container);
  lines.forEach((ln, i) => {
    if (ln.firstElementChild && ln.children.length === 1) return; // already wrapped
    const inner = document.createElement('span');
    while (ln.firstChild) inner.appendChild(ln.firstChild);
    // A real space after every line but the last. The line boxes are block
    // level, so screen readers, search engines and copy/paste otherwise read
    // the heading as one word ("Asilisafi."). The trailing space collapses
    // visually and survives in the text content.
    if (i < lines.length - 1) inner.appendChild(document.createTextNode(' '));
    ln.appendChild(inner);
  });
  // Some headings are already wrapped by the time we get here (quote rows,
  // cards). Give those the same trailing space so every heading reads the
  // same way to extractors.
  lines.forEach((ln, i) => {
    const inner = ln.firstElementChild;
    if (!inner || i === lines.length - 1) return;
    if (/\s$/.test(inner.textContent)) return;
    inner.appendChild(document.createTextNode(' '));
  });
  if (label && !container.hasAttribute('aria-label')) {
    container.setAttribute('aria-label', label);
  }
  return lines.map((ln) => ln.firstElementChild).filter(Boolean);
}

/* ============================================================
   01 · HERO
   ============================================================ */
function hero() {
  const lines = prepareLines(document.querySelector('.hero__title'));

  // The wash over the photograph. Reduced motion still gets the material —
  // it renders one static frame — but no clock, no pointer, no drift.
  // A film slot that costs nothing until a film exists. See herofilm.js.
  herofilm(document.querySelector('.hero'), {
    poster: 'assets/img/hero-sign.jpg',
  });

  const tl = gsap.timeline({ defaults: { ease: E.expo } });

  tl.set('.hero__media img', { scale: 1.18 })
    .to('.hero__media img', { scale: 1, duration: 2.4, ease: 'power2.out' }, 0)
    .from(lines, { yPercent: 116, duration: 1.4, stagger: 0.1 }, 0.1)
    .from('.hero__top > *', { opacity: 0, y: 16, duration: 1, stagger: 0.1 }, 0.35)
    .from('.hero__lede', { opacity: 0, y: 24, duration: 1.1 }, 0.55)
    .from('.hero__foot > *', { opacity: 0, y: 18, duration: 1, stagger: 0.1 }, 0.7)
    .from('.nav > *', { opacity: 0, y: -12, duration: 0.9, stagger: 0.07 }, 0.2);

  // The hero leaving is the first transition a visitor sees, so it does
  // more than slide: the type lifts and fades at a different rate to the
  // media, the wash cools (in the shader), and the foot leaves first so the
  // frame empties from the edges inward.
  gsap.timeline({
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 0.6 },
  })
    .to('.hero__mid', { yPercent: -18, opacity: 0.06, ease: 'none' }, 0)
    .to('.hero__top', { opacity: 0, y: -20, ease: 'none' }, 0)
    .to('.hero__media img, .hero__film', { yPercent: 12, scale: 1.06, ease: 'none' }, 0)
    .to('.hero__foot', { opacity: 0, y: 14, ease: 'none' }, 0);
}

/* ============================================================
   02 · MARQUEE — one belt, reacts to scroll velocity
   ============================================================ */
function marquee() {
  const track = document.querySelector('[data-marquee]');
  if (!track) return;
  const half = track.scrollWidth / 2;
  if (!half) return;

  const state = { x: 0, speed: 1 };
  gsap.ticker.add((time, delta) => {
    state.x -= (delta / 1000) * 54 * state.speed;
    if (state.x <= -half) state.x += half;
    if (state.x > 0) state.x -= half;
    track.style.transform = `translate3d(${state.x}px,0,0)`;
  });

  ScrollTrigger.create({
    trigger: '.marquee',
    start: 'top bottom',
    end: 'bottom top',
    onUpdate: (self) => {
      const v = gsap.utils.clamp(-1, 1, self.getVelocity() / 2400);
      const target = v < -0.02 ? -Math.min(4, Math.abs(v) * 4) : 1 + Math.min(3, Math.abs(v) * 3);
      state.speed += (target - state.speed) * 0.12;
    },
  });
}

/* ============================================================
   03 · SECTION HEADLINES — masked line reveals on scroll
   ============================================================ */
function headlines() {
  gsap.utils.toArray('[data-spread]').forEach((el) => {
    if (el.closest('.hero')) return; // hero owns its own timeline
    const lines = prepareLines(el);
    if (!lines.length) return;
    gsap.from(lines, {
      yPercent: 112,
      duration: 1.25,
      stagger: 0.08,
      ease: E.expo,
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });
}

/* ============================================================
   04 · STATEMENT — words ignite as you read
   ============================================================ */
function statement() {
  const para = document.querySelector('[data-words]');
  if (!para) return;

  const words = para.textContent.trim().split(/\s+/);
  para.textContent = '';
  words.forEach((word, i) => {
    const span = document.createElement('span');
    span.className = 'w';
    span.textContent = i < words.length - 1 ? `${word} ` : word;
    para.appendChild(span);
  });
  para.setAttribute('aria-label', words.join(' '));

  gsap.fromTo('.statement__text .w',
    { opacity: 0.16 },
    {
      opacity: 1,
      stagger: 0.4,
      ease: 'none',
      scrollTrigger: { trigger: para, start: 'top 82%', end: 'bottom 58%', scrub: 0.4 },
    });

  const fig = document.querySelector('.statement__fig img');
  if (fig) {
    gsap.fromTo(fig, { yPercent: -5 }, {
      yPercent: 5, ease: 'none',
      scrollTrigger: { trigger: '.statement__fig', start: 'top bottom', end: 'bottom top', scrub: 0.8 },
    });
  }
}

/* ============================================================
   05 · BOARD — pinned, rail slides sideways while the mega
        heading stays put; cards stagger on entry
   ============================================================ */
function board() {
  const section = document.querySelector('.board');
  const rail = document.querySelector('[data-rail]');
  if (!section || !rail) return;

  const mm = gsap.matchMedia();

  // pin only where there is room for a heading *and* a card rail; short
  // laptops get a plain collapsing column instead (see the max-height rule)
  mm.add('(min-width: 961px) and (min-height: 701px)', () => {
    const distance = () => Math.max(0, rail.scrollWidth - rail.clientWidth);

    const slide = gsap.to(rail, {
      x: () => -distance(),
      ease: 'none',
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: () => `+=${distance() + window.innerHeight * 0.6}`,
        pin: true,
        scrub: 0.7,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });

    // the slab card drifts against the rail so the field feels layered
    gsap.to('.card--slab h3', {
      xPercent: -12,
      ease: 'none',
      scrollTrigger: { trigger: section, start: 'top top', end: () => `+=${distance()}`, scrub: 1 },
    });

    return () => { slide.scrollTrigger && slide.scrollTrigger.kill(); };
  });

  // Cards rise with a slight rotation so the rail reads as dealt, not as a
  // list that faded in. The rotation is small enough to be felt, not seen.
  gsap.fromTo('.card',
    { y: 46, opacity: 0, rotate: 0.7, scale: 0.985 },
    {
      y: 0, opacity: 1, rotate: 0, scale: 1,
      duration: 1, stagger: { each: 0.075, from: 'start' }, ease: E.expo,
      scrollTrigger: { trigger: '.board', start: 'top 88%', once: true },
    });
}

/* ============================================================
   04b · GRAIN FIELD — a WebGL gradient behind the terracotta
        statement, so the colour moves and breathes instead of sitting
        flat. Reduced motion keeps the CSS field and never starts WebGL.
   ============================================================ */
function grain() {
  const host = document.querySelector('[data-grain]');
  if (!host || reduced) return;
  // the palette is the brand's own terra/brass range, from shadow to light
  grainient(host, {
    colors: ['#7E3A1E', '#A9522C', '#C86B3F', '#D98456', '#E7C77A'],
    angle: 118,
    flow: 0.95,
    scale: 1.15,
    silk: 0.45,
    grainAmount: 0.09,
    grainSize: 1.35,
    contrast: 1.04,
    saturation: 0.94,
    speed: 0.55,
    stir: 0.8,
    intro: true,
    dpr: 1.5,
  });
}

/* ============================================================
   04c · ASCII FIELD — GradientASCII on the quote plate. The brass
        section becomes a wall of counter type lit from below, with the
        quote carved out of it. Characters are slats and dots rather
        than a developer ramp; the ramp runs brass, not blue.
   ============================================================ */
function ascii() {
  const host = document.querySelector('[data-ascii]');
  if (!host) return;
  host.classList.add('ascii-host');
  // Reduced motion still gets the plate — the module renders one static frame
  // and never starts the clock, so the brass still has its texture. Only the
  // movement is dropped, not the material.
  // lightMode is not cosmetic here: the quote plate is brass with ink type,
  // so the field has to stay light and the glyphs have to be the dark
  // material. Running the component's dark default turns the section black
  // and takes the quote's contrast with it.
  gradientascii(host, {
    colors: ['#C9A45B', '#E0BE74', '#E7C77A', '#F2DFAE'],
    shape: 'horizon',
    characters: ' .:-=+*#%@',
    cellSize: 18,
    density: 0.55,
    glyphOpacity: 0.34,
    glow: 0.12,
    flicker: 0.1,
    softness: 0.45,
    scale: 1.25,
    flow: 0.7,
    speed: 0.5,
    gradientOpacity: 0.85,
    grain: 0.05,
    variation: 3,
    scrambleRadius: 0.12,
    clickEffect: 'wave',
    intro: true,
    lightMode: true,
    dpr: 1.5,
  });
}

/* ============================================================
   04d · TRANSITION BANDS — the seam between two colour sections,
        given a material.

        Nothing here knows what the colours are. Each band carries its own
        data-band-from / data-band-to names, the stylesheet turns those into
        CSS custom properties, and js/herofield.js reads them back. So a new
        band is three attributes in the HTML and nothing else.
   ============================================================ */
function bands() {
  document.querySelectorAll('[data-band]').forEach((host) => {
    const field = host.querySelector('[data-herofield]');
    if (!field) return;

    herofield(field, {
      dpr: 1.5,
      shimmer: 0.014,
      speed: 1,
      pointer: !reduced,
    });
  });
}

/* ============================================================
   05b · THE PULSE — numbers count up once, when the field arrives
   ============================================================ */
function pulse() {
  const section = document.querySelector('.pulse');
  if (!section) return;
  const numbers = gsap.utils.toArray('.pulse [data-count]');
  if (!numbers.length) return;

  numbers.forEach((el) => {
    const target = Number(el.dataset.count) || 0;
    const suffix = el.dataset.suffix || '';
    if (reduced) {
      el.textContent = target.toLocaleString('en-US') + suffix;
      return;
    }
    const state = { n: 0 };
    // The shipped number stays in the DOM until the field is actually
    // reached: zeroing it on load left "0" for crawlers, for reduced-data
    // browsers, and for anyone who lands on the page and never scrolls.
    gsap.to(state, {
      n: target,
      duration: 1.5,
      ease: 'power2.out',
      scrollTrigger: { trigger: section, start: 'top 76%', once: true },
      onStart() {
        el.textContent = '0' + suffix;
      },
      onUpdate() {
        el.textContent = Math.round(state.n).toLocaleString('en-US') + suffix;
      },
      onComplete() {
        el.textContent = target.toLocaleString('en-US') + suffix;
      },
      // a background tab throttles rAF; never leave a truncated number behind
      onInterrupt() {
        el.textContent = target.toLocaleString('en-US') + suffix;
      },
    });
  });

  // the lede rides up with the field, so the cut does not feel static
  if (!reduced) {
    gsap.from('.pulse__h, .pulse__note', {
      y: 30, opacity: 0, duration: 1.1, stagger: 0.12, ease: E.out,
      scrollTrigger: { trigger: section, start: 'top 72%', once: true },
    });
    gsap.from('.pulse__stat', {
      y: 26, opacity: 0, duration: 0.9, stagger: 0.08, ease: E.expo,
      scrollTrigger: { trigger: '.pulse__stats', start: 'top 86%', once: true },
    });
  }
}

/* ============================================================
   06 · FLAVOUR SWITCHER — colour field, word, note and price swap
   ============================================================ */
const FLAVOURS = CONTENT.flavours; // editable in /admin.html

function flavour() {
  const stage = document.querySelector('[data-flavour]');
  if (!stage) return;

  const word = stage.querySelector('[data-flavour-word]');
  const eng = stage.querySelector('[data-flavour-eng]');
  const note = stage.querySelector('[data-flavour-note]');
  const price = stage.querySelector('[data-flavour-price]');
  const img = stage.querySelector('[data-flavour-img]');
  const dots = gsap.utils.toArray('[data-flavour-list] button');

  let current = 0;
  let busy = false;

  // "Rozela" and "Vintage Angel" cannot share one font-size; measure and fit.
  function fitWord() {
    word.style.fontSize = '';
    const avail = stage.clientWidth - parseFloat(getComputedStyle(stage).paddingLeft) * 2;
    const natural = word.scrollWidth;
    if (!avail || !natural) return;
    if (natural > avail) {
      const base = parseFloat(getComputedStyle(word).fontSize);
      word.style.fontSize = `${Math.floor(base * (avail / natural) * 0.98)}px`;
    }
  }
  window.addEventListener('resize', fitWord);

  if (reduced) return; // leave the default flavour readable, no swapping

  const paint = (i, first) => {
    const f = FLAVOURS[i];
    if (!f) return;
    stage.style.background = f.field;
    stage.style.color = f.ink === 'ivory' ? '#F7F1E3' : '#0D1512';
    word.textContent = f.name;
    fitWord();
    eng.textContent = f.eng;
    note.textContent = f.note;
    price.textContent = f.price;
    dots.forEach((b, bi) => b.classList.toggle('is-live', bi === i));
    if (first) return;
    gsap.fromTo([word, eng, note], { yPercent: 26, opacity: 0 }, {
      yPercent: 0, opacity: 1, duration: 0.85, stagger: 0.05, ease: E.expo, overwrite: true,
    });
    if (img) {
      gsap.fromTo(img, { scale: 1.12, opacity: 0.5 }, {
        scale: 1, opacity: 0.85, duration: 1.1, ease: E.expo, overwrite: true,
      });
    }
  };

  paint(0, true);

  const go = (i) => {
    if (busy || i === current || !FLAVOURS[i]) return;
    busy = true;
    current = i;
    // collapse the old word upward, paint, bring the new one in
    gsap.to([word, eng, note], {
      yPercent: -22, opacity: 0, duration: 0.34, stagger: 0.03, ease: 'power2.in',
      onComplete: () => { paint(i, false); busy = false; },
    });
  };

  dots.forEach((btn, i) => btn.addEventListener('click', () => go(i)));

  // pointer position nudges the word — the field feels alive under the cursor
  const xTo = gsap.quickTo(word, 'x', { duration: 1.1, ease: 'power3' });
  const yTo = gsap.quickTo(word, 'y', { duration: 1.1, ease: 'power3' });
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    xTo(((e.clientX - r.left) / r.width - 0.5) * 34);
    yTo(((e.clientY - r.top) / r.height - 0.5) * 22);
  });
  stage.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
}

/* ============================================================
   07 · RANGE — horizontal photos, desktop only
   ============================================================ */
function range() {
  const section = document.querySelector('.range');
  const track = document.querySelector('[data-range-track]');
  if (!section || !track) return;

  const mm = gsap.matchMedia();
  mm.add('(min-width: 961px)', () => {
    const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);

    const tween = gsap.to(track, {
      x: () => -distance(),
      ease: 'none',
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: () => `+=${distance() + window.innerHeight * 0.4}`,
        pin: true,
        scrub: 0.8,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });

    gsap.utils.toArray('.panel--shot img').forEach((img) => {
      gsap.fromTo(img, { scale: 1.16, xPercent: 4 }, {
        scale: 1, xPercent: 0, ease: 'none',
        scrollTrigger: { trigger: img, containerAnimation: tween, start: 'left right', end: 'right left', scrub: 0.8 },
      });
    });
  });
}

/* ============================================================
   08 · CHROME
   ============================================================ */
function chrome() {
  const bar = document.querySelector('.scroll-progress i');
  if (bar) {
    gsap.to(bar, {
      scaleX: 1, ease: 'none',
      scrollTrigger: { trigger: document.documentElement, start: 'top top', end: 'bottom bottom', scrub: 0.3 },
    });
  }

  // The page fades out before an internal navigation, so a click never
  // lands as a hard cut. External links and modified clicks are untouched.
  const fade = document.createElement('div');
  fade.className = 'page-veil';
  fade.setAttribute('aria-hidden', 'true');
  document.body.appendChild(fade);

  // A restored page (Back / Forward) carries its frozen DOM back with it,
  // veil and all. CSS already fades the veil out on its own, but a restored
  // page also needs the class gone so the element cannot be re-animated by
  // anything that follows, and so scroll-driven styling starts clean.
  const clearVeil = () => fade.classList.remove('is-on');
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) clearVeil();
  });
  // A page that finished unloading normally starts hidden; drop the class
  // as soon as the page is actually shown again from the bfcache path.
  window.addEventListener('pagehide', clearVeil);

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
    const url = new URL(href, location.href);
    if (url.origin !== location.origin) return;
    if (reduced) return;
    e.preventDefault();
    fade.classList.remove('is-on');
    // restart the CSS animation so a second click still gets a full pass
    void fade.offsetWidth;
    fade.classList.add('is-on');
    setTimeout(() => { location.href = url.href; }, 380);
  });

  const nav = document.getElementById('nav');
  let last = 0;
  if (!nav) return;
  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => {
      const y = self.scroll();
      nav.style.transform = y > last && y > 280 ? 'translateY(-110%)' : 'translateY(0)';
      nav.classList.toggle('is-solid', y > window.innerHeight * 0.55);
      last = y;
    },
  });
}

/* ============================================================ */
function boot() {
  gsap.config({ nullTargetWarn: false });
  // The hero timeline starts with the splash, not under it — otherwise the
  // headline has already finished arriving by the time the page is visible.
  const start = () => {
    hero();
    marquee();
    quote(CONTENT); // compose the field first: headlines() reveals its rows
    headlines();
    statement();
    board();
    flavour();
    range();
    pulse();
    bands();
    chrome();
    // LAST: both canvas modules insert a canvas into their section, and any
    // module that reads container.textContent must have run before they do
    ascii();
    grain();
    ScrollTrigger.refresh();
  };
  splash().then(start);

  if (reduced) {
    root.classList.add('reduced');
    document.querySelectorAll('[data-reveal],.card,.w').forEach((el) => {
      el.style.opacity = 1; el.style.transform = 'none';
    });
    document.querySelectorAll('.ln').forEach((ln) => {
      const inner = ln.firstElementChild;
      if (inner) inner.style.transform = 'none';
    });
    // still build the content and the pinned sections: reduced motion turns
    // the tweens off inside each module, it does not remove the layout
  }
  window.addEventListener('load', () => ScrollTrigger.refresh());
  let raf;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => ScrollTrigger.refresh());
  });
}

const start = () => boot();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
  start();
}
