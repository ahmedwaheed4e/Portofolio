import { sortable } from './mascot.js';
import { canShrink, makeVariants, variantFile } from './variants.js';
import { WORDS } from './ui.js?v=11';
import { socialIcon, KNOWN } from './icons.js';
import { dayKey, markMe, readMany } from './stats.js?v=1';
import { FONTS, ITERATIONS, esc, waLink, alwaysPlain, toB64, deriveKey, encryptBytes, decryptBytes, openEnvelope, mimeOf } from './shared.js';

// اللوحة ماتشتغلش جوه صفحة تانية، علشان محدش يخدعك تدوس على حاجة وهي مستخبية
if (window.top !== window.self) { document.documentElement.innerHTML = ''; throw new Error('framed'); }
// لو المتصفح فاتح نسخة قديمة من اللوحة، بنفتح الجديدة لوحدنا. المسودة محفوظة على الجهاز فمش بتضيع
const BUILD = 33;
fetch('assets/build.txt?t=' + Date.now(), { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).then((b) => {
  b = parseInt(b, 10);
  const u = new URL(location.href);
  if (b > BUILD && u.searchParams.get('b') !== String(b)) { u.searchParams.set('b', b); location.replace(u); }
}).catch(() => {});
// الجهاز اللي بتفتح منه اللوحة زياراته مش بتتحسب في الإحصائيات
markMe();
const $ = (q, r = document) => r.querySelector(q);
const root = $('#root');
const uid = (n = 8) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
const bi = (ar = '', en = '') => ({ ar, en });
const clone = (x) => structuredClone(x);

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}

// ---------- الحالة ----------
const S = {
  repo: null,        // { owner, repo, token, branch }
  content: null, visibility: 'public',
  baseSha: null,     // نسخة site.json اللي التعديل مبني عليها
  dirty: false, panel: 'start', busy: false,
  pass: '', salt: '', key: null,
  openItems: new Set(), tab: 'edit', device: 'desktop',
};

// ---------- تخزين المسودة على الجهاز ----------
const db = await new Promise((ok, no) => {
  // اسم منفصل لكل موقع على نفس الدومين
  const r = indexedDB.open('portfolio-admin:' + new URL('./', location).pathname, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
const idb = (m, fn) => new Promise((ok, no) => { const tx = db.transaction('kv', m); const r = fn(tx.objectStore('kv')); tx.oncomplete = () => ok(r?.result); tx.onerror = tx.onabort = () => no(tx.error); });
const kvGet = (k) => idb('readonly', (s) => s.get(k));
const kvSet = (k, v) => idb('readwrite', (s) => s.put(v, k));
const kvDel = (k) => idb('readwrite', (s) => s.delete(k));

const credKey = 'portfolio-cred:' + new URL('./', location).pathname;
const readCred = () => { try { return JSON.parse(sessionStorage.getItem(credKey) || localStorage.getItem(credKey)); } catch { return null; } };
function writeCred(remember) {
  const v = JSON.stringify({ owner: S.repo.owner, repo: S.repo.repo, token: S.repo.token, pass: S.pass, remember });
  sessionStorage.setItem(credKey, v);
  remember ? localStorage.setItem(credKey, v) : localStorage.removeItem(credKey);
}
const clearCred = () => { sessionStorage.removeItem(credKey); localStorage.removeItem(credKey); };

// ---------- GitHub ----------
async function gh(path, opt = {}) {
  const { owner, repo, token } = S.repo;
  let res;
  try {
    res = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}${path}`, {
      method: opt.method || 'GET', cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: opt.body ? JSON.stringify(opt.body) : undefined,
    });
  } catch { throw new Error('مفيش اتصال بـ GitHub. راجع الإنترنت وجرّب تاني.'); }
  if (!res.ok) {
    const e = new Error({
      401: 'المفتاح غلط أو انتهى. اعمل مفتاح جديد وادخل بيه.',
      403: 'المفتاح مالوش صلاحية الكتابة، أو GitHub موقف الطلبات مؤقتاً. اتأكد إن Contents على Read and write.',
      404: 'الريبو مش موجود أو المفتاح مش شايفه. راجع الاسم والصلاحيات.',
      409: 'حصل تعديل تاني على الريبو في نفس الوقت. جرّب تاني.',
      422: 'GitHub رفض التعديل. حدّث الصفحة وجرّب تاني، ومسودتك محفوظة.',
    }[res.status] || `GitHub رد بخطأ ${res.status}. جرّب تاني كمان شوية.`);
    e.status = res.status;
    throw e;
  }
  return opt.raw ? res.arrayBuffer() : res.json();
}
// اسم الكوميت بإيميل GitHub المخفي (noreply)، علشان إيميلك الحقيقي مايظهرش في الريبو العام
let who = null;
async function author() {
  if (who) return who;
  const { owner } = S.repo;
  let id = '';
  try { const r = await fetch(`https://api.github.com/users/${encodeURIComponent(owner)}`, { headers: { Accept: 'application/vnd.github+json' } }); if (r.ok) id = (await r.json()).id || ''; } catch {}
  return (who = { name: owner, email: id ? `${id}+${owner}@users.noreply.github.com` : `${owner}@users.noreply.github.com` });
}
const putBlob = async (bytes) => (await gh('/git/blobs', { method: 'POST', body: { content: toB64(bytes), encoding: 'base64' } })).sha;
async function head() {
  const ref = await gh(`/git/ref/heads/${S.repo.branch}`);
  const commit = await gh(`/git/commits/${ref.object.sha}`);
  const tree = await gh(`/git/trees/${commit.tree.sha}?recursive=1`);
  return { commit: ref.object.sha, treeSha: commit.tree.sha, tree: tree.tree.filter((x) => x.type === 'blob') };
}
const decode = (buf) => new TextDecoder().decode(buf);

// ---------- الصور ----------
const urls = {};
async function getBlob(name) {
  const cached = await kvGet('media:' + name);
  if (cached) return cached;
  const m = S.content.media[name] || {};
  let bytes;
  if (S.repo && m.p) bytes = await gh(`/git/blobs/${m.p}`, { raw: true });
  else if (S.repo && m.e && S.key && m.k === S.salt) bytes = await decryptBytes(S.key, await gh(`/git/blobs/${m.e}`, { raw: true }));
  else {
    const r = await fetch('uploads/' + name);
    if (!r.ok) throw new Error('فيه صورة ناقصة ومش عارف أوصلها. احذفها وارفعها تاني.');
    bytes = await r.arrayBuffer();
  }
  const blob = new Blob([bytes], { type: mimeOf(name) });
  await kvSet('media:' + name, blob);
  return blob;
}
async function loadUrls() {
  await Promise.all([...usedMedia(S.content)].filter((n) => !urls[n]).map(async (n) => {
    try { urls[n] = URL.createObjectURL(await getBlob(n)); } catch (e) { console.warn(n, e); }
  }));
}
function usedMedia(c) {
  const out = new Set();
  (function walk(v, k) {
    if (typeof v === 'string') { if (Object.hasOwn(c.media, v)) out.add(v); }
    else if (v && typeof v === 'object') for (const x in v) if (!(v === c && x === 'media')) walk(v[x], x);
  })(c);
  return out;
}

async function addImage(file, { max = 2600, jpeg = false } = {}) {
  if (!/^image\/(png|jpeg|webp|gif|svg\+xml|avif|bmp)$/.test(file.type)) throw new Error(`"${file.name}" مش صورة مدعومة. استخدم PNG أو JPG أو WebP.`);
  let blob = file, ext = { 'image/svg+xml': 'svg', 'image/gif': 'gif' }[file.type], w, height;
  if (ext && !jpeg) {
    const el = new Image();
    el.src = URL.createObjectURL(file);
    await el.decode();
    w = el.naturalWidth || 512; height = el.naturalHeight || 512;
  } else {
    let bmp;
    try { bmp = await createImageBitmap(file); } catch { throw new Error(`"${file.name}" مش راضي يفتح. احفظه PNG أو JPG وجرّب تاني.`); }
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    w = Math.round(bmp.width * k); height = Math.round(bmp.height * k);
    const c = h('canvas', { width: w, height });
    const g = c.getContext('2d');
    if (jpeg) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, height); }
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, w, height);
    blob = await new Promise((r) => c.toBlob(r, jpeg ? 'image/jpeg' : 'image/webp', 0.88));
    ext = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' }[blob.type];
    const own = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' }[file.type];
    if (k === 1 && !jpeg && own && file.size <= blob.size) { blob = file; ext = own; }
  }
  if (blob.size > 20e6) throw new Error(`"${file.name}" أكبر من 20 ميجا. صغّره وجرّب تاني.`);
  const name = `${uid(10)}.${ext}`;
  await kvSet('media:' + name, new Blob([await blob.arrayBuffer()], { type: mimeOf(name) }));
  S.content.media[name] = { w, h: height };
  urls[name] = URL.createObjectURL(blob);
  return name;
}

// ---------- المسودة والمعاينة ----------
const repoId = () => (S.repo ? `${S.repo.owner}/${S.repo.repo}`.toLowerCase() : null);
const saveDraft = () => kvSet('draft', { content: S.content, baseSha: S.baseSha, repo: repoId(), dirty: S.dirty, visibility: S.visibility });
let timer;
function touched() {
  S.dirty = true;
  clearTimeout(timer);
  timer = setTimeout(() => { saveDraft().catch(() => toast('المسودة ماتحفظتش على الجهاز. نزّل نسخة احتياطية.')); pushPreview(); }, 180);
  paintBar();
}
function pushPreview() { $('iframe')?.contentWindow?.postMessage({ type: 'content', content: S.content, urls }, location.origin); }
addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== $('iframe')?.contentWindow) return;
  if (e.data.type === 'ready') pushPreview();
  if (e.data.type === 'edit') {
    let id = e.data.id;
    if (e.data.work) {
      id = S.content.sections.find((s) => s.type === 'work' && s.items.some((w) => w.id === e.data.work))?.id || id;
      S.openItems.add(e.data.work);
    }
    go('sec:' + id, false);
    if (e.data.work) $(`[data-item="${CSS.escape(e.data.work)}"]`)?.scrollIntoView({ block: 'start' });
  }
});
addEventListener('beforeunload', (e) => { if (S.busy) e.preventDefault(); });

