import { FONTS, esc, safeUrl, waLink, alwaysPlain, openEnvelope, decryptBytes, mimeOf } from './shared.js';

const app = document.getElementById('app');
const viewer = document.getElementById('viewer');
const params = new URLSearchParams(location.search);
// المعاينة بتشتغل بس جوه لوحة التحكم على نفس الدومين
const preview = params.has('preview') && window.parent !== window;

const UI = {
  ar: { all: 'الكل', close: 'إغلاق', full: 'كامل', feed: 'حجم الفيد', mini: 'أصغر حجم', open: 'افتح الرابط', menu: 'القائمة', other: 'EN', otherLabel: 'English', sample: 'مثال', have: 'معاك كلمة سر؟', pass: 'كلمة السر', enter: 'ادخل', bad: 'كلمة السر غلط. راجعها وجرّب تاني.', wait: 'بفتح الموقع…', fail: 'الموقع ماحمّلش. اعمل تحديث للصفحة.', stars: (n) => `التقييم ${n} من 5` },
  en: { all: 'All', close: 'Close', full: 'Full', feed: 'Feed size', mini: 'Smallest', open: 'Open link', menu: 'Menu', other: 'ع', otherLabel: 'العربية', sample: 'Example', have: 'Have a passcode?', pass: 'Passcode', enter: 'Enter', bad: "That passcode didn't work. Check it and try again.", wait: 'Opening…', fail: "The site didn't load. Refresh the page.", stars: (n) => `Rated ${n} out of 5` },
};

let C = null;            // المحتوى
let lang = 'ar';
let filter = 'all';
let mediaUrl = (name) => 'uploads/' + name;
let encKey = null;
let mode = 'loading';
let gateEnv = null;
const decrypted = new Map();

const t = (v) => (typeof v === 'string' ? v : v?.[lang] || v?.ar || v?.en || '');
const ui = () => UI[lang];

// ---------- الهوية ----------
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
}
function readable(bg, a, b) {
  const c = (x) => { const [p, q] = [luminance(bg), luminance(x)].sort((m, n) => n - m); return (p + 0.05) / (q + 0.05); };
  return c(a) >= c(b) ? a : b;
}
function applyBrand(b) {
  const s = document.documentElement.style;
  const ok = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
  const k = { primary: ok(b.colors.primary, '#B71D29'), accent: ok(b.colors.accent, '#E6D0AF'), light: ok(b.colors.light, '#FFFFFF'), dark: ok(b.colors.dark, '#0D0D0D') };
  for (const n in k) s.setProperty('--' + n, k[n]);
  s.setProperty('--on-primary', readable(k.primary, k.light, k.dark));
  s.setProperty('--on-accent', readable(k.accent, k.light, k.dark));
  const [family, query] = FONTS[b.font] || FONTS.alexandria;
  s.setProperty('--font', `'${family}'`);
  const href = `https://fonts.googleapis.com/css2?family=${query}&display=swap`;
  let link = document.getElementById('font');
  if (!link) { link = document.createElement('link'); link.id = 'font'; link.rel = 'stylesheet'; document.head.append(link); }
  if (link.href !== href) { link.onload = () => document.fonts.ready.then(fitMark); link.href = href; }
  if (b.favicon || b.logo) {
    let icon = document.querySelector('link[rel=icon]');
    if (!icon) { icon = document.createElement('link'); icon.rel = 'icon'; document.head.append(icon); }
    icon.href = mediaUrl(b.favicon || b.logo);
  }
}
function setLang(b) {
  const allowed = b.langs === 'both' ? ['ar', 'en'] : [b.langs];
  let stored = null;
  try { stored = localStorage.getItem('portfolio-lang'); } catch {}
  lang = [lang_choice, params.get('lang'), stored, b.defaultLang].find((l) => allowed.includes(l)) || allowed[0];
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}
let lang_choice = null;

