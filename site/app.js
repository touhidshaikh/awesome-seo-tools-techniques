{
const SITE = '__SITE__';
const $ = i => document.getElementById(i), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('seo-' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('seo-' + k, JSON.stringify(v)); } catch {} },
};
let toastT;
const toast = m => { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('toast').hidden = true, 2400); };
const copy = async (text, done) => {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch { toast('Copy was blocked. Select the text and copy it yourself.'); }
};

/* ---------- directory: the page's own HTML is the data ---------- */
const tools = $$('#all .tool').map((el, n) => {
  const t = { n, el, id: el.id.slice(2), name: el.querySelector('.name').textContent, url: el.querySelector('.go').href,
    desc: el.querySelector('p').textContent, cats: el.dataset.cats.split(' '), tags: el.dataset.tags.split(' ') };
  t.ln = t.name.toLowerCase();
  return t;
});
const byId = Object.fromEntries(tools.map(t => [t.id, t]));
const catBtns = $$('.cat'), catName = Object.fromEntries(catBtns.map(b => [b.dataset.cat, b.querySelector('.cn').textContent]));
tools.forEach(t => t.text = [t.name, t.desc, new URL(t.url).hostname, ...t.cats.map(c => catName[c]), ...t.tags].join(' ').toLowerCase());
const cells = $$('.cells i');
const state = { q: '', cat: '', tags: new Set(), shared: null };
let shown = tools;

const highlight = (el, words) => {
  if (!words.length) return;
  const re = new RegExp('(' + words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'ig');
  el.innerHTML = el.textContent.split(re).map((p, i) => i % 2 ? `<mark>${esc(p)}</mark>` : esc(p)).join('');
};
// "links" also finds "link"
const stem = w => w.length > 3 ? w.replace(/s$/, '') : w;
function apply() {
  const words = state.q.toLowerCase().split(/\s+/).filter(Boolean).map(stem);
  const active = !!(words.length || state.cat || state.tags.size || state.shared);
  const rank = t => words.reduce((s, w) => s + (t.ln.startsWith(w) ? 6 : t.ln.includes(w) ? 4 : t.desc.toLowerCase().includes(w) ? 1 : 0), 0);
  shown = tools.filter(t => (!state.shared || state.shared.includes(t.id)) && (!state.cat || t.cats.includes(state.cat))
    && [...state.tags].every(x => t.tags.includes(x)) && words.every(w => t.text.includes(w)));
  if (words.length) shown.sort((a, b) => rank(b) - rank(a) || a.n - b.n);
  const ids = new Set(shown.map(t => t.id));
  $('wall').classList.toggle('on', active);
  cells.forEach(c => c.classList.toggle('hit', active && ids.has(c.dataset.t)));
  catBtns.forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === state.cat));
  $$('.chip[data-tag]').forEach(b => b.setAttribute('aria-pressed', state.tags.has(b.dataset.tag)));
  $('count').textContent = active ? `${shown.length} of ${tools.length} tools` : `${tools.length} tools`;
  $('clear').hidden = !active;
  $('all').hidden = active; $('hits').hidden = !active; $('sharedBar').hidden = !state.shared;
  if (active) {
    $('hitsTitle').textContent = state.cat ? catName[state.cat] : state.q ? `Results for “${state.q.trim()}”` : state.shared ? 'A shared stack' : $$('.chip[aria-pressed=true]').map(b => b.textContent).join(' and ') + ' tools';
    $('hitsIntro').textContent = state.cat ? $(state.cat).querySelector('.intro')?.textContent || '' : '';
    $('hitList').replaceChildren(...shown.map(t => {
      const li = t.el.cloneNode(true); li.removeAttribute('id'); li.dataset.id = t.id;
      highlight(li.querySelector('.name'), words); highlight(li.querySelector('p'), words);
      return li;
    }));
    $('empty').hidden = shown.length > 0;
  }
  drawSaves();
  if (location.host === new URL(SITE).host || location.hostname === 'localhost') {
    const u = new URL(location.href); state.q.trim() ? u.searchParams.set('q', state.q.trim()) : u.searchParams.delete('q');
    u.hash = state.cat || (state.shared ? 'stack-' + state.shared.join('-') : active ? '' : u.hash);
    try { history.replaceState(null, '', u); } catch {}
  }
}
const reset = () => { state.q = $('q').value = ''; state.cat = ''; state.tags.clear(); state.shared = null; if (location.hash) try { history.replaceState(null, '', location.pathname + location.search); } catch {} apply(); };
const toResults = () => { const y = $('results').getBoundingClientRect().top; if (y < 0 || y > innerHeight * .7) $('results').scrollIntoView(); };
$('q').addEventListener('input', e => { state.q = e.target.value; apply(); if ($('results').getBoundingClientRect().top < 0) $('results').scrollIntoView({ behavior: 'instant' }); });
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { toResults(); $('hitList').querySelector('.go')?.focus({ preventScroll: true }); } });
$('clear').onclick = () => { reset(); $('q').focus(); };
$('reset').onclick = $('leaveShared').onclick = reset;
$('wall').addEventListener('click', e => { const b = e.target.closest('.cat'); if (!b) return; state.cat = state.cat === b.dataset.cat ? '' : b.dataset.cat; if (!state.cat && location.hash) try { history.replaceState(null, '', location.pathname + location.search); } catch {} apply(); if (state.cat) toResults(); });
$$('.chip[data-tag]').forEach(b => b.onclick = () => { const x = b.dataset.tag; state.tags.has(x) ? state.tags.delete(x) : state.tags.add(x); apply(); });
const flash = el => { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); el.querySelector('.go').focus({ preventScroll: true }); setTimeout(() => el.classList.remove('flash'), 1800); };
$('pick').onclick = () => {
  if (!shown.length) return toast('Nothing to pick from. Clear a filter first.');
  const t = shown[Math.random() * shown.length | 0];
  flash($('all').hidden ? $('hitList').querySelector(`[data-id="${t.id}"]`) : t.el);
};
$('wall').addEventListener('pointermove', e => {
  const t = e.pointerType === 'mouse' && byId[e.target.dataset.t]; $('tip').hidden = !t;
  if (t) { $('tip').textContent = t.name; $('tip').style.left = Math.min(e.clientX + 12, innerWidth - $('tip').offsetWidth - 8) + 'px'; $('tip').style.top = e.clientY + 16 + 'px'; }
});
$('wall').addEventListener('pointerleave', () => $('tip').hidden = true);
document.addEventListener('keydown', e => {
  if ($('stack').open) return;
  if (e.key === '/' && !e.target.closest('input,textarea,select')) { e.preventDefault(); $('q').focus(); $('q').select(); }
  if (e.key === 'Escape' && e.target === $('q')) reset();
});
// Long descriptions fold to three lines
tools.forEach(t => { if (t.desc.length > 190) { t.el.querySelector('p').classList.add('long'); t.el.querySelector('p').insertAdjacentHTML('afterend', '<button class="more" type="button" aria-expanded="false">Read more</button>'); } });