// ---------- رسائل ----------
let toastTimer;
function toast(msg, action) {
  const el = $('#toast');
  el.replaceChildren(msg, ...(action ? [h('button', { type: 'button', onclick: () => { el.classList.remove('on'); action.run(); } }, action.label)] : []));
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), action ? 8000 : 4500);
}
// بترجع null لو المستخدم لغى
function ask({ title, text, ok, cancel = 'إلغاء', body, read = () => true }) {
  const d = $('#dlg');
  return new Promise((done) => {
    let result = null;
    const err = h('p', { class: 'err', role: 'alert' });
    d.replaceChildren(h('form', { onsubmit: (e) => { e.preventDefault(); try { result = read(); d.close(); } catch (x) { err.textContent = x.message; } } },
      h('h2', {}, title), text && h('p', {}, text), body, body && err,
      h('div', { class: 'row' }, h('button', { class: 'b main' }, ok), h('button', { class: 'b', type: 'button', onclick: () => d.close() }, cancel))));
    d.onclose = () => done(result);
    d.showModal();
  });
}

// ---------- كلمة السر ----------
async function setPass(pass, salt) {
  S.pass = pass; S.salt = salt || toB64(crypto.getRandomValues(new Uint8Array(16)));
  S.key = await deriveKey(pass, S.salt);
  if (S.repo) writeCred(!!readCred()?.remember);
}
function newPass() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const pick = () => { let b; do b = crypto.getRandomValues(new Uint8Array(1))[0]; while (b >= 248); return abc[b % 31]; };
  return Array.from({ length: 4 }, () => Array.from({ length: 4 }, pick).join('')).join('-');
}
function askPass(title, ok) {
  const input = h('input', { value: S.pass || newPass(), dir: 'ltr', autocomplete: 'off', spellcheck: 'false' });
  return ask({ title, ok,
    text: 'الزوار هيشوفوا صفحة "بجهّز أعمال جديدة". اللي معاه كلمة السر بس يقدر يدخل.\nاحفظها عندك: من غيرها مش هتعرف تفتح المحتوى من جهاز تاني.',
    body: h('label', { class: 'f' }, h('span', {}, 'كلمة السر'), input),
    read: () => { const v = input.value.trim(); if (v.length < 12) throw new Error('لازم 12 حرف على الأقل، علشان محدش يعرف يخمنها.'); return v; } });
}

// ---------- النشر ----------
const siteUrl = () => {
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return new URL('./', location).href;
  if (!S.repo) return '';
  const { owner, repo } = S.repo;
  return repo.toLowerCase() === `${owner}.github.io`.toLowerCase() ? `https://${owner}.github.io/` : `https://${owner}.github.io/${repo}/`;
};
function metaBlock(c, vis) {
  const pick = (v) => v[c.brand.langs === 'en' || c.brand.defaultLang === 'en' ? 'en' : 'ar'] || v.ar || v.en;
  const hero = c.sections.find((s) => s.type === 'hero' && s.on);
  const font = `<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=${esc((FONTS[c.brand.font] || FONTS.alexandria)[1])}&amp;display=swap">`;
  const dragon = '<link rel="preload" as="image" href="assets/brand/dragon.webp" imagesrcset="assets/brand/dragon-1200.webp 1200w, assets/brand/dragon.webp 2400w" imagesizes="(max-width: 860px) 100px, 100vw" fetchpriority="high">';
  if (vis === 'private') return [`<title>${esc(c.brand.name)}</title>`, '<meta name="robots" content="noindex">', font, ...(c.gate.noArt ? [] : [dragon])].join('\n');
  const title = esc(pick(c.seo.title) || c.brand.name), desc = esc(pick(c.seo.desc)), url = esc(siteUrl());
  return [`<title>${title}</title>`, `<meta name="description" content="${desc}">`, `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${title}">`, `<meta property="og:description" content="${desc}">`, `<meta property="og:url" content="${url}">`,
    ...(c.seo.image ? [`<meta property="og:image" content="${url}uploads/${esc(c.seo.image)}">`, `<meta name="twitter:card" content="summary_large_image">`] : []), font, ...(hero && !hero.image && !hero.noArt ? [dragon] : [])].join('\n');
}

async function publish(vis) {
  if (S.busy) return;
  if (!S.repo) return go('repo');
  clearTimeout(timer);
  S.busy = true;
  paintBar('بجهّز الملفات…');
  try {
    if (vis === 'private' && !S.key) throw new Error('حدد كلمة السر الأول.');
    const c = clone(S.content);
    const before = JSON.stringify(S.content);
    const now = await head();
    const site = now.tree.find((x) => x.path === 'data/site.json');
    const index = now.tree.find((x) => x.path === 'index.html');
    if (!index) throw new Error('ملف index.html مش موجود في الريبو. ارفع ملفات المشروع الأول.');
    if (site && site.sha !== S.baseSha) {
      const yes = await ask({ title: 'فيه نسخة أحدث على GitHub', text: 'الموقع اتعدل من جهاز تاني بعد ما فتحت اللوحة هنا. لو كملت، نسختك دي هتحل مكانها.', ok: 'انشر نسختي', cancel: 'ارجع' });
      if (!yes) return;
    }
    // نحذف من السجل الصور اللي ماعادتش مستخدمة
    const used = usedMedia(c);
    for (const n in c.media) if (!used.has(n)) delete c.media[n];

    const entries = [], want = new Set(), open = alwaysPlain(c);
    let i = 0;
    for (const n of used) {
      paintBar(`برفع الصور ${++i} من ${used.size}`);
      const m = c.media[n], plain = vis === 'public' || open.has(n);
      const place = async (rec, file, bytes) => {
        if (plain) rec.p ||= await putBlob(await bytes());
        else if (!rec.e || rec.k !== S.salt) { rec.e = await putBlob(await encryptBytes(S.key, await bytes())); rec.k = S.salt; }
        const path = `uploads/${file}${plain ? '' : '.enc'}`, sha = plain ? rec.p : rec.e;
        want.add(path);
        if (now.tree.find((x) => x.path === path)?.sha !== sha) entries.push({ path, mode: '100644', type: 'blob', sha });
      };
      await place(m, n, async () => (await getBlob(n)).arrayBuffer());
      // النسخ الخفيفة اللي الزوار بيشوفوها، بتتعمل مرة واحدة لكل صورة
      if (!canShrink(n) || open.has(n) || n === c.seo.image) continue;
      let made = null;
      const make = async () => (made ||= await makeVariants(await getBlob(n)));
      if (!m.v) { const { files, q } = await make(); m.q = q; m.v = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, { w: f.w }])); }
      for (const k in m.v) await place(m.v[k], variantFile(n, k), async () => { const f = (await make()).files[k]; if (!f) throw new Error('فيه صورة ماعرفتش أجهّز نسختها الخفيفة. احذفها وارفعها تاني.'); return f.blob.arrayBuffer(); });
    }
    for (const x of now.tree) if (/^uploads\/[0-9a-f]{20}(-[sm])?\.\w+(\.enc)?$/.test(x.path) && !want.has(x.path)) entries.push({ path: x.path, mode: '100644', type: 'blob', sha: null });

    paintBar('بنشر…');
    const env = { v: 1, visibility: vis, rev: uid(6) };
    if (vis === 'public') env.content = c;
    else {
      env.gate = { ...c.gate, ui: c.ui, brand: c.brand, cta: c.contact.cta, whatsapp: c.gate.showWhatsapp ? c.contact.whatsapp : '', waText: c.contact.waText };
      env.enc = { salt: S.salt, iter: ITERATIONS, data: toB64(await encryptBytes(S.key, new TextEncoder().encode(JSON.stringify(c)))) };
    }
    const siteSha = await putBlob(new TextEncoder().encode(JSON.stringify(env, null, 1)));
    entries.push({ path: 'data/site.json', mode: '100644', type: 'blob', sha: siteSha });
    const html = decode(await gh(`/git/blobs/${index.sha}`, { raw: true }));
    const next = html.replace(/<!--meta:start-->[\s\S]*?<!--meta:end-->/, () => `<!--meta:start-->\n${metaBlock(c, vis)}\n<!--meta:end-->`);
    if (next !== html) entries.push({ path: 'index.html', mode: '100644', type: 'blob', sha: await putBlob(new TextEncoder().encode(next)) });

    const tree = await gh('/git/trees', { method: 'POST', body: { base_tree: now.treeSha, tree: entries } });
    const me = await author();
    const commit = await gh('/git/commits', { method: 'POST', body: { message: 'Update site', tree: tree.sha, parents: [now.commit], author: me, committer: me } });
    await gh(`/git/refs/heads/${S.repo.branch}`, { method: 'PATCH', body: { sha: commit.sha } });

    // لو المستخدم كتب حاجة أثناء النشر، نسيبها كمسودة
    const changed = JSON.stringify(S.content) !== before;
    for (const n in c.media) if (S.content.media[n]) Object.assign(S.content.media[n], c.media[n]);
    S.baseSha = siteSha; S.visibility = vis; S.dirty = changed;
    await saveDraft();
    watchLive(env.rev);
    toast('اتنشر على GitHub. بيظهر على اللينك خلال دقيقة أو اتنين، ولو لسه مش ظاهر دوس Ctrl + F5.');
    if (S.panel === 'access' || S.panel === 'start') paintForm();
  } catch (e) {
    console.error(e);
    await ask({ title: 'النشر ماكملش', text: `${e.message}\nتعديلاتك محفوظة على الجهاز.`, ok: 'تمام', cancel: 'إغلاق' });
  } finally { S.busy = false; paintBar(); }
}

// نتأكد إن النسخة الجديدة وصلت للينك فعلاً
let liveNote = '', watching = '';
async function watchLive(rev) {
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
  watching = rev; liveNote = 'مستني التحديث يوصل للينك…'; paintBar();
  for (let i = 0; i < 40 && watching === rev; i++) {
    await new Promise((r) => setTimeout(r, 6000));
    try {
      const r = await (await fetch('data/site.json?t=' + Date.now(), { cache: 'no-store' })).json();
      if (r.rev === rev && watching === rev) { liveNote = 'آخر نشر ظاهر على اللينك'; paintBar(); return toast('التحديث ظهر على اللينك.'); }
    } catch {}
  }
  if (watching === rev) { liveNote = 'لسه ماوصلش للينك. راجع تبويب Actions في الريبو.'; paintBar(); }
}

async function goPrivate() {
  const pass = await askPass('تقفل الموقع؟', 'اقفل الموقع');
  if (!pass) return;
  if (pass !== S.pass || !S.key) await setPass(pass);
  await publish('private');
}
async function goPublic() {
  const c = S.content;
  const missing = !c.contact.whatsapp && !c.contact.email ? '\nلسه ماحطتش رقم واتساب ولا إيميل، فالعميل مش هيعرف يوصلك.' : '';
  if (await ask({ title: 'تفتح الموقع للجميع؟', text: `أي حد معاه اللينك هيشوف الموقع بآخر تعديلاتك.${missing}`, ok: 'افتح الموقع' })) await publish('public');
}

