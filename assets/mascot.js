// الماسكوت: بيتابع الماوس بميل خفيف، وعلى الموبايل بيتحرك لوحده
export function mascot(el) {
  let raf = 0, x = 0, y = 0, tx = 0, ty = 0, t = 0, last = 0, seen = -9, visible = false;
  const step = (now) => {
    if (!el.isConnected) return stop();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; t += dt;
    if (t - seen > 2.5) { tx = 0.55 * Math.sin(t * 0.6); ty = 0.35 * Math.sin(t * 0.45 + 1); }
    x += (tx - x) * Math.min(1, dt * 4); y += (ty - y) * Math.min(1, dt * 4);
    el.style.setProperty('--ry', (x * 16).toFixed(2) + 'deg');
    el.style.setProperty('--rx', (-y * 9).toFixed(2) + 'deg');
    el.style.setProperty('--rz', (x * 3).toFixed(2) + 'deg');
    raf = requestAnimationFrame(step);
  };
  const run = () => { cancelAnimationFrame(raf); if (visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(step); } };
  const move = (e) => {
    if (!visible || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (innerWidth * 0.4)));
    ty = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (innerHeight * 0.5)));
    seen = t;
  };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); });
  const stop = () => { cancelAnimationFrame(raf); io.disconnect(); removeEventListener('pointermove', move); document.removeEventListener('visibilitychange', run); };
  io.observe(el);
  addEventListener('pointermove', move, { passive: true });
  document.addEventListener('visibilitychange', run);
  return stop;
}

// ترتيب بالسحب: مسكة جنب كل عنصر تتسحب لفوق أو لتحت، أو بالأسهم من الكيبورد
export function sortable(box, onDone) {
  let drag = null;
  const items = () => [...box.children].filter((x) => x.dataset.sort != null);
  const finish = () => onDone(items().map((x) => +x.dataset.sort));
  box.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('.grip');
    if (!grip || e.button) return;
    e.preventDefault();
    const it = grip.closest('[data-sort]');
    const r = it.getBoundingClientRect();
    drag = { it, grip, id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, moved: false };
    try { grip.setPointerCapture(e.pointerId); } catch {}
  });
  box.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
    drag.moved = true;
    drag.it.classList.add('dragging');
    const row = items().length > 1 && items()[0].getBoundingClientRect().top === items()[1].getBoundingClientRect().top;
    for (const o of items()) {
      if (o === drag.it) continue;
      const r = o.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) continue;
      const before = row ? (getComputedStyle(box).direction === 'rtl' ? e.clientX > r.left + r.width / 2 : e.clientX < r.left + r.width / 2) : e.clientY < r.top + r.height / 2;
      box.insertBefore(drag.it, before ? o : o.nextSibling);
      break;
    }
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { it, moved } = drag;
    drag = null;
    it.classList.remove('dragging');
    if (moved) finish();
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
  box.addEventListener('keydown', (e) => {
    const grip = e.target.closest('.grip');
    const d = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!grip || !d) return;
    e.preventDefault();
    const it = grip.closest('[data-sort]'), all = items(), i = all.indexOf(it), j = i + d;
    if (j < 0 || j >= all.length) return;
    box.insertBefore(it, d < 0 ? all[j] : all[j].nextSibling);
    finish();
  });
}