/* ---------- my stack ---------- */
let saved = store.get('stack', []).filter(i => byId[i]);
function drawSaves() {
  $$('.tool').forEach(li => { const on = saved.includes(li.dataset.id || li.id.slice(2)), b = li.querySelector('.save'); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Saved' : 'Save'; });
  $('stackN').textContent = saved.length;
  $('stackEmpty').hidden = saved.length > 0; $('stackActs').hidden = !saved.length;
  $('stackList').innerHTML = saved.map(i => `<li><a href="${esc(byId[i].url)}" target="_blank" rel="noopener">${esc(byId[i].name)}</a><button type="button" data-rm="${i}" aria-label="Remove ${esc(byId[i].name)}">Remove</button></li>`).join('');
}
const setSaved = v => { saved = v; store.set('stack', saved); drawSaves(); };
$('results').addEventListener('click', e => {
  const li = e.target.closest('.tool'), id = li && (li.dataset.id || li.id.slice(2));
  if (e.target.closest('.save')) setSaved(saved.includes(id) ? saved.filter(x => x !== id) : [...saved, id]);
  const m = e.target.closest('.more');
  if (m) { const o = li.querySelector('p').classList.toggle('open'); m.textContent = o ? 'Read less' : 'Read more'; m.setAttribute('aria-expanded', o); }
});
$('openStack').onclick = () => $('stack').showModal();
$('closeStack').onclick = () => $('stack').close();
$('stack').addEventListener('click', e => {
  if (e.target === $('stack')) $('stack').close();
  const i = e.target.dataset.rm; if (i) { setSaved(saved.filter(x => x !== i)); ($('stackList').querySelector('button') || $('closeStack')).focus(); }
});
// Toasts sit under an open dialog, so its buttons answer in place
const said = (b, text) => { const old = b.dataset.t ||= b.textContent; return navigator.clipboard.writeText(text).then(() => 'Copied', () => 'Copy was blocked').then(m => { b.textContent = m; setTimeout(() => b.textContent = old, 1600); }); };
$('shareStack').onclick = e => said(e.target, SITE + '#stack-' + saved.join('-'));
$('mdStack').onclick = e => said(e.target, saved.map(i => `- [${byId[i].name}](${byId[i].url}) - ${byId[i].desc}`).join('\n'));
$('clearStack').onclick = () => { setSaved([]); $('closeStack').focus(); };
$('saveShared').onclick = () => { setSaved([...new Set([...saved, ...state.shared])]); toast('Added to your stack'); };

/* ---------- links into the page ---------- */
function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  const id = (h.match(/[?&]id=([\w-]+)/) || [, h])[1]; // links from the old site looked like #/?id=keyword-research
  if (catName[id]) { state.cat = id; state.shared = null; state.q = $('q').value = ''; state.tags.clear(); apply(); $('results').scrollIntoView(); }
  else if (id.startsWith('stack-')) { const ids = id.slice(6).split('-').filter(i => byId[i]); if (ids.length) { state.shared = ids; $('sharedText').textContent = `Someone shared ${ids.length} ${ids.length === 1 ? 'tool' : 'tools'} with you`; apply(); } }
  else if (id.startsWith('t-') && byId[id.slice(2)]) { reset(); flash($(id)); }
}
addEventListener('hashchange', route);
// A link to the category that is already in the address fires no hashchange
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && a.getAttribute('href') === location.hash) route(); });

