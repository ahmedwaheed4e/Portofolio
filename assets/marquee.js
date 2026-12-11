// شريط الأعمال: لوب مستمر بعمق 3D. بيتسحب بالماوس أو الصباع، وبيكمّل لوحده بعدها
const memory = new Map(); // مكان الشريط بيفضل محفوظ لما اللوحة تعيد رسم المعاينة

export function marquee(show, { id = '', speed = 55, reverse = false, hover = true, flat = false, even = false } = {}) {
  const stage = show.querySelector('.stage');
  const originals = [...stage.children];
  const amb = [...show.querySelectorAll('.amb')];
  const now = show.querySelector('.now');
  const ac = new AbortController();
  const on = (el, n, fn, o = {}) => el.addEventListener(n, fn, { signal: ac.signal, ...o });
  // الشريط بيمشي مع اتجاه القراية، والاختيار التاني بيعكسه
  const dir = (document.documentElement.dir === 'rtl' ? 1 : -1) * (reverse ? -1 : 1);
  let cards = [], clones = [], W = 0, total = 0, width = 0;
  let off = memory.get(id) || 0, v = dir * speed, raf = 0, last = 0, visible = false, over = false, held = false, focused = false;
  let drag = null, moved = false, lit = '', layer = 0, best = null;

  const build = () => {
    clones.forEach((c) => c.remove());
    clones = [];
    W = stage.clientWidth;
    if (!W) return;
    // كروت الآراء: كلهم بنفس طول أطول كارت، والشريط على قده
    if (even) { stage.style.removeProperty('--rh'); stage.style.setProperty('--rh', Math.max(...originals.map((c) => c.offsetHeight)) + 'px'); }
    const gap = Math.max(14, Math.min(34, W * 0.018));
    const sizes = originals.map((c) => c.offsetWidth);
    const set = sizes.reduce((a, b) => a + b + gap, 0);
    // نكرر الأعمال لحد ما تملى الشاشة وزيادة، علشان اللوب مايبانش فيه فراغ
    const copies = Math.max(1, Math.ceil((W + Math.max(...sizes) * 2) / set));
    for (let k = 1; k < copies; k++) originals.forEach((c) => {
      const x = c.cloneNode(true);
      x.setAttribute('aria-hidden', 'true'); x.tabIndex = -1;
      clones.push(x); stage.append(x);
    });
    let at = 0;
    cards = [...originals, ...clones].map((el, i) => { const w = sizes[i % sizes.length]; const c = { el, w, at }; at += w + gap; return c; });
    total = at; width = W;
    place();
  };
  const place = () => {
    const wrap = (n) => ((n % total) + total) % total;
    const widest = Math.max(...cards.map((c) => c.w));
    let min = Infinity, mid = null;
    for (const c of cards) {
      const x = wrap(c.at + off + widest) - widest, d = x + c.w / 2 - W / 2;
      if (Math.abs(d) < min) { min = Math.abs(d); mid = c; }
      const k = Math.max(-1, Math.min(1, d / (W * 0.62))), a = Math.abs(k);
      c.el.style.transform = `translate3d(${(x - (flat ? 0 : k * a * c.w * 0.15)).toFixed(2)}px, -50%, 0)` + (flat ? '' : ` perspective(1500px) rotateY(${(-k * 30).toFixed(2)}deg) scale(${(1 - a * 0.13).toFixed(4)})`);
      c.el.style.setProperty('--dim', (flat ? 0 : a * 0.5).toFixed(3));
      c.el.style.zIndex = 10 - Math.round(a * 9);
      c.el.style.visibility = x > W + 60 || x + c.w < -60 ? 'hidden' : '';
    }
    if (mid && mid !== best) {
      best = mid;
      cards.forEach((c) => c.el.toggleAttribute('data-current', c === mid));
      if (now) now.textContent = mid.el.getAttribute('aria-label');
    }
    const src = mid?.el.querySelector('img')?.src;
    if (amb.length && src && src !== lit && !src.startsWith('data:')) {
      lit = src; layer ^= 1;
      amb[layer].style.backgroundImage = `url("${src}")`;
      amb[layer].classList.add('on'); amb[layer ^ 1].classList.remove('on');
    }
  };
  const frame = (t) => {
    if (!stage.isConnected) return stop();
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (!held) {
      const want = (hover && over) || focused || document.querySelector('dialog[open]') ? 0 : dir * speed;
      v += (want - v) * Math.min(1, dt * 2.6);
      off += v * dt;
    }
    off %= total || 1;
    memory.set(id, off);
    place();
    raf = requestAnimationFrame(frame);
  };
  const run = () => { cancelAnimationFrame(raf); if (visible && !document.hidden && cards.length) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  on(stage, 'pointerenter', (e) => { if (e.pointerType === 'mouse') over = true; });
  on(stage, 'pointerleave', () => { over = false; });
  on(stage, 'dragstart', (e) => e.preventDefault());
  on(stage, 'pointerdown', (e) => { if (e.button) return; moved = false; focused = false; drag = { id: e.pointerId, x: e.clientX, t: e.timeStamp, start: e.clientX }; });
  on(window, 'pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!held && Math.abs(e.clientX - drag.start) > 6) { held = moved = true; stage.classList.add('drag'); }
    if (!held) return;
    const dx = e.clientX - drag.x, dt = Math.max(1, e.timeStamp - drag.t) / 1000;
    off += dx;
    v = v * 0.6 + Math.max(-2600, Math.min(2600, dx / dt)) * 0.4;
    drag.x = e.clientX; drag.t = e.timeStamp;
  });
  const up = (e) => { if (drag && e.pointerId === drag.id) { if (held && e.timeStamp - drag.t > 90) v = 0; drag = null; held = false; stage.classList.remove('drag'); } };
  on(window, 'pointerup', up);
  on(window, 'pointercancel', up);
  // السحب مايفتحش العمل بالغلط
  on(stage, 'click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, { capture: true });
  on(stage, 'wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); off -= e.deltaX; } }, { passive: false });
  // بالكيبورد: الشريط بيقف والعمل المختار بييجي في النص
  on(stage, 'focusin', (e) => {
    if (!e.target.matches(':focus-visible')) return;
    const c = cards.find((x) => x.el === e.target);
    if (c) { focused = true; v = 0; off = W / 2 - c.w / 2 - c.at; place(); }
  });
  // المتصفح بيزحلق الشريط لما التركيز يرجع لعمل بعد قفله، فبنرجّعه مكانه
  on(stage, 'scroll', () => { stage.scrollLeft = 0; });
  on(stage, 'focusout', () => { focused = false; });
  on(document, 'visibilitychange', run);
  const ro = new ResizeObserver(() => { if (stage.clientWidth !== width) { build(); run(); } });
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }, { rootMargin: '100px' });
  const stop = () => { cancelAnimationFrame(raf); ac.abort(); ro.disconnect(); io.disconnect(); clones.forEach((c) => c.remove()); clones = []; };
  build();
  ro.observe(stage); io.observe(stage);
  return stop;
}
