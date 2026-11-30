/* ============================================================
   Transition bands — a WebGL field in the seam where one colour
   section becomes the next.

   This started as a wash over the hero photograph and that was wrong:
   it sat on top of the picture and made it worse. A hero photograph is
   the strongest thing on the page and nothing should be drawn over it.
   The right place for a moving field is the seam — where ink becomes
   terra, where brass becomes ink — because that seam is currently a hard
   cut and has no material of its own.

   So the field is a band a few hundred pixels tall, sitting between two
   sections, painted with both sections' colours. It is scroll-aware: the
   band responds to how far it has travelled through the viewport, so the
   cut resolves as you pass it rather than snapping.

   It is deliberately quiet. A transition band earns its place by making
   the next section feel entered, not by being looked at.
   ============================================================ */

const VERTEX = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;

uniform vec2  uResolution;
uniform float uTime;
uniform float uProgress;   // 0 as the band enters, 1 as it leaves
uniform vec2  uPointer;    // -1..1, eased on the CPU
uniform float uShimmer;
uniform float uDpr;
uniform vec3  uFrom;       // the section above
uniform vec3  uTo;         // the section below
uniform vec3  uAccent;     // the warm note that rides the seam

out vec4 outColor;

float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;

  // The vertical direction is the transition itself: top is the section
  // leaving, bottom is the section arriving.
  //
  // gl_FragCoord.y is 0 at the BOTTOM of the framebuffer, not the top. Flip
  // it before anything else uses it — without this the whole band renders
  // upside-down: the destination colour ends up above the seam, so the
  // section below hard-cuts into the leaving colour with brass in between.
  float t = 1.0 - uv.y;

  // Two slow octaves give the boundary an organic edge instead of a ruler
  // line. The pointer nudges the sample point, so the seam breathes toward
  // the cursor without ever tracking it.
  // Sampling is stretched across x and squashed on y: the band is a wide,
  // short strip, so a square noise field reads as big blobs. This makes the
  // contour read as a grain of paper rather than a weather map.
  vec2 p = vec2(uv.x * 7.5, uv.y * 0.65);
  p += uPointer * 0.05;
  float warp =
    noise(p + vec2(uTime * 0.05, uTime * 0.03)) * 0.62 +
    noise(p * 2.1 - vec2(uTime * 0.04, 0.0)) * 0.38;

  // Progress pushes the midpoint through the band as you scroll, so the
  // colour change happens *during* the pass, not before it.
  float mid = mix(0.72, 0.26, smoothstep(0.0, 1.0, uProgress));
  float edge = t - mid + (warp - 0.5) * 0.13;
  float w = mix(0.085, 0.165, warp);

  float blend = smoothstep(-w, w, edge);

  vec3 color = mix(uFrom, uTo, blend);

  // A warm hairline where the two fields meet. This is the whole point of
  // the band: it feels like light spilling out of the seam.
  float seam = exp(-pow(edge / 0.034, 2.0));
  color = mix(color, uAccent, seam * 0.50);

  // Fine grain so the ramp never bands on an 8-bit screen.
  color += (hash12(gl_FragCoord.xy + uTime * 41.0) - 0.5) * uShimmer / max(uDpr, 1.0);

  // The band has to hand off cleanly to the two flat sections above and
  // below it, or the seam just gets moved. Force the ends to exact colour.
  color = mix(uFrom, color, smoothstep(0.0, 0.10, t));
  color = mix(color, uTo, smoothstep(0.90, 1.0, t));

  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const hexToRgb = (hex) => {
  const h = String(hex).replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, '$1$1') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const compile = (gl, type, src) => {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  return sh;
};

const build = (gl) => {
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const uniforms = {};
  const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(program, i);
    if (!info) continue;
    const name = info.name.replace(/\[0\]$/, '');
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
};

/* The CSS twin of the shader: same two colours, same soft midpoint. Used
   when WebGL2 is missing, when the program will not link, when the context
   is lost, and as the base paint before the first frame arrives. */
const fallbackCss = (from, to, accent) =>
  [
    `linear-gradient(180deg, ${from} 0%, ${from} 8%, ${accent}66 48%, ${to} 92%, ${to} 100%)`,
    `radial-gradient(60% 120% at 50% 50%, ${accent}40, transparent 70%)`,
  ].join(',');

