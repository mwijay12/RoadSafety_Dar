/* ============================================================
   Hero field — a WebGL material sitting on top of the hero photograph.

   The photograph is the picture; this is the light on it. A slow brass
   and terracotta wash drifts across the frame, and it is *scroll-aware*:
   as the hero leaves, the wash tightens, warms and thins out, so the
   first screen doesn't just slide away — it changes state.

   Why a shader and not a gradient: the thing that reads as "expensive"
   is that the colour has a shape you can't quite name, and that it moves
   slower than the content. A CSS gradient can do neither.

   Guards, all of them real:
   - no WebGL2 / shaders won't link  -> container keeps its CSS wash
   - prefers-reduced-motion          -> one static frame, no clock
   - offscreen                       -> no frames at all
   - tab hidden                      -> no frames at all
   - context lost                    -> falls back instead of going black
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
uniform float uScroll;     // 0 at the top of the hero, 1 when it has left
uniform vec2  uPointer;    // -1..1, already eased on the CPU
uniform float uIntro;      // 0..1 reveal on arrival
uniform float uShimmer;    // how much fine grain rides along
uniform float uWarm;       // 0 cool, 1 warm — pushed by scroll
uniform float uDpr;

out vec4 outColor;

// --- palette -------------------------------------------------------------
const vec3 INK    = vec3(0.051, 0.082, 0.071);
const vec3 OLIVE  = vec3(0.075, 0.114, 0.098);
const vec3 TERRA  = vec3(0.784, 0.420, 0.247);
const vec3 BRASS  = vec3(0.788, 0.643, 0.357);
const vec3 BRIGHT = vec3(0.906, 0.780, 0.478);

// --- small helpers -------------------------------------------------------
float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// three octaves is enough: the fourth only added aliasing on phones
float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    v += amp * noise(p);
    p *= 2.03;
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 p = (uv - 0.5) * vec2(uResolution.x / uResolution.y, 1.0);

  // The wash sits higher and wider at rest, then collapses toward the
  // centre as the hero scrolls away. uScroll is eased on the CPU.
  float drift = uTime * 0.045;
  vec2 q = p * mix(1.15, 2.1, uScroll);
  q += uPointer * mix(0.10, 0.03, uScroll);

  float a = fbm(q * 1.7 + vec2(drift, drift * 0.7));
  float b = fbm(q * 2.9 - vec2(drift * 0.8, drift * 1.3) + a * 0.9);
  float body = a * 0.65 + b * 0.55;

  // A soft band of light low in the frame, where the brass counter sits in
  // the photograph, so the shader agrees with the picture underneath.
  float bandY = mix(0.30, 0.16, uScroll);
  float band = exp(-pow((uv.y - bandY) / mix(0.26, 0.14, uScroll), 2.0));
  body += band * mix(0.30, 0.14, uScroll);

  body = smoothstep(mix(0.18, 0.34, uScroll), 1.0, body);

  vec3 warm = mix(TERRA, BRASS, smoothstep(0.25, 0.85, body));
  warm = mix(warm, BRIGHT, smoothstep(0.72, 1.0, body) * 0.55);
  vec3 base = mix(INK, OLIVE, smoothstep(0.0, 0.55, uv.y));
  vec3 color = mix(base, warm, body * mix(0.72, 0.42, uScroll));

  // The reveal: a warm sweep from the bottom on arrival. Never a fade from
  // black — the photograph is already there; this is light arriving on it.
  float sweep = smoothstep(0.0, 1.0, uIntro * 1.6 - (1.0 - uv.y) * 0.55);
  color = mix(base, color, sweep);

  // Scroll also cools the whole field slightly, so leaving the hero feels
  // like the light changing rather than the page scrolling.
  color = mix(color, color * vec3(0.88, 0.94, 1.02), uScroll * 0.22);

  // Film grain, priced per pixel so it never looks like banding.
  float g = hash12(gl_FragCoord.xy + uTime * 37.0) - 0.5;
  color += g * uShimmer / max(uDpr, 1.0);

  // Vignette: holds the headline's corner dark and stops the wash from
  // flattening the photograph's own light.
  float vig = 1.0 - 0.42 * pow(length(p * vec2(0.82, 0.95)), 2.4);
  color *= clamp(vig, 0.0, 1.0);

  // Alpha, not mix-blend-mode. The layer is light on glass: where the wash
  // is dim it must be transparent so the photograph reads through, and this
  // composites identically in every browser. A CSS screen blend looked the
  // same in Chrome and differed in Safari, which is not a trade worth making.
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  float alpha = clamp(smoothstep(0.02, 0.46, luma) * sweep * mix(1.0, 0.72, uScroll), 0.0, 0.94);

  outColor = vec4(clamp(color, 0.0, 1.0) * alpha, alpha);
}`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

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

const FALLBACK = [
  'radial-gradient(120% 85% at 40% 78%, rgba(231,199,122,.30), transparent 62%)',
  'radial-gradient(95% 70% at 72% 34%, rgba(200,107,63,.34), transparent 68%)',
  'linear-gradient(178deg, rgba(13,21,18,.35) 0%, rgba(13,21,18,.10) 46%, rgba(19,29,25,.55) 100%)',
].join(',');

export function herofield(container, options = {}) {
  if (!container) return () => {};

  const {
    dpr = 1.5,
    shimmer = 0.030,
    speed = 1,
    intro = true,
    scrollTarget = '.hero',
    pointer = true,
  } = options;

  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const canvas = document.createElement('canvas');
  canvas.className = 'herofield__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  container.insertBefore(canvas, container.firstChild);

  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
  });

  const paintFallback = () => {
    container.style.backgroundImage = FALLBACK;
    canvas.remove();
  };

  if (!gl) {
    paintFallback();
    return () => {
      container.style.backgroundImage = '';
    };
  }

  const built = build(gl);
  if (!built) {
    paintFallback();
    return () => {
      container.style.backgroundImage = '';
    };
  }

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.clearColor(0, 0, 0, 0);

  const size = { w: 1, h: 1, r: 1 };
  let scroll = 0;
  let scrollEased = 0;
  let targetScroll = 0;
  let pointerX = 0;
  let pointerY = 0;
  let pointerEX = 0;
  let pointerEY = 0;
  let introClock = intro && !reduced ? 0 : 1;
  let time = 0;
  let raf = 0;
  let last = 0;
  let visible = true;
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
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(built.program);
    gl.uniform2f(u.uResolution, canvas.width, canvas.height);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uScroll, scrollEased);
    gl.uniform2f(u.uPointer, pointerEX, pointerEY);
    gl.uniform1f(u.uIntro, introClock);
    gl.uniform1f(u.uShimmer, shimmer);
    gl.uniform1f(u.uWarm, scrollEased);
    gl.uniform1f(u.uDpr, size.r);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const frame = (now) => {
    raf = 0;
    if (disposed || !visible || document.hidden) return;
    const dt = last ? clamp((now - last) / 1000, 0.001, 0.05) : 1 / 60;
    last = now;

    if (!reduced) time += dt * speed;
    if (introClock < 1) introClock = Math.min(1, introClock + dt / 1.6);

    // easing here rather than in the shader: the pointer should feel like it
    // has weight, and a lerp on the CPU is cheaper than the extra uniforms
    scrollEased += (targetScroll - scrollEased) * Math.min(1, dt * 6);
    pointerEX += (pointerX - pointerEX) * Math.min(1, dt * 3.2);
    pointerEY += (pointerY - pointerEY) * Math.min(1, dt * 3.2);

    draw();

    // keep running while the hero is still settling; otherwise rest
    const moving =
      !reduced ||
      introClock < 1 ||
      Math.abs(targetScroll - scrollEased) > 0.001 ||
      Math.abs(pointerX - pointerEX) > 0.002 ||
      Math.abs(pointerY - pointerEY) > 0.002;
    if (moving || !reduced) raf = requestAnimationFrame(frame);
    else last = 0;
  };

  const wake = () => {
    if (!raf && !disposed && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };

  const onScroll = () => {
    const el = document.querySelector(scrollTarget);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const span = Math.max(1, rect.height);
    targetScroll = clamp(-rect.top / span, 0, 1);
    wake();
  };

  const onPointer = (e) => {
    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    if (x < -1 || x > 1 || y < -1 || y > 1) return;
    pointerX = clamp(x, -1, 1);
    pointerY = clamp(-y, -1, 1);
    wake();
  };

  const onLost = (e) => {
    e.preventDefault();
    paintFallback();
  };

  const ro = window.ResizeObserver ? new window.ResizeObserver(resize) : null;
  if (ro) ro.observe(container);
  else window.addEventListener('resize', resize);

  const io = window.IntersectionObserver
    ? new window.IntersectionObserver((entries) => {
        visible = entries.some((e) => e.isIntersecting);
        if (visible) {
          last = 0;
          wake();
        }
      })
    : null;
  if (io) io.observe(container);

  canvas.addEventListener('webglcontextlost', onLost, false);
  window.addEventListener('scroll', onScroll, { passive: true });
  if (pointer && !reduced) window.addEventListener('pointermove', onPointer, { passive: true });
  document.addEventListener('visibilitychange', wake);
  document.addEventListener('visibilitychange', () => {
    last = 0;
    wake();
  });

  resize();
  onScroll();
  wake();

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    if (ro) ro.disconnect();
    else window.removeEventListener('resize', resize);
    if (io) io.disconnect();
    canvas.removeEventListener('webglcontextlost', onLost);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('pointermove', onPointer);
    document.removeEventListener('visibilitychange', wake);
    gl.deleteProgram(built.program);
    gl.deleteVertexArray(vao);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  }

  return dispose;
}

export default herofield;
