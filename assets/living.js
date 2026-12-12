// صورة حيّة: عمق 3D، دخان ورا الشخص، ونبض نور من الزرار. الضغط عليها بيطلق موجة نار
const FRAG = `precision highp float;
varying vec2 v; uniform sampler2D I, D; uniform vec2 O, S; uniform float T, A, F, H, M, Q;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
// خريطة العمق: أحمر = القرب، أخضر = الشخص، أزرق = الزرار
vec3 map(vec2 p){ if(M>.5) return texture2D(D,p).rgb; float d=1.-smoothstep(.1,.75,length((p-vec2(.5,.55))*vec2(1.1,.9))); return vec3(d*.8,1.,0.); }
void main(){
  vec2 asp=vec2(1.,S.y/S.x), btn=vec2(.222,.780);
  vec2 uv=(v-.5)*(1.-.055*A)+.5;
  // موجة الضغط
  float wave=0.;
  if(F>0.){ float r=length((uv-btn)*asp), w=(1.-F)*1.5; wave=exp(-pow((r-w)*13.,2.))*F; uv+=normalize((uv-btn)+1e-4)*wave*-.016*M; }
  vec2 p=uv;
  for(int i=0;i<5;i++) p=uv+O*(map(p).r-.42);
  vec3 m=map(p);
  // نفس هادي في الصدر والكتاف
  p.y+=.0022*A*sin(T*1.15)*smoothstep(.45,.95,p.y)*m.g;
  vec3 c=texture2D(I,p).rgb;
  float bg=1.-m.g;
  if(bg>.002){
    vec2 q=p*asp*4.2+vec2(T*.05,T*.17);
    float n=fbm(q+1.9*vec2(fbm(q+T*.07),fbm(q+7.3-T*.06)));
    float smoke=smoothstep(.28,.70,n);
    vec3 b=c*(.48+1.35*smoke)+vec3(.70,.035,.045)*pow(smoke,1.9)*.60+vec3(.9,.22,.05)*pow(smoke,6.)*.35;
    c=mix(c,b,bg*min(1.,A));
  }
  // نور الزرار: نبضة قلب على الوش والإيد
  float beat=H*A+F*1.9, dist=length((p-btn)*asp);
  vec3 fire=vec3(1.,.16,.07);
  c+=m.b*(c*1.1+fire*.16)*beat*.75;
  c+=(c*2.1+.018)*fire*beat*.46*exp(-dist*3.1)*m.g*(1.-m.b)*M;
  c+=fire*beat*.10*exp(-dist*4.5)*bg*M;
  // العين بتنوّر مع الضغط
  if(M>.5&&Q<.5){ float e=exp(-dot((p-vec2(.4475,.3375))*asp,(p-vec2(.4475,.3375))*asp)*5200.)+exp(-dot((p-vec2(.6550,.3345))*asp,(p-vec2(.6550,.3345))*asp)*5200.); c+=vec3(1.,.34,.06)*e*(.10*H*A+1.15*F); }
  c+=fire*wave*.30+vec3(1.,.6,.25)*pow(wave,3.)*.25;
  c*=1.-.28*pow(length((v-.5)*1.25),3.);
  gl_FragColor=vec4(c,1.);
}`;

