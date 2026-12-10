// زوم على الديزاين: ضغطة، عجلة الماوس، صباعين على الموبايل، سحب، أو الكيبورد
export function zoomer(viewer) {
  const body = viewer.querySelector('.vbody');
  const label = viewer.querySelector('[data-zoom="0"]');
  const ac = new AbortController();
  const on = (el, n, fn, o = {}) => el.addEventListener(n, fn, { signal: ac.signal, ...o });
  const many = body.classList.contains('many');
  const MAX = 6, points = new Map();
  let pic = many ? null : body.querySelector('img');
  let s = 1, x = 0, y = 0, start = null, moved = false;

  const base = () => ({ w: pic.offsetWidth, h: pic.offsetHeight, cx: pic.offsetLeft + pic.offsetWidth / 2 - body.scrollLeft, cy: pic.offsetTop + pic.offsetHeight / 2 - body.scrollTop });
  const apply = (smooth) => {
    if (!pic) return;
    const b = base(), mx = Math.max(0, (b.w * s - body.clientWidth) / 2), my = Math.max(0, (b.h * s - body.clientHeight) / 2);
    x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
    pic.style.transition = smooth ? '' : 'none';
    pic.style.transform = s === 1 ? '' : `translate(${x}px, ${y}px) scale(${s})`;
    body.classList.toggle('zoomed', s > 1);
    if (label) label.textContent = Math.round(s * 100) + '%';
  };
  // نكبّر حوالين النقطة اللي تحت الماوس أو الصباع
  const to = (next, px, py, smooth = true) => {
    if (!pic) return;
    next = Math.max(1, Math.min(MAX, next));
    if (next > 1 && body.dataset.size && body.dataset.size !== 'full') viewer.querySelector('[data-size="full"]').click();
    const r = body.getBoundingClientRect(), b = base();
    const dx = (px ?? r.left + r.width / 2) - r.left - b.cx, dy = (py ?? r.top + r.height / 2) - r.top - b.cy;
    x = dx - ((dx - x) * next) / s; y = dy - ((dy - y) * next) / s;
    s = next;
    if (s === 1) x = y = 0;
    apply(smooth);
    if (s === 1 && many) leave();
  };
  // لو العمل فيه أكتر من صورة، الضغط على واحدة بيعرضها لوحدها
  const solo = (el) => { pic = el; body.classList.add('solo'); el.classList.add('pick'); };
  const leave = () => { const el = pic; pic = null; body.classList.remove('solo'); el.classList.remove('pick'); el.style.transform = ''; el.scrollIntoView({ block: 'center', behavior: 'instant' }); };
  const pair = () => { const [a, b] = [...points.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const anchor = () => {
    if (points.size === 2) start = { ...pair(), s };
    else if (points.size === 1) { const p = [...points.values()][0]; start = { x: p.x, y: p.y, ox: x, oy: y }; } else start = null;
  };

  on(body, 'wheel', (e) => { if (many && !pic) return; e.preventDefault(); to(s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX, e.clientY, false); }, { passive: false });
  on(body, 'dragstart', (e) => e.preventDefault());
  on(body, 'pointerdown', (e) => {
    if (e.button || e.target.tagName === 'IFRAME') return;
    if (!points.size) moved = false;
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    anchor();
  });
  on(viewer, 'pointermove', (e) => {
    if (!points.has(e.pointerId)) return;
    points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!pic || !start) return;
    if (points.size === 2) {
      const p = pair();
      moved = true;
      x += p.x - start.x; y += p.y - start.y; start.x = p.x; start.y = p.y;
      const r = body.getBoundingClientRect(), b = base(), next = Math.max(1, Math.min(MAX, (start.s * p.d) / start.d));
      const dx = p.x - r.left - b.cx, dy = p.y - r.top - b.cy;
      x = dx - ((dx - x) * next) / s; y = dy - ((dy - y) * next) / s; s = next;
      apply(false);
    } else if (points.size === 1) {
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.hypot(dx, dy) > 6) moved = true;
      if (s > 1 && moved) { x = start.ox + dx; y = start.oy + dy; apply(false); body.classList.add('drag'); }
    }
  });
  const up = (e) => { if (!points.delete(e.pointerId)) return; body.classList.remove('drag'); anchor(); if (!points.size && pic && s < 1.04 && s !== 1) to(1); };
  on(viewer, 'pointerup', up);
  on(viewer, 'pointercancel', up);
  on(body, 'click', (e) => {
    if (moved) { moved = false; e.stopPropagation(); return; }
    if (e.target.tagName === 'IMG') {
      e.stopPropagation();
      if (many && !pic) { solo(e.target); requestAnimationFrame(() => to(2)); } else to(s > 1 ? 1 : 2.5, e.clientX, e.clientY);
    } else if (s > 1) { e.stopPropagation(); to(1); }
  }, { capture: true });
  viewer.querySelectorAll('[data-zoom]').forEach((b) => on(b, 'click', () => {
    const d = +b.dataset.zoom;
    if (many && !pic) { if (d > 0) { solo(body.querySelector('img')); requestAnimationFrame(() => to(2)); } return; }
    to(d ? s * (d > 0 ? 1.5 : 1 / 1.5) : 1);
  }));
  on(viewer, 'keydown', (e) => {
    if (e.key === '+' || e.key === '=') to(s * 1.5);
    else if (e.key === '-') to(s / 1.5);
    else if (e.key === '0') to(1);
    else if (s > 1 && e.key.startsWith('Arrow')) { e.preventDefault(); x += { ArrowLeft: 80, ArrowRight: -80 }[e.key] || 0; y += { ArrowUp: 80, ArrowDown: -80 }[e.key] || 0; apply(true); }
  });
  viewer.querySelectorAll('button[data-size]').forEach((b) => on(b, 'click', () => { if (s !== 1 && b.dataset.size !== 'full') to(1); }));
  on(window, 'resize', () => apply(false));
  return () => ac.abort();
}
