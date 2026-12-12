// عين التنين: القشور صورتين جاهزين، والقزحية بترسم لايف ورا الفتحة بتاعتهم
const FRAG = `precision highp float;
uniform vec2 R; uniform float T, B, P; uniform vec2 K; uniform vec3 C;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
const float A=.52,BU=.185,BL=.285,TILT=.27;
void main(){
  vec2 p=(gl_FragCoord.xy/R-.5)*vec2(1.2,.76);
  float c=cos(TILT),s=sin(TILT); vec2 q=mat2(c,s,-s,c)*p;
  float b=q.y>0.?BU:BL, y=abs(q.y)/b, lens=.5*(y+sqrt(y*y+4.*q.x*q.x/(A*A)));
  vec2 e=q-K; float r=length(e*vec2(1.,.96)), a=atan(e.x,e.y);
  // ألياف نار خارجة من البؤبؤ
  float w=fbm(e*7.+vec2(0.,-T*.16));
  float f=fbm(vec2(a*6.5+w*1.6,r*7.-T*.22)), g=fbm(vec2(a*17.+w*3.,r*4.5-T*.10));
  float v=pow(f*.62+g*.55,1.9)*2.1;
  float slit=P*sqrt(max(0.,1.-pow(e.y/.265,2.)));
  float d=abs(e.x+.012*sin(e.y*9.))-slit;
  float heat=exp(-max(d,0.)*7.5);
  vec3 ember=C*.42, fire=mix(C,vec3(1.,.22,.02),.66), gold=vec3(1.,.62,.17);
  vec3 col=mix(ember*.35,fire,smoothstep(.12,.95,v+heat*.35));
  col=mix(col,gold*1.25,smoothstep(.62,1.5,v*(.45+heat*1.35)));
  col+=fire*heat*.35;
  col*=mix(1.,.16,smoothstep(.22,.43,r));
  col*=smoothstep(-.002,.013,d);
  col+=gold*.55*exp(-pow((d-.012)/.008,2.))*smoothstep(.3,.1,abs(e.y));
  // ضل الجفن ولمعة رطبة
  col*=smoothstep(1.03,.70,lens)*.85+.15;
  col*=1.-.72*smoothstep(-.02,.19,q.y);
  float hi=smoothstep(.052,.0,length((q-K*.35-vec2(-.085,.078))*vec2(.55,1.5)))*smoothstep(.35,.6,fbm(q*24.)+.15);
  col+=vec3(.75,.82,.95)*hi*.75;
  // رمشة
  float lid=mix(BU*1.15,-BL*1.15,B)*(1.-q.x*q.x/(A*A)*.9);
  float cover=smoothstep(-.006,.006,q.y-lid);
  vec3 skin=vec3(.05,.045,.05)*(.6+fbm(q*vec2(26.,60.)))+fire*.10*exp(-abs(q.y-lid)*38.);
  col=mix(col,skin,cover*step(.001,B));
  gl_FragColor=vec4(pow(1.-exp(-col*1.7),vec3(.92)),1.);
}`;

