// بيعمل من كل صورة نسختين خفاف وضباب صغير جداً بيظهر لحد ما الصورة تحمّل
const SIZES = [['s', 420, 0.74], ['m', 860, 0.78]];
const draw = (bmp, w, h) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  // تصغير على خطوات علشان التفاصيل تفضل حادة
  let src = bmp, sw = bmp.width, sh = bmp.height;
  while (sw / 2 > w) {
    const t = document.createElement('canvas');
    t.width = Math.round(sw / 2); t.height = Math.round(sh / 2);
    const x = t.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, sw, sh, 0, 0, t.width, t.height);
    src = t; sw = t.width; sh = t.height;
  }
  g.drawImage(src, 0, 0, sw, sh, 0, 0, w, h);
  return c;
};
const webp = (c, q) => new Promise((r) => c.toBlob((b) => r(b?.type === 'image/webp' ? b : null), 'image/webp', q));

export const canShrink = (name) => /\.(webp|jpg|png)$/.test(name);
export const variantFile = (name, key) => `${name.replace(/\.\w+$/, '')}-${key}.webp`;

export async function makeVariants(blob) {
  const bmp = await createImageBitmap(blob);
  const { width: W, height: H } = bmp, files = {};
  for (const [key, target, q] of SIZES) {
    // العروض الطولية بتتقاس بالارتفاع زي ما بتتعرض، والحد الأقصى للعرض بيحمي الصور العريضة جداً
    const k = Math.min(target / H, (target * 2.4) / W);
    if (k > 0.85) continue;
    const c = draw(bmp, Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k)));
    const out = await webp(c, q);
    if (out && out.size < blob.size * 0.8) files[key] = { w: c.width, blob: out };
  }
  const k = 20 / Math.max(W, H);
  const tiny = draw(bmp, Math.max(1, Math.round(W * k)), Math.max(1, Math.round(H * k)));
  const px = tiny.getContext('2d').getImageData(0, 0, tiny.width, tiny.height).data;
  let solid = true;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { solid = false; break; }
  const blur = solid ? tiny.toDataURL('image/webp', 0.5) : '';
  bmp.close?.();
  return { files, q: blur.startsWith('data:image/webp') ? blur : '' };
}
