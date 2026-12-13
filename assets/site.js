import { ember, coverflow, justify, reveal, tilt, parallax } from './motion.js?v=9';
import { mascot } from './mascot.js';
import { living } from './living.js?v=2';
import { loader, sharpen } from './loader.js';
import { variantFile } from './variants.js';
import { marquee } from './marquee.js?v=2';
import { wordsFor } from './ui.js?v=11';
import { zoomer } from './zoom.js?v=2';
import { dragonEye } from './eye.js?v=2';
import { socialIcon } from './icons.js';
import { track, read, short } from './stats.js?v=1';
import { FONTS, esc, safeUrl, waLink, alwaysPlain, openEnvelope, decryptBytes, mimeOf } from './shared.js';

const app = document.getElementById('app');
// لو المتصفح فاتح نسخة قديمة من الموقع من الكاش، بنفتح الجديدة لوحدنا
export const BUILD = 33;
if (!/[?&]preview/.test(location.search)) fetch('assets/build.txt?t=' + Date.now(), { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).then((b) => {
  b = parseInt(b, 10);
  const u = new URL(location.href);
  if (b > BUILD && u.searchParams.get('b') !== String(b)) { u.searchParams.set('b', b); location.replace(u); }
}).catch(() => {});
const viewer = document.getElementById('viewer');
const params = new URLSearchParams(location.search);
// المعاينة بتشتغل بس جوه لوحة التحكم على نفس الدومين
const preview = params.has('preview') && window.parent !== window;
// موبايل أو جهاز ضعيف: نفس الحركة بس أخف
const lite = matchMedia('(pointer: coarse), (max-width: 860px)').matches || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || !!navigator.connection?.saveData;
document.documentElement.classList.toggle('lite', lite);
// ?c=القسم بيفتح صفحة فيها القسم ده بس
const focusId = params.get('c') || '';
let focusCat = null;
const page = document.body.dataset.page === 'links' ? 'links' : 'site'; // links.html = صفحة اللينكات


let C = null;            // المحتوى
let lang = 'ar';
let mediaUrl = (name) => 'uploads/' + name;
let encKey = null;
let mode = 'loading';
let gateEnv = null;
let fx = { embers: false, motion: false };
const decrypted = new Map();

const t = (v) => (typeof v === 'string' ? v : v?.[lang] || v?.ar || v?.en || '');
const ui = () => new Proxy(wordsFor(lang, C?.ui || gateEnv?.gate.ui), { get: (o, k) => (typeof o[k] === 'string' ? esc(o[k]) : o[k]) });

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
  const look = b.look || {}, num = (v, d, lo, hi) => (Number.isFinite(+v) && v !== '' && v != null ? Math.max(lo, Math.min(hi, +v)) : d);
  s.setProperty('--hs', num(look.heads, 100, 60, 130) / 100);
  s.setProperty('--r', num(look.radius, 14, 0, 40) + 'px');
  s.setProperty('--skew', look.straight ? '0deg' : '-13deg');
  const hue = num(b.fx?.hue, 0, -180, 180);
  s.setProperty('--fire', hue ? `hue-rotate(${hue}deg)` : 'none');
  if (b.wordmark) { s.setProperty('--wm', `url("${new URL(mediaUrl(b.wordmark), document.baseURI).href}")`); s.setProperty('--wa', num(b.wordmarkRatio, 5.6, 0.2, 30)); } else { s.removeProperty('--wm'); s.removeProperty('--wa'); }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  fx = { amount: num(b.fx?.amount, 100, 20, 250) / 100, embers: b.fx?.embers !== false && !calm, motion: b.fx?.motion !== false && !calm && !preview };
  document.documentElement.classList.toggle('fx', fx.motion);
  document.documentElement.classList.toggle('live', b.fx?.motion !== false && !calm);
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
const empty = (m) => `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${+m.w || 16} ${+m.h || 9}'/%3E`;
const blur = (m) => (/^data:image\/webp;base64,[\w+/=]+$/.test(m.q || '') ? `background:url(${m.q}) center/cover` : '');
const sealed = (name) => !!(encKey && C && !alwaysPlain(C).has(name));
const versions = (name, m) => (preview ? [] : ['s', 'm'].filter((k) => m.v?.[k]).map((k) => [variantFile(name, k), +m.v[k].w]));
// sizes: العرض المتوقع على الشاشة. full: ينفع ياخد الصورة الأصلية لو المساحة كبيرة
function img(name, alt = '', eager = false, { sizes = '', full = true } = {}) {
  if (!name) return '';
  const m = C?.media?.[name] || {}, v = versions(name, m);
  const attrs = `${m.w ? ` width="${+m.w}" height="${+m.h}"` : ''} alt="${esc(alt)}" decoding="async"`;
  if (preview) return `<img src="${esc(mediaUrl(name))}"${attrs}>`;
  const look = blur(m) ? ` style="${blur(m)}"` : '';
  if (full && m.w) v.push([name, +m.w]);
  if (sealed(name)) return `<img src="${empty(m)}" data-enc="${esc(name)}" data-v="${v.map((x) => x.join(' ')).join(',')}"${attrs}${look}>`;
  const set = v.length > 1 && sizes ? v.map(([f, w]) => `${mediaUrl(f)} ${w}w`).join(', ') : '';
  const src = mediaUrl(set ? v[0][0] : v.at(-1)?.[0] || name);
  return eager
    ? `<img src="${esc(src)}"${set ? ` srcset="${esc(set)}" sizes="${sizes}"` : ''}${attrs}${look}>`
    : `<img src="${empty(m)}" data-src="${esc(src)}" data-orig="${esc(mediaUrl(name))}"${set ? ` data-srcset="${esc(set)}" sizes="${sizes}"` : ''}${attrs}${look}>`;
}
function bigImg(name, alt = '') {
  const m = C.media?.[name] || {}, mid = versions(name, m).at(-1);
  return `<img src="${empty(m)}" data-full="${esc(name)}"${mid ? ` data-mid="${esc(mid[0])}" data-midw="${mid[1]}"` : ''}${m.w ? ` width="${+m.w}" height="${+m.h}"` : ''} alt="${esc(alt)}" style="--a:${m.w ? (m.w / m.h).toFixed(4) : 1.7778};--nw:${+m.w || 2000}px;${blur(m)}">`;
}
// بيرجع لينك جاهز للعرض، وبيفك التشفير لو الموقع مقفول
function openMedia(file) {
  const root = file.replace(/-[sm]\.webp$/, '');
  const lock = encKey && ![...alwaysPlain(C)].some((n) => n === file || n.startsWith(root + '.'));
  if (!lock) return Promise.resolve(mediaUrl(file));
  if (!decrypted.has(file)) {
    const job = (async () => {
      const res = await fetch(`uploads/${file}.enc`);
      if (!res.ok) throw new Error(res.status);
      return URL.createObjectURL(new Blob([await decryptBytes(encKey, await res.arrayBuffer())], { type: mimeOf(file) }));
    })();
    job.catch(() => decrypted.delete(file));
    decrypted.set(file, job);
  }
  return decrypted.get(file);
}
loader([app, viewer], openMedia);
const ext = (href) => (/^https?:/.test(href) ? ' target="_blank" rel="noopener"' : '');
// الشعار المرسوم والبورتريه بيظهروا تلقائي مع اسم DragonX، ولو الاسم اتغير بيرجع نص عادي
const own = (b) => !!b.wordmark || (b.name.trim().toLowerCase() === 'dragonx' && !b.textName);
const wordmark = (b) => (own(b) ? '<span class="wm"></span>' : `<span>${esc(b.name)}</span>`);
// الشعار والاسم اللي في الهيدر وصفحة القفل، باللون والحجم اللي في الهوية
const brandMark = (b) => {
  const hd = b.head || {}, src = hd.logoSrc || (own(b) || !b.logo ? 'builtin' : 'upload');
  const has = !hd.noLogo && (src === 'builtin' || (src === 'upload' && b.logo)), name = !hd.noName || !has;
  const tint = ['accent', 'light', 'primary', 'dark'].includes(hd.logoColor) ? hd.logoColor : src === 'builtin' ? 'light' : '';
  const m = C?.media?.[b.logo] || {};
  const url = new URL(src === 'builtin' ? 'assets/brand/dragon-logo.webp' : mediaUrl(b.logo), document.baseURI).href, ratio = src === 'builtin' ? 900 / 755 : m.w ? m.w / m.h : 1;
  // لو فيه لون، اللوجو بيتلوّن بالكامل زي الشعار. من غير لون بيظهر بألوانه الأصلية
  const logo = !has ? '' : tint ? `<span class="logo-mk" style="--lm:url('${esc(url)}');--la:${ratio.toFixed(4)};color:var(--${tint})"></span>` : src === 'builtin' ? `<img src="${url}" alt="">` : img(b.logo, '', true);
  return `${logo}${name ? (own(b) ? `<span class="wm" role="img" aria-label="${esc(b.name)}"></span>` : esc(b.name)) : `<span class="sr">${esc(b.name)}</span>`}`;
};
const brandStyle = (b) => {
  const hd = b.head || {}, c = ['accent', 'light', 'primary', 'dark'].includes(hd.color) ? `color:var(--${hd.color});` : '';
  const s = Number.isFinite(+hd.size) && hd.size != null ? Math.max(50, Math.min(220, +hd.size)) / 100 : 1;
  const n = (v, lo, hi, d) => (Number.isFinite(+v) && v != null && v !== '' ? Math.max(lo, Math.min(hi, +v)) : d);
  return ` style="${c}--bs:${s};--ls:${n(hd.logoSize, 40, 260, 100) / 100};--lx:${n(hd.logoX, -120, 120, 0)}px;--nx:${n(hd.nameX, -120, 120, 0)}px"`;
};
// الاسم الكبير في آخر الصفحة: الشعار أو صورة مرفوعة، بالحجم والمكان واللون اللي في اللوحة
function bigMark(s) {
  if (s.noMark) return '';
  const m = s.mark || {}, num = (v, d, lo, hi) => (Number.isFinite(+v) && v != null ? Math.max(lo, Math.min(hi, +v)) : d);
  const side = ['left', 'center', 'right'].includes(m.align) ? m.align : 'center';
  const pick = (v) => (['accent', 'light', 'primary', 'dark'].includes(v) ? `var(--${v})` : '');
  const color = (pick(m.color) ? `;color:${pick(m.color)}` : '') + (pick(m.color2) ? `;--c2:${pick(m.color2)}` : '');
  const p = m.pet || {}, src = p.image ? null : 'assets/brand/mascot.webp';
  const pet = p.off ? '' : `<span class="mascot${p.still ? '' : ' alive'}" style="--mx:${num(p.x, 52, 0, 100)}%;--ms:${num(p.size, 100, 30, 170) / 100}">${src ? '<img src="assets/brand/mascot.webp" width="491" height="657" alt="" loading="lazy">' : img(p.image)}<i class="zap"></i></span>`;
  return `<div class="mark rv at-${side}${pet ? ' has-pet' : ''}" aria-hidden="true" style="--ms0:${num(p.size, 100, 30, 170) / 100};--w:${num(m.size, 100, 10, 100)}%;--o:${num(m.opacity, 100, 5, 100) / 100};--gap:${num(m.gap, 100, 0, 250) / 100}${color}"><span class="wmwrap">${m.image ? img(m.image) : wordmark(C.brand)}${pet}</span></div>`;
}
const words = (s) => String(s).split(/(\s+)/).map((w, i) => (w.trim() ? `<span class="w" style="--i:${i / 2}">${esc(w)}</span>` : w)).join('');
const scene = (image, none) => `<div class="scene" aria-hidden="true">
  <div class="smoke a"></div>${image ? `<div class="art">${img(image, '', true, { sizes: '(max-width: 860px) 100vw, 62vw' })}</div>` : !none ? '<div class="art beast"><canvas></canvas><img src="assets/brand/dragon.webp" srcset="assets/brand/dragon-1200.webp 1200w, assets/brand/dragon.webp 2400w" sizes="(max-width: 860px) 100px, 100vw" width="2400" height="1500" alt="" fetchpriority="high"><img class="glow" src="assets/brand/dragon-glow.webp" width="1200" height="750" alt=""></div>' : ''}
  <div class="smoke b"></div><canvas class="embers"></canvas></div>`;

function cta(cls = 'btn') {
  const k = C.contact;
  const href = safeUrl(k.ctaUrl) || waLink(k.whatsapp, t(k.waText)) || (k.email ? 'mailto:' + k.email : '');
  if (href) return `<a class="${cls}" href="${esc(href)}"${ext(href)}>${esc(t(k.cta))}</a>`;
  return preview ? `<span class="${cls} off">${esc(t(k.cta))}</span>` : '';
}
const ratioOf = (w) => { const m = C.media?.[w.image]; return m?.w ? m.w / m.h : w.ratio || 1.7778; };
function ratioName(r) {
  const known = [[1.7778, '16:9'], [1, '1:1'], [0.8, '4:5'], [0.5625, '9:16'], [0.6667, '2:3'], [1.3333, '4:3']];
  return known.find(([v]) => Math.abs(v - r) < 0.02)?.[1] || '';
}
// quiet: كارت للعرض بس في الشريط المتحرك، مابيفتحش ومابيوقفش الشريط
function tile(w, i, stage, quiet) {
  const a = ratioOf(w), sizes = stage ? `(max-width: 860px) min(62vw, ${Math.round(a * 260)}px), ${Math.round(a * 418)}px` : `(max-width: 860px) min(66vw, ${Math.round(a * 170)}px), min(92vw, ${Math.round(a * 330)}px)`;
  // قبل وبعد: الصورتين فوق بعض، وخط بيتحرك بينهم لوحده
  const ba = w.image && w.before ? `<span class="ba" aria-hidden="true">${img(w.before, '', false, { sizes, full: false })}<span class="ba-a"><span class="ba-in">${img(w.image, '', false, { sizes, full: false })}</span></span><i class="ba-line"><b class="ba-knob"></b></i><b class="ba-t bt">${ui().before}</b><b class="ba-t at">${ui().after}</b></span>` : '';
  const body = ba ? ba + (t(w.title) ? `<span class="cap">${esc(t(w.title))}</span>` : '') : w.image
    ? img(w.image, t(w.title), false, { sizes, full: false }) + (t(w.title) ? `<span class="cap">${esc(t(w.title))}</span>` : '')
    : `<span class="ph"><span>${esc(t(w.title))}</span><small dir="ltr">${ratioName(ratioOf(w))}</small></span>`;
  // لو العمل فيه صور تانية، بيبان من برا إن جواه أكتر
  const more = w.image ? (w.gallery || []).filter(Boolean).length : 0;
  const badge = more ? `<span class="more" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="7" y="3" width="14" height="14" rx="2.5"/><path d="M4 7v11.5A2.5 2.5 0 0 0 6.5 21H17"/></svg>+${more}</span>` : '';
  const label = more ? `${t(w.title)} (${ui().pics(more + 1)})` : t(w.title);
  const style = `style="--a:${ratioOf(w).toFixed(4)};--i:${i}" aria-label="${esc(label)}"`;
  if (quiet) return `<div class="tile quiet${more ? ' stack' : ''}" role="img" ${style}>${body}${badge}</div>`;
  return `<button class="tile${more ? ' stack' : ''}${ba ? ' has-ba' : ''}" type="button" data-work="${esc(w.id)}" ${style}>${body}${badge}<i class="sheen"></i></button>`;
}
// شكل ورا كلمة العنوان نفسها
const BACKS = ['slab', 'brush', 'frame', 'glow'];
const titleHtml = (s) => {
  const m = s.mark || {}, back = m.back ?? (s.type === 'reviews' ? 'slab' : 'none');
  if (!BACKS.includes(back)) return esc(t(s.title));
  return `<span class="hb b-${back}"${m.colorOn && hex(m.color) ? ` style="--mk:${m.color}"` : ''}>${esc(t(s.title))}</span>`;
};
const head = (s) => `<div class="head rv"><h2>${titleHtml(s)}</h2>${t(s.text) ? `<p>${esc(t(s.text))}</p>` : ''}</div>`;
const star = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L10 14.9l-5.2 2.8 1-5.9L1.500 7.700l5.900-.8z"/></svg>';

// الزائر بيشوف الجاهز بس: الأعمال اللي ليها صورة والآراء الحقيقية
const works = () => C.sections.filter((s) => s.type === 'work' && s.on).flatMap((s) => liveWorks(s));
const liveWorks = (s) => s.items.filter((w) => w.on && (w.image || preview));
const hex = (c) => /^#[0-9a-f]{6}$/i.test(c || '');
const liveReviews = (s) => s.items.filter((r) => r.on && (preview || !r.sample) && (t(r.text) || r.shot));

const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>';
// المختار بيتعرض على المسرح، والباقي تحته. مع أي قسم بيظهر القسم كامل
const staged = (s) => { const f = liveWorks(s).filter((w) => w.featured); return f.length > 1 ? f.slice(0, 8) : []; };
// الأقسام: قسم رئيسي وجواه أقسام فرعية (مستوى واحد)
const parentOf = (s, c) => (c.parent && s.categories.some((p) => p.id === c.parent && !p.parent) ? c.parent : '');
const subsOf = (s, id) => s.categories.filter((c) => parentOf(s, c) === id);
const inCat = (s, w, id) => w.cat === id || subsOf(s, id).some((c) => c.id === w.cat);
// كل عمل بيختار يظهر في المسرح، أو في الأعمال، أو الاتنين
const inWall = (w, top) => w.wall ?? !top.includes(w);
function wallTiles(s, cat) {
  const top = staged(s), items = focusCat ? liveWorks(s) : liveWorks(s).filter((w) => inWall(w, top));
  // قسم "لوحده": شغله مش بيظهر في "الكل"، بس لما حد يختار القسم ده
  const solo = (w) => { const c = s.categories.find((x) => x.id === w.cat); return !!c && (c.solo || !!s.categories.find((p) => p.id === parentOf(s, c))?.solo); };
  const list = cat === 'all' ? items.filter((w) => !solo(w)) : items.filter((w) => inCat(s, w, cat));
  return list.map((w, i) => tile(w, i % 4)).join('').replaceAll('class="tile"', 'class="tile rv"');
}

// ---------- السكاشن ----------
const R = {
  hero(s) {
    const work = C.sections.find((x) => x.type === 'work' && shown(x));
    const stats = s.stats.filter((x) => x.value);
    return { cls: 'hero', back: scene(s.image, s.noArt), html: `
      <h1 dir="auto">${words(t(s.title))}</h1>
      <p class="lead">${esc(t(s.text))}</p>
      <div class="acts">${cta()}${work && t(s.workLabel) ? `<a class="btn ghost" href="#${esc(work.id)}">${esc(t(s.workLabel))}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15M5.5 12.5 12 19l6.5-6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></a>` : ''}</div>
      ${stats.length ? `<dl class="stats">${stats.map((x) => `<div><dt>${esc(t(x.label))}</dt><dd>${esc(x.value)}</dd></div>`).join('')}</dl>` : ''}` };
  },
  work(s) {
    if (focusCat) {
      const bar = filterBar(s, focusCat.id);
      return { cls: 'work focus', html: `<div class="head rv"><h2><span class="hb b-slab">${esc(t(focusCat.name))}</span></h2></div>
        ${bar ? `<div class="fbar rv" data-fbar="${esc(s.id)}">${bar}</div>` : ''}
        <div class="wall" data-wall="${esc(s.id)}">${wallTiles(s, focusCat.id)}</div>
        <div class="fback rv"><a class="btn ghost" href="./"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>${esc(lang === 'ar' ? 'شوف البورتفوليو كله' : 'See the full portfolio')}</a></div>` };
    }
    const items = liveWorks(s);
    const cats = s.categories.filter((c) => !parentOf(s, c) && items.some((w) => inCat(s, w, c.id)));
    const stage = staged(s);
    const st = s.stage || {}, loop = st.mode !== 'manual' && document.documentElement.classList.contains('live');
    const size = Math.max(60, Math.min(130, +st.size || 100)) / 100;
    const b = (id, label) => `<button type="button" class="chip" data-filter="${esc(id)}" aria-pressed="${id === 'all'}">${esc(label)}</button>`;
    return { cls: 'work', html: `${head(s)}
      ${stage.length ? `<div class="show rv${loop ? ' loop' : ''}${st.noNames ? ' anon' : ''}" data-show="${esc(s.id)}" style="--size:${size}"><div class="amb"></div><div class="amb"></div><div class="stage"${loop ? '' : ' tabindex="0"'}>${stage.map((w, i) => tile(w, i, true, loop && !st.open)).join('')}</div>
        ${loop ? (st.noNames ? '' : '<div class="deck"><p class="now"></p></div>') : `<div class="deck"><button type="button" class="arrow" data-step="-1" aria-label="${ui().prev}">${arrow}</button><p class="now" aria-live="polite"></p><button type="button" class="arrow next" data-step="1" aria-label="${ui().next}">${arrow}</button></div>`}</div>` : ''}
      ${cats.length > 1 || cats.some((c) => subsOf(s, c.id).length) ? `<div class="fbar rv" data-fbar="${esc(s.id)}">${filterBar(s, 'all')}</div>` : ''}
      <div class="wall" data-wall="${esc(s.id)}">${wallTiles(s, 'all')}</div>` };
  },
  services(s) {
    return { html: `${head(s)}<ul class="rows">${s.items.filter((x) => x.on).map((x, i) => `<li class="rv" style="--i:${i}"><h3>${esc(t(x.title))}</h3><p>${esc(t(x.text))}</p>${t(x.price) ? `<strong>${esc(t(x.price))}</strong>` : ''}</li>`).join('')}</ul>` };
  },
  reviews(s) {
    const st = s.strip || {}, loop = st.mode !== 'grid';
    const css = [`--cw:${Math.max(60, Math.min(160, +st.size || 100)) / 100}`, st.starOn && hex(st.star) && `--star:${st.star}`, st.cardOn && hex(st.card) && `--card:${st.card}`].filter(Boolean).join(';');
    const initials = (n) => esc(String(n || '').trim().split(/\s+/).slice(0, 2).map((w) => [...w][0] || '').join('').toUpperCase());
    return { html: `${head(s)}<div class="rshow rv${loop ? ' loop' : ''}" data-rev="${esc(s.id)}" style="${esc(css)}"><div class="stage">${liveReviews(s).map((r, i) => {
      const n = Math.min(5, Math.max(0, Math.round(+r.rating || 0)));
      const href = safeUrl(r.link);
      return `<figure class="rcard" style="--i:${i}">
        ${preview && r.sample ? `<span class="eg">${ui().sample}</span>` : ''}
        ${n ? `<div class="stars" role="img" aria-label="${ui().stars(n)}">${star.repeat(n)}</div>` : ''}
        ${t(r.text) ? `<blockquote dir="auto">"${esc(t(r.text))}"</blockquote>` : ''}
        ${r.shot ? `<button class="shot" type="button" data-shot="${esc(r.shot)}" aria-label="${esc(r.name)}">${img(r.shot, '', false, { sizes: '384px', full: false })}</button>` : ''}
        <figcaption class="who">${r.photo ? img(r.photo, '') : `<span class="ini" aria-hidden="true">${initials(r.name)}</span>`}<div><b>${href ? `<a href="${esc(href)}"${ext(href)}>${esc(r.name)}</a>` : esc(r.name)}</b>${t(r.role) ? `<span>${esc(t(r.role))}</span>` : ''}</div></figcaption>
      </figure>`;
    }).join('')}</div></div>` };
  },
  text(s) {
    const href = safeUrl(s.link);
    const pic = s.image ? img(s.image, '', false, { sizes: '(max-width: 860px) 70vw, 42vw' }) : s.id === 'about' && !s.noImage ? '<img src="assets/brand/about.webp" width="1000" height="1061" alt="" loading="lazy">' : '';
    return { html: `<div class="about${pic ? ' pic' : ''}">${pic ? `<div class="portrait"><div class="frame rv"${s.live?.off ? '' : ` data-live="${esc(s.id)}"`}>${pic}${s.live?.off || s.live?.noEmbers ? '' : '<canvas class="embers" aria-hidden="true"></canvas>'}</div></div>` : ''}<div class="rv copy" style="--i:1"><h2 style="--n:${[...t(s.title)].length || 1}">${esc(t(s.title))}</h2><p>${esc(t(s.text))}</p>${href && t(s.button) ? `<a class="btn" href="${esc(href)}"${ext(href)}>${esc(t(s.button))}</a>` : ''}</div></div>` };
  },
  faq(s) {
    return { html: `${head(s)}<div class="faq">${s.items.filter((x) => x.on && t(x.q)).map((x) => `<details><summary>${esc(t(x.q))}</summary><p>${esc(t(x.a))}</p></details>`).join('')}</div>` };
  },
  contact(s) {
    const lp = C.linkPage;
    const toLinks = lp?.replace && liveLinks().length ? `<a class="btn ghost lbtn" href="links.html">${chain}${esc(t(lp.button) || (lang === 'ar' ? 'كل لينكاتي' : 'All my links'))}</a>` : '';
    return { cls: 'contact', back: '<div class="scene" aria-hidden="true"><div class="smoke a"></div><div class="smoke b"></div><canvas class="embers"></canvas></div>', html: `<div class="rv"><h2>${esc(t(s.title))}</h2><p>${esc(t(s.text))}</p>${cta()}</div>
      ${toLinks ? `<div class="soc wide">${toLinks}</div>` : socList(socLinks())}
      ${bigMark(s)}${t(s.note) ? `<p class="note">${esc(t(s.note))}</p>` : ''}` };
  },
};

const chain = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const socLinks = () => {
  const k = C.contact;
  const links = k.socials.map((x) => ({ url: safeUrl(x.url), ...socialIcon(x.url), name: x.label || socialIcon(x.url).name, icon: x.icon })).filter((x) => x.url);
  if (k.email) links.push({ url: 'mailto:' + k.email, ...socialIcon('mailto:'), name: k.email });
  return links;
};
// لينكات آخر الموقع: زراير عريضة فيها الأيقونة والاسم، بنفس عرض زرار التواصل
const socList = (links) => (links.length ? `<ul class="soc wide">${links.map((x) => `<li><a class="btn ghost sbtn" href="${esc(x.url)}"${ext(x.url)}><span class="sic">${x.icon ? img(x.icon, '') : x.svg}</span><span dir="auto">${esc(/^[a-z]/.test(x.name) ? x.name[0].toUpperCase() + x.name.slice(1) : x.name)}</span></a></li>`).join('')}</ul>` : '');
const liveLinks = () => (C.linkPage?.items || []).filter((x) => x.on !== false && safeUrl(x.url));

// ---------- صفحة اللينكات (زي لينك تري) ----------
function renderLinks() {
  const L = C.linkPage || {};
  const name = t(L.title) || C.brand.name;
  document.title = name;
  const about = C.sections.find((s) => s.id === 'about');
  const photo = L.photo ? img(L.photo, name, true) : about?.image ? img(about.image, name, true) : `<img src="assets/brand/about.webp" width="1000" height="1061" alt="${esc(name)}">`;
  const go = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  // السوشيال بيظهر زراير عريضة تحت اللينكات، بنفس شكلها
  const socs = L.noSocials ? [] : socLinks().map((x) => ({ url: x.url, icon: x.icon, svg: x.svg, name: /^[a-z]/.test(x.name) ? x.name[0].toUpperCase() + x.name.slice(1) : x.name }));
  const all = [...liveLinks().map((x) => { const url = safeUrl(x.url), ic = socialIcon(url); return { url, hot: x.hot, icon: x.icon, svg: ic.svg, name: t(x.label) || ic.name }; }), ...socs];
  const items = all.map((x, i) => `<li class="rv" style="--i:${i + 3}"><a class="lk${x.hot ? ' hot' : ''}" href="${esc(x.url)}"${ext(x.url)}><span class="lki">${x.icon ? img(x.icon, '') : x.svg}</span><span class="lkt" dir="auto">${esc(x.name)}</span><span class="lka">${go}</span><i class="sheen"></i></a></li>`).join('');
  const wa = !L.noCta ? cta('btn lcta') : '';
  app.innerHTML = `<div class="sec lpage t-dark"><div class="scene" aria-hidden="true"><div class="smoke a"></div><div class="smoke b"></div><canvas class="embers"></canvas></div>
    <div class="ltop">${L.noBack ? '<span></span>' : `<a class="lback" href="./"><span class="brand"${brandStyle(C.brand)}>${brandMark(C.brand)}</span></a>`}${langButton(C.brand)}</div>
    <main class="lin">
      <div class="lav rv"><div class="lring">${photo}</div></div>
      <h1 class="lname rv" style="--i:1" dir="auto"><span class="hb b-slab">${esc(name)}</span></h1>
      ${t(L.bio) ? `<p class="lbio rv" style="--i:2" dir="auto">${esc(t(L.bio))}</p>` : ''}
      ${items ? `<ul class="lks">${items}</ul>` : preview ? '<p class="lbio">ضيف لينكات من اللوحة علشان تظهر هنا.</p>' : ''}
      ${wa ? `<div class="rv lwa" style="--i:${all.length + 3}">${wa}</div>` : ''}
      ${L.noBack ? '' : `<a class="btn ghost lhome rv" href="./" style="--i:${all.length + 4}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>${esc(t(L.back) || (lang === 'ar' ? 'شوف البورتفوليو' : 'See the portfolio'))}</a>`}
    </main>${footer()}</div>`;
  fitMark();
  animate();
}

// سطر حقوق الملكية في آخر الصفحة خالص. {year} بتبقى السنة الحالية
function footer() {
  const ft = C.footer || {};
  if (ft.off) return '';
  const def = lang === 'ar' ? 'جميع الحقوق محفوظة © {year} {name}' : '© {year} {name}. All rights reserved.';
  // الاسم والسنة بيتعزلوا علشان العربي والإنجليزي مايتلخبطوش في نفس السطر
  const text = esc(t(ft.text) || def).replaceAll('{year}', `<bdi>${new Date().getFullYear()}</bdi>`).replaceAll('{name}', `<bdi>${esc(C.brand.name)}</bdi>`);
  const st = C.stats || {};
  if (st.show) queueMicrotask(fillViews);
  return `<footer class="foot"><p dir="${t(ft.text) ? 'auto' : lang === 'ar' ? 'rtl' : 'ltr'}">${text}</p>${st.show ? '<p class="vw" data-views hidden></p>' : ''}</footer>`;
}

// عدد المشاهدات تحت حقوق الملكية، لو اتفعّل من اللوحة ووصل للرقم اللي اتحدد
let viewsN = null;
async function fillViews() {
  if (!app.querySelector('[data-views]')) return;
  try { viewsN ??= await read('all'); } catch { return; }
  const el = app.querySelector('[data-views]'), st = C.stats || {};
  if (!el || viewsN < (+st.min || 0)) return;
  const eye = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5C6.5 5 2.7 9.3 1.5 12c1.2 2.7 5 7 10.5 7s9.3-4.3 10.5-7C21.3 9.3 17.5 5 12 5Zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8Z"/></svg>';
  el.innerHTML = `${eye}<bdi>${short(viewsN)}</bdi> ${lang === 'ar' ? 'مشاهدة' : 'views'}`;
  el.dir = lang === 'ar' ? 'rtl' : 'ltr';
  el.hidden = false;
}
const count = () => { if (!preview) track(page, focusCat?.id); };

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
  if (page === 'links') return renderLinks();
  document.title = t(C.seo.title) || C.brand.name;
  // صفحة قسم لوحده: القسم ده + التواصل، وزرار يرجّع للبورتفوليو كله
  focusCat = null;
  let list = C.sections.filter((s) => shown(s) && R[s.type]);
  if (focusId) {
    const sec = list.find((s) => s.type === 'work' && s.categories.some((c) => c.id === focusId));
    focusCat = sec?.categories.find((c) => c.id === focusId) || null;
    if (focusCat) { list = list.filter((s) => s === sec || s.type === 'contact'); document.title = `${t(focusCat.name)} | ${C.brand.name}`; }
  }
  const links = focusCat ? [] : list.filter((s) => t(s.nav)).map((s) => [s.id, t(s.nav)]);
  // كل سكشن بيبدأ بلون اللي قبله ويدوب للونه، فمفيش فاصل بينهم
  const toneOf = (s) => (s.type !== 'hero' && ['primary', 'accent', 'light'].includes(s.tone) ? s.tone : 'dark');
  app.innerHTML = `
    <header class="top">
      <a class="brand" href="${focusCat ? './' : '#top'}"${brandStyle(C.brand)}>${brandMark(C.brand)}</a>
      <nav>${links.map(([id, l]) => `<a href="#${esc(id)}">${esc(l)}</a>`).join('')}</nav>
      ${links.length ? `<details class="menu"><summary>${ui().menu}</summary><ul>${links.map(([id, l]) => `<li><a href="#${esc(id)}">${esc(l)}</a></li>`).join('')}</ul></details>` : ''}
      ${langButton(C.brand)}${C.contact.hideNav ? '' : cta()}
    </header>
    <main>${list.map((s, i) => { const r = R[s.type](s), from = i ? toneOf(list[i - 1]) : toneOf(s), melt = s.type !== 'hero' && from !== toneOf(s); return `<section style="--prev:var(--${from})" id="${esc(s.id)}" data-sec="${esc(s.id)}" class="sec ${s.type === 'hero' ? '' : 't-' + toneOf(s)}${melt ? ' melt' : ''} ${r.cls || ''}">${r.back || ''}<div class="in">${r.html}</div></section>`; }).join('')}</main>${footer()}`;
  fitMark();
  animate();
}

let stops = [];
function animate() {
  stops.forEach((f) => f());
  stops = [];
  if (fx.embers) app.querySelectorAll('canvas.embers').forEach((c) => stops.push(ember(c, fx.amount, lite)));
  app.querySelectorAll('.beast').forEach((el) => stops.push(dragonEye(el, { move: document.documentElement.classList.contains('live'), color: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(), lite })));
  app.querySelectorAll('.show').forEach((el) => {
    if (!el.classList.contains('loop')) return stops.push(coverflow(el));
    const st = C.sections.find((x) => x.id === el.dataset.show)?.stage || {};
    stops.push(marquee(el, { id: el.dataset.show, speed: Math.max(5, Math.min(250, +st.speed || 55)), reverse: !!st.reverse, hover: !st.noPause, flat: !!st.flat }));
  });
  app.querySelectorAll('.rshow.loop').forEach((el) => {
    const st = C.sections.find((x) => x.id === el.dataset.rev)?.strip || {};
    stops.push(marquee(el, { id: 'rev-' + el.dataset.rev, speed: Math.max(5, Math.min(250, +st.speed || 40)), reverse: !!st.reverse, hover: !st.noPause, flat: true, even: true }));
  });
  app.querySelectorAll('.wall').forEach((el) => stops.push(justify(el)));
  if (document.documentElement.classList.contains('live')) app.querySelectorAll('.mascot.alive').forEach((el) => stops.push(mascot(el)));
  if (document.documentElement.classList.contains('live')) app.querySelectorAll('[data-live]').forEach((el) => {
    const s = C.sections.find((x) => x.id === el.dataset.live);
    stops.push(living(el, { depth: s.image ? '' : 'assets/brand/about-depth.webp', amount: Math.max(0.2, Math.min(1.8, (+s.live?.amount || 100) / 100)), lite }));
  });
  if (fx.motion) stops.push(reveal(app), tilt(app), parallax(app));
  const top = app.querySelector('.top');
  if (top) {
    const on = () => top.classList.toggle('solid', scrollY > 40);
    on();
    addEventListener('scroll', on, { passive: true });
    const spy = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) top.querySelectorAll('nav a').forEach((a) => a.classList.toggle('here', a.hash === '#' + e.target.id)); }), { rootMargin: '-45% 0px -54%' });
    app.querySelectorAll('.sec').forEach((x) => spy.observe(x));
    stops.push(() => { removeEventListener('scroll', on); spy.disconnect(); });
  }
}
const langButton = (b) => (b.langs === 'both' ? `<button class="lang" type="button" data-lang aria-label="${ui().otherLabel}">${ui().other}</button>` : '');

// الاسم الكبير في آخر الصفحة بياخد عرض الشاشة بالظبط
function fitMark() {
  const m = app.querySelector('.mark');
  if (!m) return;
  m.style.fontSize = '100px';
  if (m.querySelector('.wm, img')) return;
  const w = m.firstElementChild.getBoundingClientRect().width;
  if (w) m.style.fontSize = Math.min(420, (100 * m.clientWidth) / w) + 'px';
}
addEventListener('resize', fitMark);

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
  if (w.before) return openCompare(w);
  const pics = [w.image, ...(w.gallery || [])];
  const sizes = ratioOf(w) > 1.5 && pics.length === 1 && !vid;
  const note = [t(w.client), t(w.text)].filter(Boolean).join('\n');
  const go = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const nav = pics.length > 1 ? `<button type="button" class="vstep prev" data-pic="-1" aria-label="${ui().prevPic}">${arrow}</button><button type="button" class="vstep next" data-pic="1" aria-label="${ui().nextPic}">${arrow}</button><div class="vdots"><span class="vcount" aria-live="polite"></span><button type="button" data-grid>${ui().allPics}</button></div>` : '';
  openViewer(`
    <div class="vbar"><div class="vhead">${t(w.title) ? `<h2>${esc(t(w.title))}</h2>` : ''}${link ? `<a class="btn ghost plink" href="${esc(link)}"${ext(link)}>${go}${ui().open}</a>` : ''}</div>${sizes ? `<div class="sizes">${['full', 'feed', 'mini'].map((z) => `<button type="button" data-size="${z}" aria-pressed="${z === 'full'}">${ui()[z]}</button>`).join('')}</div>` : ''}${zoomBar()}</div>
    <div class="vbody${pics.length + !!vid > 1 ? ' many' : ''}"${sizes ? ` data-size="full" style="--a:${ratioOf(w).toFixed(4)}"` : ''}>${vid ? `<iframe class="${vid.tall ? 'tall' : ''}" src="https://www.youtube-nocookie.com/embed/${vid.id}" title="${esc(t(w.title))}" allow="fullscreen; encrypted-media; picture-in-picture"></iframe>` : ''}${pics.map((p) => bigImg(p, t(w.title))).join('')}</div>
    ${note ? `<div class="vfoot"><p>${esc(note)}</p></div>` : '<div></div>'}${nav}`);
}
// عارض قبل وبعد: اسحب الخط، أو سيبه يتحرك لوحده
function openCompare(w) {
  const link = safeUrl(w.link);
  const go = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  openViewer(`<div class="vbar"><div class="vhead">${t(w.title) ? `<h2>${esc(t(w.title))}</h2>` : ''}${link ? `<a class="btn ghost plink" href="${esc(link)}"${ext(link)}>${go}${ui().open}</a>` : ''}</div><div class="zbar"><button type="button" data-close>${ui().close}</button></div></div>
    <div class="vbody cmpbody"><div class="cmp" style="--a:${ratioOf(w).toFixed(4)};--p:50%">${bigImg(w.before)}<div class="cmp-a">${bigImg(w.image, t(w.title))}</div><i class="cmp-line"><b></b></i><span class="ba-t bt">${ui().before}</span><span class="ba-t at">${ui().after}</span><input type="range" min="0" max="100" step="0.1" value="50" aria-label="${ui().before} / ${ui().after}"></div></div><div></div>`, true);
  const box = viewer.querySelector('.cmp'), range = box.querySelector('input');
  let auto = true, t0 = performance.now(), raf = 0;
  const set = (p) => { box.style.setProperty('--p', p + '%'); range.value = p; };
  const sweep = (now) => { if (!auto || !box.isConnected) return; set(50 + 32 * Math.sin((now - t0) / 1100)); raf = requestAnimationFrame(sweep); };
  if (document.documentElement.classList.contains('live')) raf = requestAnimationFrame(sweep);
  const stopAuto = () => { auto = false; cancelAnimationFrame(raf); };
  const at = (e) => { const r = box.getBoundingClientRect(); set(Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100))); };
  box.addEventListener('pointerdown', (e) => { stopAuto(); at(e); try { box.setPointerCapture(e.pointerId); } catch {} box.classList.add('drag'); });
  box.addEventListener('pointermove', (e) => { if (box.classList.contains('drag') || e.pointerType === 'mouse') { stopAuto(); at(e); } });
  box.addEventListener('pointerup', () => box.classList.remove('drag'));
  range.addEventListener('input', () => { stopAuto(); set(+range.value); });
}
const zoomBar = () => `<div class="zbar"><button type="button" data-zoom="-1" aria-label="${ui().zout}">−</button><button type="button" data-zoom="0" title="${ui().zreset}">100%</button><button type="button" data-zoom="1" aria-label="${ui().zin}">+</button><button type="button" data-close>${ui().close}</button></div>`;
let unzoom = () => {};
function openViewer(html, still = false) {
  unzoom();
  viewer.innerHTML = html;
  viewer.showModal();
  sharpen(viewer, openMedia);
  unzoom = still ? () => {} : zoomer(viewer);
}
viewer.addEventListener('click', (e) => {
  const size = e.target.closest('button[data-size]');
  if (size) {
    viewer.querySelector('.vbody').dataset.size = size.dataset.size;
    viewer.querySelectorAll('button[data-size]').forEach((b) => b.setAttribute('aria-pressed', b === size));
  } else if (e.target.closest('[data-close]') || e.target.classList.contains('vbody')) viewer.close();
});
viewer.addEventListener('close', () => { unzoom(); viewer.innerHTML = ''; });

// سلايدر قبل وبعد في الأعمال: بيتحرك بس لما تمسك الدايرة وتسحبها. باقي الصورة بيفتح العمل عادي
let baDrag = null;
app.addEventListener('pointerdown', (e) => {
  const knob = e.target.closest?.('.ba-knob');
  if (!knob || e.button) return;
  e.preventDefault(); e.stopPropagation(); // الشريط المتحرك مايتسحبش معاها
  const tile = knob.closest('.has-ba');
  baDrag = { id: e.pointerId, ba: tile.querySelector('.ba'), tile };
  try { knob.setPointerCapture(e.pointerId); } catch {}
  tile.classList.add('grab');
}, true);
app.addEventListener('pointermove', (e) => {
  if (!baDrag || e.pointerId !== baDrag.id) return;
  const r = baDrag.ba.getBoundingClientRect();
  baDrag.ba.style.setProperty('--p', (Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 100).toFixed(2) + '%');
  baDrag.moved = true;
});
const baUp = (e) => {
  if (!baDrag || e.pointerId !== baDrag.id) return;
  baDrag.tile.classList.remove('grab');
  baDrag.tile.dataset.held = '1'; // الضغطة اللي بعد السحب ماتفتحش العمل
  setTimeout(() => { if (baDrag?.tile) delete baDrag.tile.dataset.held; baDrag = null; }, 0);
};
app.addEventListener('pointerup', baUp);
app.addEventListener('pointercancel', baUp);
app.addEventListener('click', (e) => { const t = e.target.closest?.('[data-held]'); if (t || e.target.closest?.('.ba-knob')) { e.preventDefault(); e.stopPropagation(); } }, true);
app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-filter],[data-work],[data-shot],[data-lang],.menu a');
  if (preview) {
    const sec = e.target.closest('[data-sec]');
    if (sec) parent.postMessage({ type: 'edit', id: sec.dataset.sec, work: el?.dataset.work }, location.origin);
    if (e.target.closest('a[target=_blank], a[href^="mailto:"]')) e.preventDefault();
  }
  if (!el) return;
  if (el.dataset.filter) pickFilter(el);
  else if (el.dataset.work) { if (!preview) openWork(el.dataset.work); }
  else if (el.dataset.shot) {
    openViewer(`<div class="vbar"><span></span>${zoomBar()}</div><div class="vbody">${bigImg(el.dataset.shot)}</div>`);
  } else if ('lang' in el.dataset) {
    lang_choice = lang === 'ar' ? 'en' : 'ar';
    try { localStorage.setItem('portfolio-lang', lang_choice); } catch {}
    mode === 'gate' ? renderGate() : render();
  } else el.closest('details').open = false;
});

function filterBar(s, active) {
  if (focusCat) {
    const subs = subsOf(s, focusCat.id).filter((c) => liveWorks(s).some((w) => inCat(s, w, c.id)));
    const b = (id, label) => `<button type="button" class="chip" data-filter="${esc(id)}" aria-pressed="${id === active}">${esc(label)}</button>`;
    return subs.length ? `<div class="filters">${b(focusCat.id, ui().all)}${subs.map((c) => b(c.id, t(c.name))).join('')}</div>` : '';
  }
  const items = liveWorks(s), has = (id) => items.some((w) => inCat(s, w, id));
  const cur = s.categories.find((c) => c.id === active), top = cur ? parentOf(s, cur) || cur.id : 'all';
  const b = (id, label, on, cls = '') => `<button type="button" class="chip${cls}" data-filter="${esc(id)}" aria-pressed="${on}">${esc(label)}</button>`;
  const tops = s.categories.filter((c) => !parentOf(s, c) && has(c.id));
  const subs = top === 'all' ? [] : subsOf(s, top).filter((c) => has(c.id));
  return `<div class="filters">${b('all', ui().all, top === 'all')}${tops.map((c) => b(c.id, t(c.name), c.id === top, subsOf(s, c.id).some((x) => has(x.id)) ? ' parent' : '')).join('')}</div>`
    + (subs.length ? `<div class="filters subs">${b(top, ui().all, active === top)}${subs.map((c) => b(c.id, t(c.name), c.id === active)).join('')}</div>` : '');
}
function pickFilter(el) {
  const sec = el.closest('[data-sec]');
  const wall = sec.querySelector('.wall');
  const s = C.sections.find((x) => x.id === wall.dataset.wall);
  const swap = () => {
    const bar = sec.querySelector('[data-fbar]'), id = el.dataset.filter;
    if (bar) { bar.innerHTML = filterBar(s, id); bar.querySelector(`[data-filter="${CSS.escape(id)}"][aria-pressed=true]`)?.focus({ preventScroll: true }); }
    wall.innerHTML = wallTiles(s, id);
    wall.justify?.();
    wall.querySelectorAll('.tile').forEach((x) => x.classList.add('on'));
  };
  if (!fx.motion || !document.startViewTransition) return swap();
  // كل عمل بيتحرك من مكانه القديم للجديد
  const name = () => wall.querySelectorAll('.tile').forEach((x) => { x.style.viewTransitionName = 'w-' + x.dataset.work.replace(/\W/g, ''); });
  name();
  document.startViewTransition(() => { swap(); name(); }).finished.finally(() => wall.querySelectorAll('.tile').forEach((x) => { x.style.viewTransitionName = ''; }));
}

// ---------- صفحة القفل ----------
function renderGate() {
  mode = 'gate';
  const g = gateEnv.gate;
  setLang(g.brand);
  applyBrand(g.brand);
  document.title = g.brand.name;
  const wa = waLink(g.whatsapp, t(g.waText));
  app.innerHTML = `<div class="sec hero gate">${scene('', g.noArt)}<div class="in">
    <div class="gtop"><span class="brand"${brandStyle(g.brand)}>${brandMark(g.brand)}</span>${langButton(g.brand)}</div>
    <main><h1 dir="auto">${words(t(g.title))}</h1><p>${esc(t(g.text))}</p>${wa ? `<a class="btn" href="${esc(wa)}" target="_blank" rel="noopener">${esc(t(g.cta))}</a>` : ''}
      <details><summary>${ui().have}</summary><form><input name="p" type="password" autocomplete="off" required aria-label="${ui().pass}" placeholder="${ui().pass}"><button class="btn">${ui().enter}</button></form><p role="status"></p></details></main></div></div>`;
  animate();
  app.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); unlock(e.target.p.value); });
}
async function unlock(pass) {
  const status = app.querySelector('[role=status]');
  status.textContent = wordsFor(lang, gateEnv.gate.ui).wait;
  try {
    const { key, content } = await openEnvelope(gateEnv, pass.trim());
    encKey = key; C = content;
    document.documentElement.classList.add('boot');
    render();
    count();
    scrollTo(0, 0);
  } catch {
    app.querySelector('.gate details').open = true;
    status.textContent = wordsFor(lang, gateEnv.gate.ui).bad;
  }
}

// ---------- البداية ----------
if (preview) {
  let urls = {};
  mediaUrl = (n) => urls[n] || 'data:,';
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== parent) return;
    if (e.data?.type === 'content') { C = e.data.content; urls = e.data.urls; render(); }
    // scrollIntoView كان بيحرّك لوحة التحكم نفسها
    const to = e.data?.type === 'goto' && document.getElementById(e.data.id);
    if (to) scrollTo(0, to.getBoundingClientRect().top + scrollY);
  });
  parent.postMessage({ type: 'ready' }, location.origin);
} else {
  try {
    // حماية بسيطة للأعمال: منع الضغط يمين والسحب على الصور. مش قفل حقيقي، بس بيصعّب النسخ العادي
  const guard = (e) => { if (C?.brand?.protect !== false && e.target.closest?.('img, .tile, .frame, .vbody')) e.preventDefault(); };
  document.addEventListener('contextmenu', guard);
  document.addEventListener('dragstart', guard);
  // index.html بيبدأ تحميل المحتوى من بدري بالتوازي مع الكود
    const res = await (window.siteData || fetch('data/site.json?t=' + Date.now(), { cache: 'no-store' }));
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
      count();
      if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  } catch (err) {
    console.error(err);
    app.innerHTML = `<p style="padding:3rem 1.5rem">الموقع ماحمّلش. اعمل تحديث للصفحة.<br>The site didn't load. Refresh the page.</p>`;
  }
}