// ---------- قطع صغيرة ----------
function img(name, alt = '', eager = false) {
  if (!name) return '';
  const m = C?.media?.[name] || {};
  const size = m.w ? ` width="${+m.w}" height="${+m.h}"` : '';
  const hidden = encKey && C && !alwaysPlain(C).has(name);
  const src = hidden ? `data-enc="${esc(name)}"` : `src="${esc(mediaUrl(name))}"`;
  return `<img ${src}${size} alt="${esc(alt)}"${eager ? '' : ' loading="lazy"'} decoding="async">`;
}
const ext = (href) => (/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : '');
const brandMark = (b) => (b.logo ? img(b.logo, b.name, true) : esc(b.name));

function cta(cls = 'btn') {
  const k = C.contact;
  const href = waLink(k.whatsapp, t(k.waText)) || (k.email ? 'mailto:' + k.email : '');
  if (href) return `<a class="${cls}" href="${esc(href)}"${ext(href)}>${esc(t(k.cta))}</a>`;
  return preview ? `<span class="${cls} off">${esc(t(k.cta))}</span>` : '';
}
const ratioOf = (w) => { const m = C.media?.[w.image]; return m?.w ? m.w / m.h : w.ratio || 1.7778; };
function ratioName(r) {
  const known = [[1.7778, '16:9'], [1, '1:1'], [0.8, '4:5'], [0.5625, '9:16'], [0.6667, '2:3'], [1.3333, '4:3']];
  return known.find(([v]) => Math.abs(v - r) < 0.02)?.[1] || '';
}
function tile(w, i, eager) {
  const body = w.image
    ? img(w.image, t(w.title), eager) + (t(w.title) ? `<span class="cap">${esc(t(w.title))}</span>` : '')
    : `<span class="ph"><span>${esc(t(w.title))}</span><small dir="ltr">${ratioName(ratioOf(w))}</small></span>`;
  return `<button class="tile" type="button" data-work="${esc(w.id)}" style="--a:${ratioOf(w).toFixed(4)};--i:${i}" aria-label="${esc(t(w.title))}">${body}</button>`;
}
const head = (s) => `<div class="head"><h2>${esc(t(s.title))}</h2>${t(s.text) ? `<p>${esc(t(s.text))}</p>` : ''}</div>`;
const star = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L10 14.9l-5.2 2.8 1-5.9L1.500 7.700l5.900-.8z"/></svg>';

// الزائر بيشوف الجاهز بس: الأعمال اللي ليها صورة والآراء الحقيقية
const works = () => C.sections.filter((s) => s.type === 'work' && s.on).flatMap((s) => liveWorks(s));
const liveWorks = (s) => s.items.filter((w) => w.on && (w.image || preview));
const liveReviews = (s) => s.items.filter((r) => r.on && (preview || !r.sample) && (t(r.text) || r.shot));

