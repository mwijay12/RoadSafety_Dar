#!/usr/bin/env node
/* ============================================================
   Pre-render the content-driven markup into the HTML files.

   The site has to survive with JS off, so the board rail, the flavour
   dots and the full menu are real markup rather than empty divs that
   only exist once a module runs. That creates one risk: the HTML drifts
   from js/content.js DEFAULTS and the no-JS page quietly lies about
   prices.

   This script closes that gap. It reads the same DEFAULTS the site
   reads, regenerates the three blocks, and rewrites them in place.
   Run it after editing js/content.js:

       node scripts/prerender.mjs

   Idempotent, and it refuses to run if a marker is missing — a broken
   edit fails loudly here rather than silently on the live site.
   ============================================================ */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const PHOTO_SRC = 'assets/img/range-labelled.jpg';
const PHOTO_ALT =
  'Five bottles of cold-pressed juice with Vintage Juice Point labels against a terracotta wall';

function boardRail(c) {
  const cards = c.cards.slice();
  cards.splice(Math.min(3, cards.length), 0, { kind: 'photo' });
  const rows = cards.map((d) => {
    if (d.kind === 'photo') {
      return `        <article class="card card--photo">
          <img src="${PHOTO_SRC}" alt="${esc(PHOTO_ALT)}" loading="lazy" />
        </article>`;
    }
    const cls = `card${d.kind === 'slab' ? ' card--slab' : ''}`;
    const parts = [
      `          <span class="card__n">${esc(d.n)}</span>`,
      `          <h3>${esc(d.name)}</h3>`,
    ];
    if (d.sub) parts.push(`          <p class="card__sub">${esc(d.sub)}</p>`);
    if (d.copy) parts.push(`          <p class="card__copy">${esc(d.copy)}</p>`);
    if (d.price) parts.push(`          <span class="card__price">${esc(d.price)}</span>`);
    return `        <article class="${cls}">\n${parts.join('\n')}\n        </article>`;
  });

  rows.push(`        <article class="card card--end">
          <p class="kicker">All 22 blends</p>
          <a class="giant-link" href="menu.html" aria-label="Read the full menu"><span class="ln">Read </span><span class="ln">the </span><span class="ln">menu</span><svg viewBox="0 0 24 12" aria-hidden="true"><path d="M0 6h22M17 1l5 5-5 5"/></svg></a>
        </article>`);
  return rows.join('\n');
}

function flavourDots(c) {
  return c.flavours
    .map((f, i) => {
      const live = i === 0 ? ' class="is-live"' : '';
      return `          <li><button type="button" data-go="${i}"${live} aria-label="${esc(f.name)}" style="--dot:${esc(f.field)}"><i></i></button></li>`;
    })
    .join('\n');
}

function menuSheet(c) {
  return c.menu
    .map((cat) => {
      const rows = cat.items
        .map((it) => {
          const en = it.english ? ` / ${esc(it.english)}` : '';
          return `      <div class="print-item">
        <div>
          <h3>${esc(it.name)}${en}</h3>
          <div class="ingredients">${esc(cat.subtitle)}</div>
        </div>
        <div class="price">${esc(it.price)}</div>
      </div>`;
        })
        .join('\n');
      return `    <section class="print-category">
      <h2>${esc(cat.title)}</h2>
      <div class="ingredients">${esc(cat.subtitle)}</div>
${rows}
    </section>`;
    })
    .join('\n');
}

/** Replace the contents of an element, located by its exact opening tag. */
function swap(file, openTag, closeTag, body) {
  const full = path.join(ROOT, file);
  const src = fs.readFileSync(full, 'utf8');
  const start = src.indexOf(openTag);
  if (start === -1) throw new Error(`${file}: opening marker not found: ${openTag}`);
  const bodyStart = start + openTag.length;
  // find the matching close by depth, so nested divs cannot cut it short
  const token = /<(\/?)(div|ol|section)\b/g;
  token.lastIndex = bodyStart;
  let depth = 1;
  let end = -1;
  let m;
  while ((m = token.exec(src))) {
    if (m[1]) depth -= 1;
    else depth += 1;
    if (depth === 0) {
      end = m.index;
      break;
    }
  }
  if (end === -1) throw new Error(`${file}: could not find the end of ${openTag}`);
  const next = src.slice(0, bodyStart) + '\n' + body + '\n' + src.slice(end).replace(/^\s*/, '');
  if (next === src) {
    console.log(`  ${file}: already current`);
    return false;
  }
  fs.writeFileSync(full, next);
  console.log(`  ${file}: updated`);
  return true;
}

const { DEFAULTS } = await import(pathToFileURL(path.join(ROOT, 'js/content.js')).href);

const checkOnly = process.argv.includes('--check');

console.log(checkOnly ? 'Checking pre-rendered markup' : 'Pre-rendering content markup');
const jobs = [
  ['index.html', '<div class="board__rail" data-rail>', '</div>', boardRail(DEFAULTS)],
  ['index.html', '<ol class="flavour__dots" data-flavour-list>', '</ol>', flavourDots(DEFAULTS)],
  ['menu.html', '<div class="print-columns" id="menu-cats">', '</div>', menuSheet(DEFAULTS)],
];

if (checkOnly) {
  // Rewrite into memory only, and fail if anything would change. This is the
  // guard for CI: it catches "someone edited content.js and forgot to
  // regenerate" before a stale price ships in the no-JS markup.
  let stale = 0;
  const before = new Map();
  for (const [file] of jobs) before.set(file, fs.readFileSync(path.join(ROOT, file), 'utf8'));
  for (const [file, open, close, body] of jobs) swap(file, open, close, body);
  for (const [file] of jobs) {
    const now = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (now !== before.get(file)) {
      fs.writeFileSync(path.join(ROOT, file), before.get(file));
      console.error(`  STALE: ${file} does not match js/content.js`);
      stale += 1;
    }
  }
  if (stale) {
    console.error('Run `node scripts/prerender.mjs` and commit the result.');
    process.exit(1);
  }
  console.log('All pre-rendered blocks are current.');
  process.exit(0);
}

for (const job of jobs) swap(...job);
console.log('Done.');
