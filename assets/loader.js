// تحميل الصور وقت الحاجة: أي صورة بتتضاف للصفحة بتستنى لحد ما الزائر يقرّب منها
export function loader(roots, open) {
  const waiting = new Map();
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const list = waiting.get(e.target) || [];
    waiting.delete(e.target);
    list.forEach(load);
  }), { rootMargin: '450px 200px' });

  function load(el) {
    if (!el.isConnected) return;
    if (el.dataset.enc) {
      const { enc, v } = el.dataset;
      delete el.dataset.enc;
      const need = el.clientWidth * Math.min(devicePixelRatio || 1, 2);
      const list = v ? v.split(',').map((x) => x.split(' ')) : [];
      const pick = list.find(([, w]) => +w >= need * 0.85) || list.at(-1);
      open(pick ? pick[0] : enc).catch(() => open(enc)).then((src) => { el.src = src; }, () => {});
      return;
    }
    const { src, srcset, orig } = el.dataset;
    if (!src) return;
    delete el.dataset.src; delete el.dataset.srcset;
    if (orig && orig !== src) el.addEventListener('error', () => { el.removeAttribute('srcset'); el.src = orig; }, { once: true });
    if (srcset) el.srcset = srcset;
    el.src = src;
  }
  function watch(el) {
    // أعمال الشريط بتحمّل مع بعض علشان ماتظهرش فاضية وهي داخلة
    const key = el.closest('.stage') || el;
    if (!waiting.has(key)) { waiting.set(key, []); io.observe(key); }
    waiting.get(key).push(el);
  }
  const scan = (n) => {
    if (n.nodeType !== 1) return;
    if (n.matches('img[data-src],img[data-enc]')) watch(n);
    n.querySelectorAll('img[data-src],img[data-enc]').forEach(watch);
  };
  const mo = new MutationObserver((ms) => {
    ms.forEach((m) => m.addedNodes.forEach(scan));
    for (const k of waiting.keys()) if (!k.isConnected) { io.unobserve(k); waiting.delete(k); }
  });
  roots.forEach((r) => {
    mo.observe(r, { childList: true, subtree: true });
    // الضباب بيتشال أول ما الصورة الحقيقية توصل
    r.addEventListener('load', (e) => { if (e.target.tagName === 'IMG' && !e.target.src.startsWith('data:')) e.target.style.backgroundImage = ''; }, true);
  });
}

// العارض: نسخة متوسطة فوراً، والكاملة لما الزائر يكبّر أو الشاشة تحتاجها
export function sharpen(viewer, open) {
  const body = viewer.querySelector('.vbody');
  const full = async (el) => {
    const name = el.dataset.full;
    if (!name) return;
    delete el.dataset.full;
    try {
      const src = await open(name), im = new Image();
      im.src = src;
      await im.decode();
      if (el.isConnected) el.src = src;
    } catch { el.dataset.full = name; }
  };
  body.querySelectorAll('img[data-full]').forEach(async (el) => {
    const { mid, midw } = el.dataset;
    if (!mid) return full(el);
    try { const src = await open(mid); if (el.dataset.full) el.src = src; } catch { return full(el); }
    if (el.clientWidth * (devicePixelRatio || 1) > +midw * 1.5) full(el);
  });
  const mo = new MutationObserver(() => { if (body.classList.contains('zoomed')) (body.classList.contains('solo') ? body.querySelectorAll('.pick') : body.querySelectorAll('img')).forEach(full); });
  mo.observe(body, { attributes: true, attributeFilter: ['class'] });
}