// ---------- الحقول ----------
const field = (label, el, hint) => h('label', { class: 'f' }, h('span', {}, label), el, hint && h('span', { class: 'hint', style: 'font-weight:400' }, hint));
const set = (o, k, after) => (e) => { o[k] = e.target.value; after?.(); touched(); };
const text = (o, k, label, p = {}) => field(label, h('input', { value: o[k] ?? '', dir: p.ltr ? 'ltr' : 'auto', type: p.type || 'text', placeholder: p.ph, oninput: set(o, k, p.after) }), p.hint);
function both(o, k, label, p = {}) {
  o[k] ||= bi();
  const langs = S.content.brand.langs === 'both' ? ['ar', 'en'] : [S.content.brand.langs];
  const one = (l) => {
    const el = h(p.long ? 'textarea' : 'input', { dir: l === 'ar' ? 'rtl' : 'ltr', lang: l, 'aria-label': `${label} ${l === 'ar' ? 'عربي' : 'English'}`, oninput: set(o[k], l, p.after) });
    el.value = o[k][l] ?? '';
    return langs.length > 1 ? h('label', {}, h('span', {}, l === 'ar' ? 'عربي' : 'EN'), el) : el;
  };
  return h('div', { class: 'f' }, h('span', {}, label), h('div', { class: 'bi' }, langs.map(one)), p.hint && h('span', { class: 'hint', style: 'font-weight:400' }, p.hint));
}
const select = (o, k, label, opts, after) => field(label, h('select', { onchange: set(o, k, after) }, opts.map(([v, l]) => h('option', { value: v, selected: (o[k] ?? '') === v }, l))));
// سلايدر وجنبه خانة رقم تتكتب بالإيد، والاتنين ماشيين مع بعض
function range(o, k, label, min, max, def, unit) {
  const val = () => (o[k] ?? def);
  const el = h('input', { type: 'range', min: String(min), max: String(max), step: 'any', value: String(val()), dir: 'ltr', 'aria-label': label });
  const num = h('input', { type: 'number', min: String(min), max: String(max), step: '1', value: String(val()), dir: 'ltr', inputmode: 'decimal', 'aria-label': `${label} بالأرقام` });
  const fit = (v) => Math.round(Math.max(min, Math.min(max, v)) * 100) / 100;
  el.oninput = () => { o[k] = fit(+el.value); num.value = o[k]; touched(); };
  num.oninput = () => { if (num.value === '' || !Number.isFinite(+num.value)) return; o[k] = fit(+num.value); el.value = o[k]; touched(); };
  num.onchange = () => { num.value = val(); };
  num.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); num.blur(); } };
  return h('div', { class: 'f range' }, h('span', {}, label), h('div', {}, el, h('label', { class: 'num' }, num, unit && h('span', {}, unit)), h('button', { class: 'b bare', type: 'button', onclick: () => { delete o[k]; el.value = def; num.value = def; touched(); } }, 'الأصلي')));
}
const check = (o, k, label, after) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!o[k], onchange: (e) => { o[k] = e.target.checked; after?.(); touched(); } }), label);
function color(o, k, label) {
  const c = h('input', { type: 'color', value: o[k], 'aria-label': label });
  const x = h('input', { value: o[k], dir: 'ltr', 'aria-label': `${label} HEX`, maxlength: '7' });
  c.oninput = () => { o[k] = x.value = c.value.toUpperCase(); touched(); };
  x.oninput = () => { const v = x.value.trim().replace(/^#?/, '#'); if (/^#[0-9a-f]{6}$/i.test(v)) { o[k] = c.value = v; touched(); } };
  x.onblur = () => { x.value = o[k]; };
  return h('div', { class: 'f' }, h('span', {}, label), h('div', { class: 'color' }, c, x));
}
const pickFile = (label, onfiles, multiple) => h('label', { class: 'b' }, label, h('input', { type: 'file', accept: 'image/*', multiple: !!multiple, onchange: async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  try { await onfiles(files); } catch (x) { toast(x.message); }
} }));
function image(o, k, label, p = {}) {
  return h('div', { class: 'f' }, h('span', {}, label), h('div', { class: 'pic' },
    o[k] && h('img', { src: urls[o[k]] || 'data:,', alt: '' }),
    pickFile(o[k] ? 'غيّر الصورة' : 'ارفع صورة', async ([f]) => { if (!f) return; o[k] = await addImage(f, p); p.after?.(); touched(); paintForm(); }),
    o[k] && h('button', { class: 'b bare', type: 'button', onclick: () => undoable('الصورة اتشالت', () => { o[k] = ''; }) }, 'شيل الصورة')),
  p.hint && h('span', { class: 'hint', style: 'font-weight:400' }, p.hint));
}
function undoable(msg, fn) {
  const before = clone(S.content);
  fn(); touched(); paint();
  toast(msg, { label: 'تراجع', run: () => { S.content = before; touched(); paint(); } });
}
function move(arr, i, d) { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; touched(); paint(); }

// المسكة اللي بتتسحب علشان ترتب. بالكيبورد: الأسهم
const grip = () => h('button', { class: 'grip', type: 'button', title: 'اسحب علشان ترتّب', 'aria-label': 'اسحب علشان ترتّب، أو استخدم الأسهم', onclick: (e) => e.preventDefault() }, h('span', { 'aria-hidden': 'true' }, '⠿'));
function reorder(arr, order) {
  const copy = order.map((i) => arr[i]);
  arr.splice(0, arr.length, ...copy);
  touched(); paint();
  requestAnimationFrame(() => document.activeElement?.blur());
}
const sorted = (el, arr) => { if (arr.length > 1) sortable(el, (order) => reorder(arr, order)); return el; };
function list(arr, { name, thumb, note, body, add, make }) {
  return h('div', { class: 'f' },
    sorted(h('div', { class: 'list' }, arr.map((it, i) => {
      const id = it.id || (it.id = uid(4));
      const title = h('b', {}, name(it) || 'من غير اسم');
      const tag = h('i', {}, it.on === false ? 'مخفي' : note?.(it) || '');
      const retitle = () => { title.textContent = name(it) || 'من غير اسم'; if (it.on !== false) tag.textContent = note?.(it) || ''; };
      const inner = h('div');
      const d = h('details', { class: 'item', 'data-item': id, 'data-sort': String(i) }, h('summary', {}, grip(), thumb?.(it) && h('img', { src: urls[thumb(it)] || 'data:,', alt: '' }), title, tag), inner);
      const fill = () => { if (!inner.childNodes.length) inner.append(...body(it, retitle).filter(Boolean), h('div', { class: 'row end' },
        'on' in it && check(it, 'on', 'ظاهر', paintForm),
        h('button', { class: 'b bare', type: 'button', onclick: () => undoable('اتحذف', () => arr.splice(i, 1)) }, 'احذف'))); };
      if (S.openItems.has(id)) { d.open = true; fill(); }
      d.ontoggle = () => { d.open ? (S.openItems.add(id), fill()) : S.openItems.delete(id); };
      return d;
    })), arr),
    add && h('div', { class: 'row' }, h('button', { class: 'b', type: 'button', onclick: () => { const it = { id: uid(4), ...make() }; arr.push(it); S.openItems.add(it.id); touched(); paintForm(); $(`[data-item="${it.id}"]`)?.scrollIntoView({ block: 'nearest' }); } }, add)));
}
const label = (v) => (typeof v === 'string' ? v : v?.ar || v?.en || '');

// ---------- السكاشن ----------
const TYPES = { hero: 'البداية', work: 'الأعمال', services: 'الخدمات', reviews: 'آراء العملاء', text: 'نص وصورة', faq: 'الأسئلة', contact: 'التواصل' };
const TONES = [['dark', 'الأسود'], ['primary', 'الأحمر (الأساسي)'], ['accent', 'البيج'], ['light', 'الأبيض']];
const secName = (s) => (s.type === 'hero' ? TYPES.hero : '') || label(s.nav) || label(s.title) || TYPES[s.type];

function liveForm(s) {
  if (!s.image && (s.id !== 'about' || s.noImage)) return [];
  const l = (s.live ||= {});
  return [h('span', { class: 'lbl' }, 'حركة الصورة'), check(l, 'off', 'صورة ثابتة من غير حركة', paintForm),
    !l.off && range(l, 'amount', 'قوة الحركة', 20, 180, 100, '%'), !l.off && check(l, 'noEmbers', 'من غير جمر قدام الصورة'),
    h('p', { class: 'hint' }, s.image ? 'الصورة اللي رفعتها بتتحرك بعمق بسيط. الدخان ونبض الزرار معمولين مخصوص لصورتك الأساسية.' : 'الضغط على الصورة بيطلق موجة نار من الزرار.')];
}
const COLORS = [['', 'تلقائي حسب الخلفية'], ['accent', 'البيج'], ['light', 'الأبيض'], ['primary', 'الأحمر'], ['dark', 'الأسود']];
function markForm(s) {
  const m = (s.mark ||= {});
  const p = (m.pet ||= {});
  return [h('span', { class: 'lbl' }, 'الاسم الكبير في آخر الصفحة'), check(s, 'noMark', 'اخفيه خالص', paintForm),
    ...(s.noMark ? [] : [
      h('span', { class: 'lbl' }, 'الماسكوت'), check(p, 'off', 'من غير ماسكوت', paintForm),
      ...(p.off ? [] : [image(p, 'image', 'صورة الماسكوت', { max: 1400, hint: 'PNG أو WebP شفاف. لو فاضية بيظهر الماسكوت بتاعك.' }), range(p, 'size', 'حجم الماسكوت', 30, 170, 100, '%'), range(p, 'x', 'مكانه على الاسم', 0, 100, 52, '%'), check(p, 'still', 'ثابت من غير حركة')]),
      h('span', { class: 'lbl' }, 'الاسم'),
      image(m, 'image', 'صورة مكانه', { hint: 'الأفضل PNG أو SVG شفاف مقصوص على الرسمة. بتظهر بألوانها الأصلية. لو شلتها بيرجع شعار الاسم.' }),
      range(m, 'size', 'الحجم', 10, 100, 100, '%'),
      select(m, 'align', 'المكان', [['', 'في النص'], ['right', 'يمين'], ['left', 'شمال']]),
      !m.image && select(m, 'color', 'اللون', COLORS), !m.image && select(m, 'color2', 'لون النص التاني من الاسم', [['', 'نفس اللون'], ...COLORS.slice(1)]),
      range(m, 'opacity', 'الوضوح', 5, 100, 100, '%'), range(m, 'gap', 'المسافة اللي فوقه', 0, 250, 100, '%')])];
}
// الأقسام في اللوحة: اسم القسم الفرعي بيظهر مع الرئيسي
const topCat = (s, c) => !c.parent || !s.categories.some((p) => p.id === c.parent && !p.parent);
const catName = (s, c) => { const p = !topCat(s, c) && s.categories.find((x) => x.id === c.parent); return p ? `${label(p.name) || 'قسم'} ← ${label(c.name) || 'من غير اسم'}` : label(c.name); };
const catOptions = (s) => s.categories.filter((c) => topCat(s, c)).flatMap((c) => [[c.id, label(c.name) || 'من غير اسم'], ...s.categories.filter((x) => !topCat(s, x) && x.parent === c.id).map((x) => [x.id, '   ↳ ' + (label(x.name) || 'من غير اسم')])]);
// لينك بيفتح القسم ده لوحده، وفيه زرار يرجّع للبورتفوليو كله
function catLink(c) {
  const base = S.repo ? siteUrl().replace(/\/?$/, '/') : '';
  if (!base) return h('p', { class: 'hint' }, 'لينك القسم بيظهر هنا بعد ما تربط GitHub.');
  const url = base + '?c=' + encodeURIComponent(c.id);
  return h('div', { class: 'f' }, h('span', {}, 'لينك القسم ده لوحده'), h('div', { class: 'row' }, h('input', { value: url, readonly: true, dir: 'ltr', 'aria-label': 'لينك القسم', onfocus: (e) => e.target.select() }), h('button', { class: 'b', type: 'button', onclick: () => navigator.clipboard.writeText(url).then(() => toast('اتنسخ اللينك')) }, 'انسخ'), h('a', { class: 'b bare', href: url, target: '_blank', rel: 'noopener' }, 'افتحه')), h('span', { class: 'hint', style: 'font-weight:400' }, 'بيظهر بعد ما تنشر القسم وفيه شغل.'));
}
function parentPick(s, c, r) {
  const hasKids = s.categories.some((x) => x.parent === c.id && x !== c);
  if (hasKids) return h('p', { class: 'hint' }, 'ده قسم رئيسي وجواه أقسام، فمينفعش يبقى جوه قسم تاني.');
  return select(c, 'parent', 'جوه قسم', [['', 'لا، قسم رئيسي'], ...s.categories.filter((x) => x !== c && topCat(s, x)).map((x) => [x.id, label(x.name) || 'من غير اسم'])], () => { r(); setTimeout(paintForm); });
}
function wallCheck(s, w, r) {
  const top = s.items.filter((x) => x.on && x.featured && x.image).slice(0, 8);
  const el = h('input', { type: 'checkbox', checked: w.wall ?? !top.includes(w), onchange: (e) => { w.wall = e.target.checked; r(); touched(); } });
  return h('label', { class: 'check' }, el, 'في الأعمال (تحت المسرح)');
}
function stageForm(s) {
  const t = (s.stage ||= {});
  t.mode ||= 'loop';
  const n = s.items.filter((w) => w.on && w.featured && w.image).length;
  const loop = t.mode === 'loop';
  return [h('span', { class: 'lbl' }, 'المسرح'), h('p', { class: 'hint' }, n > 1 ? `عليه ${n} أعمال. بيعرض أول 8 بالترتيب.` : 'محتاج عملين على الأقل معلّم عليهم "على المسرح".'),
    select(t, 'mode', 'طريقة العرض', [['loop', 'شريط بيتحرك لوحده في لوب'], ['manual', 'بالأسهم']], () => setTimeout(paintForm)),
    loop && range(t, 'speed', 'السرعة', 5, 250, 55, ''),
    loop && field('الاتجاه', h('select', { onchange: (e) => { t.reverse = e.target.value === '1'; touched(); } }, h('option', { value: '0', selected: !t.reverse }, 'مع اتجاه القراية'), h('option', { value: '1', selected: !!t.reverse }, 'عكس اتجاه القراية'))),
    range(t, 'size', 'حجم الأعمال', 60, 130, 100, '%'),
    h('div', {}, loop && check(t, 'noPause', 'مايقفش لما الماوس ييجي عليه'), loop && check(t, 'open', 'افتح العمل لما حد يدوس عليه في الشريط'), loop && check(t, 'flat', 'من غير ميل 3D'), loop && check(t, 'noNames', 'اخفي أسماء الأعمال'))];
}

// الشكل اللي ورا كلمة العنوان
function markUnder(s) {
  const m = (s.mark ||= {});
  m.back ??= s.type === 'reviews' ? 'slab' : 'none';
  const on = m.back !== 'none';
  return [h('span', { class: 'lbl' }, 'شكل العنوان'),
    select(m, 'back', 'ورا الكلمة', [['none', 'من غير'], ['slab', 'لوح مايل بلون البراند'], ['brush', 'ضربة فرشاة'], ['frame', 'إطار مايل منوّر'], ['glow', 'توهج نار ورا الكلمة']], () => { touched(); setTimeout(paintForm); }),
    on && check(m, 'colorOn', 'لون مخصوص (غير لون البراند)', () => { m.color ||= '#B71D29'; setTimeout(paintForm); }),
    on && m.colorOn && color(m, 'color', 'لون الشكل')];
}
// شكل الآراء: شريط بيلف زي المسرح أو كروت ثابتة جنب بعض
function stripForm(s) {
  const t = (s.strip ||= {});
  t.mode ||= 'loop';
  const loop = t.mode === 'loop';
  return [h('span', { class: 'lbl' }, 'شكل الآراء'),
    select(t, 'mode', 'طريقة العرض', [['loop', 'شريط بيتحرك لوحده في لوب'], ['grid', 'كروت ثابتة جنب بعض']], () => setTimeout(paintForm)),
    loop && range(t, 'speed', 'السرعة', 5, 250, 40, ''),
    loop && field('الاتجاه', h('select', { onchange: (e) => { t.reverse = e.target.value === '1'; touched(); } }, h('option', { value: '0', selected: !t.reverse }, 'مع اتجاه القراية'), h('option', { value: '1', selected: !!t.reverse }, 'عكس اتجاه القراية'))),
    range(t, 'size', 'عرض الكارت', 60, 160, 100, '%'),
    h('div', {}, loop && check(t, 'noPause', 'مايقفش لما الماوس ييجي عليه'),
      check(t, 'starOn', 'لون مخصوص للنجوم', () => { t.star ||= '#E6D0AF'; setTimeout(paintForm); }),
      check(t, 'cardOn', 'لون مخصوص لخلفية الكارت', () => { t.card ||= '#141414'; setTimeout(paintForm); })),
    t.starOn && color(t, 'star', 'لون النجوم والحروف'),
    t.cardOn && color(t, 'card', 'خلفية الكارت')];
}

const EDIT = {
  hero: (s) => [both(s, 'title', 'العنوان الكبير'), both(s, 'text', 'الوصف', { long: true }), image(s, 'image', 'صورة المشهد الأول', { hint: 'صورة طولية والوش في النص، ومن غير كتابة. لو فاضية بتظهر عين التنين المتحركة.' }), !s.image && check(s, 'noArt', 'من غير التنين، نار ودخان بس'), both(s, 'workLabel', 'نص رابط الأعمال'),
    h('p', { class: 'hint' }, 'الأعمال المميزة بتتعرض على المسرح في أول سكشن الأعمال.'),
    h('span', { class: 'lbl' }, 'أرقام (اختياري)'),
    list(s.stats, { name: (x) => [x.value, label(x.label)].filter(Boolean).join(' '), add: 'ضيف رقم', make: () => ({ value: '', label: bi() }), body: (x, r) => [text(x, 'value', 'الرقم', { after: r }), both(x, 'label', 'بيعبّر عن إيه', { after: r })] })],
  work: (s) => [both(s, 'title', 'العنوان'), both(s, 'text', 'الوصف', { long: true }),
    h('div', { class: 'pic' }, pickFile('ارفع أعمال (أكتر من صورة مرة واحدة)', async (files) => {
      let n = 0; const bad = [];
      for (const f of files) {
        toast(`بجهّز ${++n} من ${files.length}`);
        try {
          const image = await addImage(f);
          const m = S.content.media[image], r = m.w / m.h;
          s.items.push({ id: uid(4), on: true, featured: false, cat: s.categories.find((c) => c.id === (r > 1.5 ? 'thumb' : 'social'))?.id || s.categories[0]?.id || '', ratio: r, title: bi(), client: bi(), text: bi(), image, gallery: [], link: '' });
        } catch (e) { bad.push(e.message); }
      }
      touched(); paintForm();
      toast(bad.length ? bad.join(' ') : `اتضاف ${files.length} عمل. افتح كل واحد واكتب اسمه.`);
    }, true)),
    h('p', { class: 'hint' }, 'من "يظهر فين" جوه كل عمل اختار: على المسرح، أو في الأعمال، أو الاتنين. المسرح محتاج عملين على الأقل. الأعمال اللي من غير صورة مش بتظهر للزوار.'),
    list(s.items, { name: (w) => label(w.title) || catName(s, s.categories.find((c) => c.id === w.cat) || { name: bi('عمل') }), thumb: (w) => w.image, note: (w) => { if (!w.image) return 'ناقص صورة'; const top = s.items.filter((x) => x.on && x.featured && x.image).slice(0, 8), wall = w.wall ?? !top.includes(w); return w.featured ? (wall ? 'المسرح والأعمال' : 'المسرح بس') : wall ? '' : 'مخفي من الأعمال'; }, add: 'ضيف عمل فاضي',
      make: () => ({ on: true, featured: false, cat: s.categories[0]?.id || '', ratio: 1.7778, title: bi(), client: bi(), text: bi(), image: '', gallery: [], link: '' }),
      body: (w, r) => [image(w, 'image', w.before ? 'الصورة (بعد)' : 'الصورة'), image(w, 'before', 'صورة "قبل" (اختياري)', { hint: 'لو حطيت صورة قبل، العمل بيظهر بسلايدر قبل وبعد بيتحرك لوحده. الصورتين لازم يبقوا نفس المقاس.', after: () => setTimeout(paintForm) }), select(w, 'cat', 'القسم', catOptions(s), r),
        h('span', { class: 'lbl' }, 'يظهر فين'), check(w, 'featured', 'على المسرح (الشريط المتحرك)', () => { r(); paintForm(); }), wallCheck(s, w, r),
        text(w, 'link', 'لينك (اختياري)', { ltr: true, ph: 'https://', hint: 'لينك يوتيوب بيشتغل جوه الموقع.' }),
        h('div', { class: 'f' }, h('span', {}, 'صور إضافية'), h('p', { class: 'hint' }, 'اسحب أي صورة من المسكة علشان ترتبها. الصور دي بتبان كعلامة على العمل في الموقع.'), h('div', { class: 'pic gal' }, sorted(h('div', { class: 'gal-list' }, (w.gallery ||= []).map((g, i) => h('span', { class: 'gal-item', 'data-sort': String(i) }, grip(), h('img', { src: urls[g] || 'data:,', alt: '' }), h('button', { class: 'b bare', type: 'button', 'aria-label': 'شيل الصورة الإضافية', onclick: () => undoable('الصورة اتشالت', () => w.gallery.splice(i, 1)) }, '✕')))), w.gallery),
          pickFile('ضيف صور', async (fs) => { for (const f of fs) w.gallery.push(await addImage(f)); touched(); paintForm(); }, true)))] }),
    ...stageForm(s),
    h('span', { class: 'lbl' }, 'الأقسام'),
    h('p', { class: 'hint' }, 'تقدر تعمل قسم جوه قسم، زي "كأس العالم" جوه "تصميمات رياضية". ولكل قسم لينك يفتحه لوحده. لقسم قبل وبعد: اعمل قسم، وفي كل عمل جواه ضيف صورة "قبل".'),
    list(s.categories, { name: (c) => catName(s, c), note: (c) => (c.solo ? 'لوحده' : ''), add: 'ضيف قسم', make: () => ({ name: bi(), parent: '' }), body: (c, r) => [both(c, 'name', 'اسم القسم', { after: r }), parentPick(s, c, r), check(c, 'solo', 'شغل القسم ده يظهر بس لما حد يختاره (مش في "الكل")', r), catLink(c)] })],
  services: (s) => [both(s, 'title', 'العنوان'), both(s, 'text', 'الوصف', { long: true }),
    list(s.items, { name: (x) => label(x.title), add: 'ضيف خدمة', make: () => ({ on: true, title: bi(), text: bi(), price: bi() }), body: (x, r) => [both(x, 'title', 'الخدمة', { after: r }), both(x, 'text', 'الوصف', { long: true }), both(x, 'price', 'السعر (اختياري)')] })],
  reviews: (s) => [both(s, 'title', 'العنوان'), both(s, 'text', 'الوصف', { long: true }),
    h('p', { class: 'hint' }, 'الآراء بتظهر كروت جنب بعض. لو العميل من غير صورة بتظهر أول حروف اسمه. الأمثلة مش بتظهر للزوار.'),
    list(s.items, { name: (r) => r.name, thumb: (r) => r.photo, note: (r) => (r.sample ? 'مثال' : ''), add: 'ضيف رأي عميل', make: () => ({ on: true, name: '', role: bi(), text: bi(), rating: 5, photo: '', shot: '', link: '' }),
      body: (r, t) => r.sample ? [h('div', {}, h('button', { class: 'b main', type: 'button', onclick: () => { delete r.sample; Object.assign(r, { name: '', role: bi(), text: bi(), rating: 5 }); touched(); paintForm(); } }, 'اكتب رأي حقيقي مكانه'))] : [both(r, 'text', 'الرأي', { long: true }), text(r, 'name', 'اسم العميل', { after: t }), both(r, 'role', 'القناة أو الشركة'),
        field('التقييم', h('select', { onchange: (e) => { r.rating = +e.target.value; touched(); } }, [[5, '5 نجوم'], [4, '4 نجوم'], [3, '3 نجوم'], [2, 'نجمتين'], [1, 'نجمة'], [0, 'من غير نجوم']].map(([v, l]) => h('option', { value: String(v), selected: +r.rating === v }, l)))),
        image(r, 'photo', 'صورة العميل', { max: 400 }), image(r, 'shot', 'سكرين شوت من المحادثة', { max: 1400, hint: 'غطّي أي رقم أو بيانات خاصة قبل ما ترفعها.' }), text(r, 'link', 'لينك العميل (اختياري)', { ltr: true, ph: 'https://' })] }),
    ...stripForm(s)],
  text: (s) => [both(s, 'title', 'العنوان'), both(s, 'text', 'النص', { long: true }), image(s, 'image', 'الصورة'), s.id === 'about' && !s.image && check(s, 'noImage', 'من غير صورة خالص', paintForm), ...liveForm(s), both(s, 'button', 'نص الزرار (اختياري)'), text(s, 'link', 'لينك الزرار', { ltr: true, ph: 'https://' })],
  faq: (s) => [both(s, 'title', 'العنوان'), both(s, 'text', 'الوصف', { long: true }),
    list(s.items, { name: (x) => label(x.q), add: 'ضيف سؤال', make: () => ({ on: true, q: bi(), a: bi() }), body: (x, r) => [both(x, 'q', 'السؤال', { after: r }), both(x, 'a', 'الإجابة', { long: true })] })],
  contact: (s) => [both(s, 'title', 'العنوان'), both(s, 'text', 'الوصف', { long: true }), both(s, 'note', 'سطر في آخر الصفحة (اختياري)', { hint: 'زي حقوق النشر.' }), ...markForm(s), h('div', {}, h('button', { class: 'b', type: 'button', onclick: () => go('contact') }, 'عدّل الواتساب واللينكات'))],
};

// ---------- الزيارات ----------
const SRC = { fb: 'فيسبوك', ig: 'إنستجرام', tt: 'تيك توك', wa: 'واتساب', be: 'بيهانس', li: 'لينكدإن', x: 'X (تويتر)', go: 'جوجل', links: 'صفحة اللينكات', direct: 'لينك مباشر أو متبعت', site: 'من جوه الموقع', other: 'مواقع تانية' };
// آخر أرقام اتجابت بتظهر على طول لحد ما الجديدة توصل (الخدمة بتسمح بعدد طلبات محدود في الثانية)
let STATS = null, statsAt = 0, statsBusy = false, statsErr = false;
try { ({ v: STATS, at: statsAt } = JSON.parse(localStorage.getItem('dx-stats')) || {}); STATS ||= null; statsAt ||= 0; } catch {}
const lastDays = (n) => Array.from({ length: n }, (_, i) => dayKey(new Date(Date.now() - (n - 1 - i) * 864e5)));
async function loadStats(force) {
  if (statsBusy) return;
  statsBusy = true; statsErr = false;
  if (S.panel === 'stats') paintForm();
  const cats = S.content.sections.filter((s) => s.type === 'work').flatMap((s) => s.categories.map((c) => 'c-' + c.id));
  const keys = ['all', 'u' + dayKey().slice(1), 'pg-site', 'pg-links', ...lastDays(14), ...Object.keys(SRC).map((k) => 'src-' + k), ...cats];
  try { const r = await readMany(keys); if (Object.values(r).every((v) => v === null)) throw new Error('offline'); STATS = r; statsAt = Date.now(); try { localStorage.setItem('dx-stats', JSON.stringify({ v: r, at: statsAt })); } catch {} } catch { statsErr = true; }
  statsBusy = false;
  if (S.panel === 'stats') paintForm();
}

// ---------- الصفحات ----------
const PANELS = {
  start() {
    const c = S.content, w = c.sections.filter((s) => s.type === 'work'), r = c.sections.filter((s) => s.type === 'reviews');
    const ready = w.flatMap((s) => s.items).filter((x) => x.image).length;
    const said = r.flatMap((s) => s.items).filter((x) => !x.sample && (label(x.text) || x.shot)).length;
    const todo = [['اللوجو', c.brand.logo, 'brand'], ['رقم الواتساب', waLink(c.contact.whatsapp), 'contact'], [`الأعمال${ready ? ` (${ready})` : ''}`, ready, 'sec:' + w[0]?.id], [`آراء العملاء${said ? ` (${said})` : ''}`, said, 'sec:' + r[0]?.id], ['صورة اللينك لما تبعته', c.seo.image, 'seo'], ['الربط مع GitHub', S.repo, 'repo']];
    return ['قبل ما تبعت اللينك', h('ul', { class: 'todo' }, todo.map(([n, ok, p]) => h('li', {}, h('button', { class: ok ? 'ok' : '', type: 'button', onclick: () => go(p) }, n, h('span', {}, ok ? 'جاهز' : 'ناقص'))))),
      h('p', { class: 'hint' }, 'تعديلاتك بتتحفظ على الجهاز ده لوحدها، والزوار مش بيشوفوها غير لما تدوس "انشر". اضغط على أي جزء في المعاينة علشان تعدله.')];
  },
  brand() {
    const b = S.content.brand;
    b.fx ||= { embers: true, motion: true };
    b.look ||= {};
    b.head ||= {};
    if (b.protect === undefined) b.protect = true;
    return ['الهوية', text(b, 'name', 'الاسم'), image(b, 'logo', 'اللوجو', { max: 800, hint: 'بيظهر على خلفية غامقة. الأفضل SVG، أو PNG شفاف أكبر من 500 بكسل.' }), image(b, 'wordmark', 'شعار الاسم', { max: 1600, after: () => { const m = S.content.media[b.wordmark]; b.wordmarkRatio = m ? m.w / m.h : undefined; }, hint: 'الاسم المرسوم جنب اللوجو وفي آخر الصفحة. ارفع SVG أو PNG شفاف مقصوص على الحروف، والموقع بيلوّنه.' }), image(b, 'favicon', 'أيقونة المتصفح', { max: 256, hint: 'صورة مربعة. لو فاضية هيستخدم اللوجو.' }),
      h('div', { class: 'colors' }, color(b.colors, 'primary', 'الأساسي'), color(b.colors, 'accent', 'المساعد'), color(b.colors, 'light', 'الفاتح'), color(b.colors, 'dark', 'الغامق')),
      h('span', { class: 'lbl' }, 'الشعار اللي فوق في الهيدر'), select(b.head, 'color', 'لون الاسم', [['', 'البيج (الأصلي)'], ['light', 'الأبيض'], ['primary', 'الأحمر'], ['dark', 'الأسود']]), range(b.head, 'size', 'حجم الشعار كله', 50, 220, 100, '%'), range(b.head, 'nameX', 'حرّك الاسم يمين وشمال', -120, 120, 0, 'px'),
      check(b.head, 'noLogo', 'اخفي اللوجو', paintForm),
      ...(b.head.noLogo ? [] : [select(b.head, 'logoSrc', 'اللوجو', [['', 'تلقائي'], ['builtin', 'لوجو التنين (جودة عالية)'], ['upload', 'اللوجو اللي رفعته']], paintForm),
        select(b.head, 'logoColor', 'لون اللوجو', [['', 'تلقائي (أبيض للتنين، والأصلي للمرفوع)'], ['light', 'الأبيض'], ['accent', 'البيج'], ['primary', 'الأحمر'], ['dark', 'الأسود']]),
        range(b.head, 'logoSize', 'حجم اللوجو', 40, 260, 100, '%'), range(b.head, 'logoX', 'حرّك اللوجو يمين وشمال', -120, 120, 0, 'px'), check(b.head, 'noName', 'اخفي الاسم واكتفي باللوجو')]),
      h('span', { class: 'lbl' }, 'الحماية'), check(b, 'protect', 'امنع حفظ الصور بالضغط يمين والسحب'), h('p', { class: 'hint' }, 'بيصعّب النسخ على الزائر العادي، لكن مفيش موقع يقدر يمنعه 100%.'),
      h('span', { class: 'lbl' }, 'الحركة'), h('div', {}, check(b.fx, 'embers', 'الجمر الطاير'), check(b.fx, 'motion', 'أنيميشن الصفحة')), range(b.fx, 'amount', 'كمية الجمر', 20, 250, 100, '%'), range(b.fx, 'hue', 'لون النار والعين', -180, 180, 0, '°'), h('p', { class: 'hint' }, 'حركة الدخول والسكرول بتظهر في الموقع نفسه، مش في المعاينة.'),
      select(b, 'font', 'الخط', Object.entries(FONTS).map(([k, v]) => [k, v[0]])),
      select(b, 'langs', 'لغات الموقع', [['both', 'عربي وإنجليزي'], ['ar', 'عربي بس'], ['en', 'إنجليزي بس']], () => setTimeout(paintForm)),
      h('span', { class: 'lbl' }, 'الشكل'), range(b.look, 'heads', 'حجم العناوين', 60, 130, 100, '%'), range(b.look, 'radius', 'استدارة حواف الأعمال', 0, 40, 14, 'px'), check(b.look, 'straight', 'زراير مستقيمة بدل المايلة'),
      b.langs === 'both' && select(b, 'defaultLang', 'اللغة اللي بيفتح بيها', [['ar', 'عربي'], ['en', 'إنجليزي']])];
  },
  contact() {
    const k = S.content.contact;
    return ['التواصل', text(k, 'whatsapp', 'رقم الواتساب', { ltr: true, type: 'tel', ph: '201000000000', hint: 'بكود الدولة ومن غير +، زي 20 لمصر.' }), both(k, 'cta', 'نص الزرار'), text(k, 'ctaUrl', 'لينك تاني للزرار (اختياري)', { ltr: true, ph: 'https://', hint: 'لو كتبت لينك هنا الزرار هيفتحه بدل الواتساب.' }), check(k, 'hideNav', 'اخفي الزرار من الهيدر'), both(k, 'waText', 'الرسالة اللي بتتكتب للعميل تلقائياً', { long: true }), text(k, 'email', 'الإيميل (اختياري)', { ltr: true, type: 'email' }),
      h('span', { class: 'lbl' }, 'حقوق الملكية في آخر الموقع'),
      (() => { const ft = (S.content.footer ||= { text: bi() }); return h('div', {}, check(ft, 'off', 'اخفي سطر حقوق الملكية', paintForm)); })(),
      !S.content.footer.off && both(S.content.footer, 'text', 'النص', { hint: 'لو فاضي: جميع الحقوق محفوظة © السنة واسم البراند. اكتب {year} علشان تبقى السنة الحالية لوحدها، و{name} لاسم البراند.' }),
      h('span', { class: 'lbl' }, 'لينكات السوشيال'), h('p', { class: 'hint' }, `الأيقونة بتظهر لوحدها من اللينك: ${KNOWN.join('، ')}. لأي موقع تاني ارفع أيقونته.`),
      list(k.socials, { name: (x) => x.label || socialIcon(x.url).name, note: (x) => (x.icon ? 'أيقونة مرفوعة' : socialIcon(x.url).known ? 'أيقونته جاهزة' : 'أيقونة عامة'), add: 'ضيف لينك', make: () => ({ label: '', url: '' }),
        body: (x, r) => [text(x, 'url', 'اللينك', { ltr: true, ph: 'https://', after: r }), text(x, 'label', 'الاسم (اختياري)', { hint: 'بيظهر لما الماوس يقف على الأيقونة.', after: r }), image(x, 'icon', 'أيقونة خاصة (اختياري)', { max: 256, hint: 'SVG أو PNG شفاف بلون فاتح.' })] })];
  },
  links() {
    const L = (S.content.linkPage ||= { title: bi(), bio: bi(), photo: '', items: [], button: bi(), back: bi() });
    L.items ||= [];
    const url = S.repo ? siteUrl().replace(/\/?$/, '/') + 'links.html' : '';
    return ['صفحة اللينكات',
      h('p', { class: 'hint' }, 'صفحة لوحدها زي لينك تري، بنفس شكل الموقع. ابعت لينكها في البايو بتاع إنستجرام أو تيك توك.'),
      url && h('div', { class: 'row' }, h('input', { value: url, readonly: true, dir: 'ltr', 'aria-label': 'لينك صفحة اللينكات', onfocus: (e) => e.target.select() }), h('button', { class: 'b', type: 'button', onclick: () => navigator.clipboard.writeText(url).then(() => toast('اتنسخ اللينك')) }, 'انسخ'), h('a', { class: 'b bare', href: url, target: '_blank', rel: 'noopener' }, 'افتحها')),
      both(L, 'title', 'الاسم اللي فوق', { hint: 'لو فاضي بيظهر اسم البراند.' }), both(L, 'bio', 'سطر تعريفي', { long: true }),
      image(L, 'photo', 'الصورة اللي في الدايرة', { max: 800, hint: 'لو فاضية بتظهر صورة سكشن "عني".' }),
      h('span', { class: 'lbl' }, 'اللينكات'),
      h('p', { class: 'hint' }, `اسحب من المسكة علشان ترتب. الأيقونة بتظهر لوحدها من اللينك: ${KNOWN.join('، ')}. لأي موقع تاني ارفع أيقونته.`),
      list(L.items, { name: (x) => label(x.label) || socialIcon(x.url).name || 'لينك', thumb: (x) => x.icon, note: (x) => (x.hot ? 'مميز' : ''), add: 'ضيف لينك', make: () => ({ on: true, label: bi(), url: '', icon: '', hot: false }),
        body: (x, r) => [both(x, 'label', 'اسم الزرار', { after: r }), text(x, 'url', 'اللينك', { ltr: true, ph: 'https://', after: r, hint: 'أي لينك: قناة، متجر، فورم، ملف، واتساب...' }), check(x, 'hot', 'زرار مميز (بلون البراند وبينوّر)', r), image(x, 'icon', 'أيقونة خاصة (اختياري)', { max: 256, hint: 'SVG أو PNG شفاف بلون فاتح.' })] }),
      h('span', { class: 'lbl' }, 'اللي بيظهر في الصفحة'),
      h('div', {}, check(L, 'noSocials', 'اخفي لينكات السوشيال (بتظهر تحت لينكاتك)'), check(L, 'noCta', 'اخفي زرار الواتساب'), check(L, 'noBack', 'اخفي الرجوع للبورتفوليو', paintForm)),
      !L.noBack && both(L, 'back', 'نص الرجوع للبورتفوليو', { hint: 'لو فاضي: شوف البورتفوليو.' }),
      h('span', { class: 'lbl' }, 'في الموقع الأساسي'),
      check(L, 'replace', 'بدل أيقونات السوشيال اللي في آخر الموقع، حط زرار بيفتح صفحة اللينكات', paintForm),
      L.replace && both(L, 'button', 'نص الزرار', { hint: 'لو فاضي: كل لينكاتي.' })];
  },
  stats() {
    const st = (S.content.stats ||= {});
    if (!statsBusy && Date.now() - statsAt > 6e4) loadStats();
    const box = h('div', { class: 'stats' });
    if (statsErr && !STATS) box.append(h('p', { class: 'hint' }, 'مقدرتش أجيب الأرقام دلوقتي. اتأكد من النت ودوس "حدّث الأرقام".'));
    else if (!STATS) box.append(h('p', { class: 'hint' }, 'بجيب الأرقام...'));
    else {
      const n = (k) => STATS[k] || 0, days = lastDays(14), week = days.slice(-7).reduce((a, k) => a + n(k), 0);
      const card = (v, l) => h('div', { class: 'scard' }, h('b', {}, v.toLocaleString('en')), h('span', {}, l));
      const bars = (rows) => { const max = Math.max(1, ...rows.map((r) => r[1])); return h('div', { class: 'sbars' }, rows.map(([l, v]) => h('div', { class: 'sbar' }, h('span', {}, l), h('i', { style: `--w:${(v / max) * 100}%` }), h('b', {}, v.toLocaleString('en'))))); };
      const max = Math.max(1, ...days.map(n));
      const fmt = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'numeric', timeZone: 'Africa/Cairo' });
      const src = Object.entries(SRC).map(([k, l]) => [l, n('src-' + k)]).filter((r) => r[1]).sort((a, b) => b[1] - a[1]);
      const cats = S.content.sections.filter((s) => s.type === 'work').flatMap((s) => s.categories.map((c) => [catName(s, c) || 'قسم', n('c-' + c.id)])).filter((r) => r[1]).sort((a, b) => b[1] - a[1]);
      box.append(
        h('div', { class: 'scards' }, card(n('all'), 'كل المشاهدات'), card(n(dayKey()), 'مشاهدات النهارده'), card(n('u' + dayKey().slice(1)), 'زوار النهارده'), card(week, 'آخر 7 أيام')),
        h('span', { class: 'lbl' }, 'المشاهدات في آخر 14 يوم'),
        h('div', { class: 'schart', dir: 'ltr' }, days.map((k, i) => h('div', { title: `${n(k)} مشاهدة` }, h('b', {}, n(k) ? String(n(k)) : ''), h('i', { style: `--h:${(n(k) / max) * 100}%` }), h('span', {}, fmt.format(new Date(Date.now() - (13 - i) * 864e5)))))),
        h('span', { class: 'lbl' }, 'الصفحات'), bars([['الموقع', n('pg-site')], ['صفحة اللينكات', n('pg-links')]]),
        h('span', { class: 'lbl' }, 'الناس جاية منين'), src.length ? bars(src) : h('p', { class: 'hint' }, 'لسه مفيش.'),
        h('span', { class: 'lbl' }, 'لينكات الأقسام اللي اتفتحت'), cats.length ? bars(cats) : h('p', { class: 'hint' }, 'لما حد يفتح لينك قسم لوحده هيظهر هنا.'));
    }
    return ['الزيارات',
      h('p', { class: 'hint' }, 'الأرقام دي ليك إنت بس. الزيارة بتتحسب مرة واحدة لكل صفحة حتى لو الزائر عمل ريفرش، وزياراتك إنت من أي جهاز فتحت منه اللوحة مش بتتحسب.'),
      box,
      h('div', { class: 'row', style: 'align-items:center' }, h('button', { class: 'b', type: 'button', disabled: statsBusy, onclick: () => loadStats(true) }, statsBusy ? 'بيحدّث...' : 'حدّث الأرقام'), statsAt ? h('span', { class: 'hint' }, 'آخر تحديث ' + new Date(statsAt).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' })) : ''),
      h('span', { class: 'lbl' }, 'في الموقع'),
      check(st, 'show', 'اظهر عدد المشاهدات في آخر الموقع للزوار', paintForm),
      st.show && text(st, 'min', 'اظهره بس لما يوصل لـ', { ltr: true, type: 'number', ph: '0', hint: 'لحد ما الرقم يوصل للعدد ده مش هيظهر حاجة. مثلاً 1000 يظهر +1K.' }),
      h('p', { class: 'hint' }, 'لازم تنشر علشان الاختيار ده يتطبق على الموقع.')];
  },
  seo() {
    const s = S.content.seo;
    return ['شكل اللينك', h('p', { class: 'hint' }, 'ده اللي بيظهر في واتساب وفيسبوك وجوجل لما تبعت اللينك.'), both(s, 'title', 'العنوان'), both(s, 'desc', 'الوصف', { long: true }), image(s, 'image', 'الصورة', { max: 1200, jpeg: true, hint: 'أفضل مقاس 1200×630.' })];
  },
  words() {
    const u = (S.content.ui ||= {});
    return ['كلمات الموقع', h('p', { class: 'hint' }, 'الزراير والرسايل الصغيرة. سيب الخانة فاضية علشان ترجع الكلمة الأصلية.'), ...Object.entries(WORDS).map(([k, [name, ar, en]]) => { const f = both(u, k, name); f.querySelectorAll('input').forEach((i) => { i.placeholder = i.lang === 'ar' ? ar : en; }); return f; })];
  },
  layout() {
    const a = S.content.sections;
    const add = (type, extra) => () => { const s = { id: 's' + uid(3), type, on: true, tone: 'dark', nav: bi(), title: bi('عنوان جديد', 'New title'), text: bi(), ...extra() }; const at = a.findIndex((x) => x.type === 'contact'); a.splice(at < 0 ? a.length : at, 0, s); touched(); go('sec:' + s.id); };
    return ['ترتيب السكاشن', sorted(h('div', { class: 'list' }, a.map((s, i) => h('div', { class: 'item sec-row', 'data-sort': String(i) }, grip(), h('b', {}, secName(s)), check(s, 'on', 'ظاهر', paintSide), h('button', { class: 'b bare', type: 'button', onclick: () => undoable('السكشن اتحذف', () => a.splice(i, 1)) }, 'احذف')))), a),
      h('span', { class: 'lbl' }, 'ضيف سكشن'), h('div', { class: 'row' }, h('button', { class: 'b', type: 'button', onclick: add('text', () => ({ image: '', button: bi(), link: '' })) }, 'نص وصورة'), h('button', { class: 'b', type: 'button', onclick: add('services', () => ({ items: [] })) }, 'خدمات أو باقات'), h('button', { class: 'b', type: 'button', onclick: add('work', () => ({ categories: [{ id: uid(4), name: bi('عام', 'General') }], items: [] })) }, 'أعمال'), h('button', { class: 'b', type: 'button', onclick: add('reviews', () => ({ items: [], tone: 'accent' })) }, 'آراء'), h('button', { class: 'b', type: 'button', onclick: add('faq', () => ({ items: [] })) }, 'أسئلة'))];
  },
  access() {
    const g = S.content.gate, priv = S.visibility === 'private', link = priv && S.pass ? `${siteUrl()}#k=${encodeURIComponent(S.pass)}` : '';
    const copy = async (v) => { try { await navigator.clipboard.writeText(v); toast('اللينك اتنسخ.'); } catch { toast('النسخ مش متاح هنا. حدد اللينك وانسخه.'); } };
    return ['الخصوصية', h('p', {}, priv ? 'الموقع برايفت. الزوار شايفين صفحة القفل بس.' : 'الموقع متاح لأي حد معاه اللينك.'),
      S.repo ? h('div', { class: 'row' }, h('button', { class: 'b main', type: 'button', disabled: S.busy, onclick: priv ? goPublic : goPrivate }, priv ? 'افتحه للجميع' : 'خليه برايفت'), priv && h('button', { class: 'b', type: 'button', disabled: S.busy, onclick: async () => { const p = await askPass('كلمة سر جديدة', 'غيّرها'); if (p && p !== S.pass) { await setPass(p); await publish('private'); } } }, 'غيّر كلمة السر')) : h('p', { class: 'hint' }, 'اربط GitHub الأول علشان تقفل الموقع أو تفتحه.'),
      S.repo && h('div', { class: 'f' }, h('span', {}, 'لينك الموقع'), h('div', { class: 'link-box' }, siteUrl()), h('div', {}, h('button', { class: 'b', type: 'button', onclick: () => copy(siteUrl()) }, 'انسخ اللينك'))),
      link && h('div', { class: 'f' }, h('span', {}, 'لينك خاص بيفتح الموقع وهو مقفول'), h('div', { class: 'link-box' }, link), h('div', {}, h('button', { class: 'b', type: 'button', onclick: () => copy(link) }, 'انسخ اللينك الخاص')), h('span', { class: 'hint', style: 'font-weight:400' }, 'أي حد معاه اللينك ده هيدخل، لحد ما تغيّر كلمة السر.')),
      h('p', { class: 'hint' }, 'القفل بيشفّر النصوص والصور الحالية. اللي كان منشور قبل كده بيفضل في سجل الريبو على GitHub لو الريبو عام.'),
      h('span', { class: 'lbl' }, 'صفحة القفل'), both(g, 'title', 'العنوان'), both(g, 'text', 'الرسالة', { long: true }), check(g, 'showWhatsapp', 'اعرض زرار الواتساب'), check(g, 'noArt', 'من غير التنين، نار ودخان بس')];
  },
  repo() {
    return ['GitHub والنسخ الاحتياطي', ...(S.repo ? [h('p', {}, 'مربوط بـ ', h('code', {}, `${S.repo.owner}/${S.repo.repo}`)), h('div', {}, h('button', { class: 'b', type: 'button', onclick: async () => {
      if (await ask({ title: 'تسجّل خروج؟', text: S.dirty ? 'هيتمسح المفتاح وكلمة السر والمسودة من الجهاز ده. عندك تعديلات لسه مانشرتهاش وهتضيع.' : 'هيتمسح المفتاح وكلمة السر والمسودة من الجهاز ده.', ok: 'سجّل خروج' })) { clearTimeout(timer); clearCred(); await idb('readwrite', (s) => s.clear()); location.reload(); }
    } }, 'سجّل خروج من الجهاز ده'))] : [h('p', {}, 'إنت بتجرّب على جهازك بس. اربط GitHub علشان تنشر.'), h('div', {}, h('button', { class: 'b main', type: 'button', onclick: () => setup() }, 'اربط GitHub'))]),
    h('span', { class: 'lbl' }, 'نسخة احتياطية'), h('p', { class: 'hint' }, 'ملف واحد فيه كل النصوص والصور. الملف مش مشفّر.'),
    h('div', { class: 'row' }, h('button', { class: 'b', type: 'button', onclick: backup }, 'نزّل نسخة'), h('label', { class: 'b', style: 'display:inline-flex;align-items:center;cursor:pointer' }, 'استرجع نسخة', h('input', { type: 'file', accept: '.json', style: 'width:1px;height:1px;opacity:0;position:absolute', onchange: restore })))];
  },
};

async function backup() {
  try {
    const media = {};
    for (const n of usedMedia(S.content)) media[n] = toB64(await (await getBlob(n)).arrayBuffer());
    const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ kind: 'portfolio-backup', content: S.content, media })], { type: 'application/json' })), download: `portfolio-${new Date().toISOString().slice(0, 10)}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  } catch (e) { toast(e.message); }
}
const forget = (c) => { for (const n in c.media) c.media[n] = { w: c.media[n].w, h: c.media[n].h }; return c; };
async function restore(e) {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.kind !== 'portfolio-backup' || !Array.isArray(d.content?.sections)) throw 0;
    if (!await ask({ title: 'تسترجع النسخة دي؟', text: 'هتحل مكان المسودة الحالية. الموقع نفسه مش هيتغير غير لما تنشر.', ok: 'استرجع' })) return;
    for (const n in d.media) {
      const blob = new Blob([Uint8Array.from(atob(d.media[n]), (c) => c.charCodeAt(0))], { type: mimeOf(n) });
      await kvSet('media:' + n, blob);
      urls[n] = URL.createObjectURL(blob);
    }
    S.content = forget(d.content);
    touched(); paint(); toast('النسخة رجعت. راجعها وانشر.');
  } catch { toast('الملف ده مش نسخة احتياطية من اللوحة.'); }
}

// ---------- الرسم ----------
const NAV = [['start', 'قائمة التجهيز'], ['access', 'الخصوصية'], ['brand', 'الهوية'], ['contact', 'التواصل'], ['links', 'صفحة اللينكات'], ['stats', 'الزيارات'], ['seo', 'شكل اللينك'], ['layout', 'ترتيب السكاشن'], ['words', 'كلمات الموقع'], ['repo', 'GitHub والنسخ']];
// صفحة اللينكات ليها معاينة لوحدها
// رقم النسخة في لينك المعاينة بيخلي المتصفح يجيب الموقع الجديد بعد كل تحديث، مش اللي في الكاش
const frameSrc = () => (S.panel === 'links' ? 'links.html' : 'index.html') + '?preview&b=' + BUILD;
function go(p, scroll = true) {
  S.panel = p; S.tab = 'edit';
  const fr = $('iframe');
  if (fr && fr.getAttribute('src') !== frameSrc()) { fr.setAttribute('src', frameSrc()); scroll = false; }
  paintSide(); paintForm(true);
  $('.shell').dataset.tab = S.tab; paintTabs();
  if (scroll && p.startsWith('sec:')) $('iframe').contentWindow.postMessage({ type: 'goto', id: p.slice(4) }, location.origin);
}
function paint() { paintBar(); paintSide(); paintForm(); }
function paintBar(progress) {
  const bar = $('.bar');
  if (!bar) return;
  const priv = S.visibility === 'private';
  const sub = progress || (S.busy ? $('.state span')?.textContent : !S.repo ? 'تجربة على جهازك، مش مربوط بـ GitHub' : S.dirty ? 'عندك تعديلات لسه مانشرتهاش' : liveNote || 'كل التعديلات منشورة');
  bar.replaceChildren(
    h('div', { class: 'state' }, h('b', {}, !S.repo ? 'مسودة' : priv ? 'الموقع برايفت' : 'الموقع متاح للجميع'), h('span', { role: 'status' }, sub)),
    S.repo && h('a', { class: 'b bare', href: siteUrl(), target: '_blank', rel: 'noopener', style: 'color:#fff;display:inline-flex;align-items:center' }, 'افتح الموقع') || '',
    S.repo ? h('button', { class: 'b', type: 'button', disabled: S.busy, onclick: priv ? goPublic : goPrivate }, priv ? 'افتحه للجميع' : 'خليه برايفت') : '',
    h('button', { class: 'b main', type: 'button', disabled: S.busy || (!!S.repo && !S.dirty), onclick: () => (S.repo ? publish(S.visibility) : setup()) }, !S.repo ? 'اربط GitHub' : priv ? 'احفظ وهو مقفول' : 'انشر التعديلات'));
}
function paintSide() {
  const btn = (id, name, dim) => h('button', { type: 'button', class: dim ? 'dim' : '', 'aria-current': String(S.panel === id), onclick: () => go(id) }, name + (dim ? ' (مخفي)' : ''));
  $('.side').replaceChildren(h('h2', {}, 'الإعدادات'), ...NAV.map(([id, n]) => btn(id, n)), h('h2', {}, 'محتوى الموقع'), ...S.content.sections.map((s) => btn('sec:' + s.id, secName(s), !s.on)));
}
function paintForm(top) {
  const el = $('.form'), y = el.scrollTop;
  let parts;
  if (S.panel.startsWith('sec:')) {
    const s = S.content.sections.find((x) => 'sec:' + x.id === S.panel);
    if (!s) { S.panel = 'layout'; paintSide(); parts = PANELS.layout(); }
    else parts = [secName(s), ...EDIT[s.type](s), both(s, 'nav', 'الاسم في القائمة', { hint: 'سيبه فاضي لو مش عايزه يظهر في القائمة.' }), s.type !== 'hero' && select(s, 'tone', 'لون الخلفية', TONES), ...(['work', 'services', 'reviews', 'faq'].includes(s.type) ? markUnder(s) : []), check(s, 'on', 'السكشن ظاهر', paintSide)];
  } else parts = PANELS[S.panel]();
  el.replaceChildren(h('h1', {}, parts[0]), ...parts.slice(1).filter(Boolean));
  el.scrollTop = top === true ? 0 : y;
}
function paintTabs() { document.querySelectorAll('.tabs .b').forEach((b) => b.setAttribute('aria-pressed', b.dataset.t === S.tab)); fit(); }
// المعاينة بعرض شاشة حقيقي ومتصغرة على قد المساحة
function fit() {
  const f = $('.frame'), i = $('iframe');
  if (!f || !f.clientWidth) return;
  const w = S.device === 'mobile' ? 390 : Math.max(1280, f.clientWidth), k = Math.min(1, f.clientWidth / w);
  Object.assign(i.style, { width: w + 'px', height: f.clientHeight / k + 'px', transform: `scale(${k})`, marginInline: `${Math.min(0, (f.clientWidth - w) / 2)}px` });
}
addEventListener('resize', fit);

function shell() {
  const dev = (id, n) => h('button', { class: 'b bare', type: 'button', 'data-d': id, 'aria-pressed': String(S.device === id), onclick: () => { S.device = id; document.querySelectorAll('[data-d]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.d === id)); fit(); } }, n);
  const tab = (id, n) => h('button', { class: 'b', type: 'button', 'data-t': id, onclick: () => { S.tab = id; $('.shell').dataset.tab = id; paintTabs(); } }, n);
  root.replaceChildren(h('div', { class: 'shell', 'data-tab': S.tab }, h('header', { class: 'bar' }), h('nav', { class: 'side', 'aria-label': 'أقسام اللوحة' }), h('div', { class: 'tabs' }, tab('edit', 'تعديل'), tab('view', 'معاينة')), h('main', { class: 'form' }),
    h('section', { class: 'view', 'aria-label': 'المعاينة' }, h('div', { class: 'vtools' }, dev('desktop', 'كمبيوتر'), dev('mobile', 'موبايل'), h('span', { class: 'hint' }, 'اضغط على أي جزء علشان تعدله')), h('div', { class: 'frame' }, h('iframe', { src: frameSrc(), title: 'معاينة الموقع' })))));
  paint(); paintTabs();
}

// ---------- الدخول ----------
function guessRepo() {
  const m = location.hostname.match(/^([\w-]+)\.github\.io$/);
  return m ? { owner: m[1], repo: location.pathname.split('/').filter((x) => x && !x.endsWith('.html'))[0] || `${m[1]}.github.io` } : { owner: '', repo: '' };
}
function setup(message = '') {
  const g = readCred() || guessRepo();
  const f = { owner: h('input', { value: g.owner, dir: 'ltr', required: true, autocomplete: 'off', spellcheck: 'false' }), repo: h('input', { value: g.repo, dir: 'ltr', required: true, autocomplete: 'off', spellcheck: 'false' }), token: h('input', { type: 'password', dir: 'ltr', required: true, autocomplete: 'off', placeholder: 'github_pat_…' }), remember: h('input', { type: 'checkbox' }) };
  const err = h('p', { class: 'err', role: 'alert' }, message), go = h('button', { class: 'b main' }, 'اربط وافتح اللوحة');
  root.replaceChildren(h('div', { class: 'setup' }, h('h1', {}, 'اربط اللوحة بالريبو بتاعك'), h('p', {}, 'اللوحة بتعدّل الموقع بمفتاح من GitHub. من غير المفتاح محدش يقدر يغيّر حاجة، حتى لو فتح الصفحة دي.'),
    h('form', { onsubmit: async (e) => {
      e.preventDefault(); go.disabled = true; err.textContent = 'بتأكد من المفتاح…';
      try { await connect({ owner: f.owner.value.trim(), repo: f.repo.value.trim(), token: f.token.value.trim() }, f.remember.checked); } catch (x) { S.repo = null; err.textContent = x.message; go.disabled = false; }
    } }, h('div', { class: 'two' }, field('اسم حسابك', f.owner), field('اسم الريبو', f.repo)), field('المفتاح', f.token), h('label', { class: 'check' }, f.remember, 'افتكرني على الجهاز ده'), h('p', { class: 'hint' }, 'ماتعلّمش عليها لو الجهاز مش بتاعك.'), err, h('div', { class: 'row' }, go, h('button', { class: 'b', type: 'button', onclick: local }, 'جرّب من غير ربط'))),
    h('details', {}, h('summary', { style: 'cursor:pointer;font-weight:500' }, 'أجيب المفتاح منين؟'), h('ol', { style: 'margin-top:.75rem' }, h('li', {}, 'افتح ', h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener' }, 'صفحة المفاتيح على GitHub'), '.'), h('li', {}, 'في Repository access اختار Only select repositories وحدد ريبو الموقع بس.'), h('li', {}, 'في Permissions ضيف Contents وخليها Read and write.'), h('li', {}, 'دوس Generate token، وانسخ المفتاح هنا.')))));
}

async function connect(cred, remember) {
  S.repo = { ...cred, branch: 'main' };
  const info = await gh('');
  if (info.permissions && !info.permissions.push) throw new Error('الحساب ده مالوش صلاحية تعديل على الريبو.');
  S.repo.branch = info.default_branch;
  S.repo.owner = info.owner.login; S.repo.repo = info.name;
  const now = await head().catch((e) => { throw e.status === 409 || e.status === 404 ? new Error('الريبو لسه فاضي. ارفع ملفات المشروع الأول.') : e; });
  const site = now.tree.find((x) => x.path === 'data/site.json');
  if (!site) throw new Error('ملف data/site.json مش موجود. ارفع ملفات المشروع كلها الأول.');
  const env = JSON.parse(decode(await gh(`/git/blobs/${site.sha}`, { raw: true })));
  let content = env.content;
  if (env.visibility === 'private') {
    let pass = readCred()?.pass, opened = null;
    while (!opened) {
      if (pass) try { opened = await openEnvelope(env, pass); break; } catch {}
      const input = h('input', { type: 'password', dir: 'ltr', autocomplete: 'off' });
      pass = await ask({ title: 'الموقع مقفول', text: pass ? 'كلمة السر غلط. جرّب تاني.' : 'اكتب كلمة السر علشان نفتح المحتوى ونعدله.', ok: 'افتح', body: h('label', { class: 'f' }, h('span', {}, 'كلمة السر'), input), read: () => input.value.trim() || (() => { throw new Error('اكتب كلمة السر.'); })() });
      if (!pass) throw new Error('محتاج كلمة السر علشان تعدّل الموقع وهو مقفول.');
    }
    content = opened.content; S.key = opened.key; S.pass = pass; S.salt = env.enc.salt;
  }
  S.visibility = env.visibility;
  const draft = await kvGet('draft');
  let keep = false;
  if (draft?.dirty) keep = (draft.repo === repoId() && draft.baseSha === site.sha) || !!(await ask({ title: 'عندك مسودة على الجهاز ده', text: 'المسودة مختلفة عن النسخة اللي على GitHub. تحب تكمل على أنهي واحدة؟', ok: 'كمّل على المسودة', cancel: 'افتح نسخة GitHub' }));
  S.content = keep ? (draft.repo === repoId() ? draft.content : forget(draft.content)) : content;
  S.dirty = keep; S.baseSha = site.sha;
  writeCred(remember);
  await saveDraft();
  await loadUrls();
  shell();
}
async function local() {
  const draft = await kvGet('draft');
  S.repo = null;
  if (draft) { S.content = draft.content; S.dirty = draft.dirty; S.visibility = draft.visibility || 'public'; }
  else {
    const env = await (await fetch('data/site.json', { cache: 'no-store' })).json();
    if (env.visibility === 'private') return setup('الموقع مقفول. ادخل بالمفتاح علشان تعدله.');
    S.content = env.content;
  }
  await loadUrls();
  shell();
}

const saved = readCred();
if (saved?.token) {
  root.replaceChildren(h('p', { class: 'setup' }, 'بفتح اللوحة…'));
  connect({ owner: saved.owner, repo: saved.repo, token: saved.token }, !!saved.remember).catch((e) => { S.repo = null; setup(e.message); });
} else setup();