export function living(frame, { depth = '', amount = 1, lite = false } = {}) {
  const host = frame.parentElement;
  const img = frame.querySelector('img');
  const canvas = document.createElement('canvas');
  canvas.className = 'alive';
  canvas.setAttribute('aria-hidden', 'true');
  let stopped = false, raf = 0, visible = false, last = 0, t = 0, ox = 0, oy = 0, tx = 0, ty = 0, seen = -9, flash = 0, gl, u, ready = false;
  const ac = new AbortController();
  const on = (el, n, f) => el.addEventListener(n, f, { signal: ac.signal, passive: true });

  const begin = async () => {
    if (ready || stopped || !img.naturalWidth || img.src.startsWith('data:')) return;
    ready = true;
    let map = null;
    if (depth) { map = new Image(); map.src = depth; try { await map.decode(); } catch { map = null; } }
    if (stopped) return;
    gl = canvas.getContext('webgl', { alpha: false, antialias: false });
    if (!gl) return;
    const make = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); return x; };
    const pr = gl.createProgram();
    gl.attachShader(pr, make(gl.VERTEX_SHADER, 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0,1);}'));
    gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return console.warn(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(pr, 'a');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const tex = (n, src) => {
      gl.activeTexture(gl.TEXTURE0 + n);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    };
    try { tex(0, img); if (map) tex(1, map); } catch (e) { return console.warn(e); }
    u = Object.fromEntries(['I', 'D', 'O', 'S', 'T', 'A', 'F', 'H', 'M', 'Q'].map((n) => [n, gl.getUniformLocation(pr, n)]));
    gl.uniform1i(u.I, 0); gl.uniform1i(u.D, map ? 1 : 0);
    gl.uniform1f(u.M, map ? 1 : 0); gl.uniform1f(u.Q, 0); gl.uniform1f(u.A, amount);
    size(); paint();
    img.after(canvas);
    frame.classList.add('moving');
    run();
  };
  const size = () => {
    if (!gl) return;
    const w = Math.min(1000, img.naturalWidth, Math.max(200, frame.clientWidth * Math.min(devicePixelRatio || 1, lite ? 1.25 : 1.75)));
    canvas.width = Math.round(w); canvas.height = Math.round((w * img.naturalHeight) / img.naturalWidth);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.S, canvas.width, canvas.height);
  };
  const paint = () => {
    // نبضتين ورا بعض زي القلب
    const b = (t * 0.62) % 1, beat = Math.exp(-((b - 0.12) ** 2) * 260) + 0.6 * Math.exp(-((b - 0.3) ** 2) * 220);
    gl.uniform2f(u.O, ox * 0.05 * amount, oy * 0.04 * amount);
    gl.uniform1f(u.T, t); gl.uniform1f(u.H, 0.14 + beat * 0.8); gl.uniform1f(u.F, flash);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    host.style.setProperty('--tx', (ox * 5 * amount).toFixed(2) + 'deg');
    host.style.setProperty('--ty', (-oy * 4 * amount).toFixed(2) + 'deg');
    host.style.setProperty('--heat', (0.3 + beat * 0.22 + flash * 0.5).toFixed(3));
  };
  let drawn = 0;
  const step = (now) => {
    if (!frame.isConnected) return stop();
    if (lite && now - drawn < 31) { raf = requestAnimationFrame(step); return; }
    drawn = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; t += dt;
    if (t - seen > 2.5) { tx = 0.62 * Math.sin(t * 0.55); ty = 0.4 * Math.sin(t * 0.38 + 1); }
    ox += (tx - ox) * Math.min(1, dt * 3.2); oy += (ty - oy) * Math.min(1, dt * 3.2);
    flash = Math.max(0, flash - dt / 1.25);
    paint();
    raf = requestAnimationFrame(step);
  };
  const run = () => { cancelAnimationFrame(raf); if (gl && u && visible && !document.hidden && !stopped) { last = performance.now(); raf = requestAnimationFrame(step); } };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) begin(); run(); }, { rootMargin: '150px' });
  // أول ما الصورة تبان كاملة بتولّع مرة لوحدها، وبعدها مع كل ضغطة
  const hello = new IntersectionObserver(([e]) => { if (e.isIntersecting) { hello.disconnect(); setTimeout(() => { if (!stopped) flash = 1; }, 1300); } }, { threshold: 0.6 });
  const ro = new ResizeObserver(() => { if (gl && u) { size(); paint(); } });
  const stop = () => {
    stopped = true; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); hello.disconnect(); ac.abort();
    canvas.remove(); frame.classList.remove('moving');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  };
  on(img, 'load', begin);
  on(canvas, 'webglcontextlost', stop);
  on(window, 'pointermove', (e) => {
    if (!visible || e.pointerType !== 'mouse') return;
    const r = frame.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (innerWidth * 0.45)));
    ty = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (innerHeight * 0.5)));
    seen = t;
  });
  on(frame, 'click', () => { flash = 1; });
  on(document, 'visibilitychange', run);
  io.observe(frame); ro.observe(frame); hello.observe(frame);
  return stop;
}