// ---------- السكاشن ----------
const R = {
  hero(s) {
    // لو المختار أقل من 3 بنكمل من باقي الأعمال علشان الصف يبقى مليان
    const all = works(), chosen = all.filter((w) => w.featured).slice(0, 4);
    const featured = [...chosen, ...all.filter((w) => !chosen.includes(w)).slice(0, Math.max(0, 3 - chosen.length))];
    const work = C.sections.find((x) => x.type === 'work' && shown(x));
    const stats = s.stats.filter((x) => x.value);
    return { cls: 'hero' + (featured.length ? '' : ' bare'), html: `
      <h1>${esc(t(s.title))}</h1>
      <div class="lead"><p>${esc(t(s.text))}</p><div class="acts">${cta()}${work && t(s.workLabel) ? `<a class="link" href="#${esc(work.id)}">${esc(t(s.workLabel))}</a>` : ''}</div></div>
      ${stats.length ? `<dl class="stats">${stats.map((x) => `<div><dt>${esc(t(x.label))}</dt><dd>${esc(x.value)}</dd></div>`).join('')}</dl>` : ''}
      ${featured.length ? `<div class="strip">${featured.map((w, i) => tile(w, i, true)).join('')}</div>` : ''}` };
  },
  work(s) {
    const items = liveWorks(s);
    const cats = s.categories.filter((c) => items.some((w) => w.cat === c.id));
    const active = cats.some((c) => c.id === filter) ? filter : 'all';
    const list = active === 'all' ? items : items.filter((w) => w.cat === active);
    const b = (id, label) => `<button type="button" data-filter="${esc(id)}" aria-pressed="${id === active}">${esc(label)}</button>`;
    return { html: `${head(s)}${cats.length > 1 ? `<div class="filters">${b('all', ui().all)}${cats.map((c) => b(c.id, t(c.name))).join('')}</div>` : ''}
      <div class="wall">${list.map((w, i) => tile(w, i)).join('')}</div>` };
  },
  services(s) {
    return { html: `${head(s)}<ul class="rows">${s.items.filter((x) => x.on).map((x) => `<li><h3>${esc(t(x.title))}</h3><p>${esc(t(x.text))}</p>${t(x.price) ? `<strong>${esc(t(x.price))}</strong>` : ''}</li>`).join('')}</ul>` };
  },
  reviews(s) {
    return { html: `${head(s)}<div class="quotes">${liveReviews(s).map((r) => {
      const n = Math.min(5, Math.max(0, Math.round(+r.rating || 0)));
      const href = safeUrl(r.link);
      return `<figure class="quote">
        ${preview && r.sample ? `<span class="eg">${ui().sample}</span>` : ''}
        ${n ? `<div class="stars" role="img" aria-label="${esc(ui().stars(n))}">${star.repeat(n)}</div>` : ''}
        ${t(r.text) ? `<blockquote>${esc(t(r.text))}</blockquote>` : ''}
        ${r.shot ? `<button class="shot" type="button" data-shot="${esc(r.shot)}" aria-label="${esc(r.name)}">${img(r.shot, '')}</button>` : ''}
        <figcaption class="who">${r.photo ? img(r.photo, '') : ''}<div><b>${href ? `<a href="${esc(href)}"${ext(href)}>${esc(r.name)}</a>` : esc(r.name)}</b>${t(r.role) ? `<span>${esc(t(r.role))}</span>` : ''}</div></figcaption>
      </figure>`;
    }).join('')}</div>` };
  },
  text(s) {
    const href = safeUrl(s.link);
    return { html: `<div class="about${s.image ? ' pic' : ''}">${s.image ? img(s.image, '') : ''}<div><h2>${esc(t(s.title))}</h2><p>${esc(t(s.text))}</p>${href && t(s.button) ? `<a class="btn" href="${esc(href)}"${ext(href)}>${esc(t(s.button))}</a>` : ''}</div></div>` };
  },
  faq(s) {
    return { html: `${head(s)}<div class="faq">${s.items.filter((x) => x.on && t(x.q)).map((x) => `<details><summary>${esc(t(x.q))}</summary><p>${esc(t(x.a))}</p></details>`).join('')}</div>` };
  },
  contact(s) {
    const k = C.contact;
    const links = k.socials.map((x) => [x.label, safeUrl(x.url)]).filter(([l, u]) => l && u);
    if (k.email) links.push([k.email, 'mailto:' + k.email]);
    return { cls: 'contact', html: `<h2>${esc(t(s.title))}</h2><p>${esc(t(s.text))}</p>${cta()}
      ${links.length ? `<ul class="soc">${links.map(([l, u]) => `<li><a class="link" href="${esc(u)}"${ext(u)}>${esc(l)}</a></li>`).join('')}</ul>` : ''}
      <div class="mark" aria-hidden="true"><span>${esc(C.brand.name)}</span></div>` };
  },
};

function shown(s) {
  if (!s.on) return false;
  if (preview) return true;
  if (s.type === 'work') return liveWorks(s).length > 0;
  if (s.type === 'reviews') return liveReviews(s).length > 0;
  if (s.type === 'services') return s.items.some((x) => x.on);
  if (s.type === 'faq') return s.items.some((x) => x.on && t(x.q));
  return true;
}

