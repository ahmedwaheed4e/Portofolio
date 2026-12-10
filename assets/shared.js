// أدوات مشتركة بين الموقع ولوحة التحكم
export const FONTS = {
  alexandria: ['Alexandria', 'Alexandria:wght@400;500;700;800'],
  readex: ['Readex Pro', 'Readex+Pro:wght@400;500;600;700'],
  cairo: ['Cairo', 'Cairo:wght@400;500;700;900'],
  tajawal: ['Tajawal', 'Tajawal:wght@400;500;700;900'],
  plex: ['IBM Plex Sans Arabic', 'IBM+Plex+Sans+Arabic:wght@400;500;700'],
};

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function safeUrl(u) {
  u = String(u ?? '').trim();
  if (!u) return '';
  if (/^#[\w-]*$/.test(u) || /^(https?:|mailto:|tel:)/i.test(u)) return u;
  if (/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(u)) return 'https://' + u;
  return '';
}

export function waLink(number, text) {
  const n = String(number ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').replace(/^00/, '');
  return n ? `https://wa.me/${n}${text ? '?text=' + encodeURIComponent(text) : ''}` : '';
}

// اللوجو والأيقونة بيفضلوا ظاهرين حتى في الوضع البرايفت
export const alwaysPlain = (content) => new Set([content.brand.logo, content.brand.favicon, content.brand.wordmark].filter(Boolean));

// ---------- التشفير (AES-GCM + PBKDF2) ----------
export const ITERATIONS = 600000;

export function toB64(buf) {
  const a = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000));
  return btoa(s);
}
export const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function deriveKey(passcode, saltB64, iterations = ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passcode), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(saltB64), iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// الناتج: أول 12 بايت IV وبعدها البيانات المشفرة
export async function encryptBytes(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const out = new Uint8Array(12 + data.length);
  out.set(iv);
  out.set(data, 12);
  return out;
}
export async function decryptBytes(key, bytes) {
  const a = new Uint8Array(bytes);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.subarray(0, 12) }, key, a.subarray(12));
}

export async function openEnvelope(env, passcode) {
  const key = await deriveKey(passcode, env.enc.salt, env.enc.iter);
  const plain = await decryptBytes(key, fromB64(env.enc.data));
  return { key, content: JSON.parse(new TextDecoder().decode(plain)) };
}

export const mimeOf = (name) => ({ webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml' }[name.split('.').pop()] || 'application/octet-stream');