export function herofield(container, options = {}) {
  if (!container) return () => {};

  /* The palette lives in the stylesheet, next to the CSS twin that paints
     the same two colours when this module cannot run. Reading it back means
     there is exactly one place a band's colours are written down — add a
     band to the HTML, get the material for free. */
  const host = (container.closest && container.closest('[data-band]')) || container;
  const readVar = (el, name) => {
    if (!el) return '';
    try {
      const inline = el.style && el.style.getPropertyValue(name);
      if (inline) return inline.trim();
      if (typeof window.getComputedStyle !== 'function') return '';
      return (window.getComputedStyle(el).getPropertyValue(name) || '').trim();
    } catch (e) {
      return '';
    }
  };
  /* Two layers of lookup, so a band cannot silently turn the wrong colour:
       1. --band-from-fallback / --band-to-fallback / --band-accent-fallback,
          which the stylesheet derives from the band's data attributes and
          which the CSS twin paints with too;
       2. if those are missing (a colour name nobody wrote a rule for), the
          root token of the same name, i.e. data-band-to="roselle" -> --roselle.
     Only if both miss do the defaults below apply. */
  const role = (kind, name) => {
    const viaBand = readVar(host, `--band-${kind}-fallback`);
    if (viaBand) return viaBand;
    if (name) {
      const viaToken = readVar(document.documentElement, `--${name}`);
      if (viaToken) return viaToken;
    }
    return '';
  };
  const fromName = host && host.dataset ? host.dataset.bandFrom : '';
  const toName = host && host.dataset ? host.dataset.bandTo : '';

  const {
    dpr = 1.5,
    shimmer = 0.014,
    speed = 1,
    from = role('from', fromName) || '#0D1512',
    to = role('to', toName) || '#C86B3F',
    accent = role('accent', toName) || '#C9A45B',
    pointer = true,
  } = options;

  const cssFallback = fallbackCss(from, to, accent);
  container.style.backgroundImage = cssFallback;

  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reduced) {
    // No canvas at all: the CSS twin is the finished state, not a stand-in.
    return () => {
      container.style.backgroundImage = '';
    };
  }

  const canvas = document.createElement('canvas');
  canvas.className = 'field__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  container.insertBefore(canvas, container.firstChild);

  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  });

  if (!gl) {
    canvas.remove();
    return () => {
      container.style.backgroundImage = '';
    };
  }

  const built = build(gl);
  if (!built) {
    canvas.remove();
    return () => {
      container.style.backgroundImage = '';
    };
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const fromRgb = hexToRgb(from);
  const toRgb = hexToRgb(to);
  const accentRgb = hexToRgb(accent);

  const size = { w: 1, h: 1, r: 1 };
  let progress = 0;
  let progressEased = 0;
  let progressTarget = 0;
  let pointerX = 0;
  let pointerY = 0;
  let pointerEX = 0;
  let pointerEY = 0;
  let time = 0;
  let raf = 0;
  let last = 0;
  let visible = false;
  let disposed = false;

  const resize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const r = Math.min(dpr || window.devicePixelRatio || 1, 2);
    if (size.w === w && size.h === h && size.r === r) return;
    size.w = w;
    size.h = h;
    size.r = r;
    canvas.width = Math.max(1, Math.round(w * r));
    canvas.height = Math.max(1, Math.round(h * r));
    gl.viewport(0, 0, canvas.width, canvas.height);
    draw();
  };

  function draw() {
    const u = built.uniforms;
    gl.useProgram(built.program);
    gl.uniform2f(u.uResolution, canvas.width, canvas.height);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uProgress, progressEased);
    gl.uniform2f(u.uPointer, pointerEX, pointerEY);
    gl.uniform1f(u.uShimmer, shimmer);
    gl.uniform1f(u.uDpr, size.r);
    gl.uniform3f(u.uFrom, fromRgb[0], fromRgb[1], fromRgb[2]);
    gl.uniform3f(u.uTo, toRgb[0], toRgb[1], toRgb[2]);
    gl.uniform3f(u.uAccent, accentRgb[0], accentRgb[1], accentRgb[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const frame = (now) => {
    raf = 0;
    if (disposed || !visible || document.hidden) return;
    const dt = last ? clamp((now - last) / 1000, 0.001, 0.05) : 1 / 60;
    last = now;

    time += dt * speed;
    progressEased += (progressTarget - progressEased) * Math.min(1, dt * 5);
    pointerEX += (pointerX - pointerEX) * Math.min(1, dt * 2.6);
    pointerEY += (pointerY - pointerEY) * Math.min(1, dt * 2.6);

    draw();
    raf = requestAnimationFrame(frame);
  };

  const wake = () => {
    if (!raf && !disposed && visible && !document.hidden && !reduced) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  };

  // Measure the band itself, not the inner field. They are the same box
  // today, but measuring the outer element is the one that survives someone
  // later adding padding to the seam.
  const measured = host;

  const onScroll = () => {
    const rect = measured.getBoundingClientRect();
    const vh = window.innerHeight || 1;
    // 0 when the band's top reaches the bottom of the viewport, 1 when its
    // bottom has passed the top. That is exactly the window in which the
    // visitor is looking at the seam.
    const span = vh + rect.height;
    progressTarget = clamp((vh - rect.top) / span, 0, 1);
    wake();
  };

  const onPointer = (e) => {
    const rect = measured.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    if (x < -1 || x > 1 || y < -1 || y > 1) return;
    pointerX = clamp(x, -1, 1);
    pointerY = clamp(-y, -1, 1);
  };

  const onLost = (e) => {
    e.preventDefault();
    // The CSS twin was never removed, so the band simply stops moving.
    canvas.style.display = 'none';
  };

  const onContextRestored = () => {
    canvas.style.display = '';
    resize();
    onScroll();
  };

  const ro = window.ResizeObserver ? new window.ResizeObserver(resize) : null;
  if (ro) ro.observe(container);
  else window.addEventListener('resize', resize);

  const io = window.IntersectionObserver
    ? new window.IntersectionObserver((entries) => {
        visible = entries.some((e) => e.isIntersecting);
        if (visible) {
          onScroll();
          wake();
        }
      })
    : null;
  if (io) io.observe(container);

  canvas.addEventListener('webglcontextlost', onLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);
  window.addEventListener('scroll', onScroll, { passive: true });
  if (pointer) window.addEventListener('pointermove', onPointer, { passive: true });

  const onVis = () => {
    last = 0;
    wake();
  };
  document.addEventListener('visibilitychange', onVis);

  resize();
  onScroll();

  // If the band is already on screen at load (a short page, a deep link),
  // IntersectionObserver fires immediately. Otherwise stay idle.
  if (!io) {
    visible = true;
    wake();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    if (ro) ro.disconnect();
    else window.removeEventListener('resize', resize);
    if (io) io.disconnect();
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onContextRestored);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('pointermove', onPointer);
    document.removeEventListener('visibilitychange', onVis);
    gl.deleteProgram(built.program);
    gl.deleteVertexArray(vao);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  }

  return dispose;
}

export default herofield;