function render() {
  mode = 'site';
  setLang(C.brand);
  applyBrand(C.brand);
  document.title = t(C.seo.title) || C.brand.name;
  const list = C.sections.filter((s) => shown(s) && R[s.type]);
  const links = list.filter((s) => t(s.nav)).map((s) => [s.id, t(s.nav)]);
  const tones = ['primary', 'accent', 'light', 'dark'];
  app.innerHTML = `
    <header class="top">
      <a class="brand" href="#top">${brandMark(C.brand)}</a>
      <nav>${links.map(([id, l]) => `<a href="#${esc(id)}">${esc(l)}</a>`).join('')}</nav>
      ${links.length ? `<details class="menu"><summary>${ui().menu}</summary><ul>${links.map(([id, l]) => `<li><a href="#${esc(id)}">${esc(l)}</a></li>`).join('')}</ul></details>` : ''}
      ${langButton(C.brand)}${cta()}
    </header>
    <main>${list.map((s) => { const r = R[s.type](s); return `<section id="${esc(s.id)}" data-sec="${esc(s.id)}" class="sec t-${tones.includes(s.tone) ? s.tone : 'dark'} ${r.cls || ''}"><div class="in">${r.html}</div></section>`; }).join('')}</main>`;
  fitMark();
  hydrate(app);
}
const langButton = (b) => (b.langs === 'both' ? `<button class="lang" type="button" data-lang aria-label="${ui().otherLabel}">${ui().other}</button>` : '');

// الاسم الكبير في آخر الصفحة بياخد عرض الشاشة بالظبط
function fitMark() {
  const m = app.querySelector('.mark');
  if (!m) return;
  m.style.fontSize = '100px';
  const w = m.firstElementChild.getBoundingClientRect().width;
  if (w) m.style.fontSize = Math.min(420, (100 * m.clientWidth) / w) + 'px';
}
addEventListener('resize', fitMark);

// فك تشفير الصور في الوضع البرايفت
async function hydrate(root) {
  await Promise.all([...root.querySelectorAll('img[data-enc]')].map(async (el) => {
    const name = el.dataset.enc;
    try {
      if (!decrypted.has(name)) decrypted.set(name, (async () => {
        const res = await fetch(`uploads/${name}.enc`);
        if (!res.ok) throw new Error(res.status);
        return URL.createObjectURL(new Blob([await decryptBytes(encKey, await res.arrayBuffer())], { type: mimeOf(name) }));
      })());
      el.src = await decrypted.get(name);
    } catch { decrypted.delete(name); }
  }));
}

// ---------- عارض الأعمال ----------
function videoId(u) {
  const m = safeUrl(u).match(/^https?:\/\/(?:www\.|m\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|(shorts)\/|embed\/))([\w-]{11})/);
  return m ? { id: m[2], tall: !!m[1] } : null;
}
function openWork(id) {
  const w = works().find((x) => x.id === id);
  if (!w || !w.image) return;
  const link = safeUrl(w.link);
  const vid = videoId(link);
  const pics = [w.image, ...(w.gallery || [])];
  const sizes = ratioOf(w) > 1.5 && pics.length === 1 && !vid;
  viewer.innerHTML = `
    <div class="vbar"><h2>${esc(t(w.title))}</h2>${sizes ? `<div class="sizes">${['full', 'feed', 'mini'].map((z) => `<button type="button" data-size="${z}" aria-pressed="${z === 'full'}">${ui()[z]}</button>`).join('')}</div>` : ''}<button type="button" data-close>${ui().close}</button></div>
    <div class="vbody${pics.length + !!vid > 1 ? ' many' : ''}">${vid ? `<iframe class="${vid.tall ? 'tall' : ''}" src="https://www.youtube-nocookie.com/embed/${vid.id}" title="${esc(t(w.title))}" allow="fullscreen; encrypted-media; picture-in-picture"></iframe>` : ''}${pics.map((p) => img(p, t(w.title), true)).join('')}</div>
    <div class="vfoot"><p>${esc([t(w.client), t(w.text)].filter(Boolean).join('\n'))}</p>${link ? `<a class="link" href="${esc(link)}"${ext(link)}>${ui().open}</a>` : ''}</div>`;
  viewer.showModal();
  hydrate(viewer);
}
viewer.addEventListener('click', (e) => {
  const size = e.target.closest('button[data-size]');
  if (size) {
    viewer.querySelector('.vbody').dataset.size = size.dataset.size;
    viewer.querySelectorAll('button[data-size]').forEach((b) => b.setAttribute('aria-pressed', b === size));
  } else if (e.target.closest('[data-close]') || e.target.classList.contains('vbody')) viewer.close();
});
viewer.addEventListener('close', () => { viewer.innerHTML = ''; });

