// Builds the website from README.md. No dependencies: node site/build.mjs [output folder]
// README.md stays the only place where tools are added or edited.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = process.env.SITE_URL || 'http://seo-tools.writeup-db.com/';
const REPO = 'https://github.com/touhidshaikh/awesome-seo-tools-techniques';
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const out = resolve(process.argv[2] || root);
const read = f => readFileSync(join(here, f), 'utf8');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Same anchors that GitHub makes, so existing deep links keep working
const slug = s => s.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s/g, '-');
const key = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const cleanUrl = u => u.replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/$/, '').toLowerCase();
const hash = s => { let h = 5381; for (const c of s) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36); };

/* ---------- read the README ---------- */
const SKIP = /description|why we built|table of contents|contribution|contact/i;
const cats = [], tools = [];
let cat = null;
for (const line of readFileSync(join(root, 'README.md'), 'utf8').split('\n')) {
  const h = line.match(/^##\s+(.+)/);
  if (h) {
    cat = SKIP.test(h[1]) ? null : { name: h[1].trim(), slug: slug(h[1].trim()), intro: '' };
    if (cat) cats.push(cat);
    continue;
  }
  if (!cat || !line.trim() || /^(---|>)/.test(line)) continue;
  const m = line.match(/^[-*]\s+(\p{RI}\p{RI})?\s*\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)\s*[-–:]?\s*(.*)$/u);
  if (!m) {
    if (/^[-*]\s+.*\]\(/.test(line)) console.warn('Skipped, check the format: ' + line);
    else if (!/^[-*]/.test(line)) cat.intro ||= line.trim();
    continue;
  }
  const [, flag, name, url, desc] = m;
  // A browser extension is a different thing from the website of the same name
  const ext = cat.slug === 'seo-browser-extensions';
  const same = tools.find(t => t.ext === ext && (key(t.name) === key(name) || cleanUrl(t.url) === cleanUrl(url)));
  if (same) { if (!same.cats.includes(cat)) same.cats.push(cat); continue; }
  const tags = [];
  if (/\bfree\b/i.test(desc)) tags.push('free');
  if (/open[- ]source/i.test(desc)) tags.push('open-source');
  if (/\bAI\b|GPT/.test(name + ' ' + desc)) tags.push('ai');
  if (ext) tags.push('extension');
  tools.push({ id: hash(cleanUrl(url)), name, url, desc: desc.trim(), cats: [cat], tags, ext,
    lang: flag === '🇧🇷' ? 'Portuguese' : '' });
}
if (tools.length < 20) throw new Error('Only ' + tools.length + ' tools found in README.md. Has its format changed?');
if (new Set(tools.map(t => t.id)).size !== tools.length) throw new Error('Two tools share an id');

/* ---------- write the HTML ---------- */
const TAGS = { free: 'Free', 'open-source': 'Open source', ai: 'AI', extension: 'Browser extension' };
const inCat = c => tools.filter(t => t.cats.includes(c));
const item = t => {
  const host = new URL(t.url).hostname.replace(/^www\./, '');
  const also = t.cats.slice(1).map(c => `<a href="#${c.slug}">${esc(c.name)}</a>`).join(', ');
  return `<li class="tool" id="t-${t.id}" data-cats="${t.cats.map(c => c.slug).join(' ')}" data-tags="${t.tags.join(' ')}">
<a class="go" href="${esc(t.url)}" target="_blank" rel="noopener"><span class="host">${esc(host)}</span><span class="name">${esc(t.name)}</span></a>
<p>${esc(t.desc)}</p>
<div class="meta">${t.tags.map(x => `<span class="tag">${TAGS[x]}</span>`).join('')}${t.lang ? `<span class="tag">In ${t.lang}</span>` : ''}${also ? `<span class="also">Also in ${also}</span>` : ''}</div>
<button class="save" type="button" aria-pressed="false" aria-label="Save ${esc(t.name)}">Save</button></li>`;
};
const wall = cats.map(c => `<button type="button" class="cat" data-cat="${c.slug}" aria-pressed="false"><span class="cn">${esc(c.name)}</span><span class="cells" aria-hidden="true">${inCat(c).map(t => `<i data-t="${t.id}"></i>`).join('')}</span><span class="ct">${inCat(c).length}</span></button>`).join('\n');
const list = cats.map(c => {
  const own = tools.filter(t => t.cats[0] === c);
  const moved = inCat(c).filter(t => t.cats[0] !== c);
  return `<section class="group" id="${c.slug}"><h2>${esc(c.name)}</h2>${c.intro ? `<p class="intro">${esc(c.intro)}</p>` : ''}
<ul class="tools">${own.map(item).join('\n')}</ul>${moved.length ? `<p class="moved">Listed above and also useful here: ${moved.map(t => `<a href="#t-${t.id}">${esc(t.name)}</a>`).join(', ')}</p>` : ''}</section>`;
}).join('\n');

const n = tools.length;
const description = `Search ${n} SEO tools in ${cats.length} categories, from keyword research to site audits. Save your own stack, preview search snippets, check a page and build robots.txt.`;
const ld = {
  '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'SEO Awesome Tools and Techniques', url: SITE, description,
  mainEntity: { '@type': 'ItemList', numberOfItems: n, itemListElement: tools.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: t.url })) },
};
const fill = {
  N: n, CATS: cats.length, SITE, REPO, DESCRIPTION: esc(description), WALL: wall, LIST: list,
  OPTIONS: cats.map(c => `<option>${esc(c.name)}</option>`).join(''),
  JSONLD: JSON.stringify(ld).replace(/</g, '\\u003c'),
  CSS: read('style.css'), JS: read('app.js').replace('__SITE__', SITE),
};
const html = read('template.html').replace(/\{\{(\w+)\}\}/g, (m, k) => { if (!(k in fill)) throw new Error('Unknown ' + m); return fill[k]; });

mkdirSync(out, { recursive: true });
const put = (f, s) => writeFileSync(join(out, f), s);
put('index.html', html);
put('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE}</loc></url>\n</urlset>\n`);
put('llms.txt', `# SEO Awesome Tools and Techniques\n\n> ${description}\n\n` + cats.map(c => `## ${c.name}\n\n` + inCat(c).map(t => `- [${t.name}](${t.url}): ${t.desc}`).join('\n')).join('\n\n') + '\n');
put('.nojekyll', '');
if (out !== root) for (const f of ['og.png', 'README.md']) try { copyFileSync(join(root, f), join(out, f)); } catch { console.warn('Not copied: ' + f); }
console.log(`${n} tools in ${cats.length} categories written to ${out}`);