/* ---------- workbench ---------- */
const tabs = $$('[role=tab]');
const openTab = b => { tabs.forEach(t => { const on = t === b; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; $(t.getAttribute('aria-controls')).hidden = !on; }); store.set('tab', b.id); };
tabs.forEach((b, i) => { b.onclick = () => openTab(b); b.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; openTab(n); n.focus(); } }; });

let dev = 'd';
const ctx = document.createElement('canvas').getContext('2d');
const width = (s, px) => { ctx.font = px + 'px Arial'; return ctx.measureText(s).width; };
const cut = (s, px, max) => { if (width(s, px) <= max) return s; let n = s.length; while (n && width(s.slice(0, n) + ' ...', px) > max) n--; return s.slice(0, n).replace(/\s+\S*$/, '') + ' ...'; };
const LIM = { d: { title: 580, desc: 920 }, m: { title: 640, desc: 680 } };
function snippet() {
  const v = { title: $('s-title').value.trim(), desc: $('s-desc').value.trim() }, url = $('s-url').value.trim();
  for (const k of ['title', 'desc']) {
    const px = k === 'title' ? 20 : 14, max = LIM[dev][k], w = Math.round(width(v[k], px)), over = w > max;
    $('m-' + k).firstChild.style.width = Math.min(100, w / max * 100) + '%'; $('m-' + k).classList.toggle('bad', over);
    $('h-' + k).textContent = !v[k] ? 'Empty. Google will write its own.' : `${v[k].length} characters, ${w} of about ${max} pixels.` + (over ? ' The end will likely be cut off.' : ''); $('h-' + k).classList.toggle('over', over);
    $('v-' + k).textContent = cut(v[k], px, max) || (k === 'title' ? 'Your page title' : 'Your description');
  }
  let u; try { u = new URL(url); } catch {}
  $('v-url').textContent = u ? [u.host, ...u.pathname.split('/').filter(Boolean)].join(' › ') : 'Enter a full address that starts with https://';
  $('serp').classList.toggle('m', dev === 'm');
  $('o-snippet').textContent = `<title>${esc(v.title)}</title>\n<meta name="description" content="${esc(v.desc)}">\n<link rel="canonical" href="${esc(url)}">\n<meta property="og:title" content="${esc(v.title)}">\n<meta property="og:description" content="${esc(v.desc)}">\n<meta property="og:url" content="${esc(url)}">`;
}
$$('[data-dev]').forEach(b => b.onclick = () => { dev = b.dataset.dev; $$('[data-dev]').forEach(x => x.setAttribute('aria-pressed', x === b)); snippet(); });

