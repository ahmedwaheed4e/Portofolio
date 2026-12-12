// حركة الموقع. كل دالة بترجع دالة توقفها.

// جمر طالع لفوق، بيقف لوحده لما يخرج من الشاشة
export function ember(canvas, amount = 1, lite = false) {
  const g = canvas.getContext('2d');
  const colors = ['#ff7a2e', '#ffb35c', '#ff4b2b', '#ffd9a0'];
  const halo = document.createElement('canvas');
  halo.width = halo.height = 64;
  const q = halo.getContext('2d'), k = q.createRadialGradient(32, 32, 0, 32, 32, 32);
  k.addColorStop(0, 'rgba(255,120,40,.55)'); k.addColorStop(0.35, 'rgba(255,70,20,.16)'); k.addColorStop(1, 'rgba(255,50,10,0)');
  q.fillStyle = k; q.fillRect(0, 0, 64, 64);
  let w = 0, h = 0, raf = 0, last = 0, drawn = 0, visible = false, list = [];
  const spawn = (any) => {
    const z = Math.random() ** 2;
    return { x: Math.random() * w, y: any ? Math.random() * h : h + 20, z, r: 0.9 + z * 3.1, v: 22 + z * 85, p: Math.random() * 6.3, s: 0.5 + Math.random(), c: colors[(Math.random() * colors.length) | 0] };
  };
  const size = () => {
    const d = Math.min(devicePixelRatio || 1, lite ? 1 : 1.5);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * d; canvas.height = h * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    list = Array.from({ length: Math.round(Math.min(110, (w * h) / 10500) * amount * (lite ? 0.7 : 1)) }, () => spawn(true));
  };
  const draw = (now) => {
    if (!canvas.isConnected) return stop();
    if (lite && now - drawn < 31) { raf = requestAnimationFrame(draw); return; }
    drawn = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    g.clearRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      e.p += dt * e.s * 2;
      const dx = Math.sin(e.p) * 16 + 12 * e.z;
      e.x += dx * dt; e.y -= e.v * dt;
      if (e.y < -20) { list[i] = spawn(false); continue; }
      const a = Math.min(1, (e.y / h) * 1.6) * (0.45 + 0.55 * Math.abs(Math.sin(e.p * 1.7)));
      const x2 = e.x - dx * 0.09, y2 = e.y + e.r * 4;
      const R = e.r * 7;
      g.globalAlpha = a * 0.5;
      g.drawImage(halo, e.x - R, e.y - R + e.r * 1.5, R * 2, R * 2);
      g.strokeStyle = e.c; g.globalAlpha = a; g.lineWidth = e.r;
      g.beginPath(); g.moveTo(e.x, e.y); g.lineTo(x2, y2); g.stroke();
    }
    g.globalAlpha = 1;
    raf = requestAnimationFrame(draw);
  };
  const run = () => { cancelAnimationFrame(raf); if (visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(draw); } };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); });
  const ro = new ResizeObserver(size);
  const stop = () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', run); };
  size(); io.observe(canvas); ro.observe(canvas);
  document.addEventListener('visibilitychange', run);
  return stop;
}