export function dragonEye(box, { move = true, color = '#B71D29', lite = false } = {}) {
  const canvas = box.querySelector('canvas');
  const glow = box.querySelector('.glow');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) { box.classList.add('still'); return () => {}; }
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, make(gl.VERTEX_SHADER, 'attribute vec2 v;void main(){gl_Position=vec4(v,0,1);}'));
  gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(prog)); box.classList.add('still'); return () => {}; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'v');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['R', 'T', 'B', 'P', 'K', 'C'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  const n = parseInt(color.slice(1), 16);
  gl.uniform3f(u.C, (n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);

  // أول ما الصفحة تفتح العين بتصحى بالراحة، وبعدها بترمش عادي
  let opening = true, drawn = 0, ready = !lite;
  let raf = 0, visible = false, last = 0, t = 8, x = 0, y = 0, tx = 0, ty = 0, seen = 0, blink = move ? 0.5 : -1, next = 3.5, wide = 0.036;
  const size = () => {
    // على الموبايل بنرسم العين بدقة أقل شوية، والفرق مش باين لأنها عليها توهج
    const r = Math.min(1, (lite ? 360 : 760) / (canvas.offsetWidth || 1)) * Math.min(devicePixelRatio || 1, lite ? 1 : 1.5);
    canvas.width = Math.max(1, Math.round(canvas.offsetWidth * r)); canvas.height = Math.max(1, Math.round(canvas.offsetHeight * r));
    gl.viewport(0, 0, canvas.width, canvas.height);
    paint();
  };
  const paint = () => {
    const b = blink < 0 ? 0 : Math.sin(Math.min(1, blink) * Math.PI) ** 0.7;
    gl.uniform2f(u.R, canvas.width, canvas.height);
    gl.uniform1f(u.T, t); gl.uniform1f(u.B, b); gl.uniform1f(u.P, wide); gl.uniform2f(u.K, x, y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // نور العين بيترعش على القشور وبيطفي مع الرمشة
    if (!lite || b) glow.style.opacity = ((0.78 + 0.13 * Math.sin(t * 2.1) + 0.09 * Math.sin(t * 5.3 + 1)) * (1 - b * 0.75)).toFixed(3);
  };
  const frame = (now) => {
    if (!canvas.isConnected) return stop();
    const dt = Math.min(0.05, (now - last) / 1000);
    // الموبايل: 30 صورة في الثانية بدل 60، نص الشغل على كارت الشاشة
    if (lite && now - drawn < 31) { raf = requestAnimationFrame(frame); return; }
    drawn = now;
    last = now; t += dt;
    if (t - seen > 4) { tx = 0.07 * Math.sin(t * 0.45) * Math.sign(Math.sin(t * 0.21)); ty = 0.02 * Math.sin(t * 0.6); }
    x += (tx - x) * Math.min(1, dt * 6); y += (ty - y) * Math.min(1, dt * 6);
    wide += ((t - seen < 1.2 ? 0.024 : 0.044 + 0.006 * Math.sin(t * 0.8)) - wide) * Math.min(1, dt * 3);
    if (blink >= 0) { blink += dt / (opening ? 1.6 : 0.34); if (blink >= 1) { blink = -1; opening = false; next = t + 3.5 + Math.random() * 5; } } else if (t > next) blink = 0;
    paint();
    raf = requestAnimationFrame(frame);
  };
  const run = () => { cancelAnimationFrame(raf); if (move && ready && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const look = (e) => {
    const r = canvas.getBoundingClientRect();
    const flip = getComputedStyle(box).getPropertyValue('--flip').trim() === '-1' ? -1 : 1;
    tx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (innerWidth * 0.5))) * 0.15 * flip;
    ty = Math.max(-1, Math.min(1, -(e.clientY - r.top - r.height / 2) / (innerHeight * 0.5))) * 0.05;
    seen = t;
  };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); });
  const ro = new ResizeObserver(size);
  const stop = () => { cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); removeEventListener('pointermove', look); document.removeEventListener('visibilitychange', run); canvas.removeEventListener('webglcontextlost', lost);
    // نفس الكانفس ممكن يشتغل تاني، فبنحرر الذاكرة بس لو اتشال من الصفحة
    if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
  // لو كارت الشاشة وقف الرسم نعرض عين ثابتة بدل مساحة بيضا
  const lost = () => { stop(); canvas.replaceWith(document.createElement('canvas')); box.classList.add('still'); };
  canvas.addEventListener('webglcontextlost', lost);
  io.observe(canvas); ro.observe(canvas);
  // على الموبايل الصفحة بتظهر الأول بعين ثابتة، والحركة بتبدأ بعدها بلحظة
  if (lite) afterLoad(() => { ready = true; run(); });
  if (move) addEventListener('pointermove', look, { passive: true });
  document.addEventListener('visibilitychange', run);
  return stop;
}

// بعد ما الصفحة تحمّل ويبقى المتصفح فاضي
export function afterLoad(fn, wait = 350) {
  const go = () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1200 }) : fn()), wait);
  document.readyState === 'complete' ? go() : addEventListener('load', go, { once: true });
}