const SAMPLE = `<!DOCTYPE html>
<html>
  <head>
    <title>Handmade oak desks</title>
    <meta name="description" value="Solid oak desks, built to order.">
    <meta name="viewport" content="width=device-width,initial-scale=1">
  </head>
  <body>
    <img src="desk.jpg">
    <div id="app">Loading ....</div>
    <script src="app.js"><\/script>
  </body>
</html>`;
function audit() {
  const src = $('c-html').value;
  if (!src.trim()) { $('c-score').textContent = 'Paste a page to check it'; $('c-out').innerHTML = ''; return; }
  const d = new DOMParser().parseFromString(src, 'text/html'), one = s => d.querySelector(s), all = s => [...d.querySelectorAll(s)], out = [];
  const add = (ok, good, bad) => out.push([ok, ok ? good : bad]);
  const title = one('head title')?.textContent.trim() || '', w = Math.round(width(title, 20));
  add(title && w <= 580, `The title fits: “${title}”`, title ? `The title is about ${w} pixels wide. Google shows around 580.` : 'There is no title.');
  const m = one('meta[name="description" i]'), desc = m?.getAttribute('content')?.trim();
  add(desc, `There is a meta description of ${desc?.length} characters.`, m?.hasAttribute('value') ? 'The meta description uses value= where it needs content=, so search engines see nothing.' : 'There is no meta description.');
  const h1 = all('h1').length; add(h1 === 1, 'There is one h1 heading.', h1 ? `There are ${h1} h1 headings. One clear main heading is easier to follow.` : 'There is no h1 heading in the source.');
  const robots = all('meta[name="robots" i],meta[name="googlebot" i]').map(x => x.content).join(' '); add(!/noindex|\bnone\b/i.test(robots), 'Nothing in the HTML asks search engines to skip the page.', 'A robots meta tag says noindex, so the page will stay out of search.');
  const bodyCopy = d.body.cloneNode(true); bodyCopy.querySelectorAll('script,style,noscript,template').forEach(x => x.remove());
  const words = (bodyCopy.textContent.match(/\S+/g) || []).length; add(words >= 100, `${words.toLocaleString()} words are readable without JavaScript.`, `Only ${words} words are readable without JavaScript. Crawlers that don't run scripts see almost nothing.`);
  add(one('link[rel~="canonical" i][href]'), 'There is a canonical link.', 'There is no canonical link.');
  add(one('meta[name="viewport" i]'), 'The page is set up for phones.', 'There is no viewport tag, so phones show the desktop layout.');
  add(d.documentElement.lang, `The page language is set to ${d.documentElement.lang}.`, 'The html tag has no lang attribute.');
  const imgs = all('img'), noAlt = imgs.filter(i => !i.hasAttribute('alt')).length; add(!noAlt, imgs.length ? `All ${imgs.length} images have an alt attribute.` : 'There are no images to describe.', `${noAlt} of ${imgs.length} images have no alt attribute.`);
  const og = ['title', 'image'].filter(k => !one(`meta[property="og:${k}"]`)); add(!og.length, 'Shared links will show a title and an image.', `Missing for shared links: ${og.map(k => 'og:' + k).join(' and ')}.`);
  const ld = all('script[type="application/ld+json"]'), broken = ld.filter(s => { try { JSON.parse(s.textContent); } catch { return true; } }).length;
  add(ld.length && !broken, 'Structured data is present and is valid JSON.', broken ? 'A structured data block is not valid JSON, so it will be ignored.' : 'There is no JSON-LD structured data.');
  const good = out.filter(x => x[0]).length;
  $('c-score').textContent = `${good} of ${out.length} checks passed`;
  $('c-out').innerHTML = out.sort((a, b) => !!a[0] - !!b[0]).map(([ok, t]) => `<li class="${ok ? '' : 'bad'}"><b>${ok ? 'Good' : 'Fix'}</b><span>${esc(t)}</span></li>`).join('');
}
$('c-sample').onclick = () => { $('c-html').value = SAMPLE; keep($('c-html')); audit(); };