app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-filter],[data-work],[data-shot],[data-lang],.menu a');
  if (preview) {
    const sec = e.target.closest('[data-sec]');
    if (sec) parent.postMessage({ type: 'edit', id: sec.dataset.sec, work: el?.dataset.work }, location.origin);
    if (e.target.closest('a[target=_blank], a[href^="mailto:"]')) e.preventDefault();
  }
  if (!el) return;
  if (el.dataset.filter) { filter = el.dataset.filter; render(); app.querySelector(`[data-filter="${CSS.escape(filter)}"]`)?.focus({ preventScroll: true }); }
  else if (el.dataset.work) { if (!preview) openWork(el.dataset.work); }
  else if (el.dataset.shot) {
    viewer.innerHTML = `<div class="vbar"><span></span><button type="button" data-close>${ui().close}</button></div><div class="vbody">${img(el.dataset.shot, '', true)}</div>`;
    viewer.showModal(); hydrate(viewer);
  } else if ('lang' in el.dataset) {
    lang_choice = lang === 'ar' ? 'en' : 'ar';
    try { localStorage.setItem('portfolio-lang', lang_choice); } catch {}
    mode === 'gate' ? renderGate() : render();
  } else el.closest('details').open = false;
});

// ---------- صفحة القفل ----------
function renderGate() {
  mode = 'gate';
  const g = gateEnv.gate;
  setLang(g.brand);
  applyBrand(g.brand);
  document.title = g.brand.name;
  const wa = waLink(g.whatsapp, t(g.waText));
  app.innerHTML = `<div class="sec t-primary gate" style="padding-block:1.5rem">
    <div style="display:flex;justify-content:space-between"><span class="brand">${brandMark(g.brand)}</span>${langButton(g.brand)}</div>
    <main><h1>${esc(t(g.title))}</h1><p>${esc(t(g.text))}</p>${wa ? `<a class="btn" href="${esc(wa)}" target="_blank" rel="noopener">${esc(t(g.cta))}</a>` : ''}
      <details><summary>${ui().have}</summary><form><input name="p" type="password" autocomplete="off" required aria-label="${ui().pass}" placeholder="${ui().pass}"><button class="btn">${ui().enter}</button></form><p role="status"></p></details></main></div>`;
  app.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); unlock(e.target.p.value); });
}
async function unlock(pass) {
  const status = app.querySelector('[role=status]');
  status.textContent = ui().wait;
  try {
    const { key, content } = await openEnvelope(gateEnv, pass.trim());
    encKey = key; C = content;
    document.documentElement.classList.add('boot');
    render();
    scrollTo(0, 0);
  } catch {
    app.querySelector('.gate details').open = true;
    status.textContent = ui().bad;
  }
}

// ---------- البداية ----------
if (preview) {
  let urls = {};
  mediaUrl = (n) => urls[n] || 'data:,';
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== parent) return;
    if (e.data?.type === 'content') { C = e.data.content; urls = e.data.urls; render(); }
    if (e.data?.type === 'goto') document.getElementById(e.data.id)?.scrollIntoView();
  });
  parent.postMessage({ type: 'ready' }, location.origin);
} else {
  try {
    const res = await fetch('data/site.json?t=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    const env = await res.json();
    if (env.visibility === 'private') {
      gateEnv = env;
      renderGate();
      const k = new URLSearchParams(location.hash.slice(1)).get('k');
      if (k) unlock(k);
    } else {
      C = env.content;
      document.documentElement.classList.add('boot');
      render();
      if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  } catch (err) {
    console.error(err);
    app.innerHTML = `<p style="padding:3rem 1.5rem">${UI.ar.fail}<br>${UI.en.fail}</p>`;
  }
}