// مسرح الأعمال: العمل اللي في النص قدام، والباقي مايل على الجنبين، ولون الخلفية من العمل نفسه
export function coverflow(show) {
  const stage = show.querySelector('.stage');
  const cards = [...stage.querySelectorAll('.tile')];
  const amb = [...show.querySelectorAll('.amb')];
  const now = show.querySelector('.now');
  const arrows = [...show.querySelectorAll('.arrow')];
  const ac = new AbortController();
  const opt = { signal: ac.signal };
  let touched = false, current = -1, layer = 0, raf = 0, lit = '';
  const offset = (c) => c.offsetLeft + c.offsetWidth / 2 - (stage.scrollLeft + stage.clientWidth / 2);
  const go = (i, behavior = 'smooth') => { const c = cards[Math.max(0, Math.min(cards.length - 1, i))]; stage.scrollTo({ left: stage.scrollLeft + offset(c), behavior }); };
  const paint = () => {
    raf = 0;
    let best = 0, min = Infinity;
    const d = cards.map(offset);
    d.forEach((x, i) => { if (Math.abs(x) < min) { min = Math.abs(x); best = i; } });
    const live = document.documentElement.classList.contains('live');
    cards.forEach((c, i) => {
      const k = Math.max(-1, Math.min(1, d[i] / (stage.clientWidth * 0.42)));
      c.style.transform = live ? `perspective(1400px) translateX(${-k * 7}%) rotateY(${-k * 34}deg) scale(${1 - Math.abs(k) * 0.16})` : '';
      c.style.filter = `brightness(${1 - Math.abs(k) * 0.55})`;
      c.style.zIndex = 10 - Math.round(Math.abs(k) * 9);
    });
    if (best !== current) {
      current = best;
      if (touched) keep = best;
      cards.forEach((c, i) => c.toggleAttribute('data-current', i === best));
      now.textContent = cards[best].getAttribute('aria-label');
      arrows[0].disabled = best === 0;
      arrows[1].disabled = best === cards.length - 1;
    }
    const src = cards[best].querySelector('img')?.src;
    if (src && src !== lit && !src.startsWith('data:')) {
      lit = src; layer ^= 1;
      amb[layer].style.backgroundImage = `url("${src}")`;
      amb[layer].classList.add('on'); amb[layer ^ 1].classList.remove('on');
    }
  };
  const ask = () => { raf ||= requestAnimationFrame(paint); };
  stage.addEventListener('scroll', ask, { passive: true, ...opt });
  arrows.forEach((a) => a.addEventListener('click', () => go(current + +a.dataset.step), opt));
  stage.addEventListener('keydown', (e) => {
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (dir) { e.preventDefault(); go(current + dir * (getComputedStyle(stage).direction === 'rtl' ? -1 : 1)); }
  }, opt);
  // أول ضغطة على عمل جانبي بتجيبه للنص، والتانية بتفتحه
  stage.addEventListener('click', (e) => {
    const i = cards.indexOf(e.target.closest('.tile'));
    if (i >= 0 && i !== current) { e.stopPropagation(); go(i); }
  }, { capture: true, ...opt });
  // نبدأ بعمل في النص علشان يبان حواليه من الناحيتين. المتصفح بيرجّع السكرول لأول كارت بعد أي تغيير مقاس، فبنثبّته بعدها بفريم
  let keep = cards.length > 2 ? 1 : 0;
  const ro = new ResizeObserver(() => { const i = keep; requestAnimationFrame(() => requestAnimationFrame(() => { go(i, 'instant'); paint(); })); });
  ['pointerdown', 'wheel', 'keydown', 'touchstart'].forEach((n) => show.addEventListener(n, () => { touched = true; }, { passive: true, ...opt }));
  ro.observe(stage);
  return () => { ac.abort(); ro.disconnect(); cancelAnimationFrame(raf); };
}

// بيوزع الأعمال على صفوف مليانة بمقاساتها الأصلية من غير قص ولا فراغ
export function justify(wall) {
  let width = 0;
  const lay = () => {
    const tiles = [...wall.children], W = wall.clientWidth;
    if (!tiles.length || !W) return;
    const css = getComputedStyle(wall), gap = parseFloat(css.columnGap) || 0;
    const H = Math.max(184, Math.min(336, innerWidth * 0.22)) * (W < 600 ? 1.2 : 1);
    const a = tiles.map((x) => parseFloat(x.style.getPropertyValue('--a')) || 1);
    const ideal = W / H;
    // أحسن تقسيم: أقل فرق بين عرض كل صف والعرض المثالي
    const cost = [0], from = [0];
    for (let i = 1; i <= a.length; i++) {
      cost[i] = Infinity;
      for (let j = i - 1, sum = 0; j >= 0; j--) {
        sum += a[j];
        const c = cost[j] + Math.log(sum / ideal) ** 2;
        if (c < cost[i]) { cost[i] = c; from[i] = j; }
      }
    }
    for (let i = a.length; i > 0; i = from[i]) {
      const row = a.slice(from[i], i), sum = row.reduce((x, y) => x + y, 0);
      const h = Math.min((W - gap * (row.length - 1) - 1) / sum, H * 1.9);
      for (let k = from[i]; k < i; k++) tiles[k].style.width = `${Math.floor(h * a[k] * 100) / 100}px`;
    }
  };
  const ro = new ResizeObserver(() => { if (wall.clientWidth !== width) { width = wall.clientWidth; lay(); } });
  const mo = new MutationObserver(lay);
  ro.observe(wall); mo.observe(wall, { childList: true });
  lay();
  wall.justify = lay;
  return () => { ro.disconnect(); mo.disconnect(); };
}