// t: collects text for model training. The others fetch pages to answer or search.
const BOTS = [['GPTBot', 'OpenAI, training', 1], ['OAI-SearchBot', 'ChatGPT search'], ['ChatGPT-User', 'ChatGPT, when a user asks'], ['ClaudeBot', 'Anthropic, training', 1], ['Claude-SearchBot', 'Claude search'], ['Claude-User', 'Claude, when a user asks'], ['Google-Extended', 'Google Gemini, training', 1], ['PerplexityBot', 'Perplexity search'], ['CCBot', 'Common Crawl, open dataset', 1], ['Applebot-Extended', 'Apple, training', 1], ['meta-externalagent', 'Meta, training', 1], ['Bytespider', 'ByteDance, training', 1]];
$('bots').innerHTML = BOTS.map(([b, d]) => `<label><input type="checkbox" id="b-${b}"><span>${b}<small>${d}</small></span></label>`).join('');
function robots() {
  const blocked = BOTS.filter(([b]) => $('b-' + b).checked), paths = $('r-paths').value.split('\n').map(s => s.trim()).filter(Boolean).map(p => p[0] === '/' ? p : '/' + p), map = $('r-map').value.trim();
  $('o-robots').textContent = [blocked.length && blocked.map(([b]) => 'User-agent: ' + b).join('\n') + '\nDisallow: /', 'User-agent: *\n' + (paths.length ? paths.map(p => 'Disallow: ' + p).join('\n') : 'Disallow:'), map && 'Sitemap: ' + map].filter(Boolean).join('\n\n');
}
$$('[data-bots]').forEach(b => b.onclick = () => { BOTS.forEach(([n, , t]) => { const c = $('b-' + n); c.checked = b.dataset.bots === 'all' || (b.dataset.bots === 'train' && !!t); keep(c); }); robots(); });

const TYPES = {
  Article: { f: [['headline', 'Headline', 'How to find broken links'], ['author', 'Author', 'Asha Rao'], ['date', 'Published on', '2026-01-15', 'date'], ['image', 'Image address', 'https://example.com/cover.jpg']], make: v => ({ '@type': 'Article', headline: v.headline, author: { '@type': 'Person', name: v.author }, datePublished: v.date, image: v.image }) },
  'Breadcrumb trail': { f: [['trail', 'One level per line: name, then address', 'Home https://example.com/\nGuides https://example.com/guides/\nBroken links https://example.com/guides/broken-links', 'area']], make: v => ({ '@type': 'BreadcrumbList', itemListElement: v.trail.split('\n').filter(s => s.trim()).map((s, i) => { const m = s.trim().match(/^(.*?)\s*(https?:\S+)?$/); return { '@type': 'ListItem', position: i + 1, name: m[1], item: m[2] }; }) }) },
  'Local business': { f: [['name', 'Business name', 'Corner Bakery'], ['street', 'Street', '12 Market Street'], ['city', 'City', 'Pune'], ['country', 'Country code', 'IN'], ['phone', 'Phone', '+91 00000 00000'], ['url', 'Website', 'https://example.com']], make: v => ({ '@type': 'LocalBusiness', name: v.name, address: { '@type': 'PostalAddress', streetAddress: v.street, addressLocality: v.city, addressCountry: v.country }, telephone: v.phone, url: v.url }) },
  Organization: { f: [['name', 'Name', 'Example Ltd'], ['url', 'Website', 'https://example.com'], ['logo', 'Logo address', 'https://example.com/logo.png'], ['same', 'Profile links, one per line', 'https://github.com/example', 'area']], make: v => ({ '@type': 'Organization', name: v.name, url: v.url, logo: v.logo, sameAs: v.same.split('\n').map(s => s.trim()).filter(Boolean) }) },
};
$('d-type').innerHTML = Object.keys(TYPES).map(t => `<option>${t}</option>`).join('');
const fid = k => 'd-' + $('d-type').value.replace(/\W/g, '') + '-' + k;
function fields() {
  $('d-fields').innerHTML = TYPES[$('d-type').value].f.map(([k, l, v, t]) => { const val = esc(form[fid(k)] ?? v); return `<div class="f"><label for="${fid(k)}">${l}</label>${t === 'area' ? `<textarea id="${fid(k)}" rows="4">${val}</textarea>` : `<input id="${fid(k)}" type="${t || 'text'}" value="${val}">`}</div>`; }).join('');
  schema();
}
function schema() {
  const T = TYPES[$('d-type').value], v = Object.fromEntries(T.f.map(([k]) => [k, $(fid(k)).value.trim()]));
  const tidy = o => Array.isArray(o) ? o.map(tidy) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, x]) => [k, tidy(x)]).filter(([, x]) => x !== '' && x !== undefined && !(Array.isArray(x) && !x.length))) : o;
  $('o-schema').textContent = '<script type="application/ld+json">\n' + JSON.stringify({ '@context': 'https://schema.org', ...tidy(T.make(v)) }, null, 2).replace(/</g, '\\u003c') + '\n<\/script>';
}

