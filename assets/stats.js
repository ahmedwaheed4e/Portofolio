// عدّاد الزيارات: خدمة عدّ مجانية (abacus) بتشيل أرقام بس، من غير أي بيانات عن الزائر
const API = 'https://abacus.jasoncameron.dev';
const NS = 'dxpf-7k3m9q';
const ME = 'dx-me'; // الجهاز اللي اتفتحت منه لوحة التحكم مش بيتحسب

const call = (kind, key) => fetch(`${API}/${kind}/${NS}/${key}`, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });

// اليوم بتوقيت مصر، زي 20261213
export const dayKey = (d = new Date()) => 'd-' + new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d).replaceAll('-', '');

export const markMe = () => { try { localStorage.setItem(ME, '1'); } catch {} };

// الزائر جه منين
function source() {
  const q = new URLSearchParams(location.search), ref = document.referrer, ua = navigator.userAgent;
  const u = (q.get('utm_source') || '').toLowerCase();
  const map = [['fb', /facebook|fb/], ['ig', /instagram|ig/], ['tt', /tiktok/], ['wa', /whatsapp|wa\.me/], ['be', /behance/], ['li', /linkedin|lnkd/], ['x', /twitter|t\.co|x\.com/], ['go', /google/]];
  for (const [k, re] of map) if (u && re.test(u)) return k;
  if (q.has('fbclid') || /FBAN|FBAV|FB_IAB/.test(ua)) return 'fb';
  if (/Instagram/.test(ua)) return 'ig';
  if (/musical_ly|TikTok|BytedanceWebview/i.test(ua)) return 'tt';
  if (!ref) return 'direct';
  let h = '';
  try { const r = new URL(ref); if (r.host === location.host) return r.pathname.endsWith('links.html') ? 'links' : 'site'; h = r.hostname; } catch { return 'other'; }
  for (const [k, re] of map) if (re.test(h)) return k;
  return 'other';
}

// بيتنادى بعد ما الصفحة تخلص تحميل، ولو حصل أي خطأ بيتجاهله
export function track(page, cat) {
  try {
    if (!/\.github\.io$/.test(location.hostname) || localStorage.getItem(ME)) return;
    const seen = 'dx-seen-' + page + (cat ? '-' + cat : '');
    if (sessionStorage.getItem(seen)) return; // الريفرش مش بيتحسب زيارة جديدة
    const first = !sessionStorage.getItem('dx-in');
    sessionStorage.setItem(seen, '1'); sessionStorage.setItem('dx-in', '1');
    const keys = ['all', dayKey(), 'pg-' + page];
    if (cat) keys.push('c-' + cat.replace(/[^\w-]/g, '').slice(0, 40));
    if (first) keys.push('src-' + source(), 'u-' + dayKey().slice(2)); // u = زوار مختلفين في اليوم
    const go = () => keys.forEach((k) => call('hit', k).catch(() => {}));
    const later = () => setTimeout(() => (window.requestIdleCallback || setTimeout)(go), 1500);
    document.readyState === 'complete' ? later() : addEventListener('load', later, { once: true });
  } catch {}
}

// قراية رقم من غير ما يزود. لو المفتاح لسه مااتعملش = 0
export async function read(key, tries = 3) {
  const r = await call('get', key);
  if (r.status === 404) return 0;
  if (r.status === 429 && tries > 0) { await new Promise((ok) => setTimeout(ok, 3500)); return read(key, tries - 1); }
  if (!r.ok) throw new Error(r.status);
  // رقم وبس، علشان أي حاجة غريبة ترجع من الخدمة ماتظهرش في الصفحة
  const n = Math.floor(Number((await r.json())?.value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// كذا رقم مع بعض، 4 في المرة علشان حد الخدمة
export async function readMany(keys) {
  const out = {}, q = [...keys];
  const worker = async () => { while (q.length) { const k = q.shift(); try { out[k] = await read(k); } catch { out[k] = null; } } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return out;
}

export const short = (n) => {
  if (n < 1000) return String(n);
  const v = n >= 1e6 ? n / 1e6 : n / 1e3, s = (v >= 10 ? Math.floor(v) : Math.floor(v * 10) / 10) + (n >= 1e6 ? 'M' : 'K');
  return '+' + s;
};