// ظهور العناصر مع السكرول، وكلام أول رأي بينوّر كلمة كلمة
export function reveal(root) {
  const watch = (rootMargin) => { const o = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('on'); o.unobserve(e.target); } }), { rootMargin }); return o; };
  const io = watch('0px 0px -10%');
  // آخر سكشن ممكن مايطلعش لفوق كفاية على الشاشات الصغيرة، فبيظهر أول ما يدخل الشاشة
  const end = watch('0px 0px 40px');
  const last = [...root.querySelectorAll('.sec')].at(-1);
  root.querySelectorAll('.rv:not(.on)').forEach((x) => (last?.contains(x) ? end : io).observe(x));
  const quotes = [...root.querySelectorAll('.quote:first-child blockquote')];
  let raf = 0;
  const light = () => {
    raf = 0;
    const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 120;
    if (bottom) last?.querySelectorAll('.rv:not(.on)').forEach((x) => x.classList.add('on'));
    for (const q of quotes) {
      const r = q.getBoundingClientRect(), ws = q.children;
      const p = bottom ? 2 : (innerHeight * 0.92 - r.top) / (innerHeight * 0.4);
      for (let i = 0; i < ws.length; i++) ws[i].style.opacity = Math.max(0.18, Math.min(1, p * (ws.length + 2) - i));
    }
  };
  const ask = () => { raf ||= requestAnimationFrame(light); };
  addEventListener('scroll', ask, { passive: true });
  light();
  return () => { io.disconnect(); end.disconnect(); removeEventListener('scroll', ask); cancelAnimationFrame(raf); };
}

// ميل بسيط ولمعة تحت الماوس
export function tilt(root) {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return () => {};
  const move = (e) => {
    const c = e.target.closest?.('.wall .tile, .stage .tile[data-current]');
    if (!c) return;
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    c.style.setProperty('--gx', x * 100 + '%'); c.style.setProperty('--gy', y * 100 + '%');
    c.style.setProperty('--ry', (x - 0.5) * 9 + 'deg'); c.style.setProperty('--rx', (0.5 - y) * 9 + 'deg');
  };
  root.addEventListener('pointermove', move, { passive: true });
  return () => root.removeEventListener('pointermove', move);
}

// عمق في المشهد الأول مع الماوس والسكرول
export function parallax(root) {
  const hero = root.querySelector('.hero');
  if (!hero) return () => {};
  let tx = 0, ty = 0, x = 0, y = 0, s = -1, raf = 0;
  const step = () => {
    x += (tx - x) * 0.07; y += (ty - y) * 0.07;
    const ns = Math.min(1, scrollY / (hero.offsetHeight || 1));
    if (ns !== s) { s = ns; hero.style.setProperty('--s', s.toFixed(4)); }
    hero.style.setProperty('--mx', x.toFixed(3)); hero.style.setProperty('--my', y.toFixed(3));
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(step) : 0;
  };
  const ask = () => { raf ||= requestAnimationFrame(step); };
  const move = (e) => { if (e.pointerType !== 'mouse') return; tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; ask(); };
  const scroll = () => { if (scrollY < hero.offsetHeight * 1.2) ask(); };
  hero.addEventListener('pointermove', move, { passive: true });
  addEventListener('scroll', scroll, { passive: true });
  ask();
  return () => { cancelAnimationFrame(raf); hero.removeEventListener('pointermove', move); removeEventListener('scroll', scroll); };
}