function addLine() {
  const v = k => $('a-' + k).value.trim().replace(/[\r\n]+/g, ' ');
  $('a-where').textContent = $('a-cat').value;
  $('o-add').textContent = `- [${v('name') || 'Tool name'}](${v('url') || 'https://example.com'}) - ${v('desc') || 'What it does.'}`;
}
$('addForm').addEventListener('submit', e => e.preventDefault());
$$('[data-copy]').forEach(b => b.onclick = () => copy($(b.dataset.copy).textContent, 'Copied'));

/* ---------- checklist ---------- */
const STEPS = [
  ['Get found', [['gsc', 'Verify the site in Google Search Console', 'seo-analytics'], ['map', 'Submit an XML sitemap that lists only live pages', 'validator--checker'], ['rob', 'Check that robots.txt blocks nothing important', 'validator--checker'], ['idx', 'Look for accidental noindex tags', 'technical-seo'], ['https', 'Serve every page over HTTPS at one address', 'technical-seo']]],
  ['Make pages work', [['speed', 'Test speed on a phone and fix the slowest template first', 'performance-and-speed'], ['links', 'Fix broken links and redirect chains', 'technical-seo'], ['nojs', 'Make sure the main content is in the HTML', 'analysis-and-site-auditing'], ['dup', 'Set canonicals on duplicate pages', 'technical-seo']]],
  ['Match what people search', [['kw', 'Pick one main search per page', 'keyword-research'], ['comp', 'See what already ranks for it, and why', 'keyword-and-competitor-research'], ['title', 'Write a unique title and description for each page', 'content-optimization'], ['help', 'Answer the question near the top of the page', 'content-optimization']]],
  ['Stand out', [['schema', 'Add structured data that matches the page', 'rich-snippets-and-structured-data'], ['og', 'Set a title and image for shared links', 'rich-snippets-and-structured-data'], ['local', 'Complete your business profile if you serve an area', 'local-seo']]],
  ['Keep going', [['bl', 'Find sites that link to rivals but not to you', 'backlink-analysis'], ['rank', 'Track a short list of searches every week', 'rank-tracking'], ['old', 'Refresh or merge pages that lost traffic', 'seo-analytics']]],
];
const allSteps = STEPS.flatMap(s => s[1]);
let done = store.get('done', []);
$('phases').innerHTML = STEPS.map(([h, l]) => `<div><h3>${h}</h3><ul>${l.map(([k, t, c]) => `<li><label><input type="checkbox" data-step="${k}"${done.includes(k) ? ' checked' : ''}><span>${t}</span></label>${catName[c] ? `<a href="#${c}">${esc(catName[c])} tools</a>` : ''}</li>`).join('')}</ul></div>`).join('');
const drawSteps = () => { const n = allSteps.filter(s => done.includes(s[0])).length; $('k-n').textContent = `${n} of ${allSteps.length} done`; $('k-bar').style.width = n / allSteps.length * 100 + '%'; };
$('phases').addEventListener('change', e => { const k = e.target.dataset.step; done = e.target.checked ? [...done, k] : done.filter(x => x !== k); store.set('done', done); drawSteps(); });
$('k-reset').onclick = () => { done = []; store.set('done', done); $$('[data-step]').forEach(c => c.checked = false); drawSteps(); };

/* ---------- remember what is typed, then start ---------- */
const form = store.get('form', {});
function keep(e) { form[e.id] = e.type === 'checkbox' ? e.checked : e.value; store.set('form', form); }
const redraw = { s: snippet, c: audit, b: robots, r: robots, d: schema, a: addLine };
for (const area of [$('workbench'), $('add')]) area.addEventListener('input', e => { if (!e.target.id) return; keep(e.target); e.target === $('d-type') ? fields() : redraw[e.target.id[0]]?.(); });
$$('#workbench [id],#add [id]').filter(e => e.matches('input,textarea,select') && e.id in form).forEach(e => e.type === 'checkbox' ? e.checked = form[e.id] : e.value = form[e.id]);
fields(); snippet(); audit(); robots(); addLine(); drawSteps();
const last = $(store.get('tab', '')); if (last) openTab(last);
state.q = $('q').value = new URLSearchParams(location.search).get('q') || '';
if (state.q) apply(); else drawSaves();
if (location.hash) route();
}
