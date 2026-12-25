/* A light that walks through the night: real photos, given depth, lit by one moving comet */
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], root = document.documentElement;
const cv = $('#night'), secs = $$('.s'), Q = new URLSearchParams(location.search);
let stored = null; try { stored = localStorage.getItem('motion'); } catch {}
const calm = Q.has('calm') || (stored ? stored === 'off' : matchMedia('(prefers-reduced-motion: reduce)').matches);
const phone = innerWidth < 761 || innerHeight > innerWidth, sfx = phone ? '-m' : '';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

/* Scenes. Framing: c = centre of the view on the photo (0..1), h = how much of the photo's height is seen.
   path = where the comet goes: [moment, x, y on the photo, distance in front of the surface, strength].
   moments: 0..1 while the scene arrives, 1..2 while it is on screen */
const F = (d, m) => phone ? m : d;
const SC = {
  house: { tex: 'house', c: F([.505, .222], [.5914, .385]), h: F(.62, 1.02), arc: 1, path: [[1, .5914, .2, .55, .5], [1.4, .52, .34, .45, .9], [2, .5, .42, .16, 1.2]] },
  stone: { tex: 'stone', c: F([.52, .5], [.52, .47]), h: F(.74, .9), path: F(
    [[0, .5, .5, .2, .3], [.6, .3, .5, .6, 1], [1, .46, .5, .62, 1.15], [1.5, .64, .52, .6, 1.2], [2, .8, .42, .3, 1.1]],
    [[0, .52, .4, .2, .3], [.6, .42, .42, .6, 1], [1, .5, .5, .62, 1.15], [1.5, .6, .5, .6, 1.2], [2, .62, .36, .3, 1.1]]) },
  sod: { tex: 'before', b: 'after', c: F([.5, .5], [.40, .5]), h: F(.88, .9), sweep: F([-.08, 1.12], [.02, .78]), path: F(
    [[0, .3, .4, .2, .3], [.7, .0, .55, .6, 1], [1, .0, .62, .62, 1.1], [1.75, 1, .5, .6, 1.25], [2, .8, .3, .3, 1.1]],
    [[0, .3, .4, .2, .3], [.7, .12, .4, .6, 1], [1, .12, .42, .62, 1.1], [1.75, .68, .38, .6, 1.25], [2, .5, .3, .3, 1.1]]) },
  concrete: { tex: 'concrete', c: F([.5, .47], [.56, .5]), h: F(.42, .9), path: F(
    [[0, .3, .5, .2, .3], [.6, .16, .44, .7, .9], [1, .36, .47, .66, 1.1], [1.5, .6, .44, .66, 1.2], [2, .5, .54, .3, 1.1]],
    [[0, .4, .4, .2, .3], [.6, .3, .42, .7, .9], [1, .45, .52, .66, 1.1], [1.5, .7, .46, .66, 1.2], [2, .6, .5, .3, 1.1]]) },
  home: { tex: 'house', c: F([.505, .222], [.5914, .385]), h: F(.62, 1.02), arc: 1, home: 1, path: [[0, .4, .4, .2, .3], [.5, .3, .36, .5, 1], [1, .47, .13, .6, .9], [2, .72, .12, .6, .9]] },
};
const L = secs.map(el => SC[el.dataset.s]), ARC = [.5914, .1854, .146, .27]; // window: centre x, spring line y, radius, side length (y and lengths in photo heights)

const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const flat = () => { root.classList.add('flat'); const n = { house: 'house', stone: 'stone', sod: 'after', concrete: 'concrete', home: 'house' }; secs.forEach(s => { s.style.backgroundImage = `url(img/${n[s.dataset.s]}${sfx}.webp)`; }); };
{ const i = gl?.getExtension('WEBGL_debug_renderer_info'); if (!gl || !Q.has('3d') && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : gl.RENDERER))) { flat(); return; } }

const HEAD = `precision highp float;
uniform vec2 uRes; uniform vec4 uView; uniform float uIa; uniform vec4 uRect; uniform sampler2D uG;
vec2 toS(vec2 p){ return vec2((p.x-.5)*uRes.x/uRes.y, p.y-.5)*uView.z + vec2(uView.x*uIa, uView.y); } /* screen -> photo, in photo heights */
vec2 tuv(vec2 s){ vec2 u = vec2(s.x/uIa, s.y); return clamp((u-uRect.xy)/(uRect.zw-uRect.xy), .002, .998); }
float dep(sampler2D g, vec2 s){ return texture2D(g, tuv(s)*vec2(.5,.5)*.992+vec2(.002)).r; }
float dist(float d){ return 1./(d*.95+.05); }
`;
const FS = HEAD + `
uniform sampler2D uC, uC2, uG2; uniform vec3 uL; uniform vec3 uPow; /* light strength, how lit the yard already is, sweep front */
uniform vec4 uMove; /* dolly, sway x, sway y, time */ uniform vec4 uArc, uDraw; uniform vec3 uPort; uniform float uAsp, uTwo;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float D(vec2 s, float m){ return uTwo>.5 ? mix(dep(uG,s),dep(uG2,s),m) : dep(uG,s); }
vec3 nrm(sampler2D g, vec2 s, out float sky){ vec2 q=tuv(s)*.5*.992+.002; vec2 n=vec2(texture2D(g,q+vec2(.5,0)).r, texture2D(g,q+vec2(0,.5)).r)*2.-1.; sky=texture2D(g,q+.5).r; return normalize(vec3(n, -sqrt(max(.02,1.-dot(n,n))))); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y-gl_FragCoord.y)/uRes, s0 = toS(p), c = vec2(uView.x*uIa, uView.y);
  /* the next yard opens where the light is */
  float al = 1., rim = 0.;
  if (uPort.z < 5.) { float r = length((p-uPort.xy)*vec2(uAsp,1.)) + (noise(p*vec2(uAsp,1.)*7.+uMove.w*.3)-.5)*.16; al = smoothstep(uPort.z, uPort.z-.22, r); rim = al*(1.-al)*4.; if (al < .004) discard; }
  float m = 0., front = 0.;
  if (uTwo > .5) { float e = s0.x/uIa + (s0.y-.5)*.16 + (noise(s0*9.)-.5)*.05 + (noise(s0*46.)-.5)*.03; m = smoothstep(uPow.z+.012, uPow.z-.012, e); front = exp(-abs(e-uPow.z)*26.); }
  /* walk into the photo: near things grow faster than far ones */
  vec2 s = s0; float d = 0.; for (int i=0;i<4;i++) { d = D(s,m); s = c + (s0-c)*(1.-uMove.x*(d*.9+.1)) - uMove.yz*d; }
  d = D(s,m); float Z = dist(d), f = .9*uIa, sky, sk2; vec2 o = vec2(uIa*.5,.5);
  vec3 P = vec3((s-o)/f*Z, Z), N = nrm(uG,s,sky), col = texture2D(uC,tuv(s)).rgb;
  if (uTwo > .5) { vec3 n2 = nrm(uG2,s,sk2); N = normalize(mix(N,n2,m)); sky = mix(sky,sk2,m); col = mix(col, texture2D(uC2,tuv(s)).rgb, m); }
  col = pow(col, vec3(2.45))*.92; float lum = dot(col, vec3(.3,.59,.11));
  /* the comet's light, with real shadows */
  vec3 V = uL-P; float r = length(V); vec3 l = V/r; float k = max(dot(N,l),0.)*.85+.15, sh = 1., j = hash(gl_FragCoord.xy+fract(uMove.w)*17.);
  for (int i=0;i<STEPS;i++) { float t = (float(i)+.4+j*.7)/float(STEPS)*.94; vec3 X = mix(P,uL,t); vec2 q = X.xy/X.z*f+o; float z = dist(D(q,m)), g = X.z-z; if (g > .035*X.z+.02 && g < .9+X.z*.25) sh -= 1.7/float(STEPS); }
  sh = clamp(sh, .12, 1.);
  float I = uPow.x*k*sh*.74/(.13+r*r*.50);
  vec3 lamp = vec3(1.55,1.02,.52), o3;
  /* what the light has touched stays awake */
  vec2 Ls = uL.xy/uL.z*f+o; float awake = uPow.y*smoothstep(1.5,.0,length((s-Ls)*vec2(.62,.85)));
  vec3 grade = mix(vec3(lum), col, 1.12);
  o3 = grade*vec3(.045,.066,.092)*(1.+uPow.y) + grade*lamp*I + grade*vec3(1.05,.86,.62)*awake*(.44+.34*max(-N.y,0.));
  /* the arch of light around the window */
  if (uDraw.x > 0.) {
    vec2 a = s-vec2(uArc.x*uIa,uArc.y); float R = uArc.z, H = uArc.w, len = 2.*H+3.14159*R, dl, q;
    if (a.y < 0.) { dl = abs(length(a)-R); q = H + R*(atan(-a.y,-a.x) < 0. ? 0. : atan(-a.y,-a.x)); } else { dl = abs(abs(a.x)-R); if (a.y > H) dl = length(vec2(dl,a.y-H)); q = a.x < 0. ? H-min(a.y,H) : H+3.14159*R+min(a.y,H); }
    q /= len; float on = smoothstep(uDraw.x+.012,uDraw.x-.012,q)*smoothstep(uDraw.y-.05,uDraw.y+.10,q)*uDraw.w, w = 1./(uView.z*900.);
    o3 += on*(vec3(1.,.93,.76)*smoothstep(3.2,.6,dl/uView.z*uRes.y/(uRes.y/560.))*1.5 + vec3(1.,.72,.36)*(.0026/(dl*dl+.0016)*.20) + grade*lamp*.34*exp(-dl*6.));
    /* home: the lights inside go on */
    float ins = a.y < 0. ? smoothstep(R-.012,R-.03,length(a)) : step(abs(a.x),R-.022)*step(a.y,H-.012);
    o3 += uDraw.z*(ins*(col*vec3(1.15,.70,.28)+vec3(.05,.026,.006)) + grade*lamp*.34*exp(-max(length(a*vec2(1.,.72))-R,0.)*2.3)*(1.-ins));
  }
  float fog = 1.-exp(-max(Z-2.,0.)*.055); o3 = mix(o3, vec3(.008,.017,.024), fog*(.75-.4*uPow.y));
  vec3 ns = mix(vec3(.010,.022,.034), vec3(.03,.052,.066), clamp(s.y*1.9,0.,1.)); vec2 g = s*190.; float st = step(.9965,hash(floor(g)))*smoothstep(.45,.0,length(fract(g)-.5)); ns += st*(.5+.5*sin(uMove.w*1.3+hash(floor(g)+3.)*40.))*.55; o3 = mix(o3, ns, sky*.96);
  /* air glowing around the comet, hidden by whatever stands in front */
  vec2 ps = (s-Ls)/uView.z; float vis = smoothstep(uL.z*.94,uL.z*1.04,Z); o3 += vec3(1.,.66,.32)*uPow.x*(.0017/(dot(ps,ps)+.0030))*(.12+.88*vis);
  o3 += vec3(1.,.72,.36)*(front*.5*(.4+noise(s*60.))+rim*.35);
  o3 *= smoothstep(-.012,.05,s.y); /* the roof's shadow, above the photo */
  vec2 vg = p-.5; o3 *= 1.-dot(vg,vg)*.75; o3 *= SHADE;
  o3 = o3/(1.+o3*.55); o3 = pow(max(o3,0.), vec3(1./2.2)) + (hash(gl_FragCoord.xy+uMove.w)-.5)*.018;
  gl_FragColor = vec4(o3*al, al);
}`;
/* the comet itself: head, tail and sparks, hidden behind walls and bushes */
const PV = `attribute vec4 a; attribute vec2 b; uniform vec2 uRes; varying float vA, vH, vZ; varying vec2 vP; void main(){ vP = a.xy; vZ = a.z; vA = b.x; vH = b.y; gl_Position = vec4(a.x*2.-1., 1.-a.y*2., 0., 1.); gl_PointSize = max(1.5, a.w*uRes.y); }`;
const PF = HEAD + `varying float vA, vH, vZ; varying vec2 vP; void main(){ float r = length(gl_PointCoord-.5)*2.; if (r > 1.) discard; float e = pow(1.-r, 2.6); float z = dist(dep(uG, toS(vP))); float v = mix(.12, 1., smoothstep(vZ*.93, vZ*1.02, z)); vec3 c = mix(vec3(1.,.55,.2), vec3(1.,.96,.86), clamp(e*vH*1.5,0.,1.)); gl_FragColor = vec4(c*e*vA*v, 0.); }`;
const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s); return s; };
const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw gl.getProgramInfoLog(p); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); } return { p, u }; };
const main = prog('attribute vec2 a; void main(){ gl_Position = vec4(a,0.,1.); }', FS.replace(/STEPS/g, phone ? '8' : '11').replace('SHADE', phone ? 'mix(1., .13, smoothstep(.46,.76,p.y))' : 'mix(1., .16, smoothstep(1.,.25,length((vec2(uView.w>0.?p.x:1.-p.x,p.y)-vec2(.10,.84))*vec2(1.45,1.25))))')), pts = prog(PV, PF);
const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
const NP = 230, pd = new Float32Array(NP * 6), pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, pd.byteLength, gl.DYNAMIC_DRAW);

/* textures: a scene loads when it is close */
const T = {};
const tex = n => T[n] ??= (() => { const o = { ok: 0 }; ['', '-g'].forEach((e, k) => { const im = new Image(), t = gl.createTexture(); o[k] = t; im.onload = () => { gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); o.ok++; }; im.src = `img/${n}${sfx}${e}.webp`; }); return o; })();
const need = i => { const s = L[i]; if (!s) return true; const a = tex(s.tex), b = s.b ? tex(s.b) : a; return a.ok > 1 && b.ok > 1; };
const zAt = (s, x, y) => { const m = META[s.b && T_front(s) > x ? s.b : s.tex].d, X = clamp(x, 0, .999) * 31, Y = clamp(y, 0, .999) * 31, i = X | 0, j = Y | 0, u = X - i, v = Y - j; return 1 / (mix(mix(m[j * 32 + i], m[j * 32 + i + 1], u), mix(m[j * 32 + 32 + i], m[j * 32 + 33 + i], u), v) / 99 * .95 + .05); };
const T_front = s => s.now ?? -1;

let W = 1, H = 1, q = phone ? Math.min(devicePixelRatio, 1.7) : Math.min(devicePixelRatio, 1.25), tops = [];
const size = () => { const w = cv.clientWidth, h = cv.clientHeight; W = Math.round(w * q); H = Math.round(h * q); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } tops = secs.map(s => [s.offsetTop, s.offsetHeight]); };
addEventListener('resize', size);
/* framing that always covers the screen */
const frame = s => { const M = META[s.tex], a = W / H, ia = M.ia, R = phone ? M.m : [0, 0, 1, 1]; let h = Math.min(s.h, (R[2] - R[0]) * ia / a * .97), x = clamp(s.c[0] * ia, R[0] * ia + h * a / 2, R[2] * ia - h * a / 2) / ia; const lo = s.arc ? -.15 : 0, y = clamp(s.c[1], lo + h / 2, 1 - h / 2); return [x, y, h]; };
const toScreen = (s, v, x, y) => { const ia = META[s.tex].ia, a = W / H; return [(x - v[0]) * ia / v[2] / a + .5, (y - v[1]) / v[2] + .5]; };
const toPhoto = (s, v, X, Y) => { const ia = META[s.tex].ia, a = W / H; return [(X - .5) * a * v[2] / ia + v[0], (Y - .5) * v[2] + v[1]]; };
const along = (P, t) => { let i = 0; while (i < P.length - 2 && t > P[i + 1][0]) i++; const a = P[i], b = P[i + 1] ?? a, k = smooth(a[0], b[0], t); return a.map((v, n) => mix(v, b[n], k)); };
/* the arch as a line to fly along, 0..1 */
const onArc = t => { const R = ARC[2], S = ARC[3], ia = META.house.ia, len = 2 * S + Math.PI * R; let d = clamp(t) * len, x, y; if (d < S) { x = -R; y = S - d; } else if (d < S + Math.PI * R) { const g = (d - S) / R; x = -Math.cos(g) * R; y = -Math.sin(g) * R; } else { x = R; y = d - S - Math.PI * R; } return [ARC[0] + x / ia, ARC[1] + y]; };

/* finger and mouse: the light comes to you */
const hand = { x: .5, y: .5, w: 0, t: -9 };
const touch = (x, y) => { hand.x = x / cv.clientWidth; hand.y = y / cv.clientHeight; hand.t = now; if (at > .6) root.classList.add('touched'); };
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') touch(e.clientX, e.clientY); }, { passive: true });
for (const n of ['touchstart', 'touchmove']) addEventListener(n, e => touch(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
if (matchMedia('(hover: none)').matches) $('.hint').textContent = 'Touch the photo to light it';

let now = 0, at = 0, born = null, scroll = scrollY, comet = null, trail = [], sparks = [], sway = [0, 0], cyc = 0, last = 0, slow = 0, seen = 0;
const tagB = $('.b4'), tagA = $('.af');
function draw(ms) {
  requestAnimationFrame(draw); if (document.hidden) { last = ms; return; }
  const raw = ms - last, dt = Math.min(raw, 50) / 1000; last = ms; now += dt;
  if (raw < 3000 && !Q.has('still')) { seen++; slow = slow * .95 + (raw > 27 ? .05 : 0); if (seen > 50 && slow > .55 && q > .55) { q *= .8; slow = seen = 0; size(); } }
  if (!need(0)) return; born ??= now;
  scroll += (scrollY - scroll) * (1 - Math.exp(-dt * 9)); if (Math.abs(scrollY - scroll) < .3) scroll = scrollY;
  const vh = innerHeight; let i = 0; tops.forEach(([t], k) => { if (scroll > t - vh) i = k; });
  need(i); need(i + 1);
  const pass = i ? clamp((scroll - tops[i][0] + vh) / vh) : 1, stay = clamp((scroll - tops[i][0]) / Math.max(1, tops[i][1] - vh)), s = L[i], ready = need(i); at = i + pass;
  const m = pass + stay, v = frame(s);
  s.now = s.sweep ? mix(s.sweep[0], s.sweep[1], smooth(1.04, 1.8, m)) : -1;
  /* the arch: drawn by the comet, rests, slips away and is drawn again */
  let D = 1, E = -1, fly = 0, arcOn = 1, lamp = 0; const rest = i === 0 && stay < .12;
  if (i === 0) { if (calm) D = 1; else { cyc += dt; const t = cyc; D = smooth(.3, 2.7, t) * 1.02; fly = t < 2.8 ? 1 : 0; if (rest) { if (t > 8.8) E = (t - 8.8) / 1.5 * 1.2 - .1; if (t > 10.7) cyc = 0; } else if (t > 2.9) cyc = 2.9; } }
  if (s.home) { D = smooth(.45, 1, m); lamp = smooth(.75, 1.25, m) * (calm ? 1 : 1 + Math.sin(now * 1.7) * .02); }
  const p = along(s.path, m); let [x, y, k, I] = p.slice(1);
  if (s.home && m < 1.02) { const e = onArc(D), w = smooth(.4, .55, m) * smooth(1.02, .97, m); x = mix(x, e[0], w); y = mix(y, e[1], w); }
  if (fly) { const e = onArc(D); x = e[0]; y = e[1]; k = .8; I = .8; }
  if (s.sweep && m > 1) { x = mix(x, s.now, smooth(1, 1.1, m) * smooth(1.95, 1.75, m)); }
  if (!calm && !fly) { x += Math.sin(now * .8) * .022; y += Math.sin(now * 1.13 + 1) * .02; }
  /* the hand pulls the light */
  const w = clamp(1 - (now - hand.t - 1.1) / .9); hand.w += (w - hand.w) * (1 - Math.exp(-dt * 7)); const hw = hand.w * smooth(.7, 1, pass) * (fly ? 0 : 1) * (s.sweep ? .35 + .65 * smooth(1.8, 1.9, m) : 1);
  const hp = toPhoto(s, v, hand.x, hand.y); x = mix(x, hp[0], hw); y = mix(y, hp[1], hw); k = mix(k, .66, hw); I = mix(I, 1.15, hw);
  const sp = toScreen(s, v, x, y), z = Math.min(zAt(s, x, y), 9) * k;
  comet ??= { x: sp[0], y: sp[1], z, I: 0 }; const e = 1 - Math.exp(-dt * (fly ? 30 : 6.5)), ox = comet.x, oy = comet.y; comet.x += (sp[0] - comet.x) * e; comet.y += (sp[1] - comet.y) * e; comet.z += (z - comet.z) * e; comet.I += (I - comet.I) * (1 - Math.exp(-dt * 4));
  const speed = Math.hypot((comet.x - ox) * W / H, comet.y - oy) / Math.max(dt, .004);
  const sx = calm ? 0 : (hand.x - .5) * -.020 * (hand.w * .7 + .3), sy = calm ? 0 : (hand.y - .5) * -.012; sway[0] += (sx - sway[0]) * dt * 2.5; sway[1] += (sy - sway[1]) * dt * 2.5;
  if (!Q.has('nofade')) secs.forEach((el, n) => { const c = el.firstElementChild, o = n === i ? smooth(.55, .95, pass) : n === i - 1 ? 1 - smooth(.02, .42, pass) : 0; if (c._o !== o) { c._o = o; c.style.opacity = i === 0 && n === 0 ? 1 : o; c.style.visibility = o || n === 0 && i === 0 ? '' : 'hidden'; } });
  /* paint */
  gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.clearColor(.018, .035, .033, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  const A = W / H, one = (n, alpha, o) => { const S = L[n], V = frame(S), M = META[S.tex], u = main.u, a = tex(S.tex), b = S.b ? tex(S.b) : a, R = phone ? M.m : [0, 0, 1, 1];
    gl.useProgram(main.p); gl.uniform2f(u.uRes, W, H); gl.uniform4f(u.uView, V[0], V[1], V[2], secs[n].classList.contains('right') ? -1 : 1); gl.uniform1f(u.uIa, M.ia); gl.uniform4f(u.uRect, ...R);
    [a[1], a[0], b[0], b[1]].forEach((t, j) => { gl.activeTexture(gl.TEXTURE0 + j); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.uniform1i(u.uG, 0); gl.uniform1i(u.uC, 1); gl.uniform1i(u.uC2, 2); gl.uniform1i(u.uG2, 3);
    const ph = toPhoto(S, V, comet.x, comet.y), f = .9 * M.ia; gl.uniform3f(u.uL, (ph[0] - .5) * M.ia / f * o.z, (ph[1] - .5) / f * o.z, o.z); gl.uniform3f(u.uPow, comet.I * o.I, o.lit, S.now ?? -1);
    gl.uniform4f(u.uMove, o.dolly, sway[0], sway[1], now % 600); gl.uniform4f(u.uArc, ...ARC); gl.uniform4f(u.uDraw, S.arc ? o.D : 0, o.E, o.lamp, 1); gl.uniform1f(u.uAsp, A); gl.uniform1f(u.uTwo, S.b ? 1 : 0); gl.uniform3f(u.uPort, comet.x, comet.y, alpha);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.disableVertexAttribArray(1); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const g = calm ? .4 : 1, far = Math.hypot(A, 1) + .4, open = ready ? smooth(.12, .95, pass) * far : 0, old = i && pass < 1 && open < far - .02;
  if (old) one(i - 1, 9, { z: Math.max(.5, comet.z * mix(1, .5, pass)), I: 1, lit: litOf(L[i - 1], 2) * (1 - pass * .55), dolly: (.15 + pass * .3) * g, D: 1, E: -1, lamp: 0 });
  if (ready || !i) { if (old) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } one(i, old ? open : 9, { z: comet.z, I: 1, lit: litOf(s, m), dolly: (-.10 * (1 - pass) + .15 * stay) * g, D, E, lamp }); }
  /* tail */
  if (dt > 0) { trail.unshift({ x: comet.x, y: comet.y, z: comet.z }); if (trail.length > 70) trail.pop();
    if (!calm) for (let n = Math.min(4, speed * 3.4 + (Math.random() < .3 ? 1 : 0)); n > 0 && sparks.length < 150; n--) if (Math.random() < n) sparks.push({ x: comet.x, y: comet.y, z: comet.z, a: Math.random() * .12 * (comet.x - ox) / dt + (Math.random() - .5) * .05, b: Math.random() * .12 * (comet.y - oy) / dt + (Math.random() - .5) * .05, l: 1, r: .5 + Math.random() }); }
  let n = 0; const put = (X, Y, Z, S, al, h) => { if (n < NP) { pd.set([X, Y, Z, S, al, h], n * 6); n++; } }, near = clamp(2.2 / comet.z, .55, 2.4), hi = comet.I * clamp(cyc < .3 && i === 0 && !calm ? cyc / .3 : 1);
  for (let a = 0; a < trail.length - 1; a++) { const t = trail[a], u = a / trail.length; put(t.x, t.y, t.z, .05 * near * (1 - u) ** 1.4 + .003, .20 * (1 - u) ** 2 * hi, 1.1); }
  sparks = sparks.filter(o => (o.l -= dt * o.r) > 0); for (const o of sparks) { o.b += dt * .10; o.x += o.a * dt; o.y += o.b * dt; put(o.x, o.y, o.z, .0075 * near * (.4 + o.l), o.l * .9 * hi, 1.6); }
  put(comet.x, comet.y, comet.z, .30 * near, .30 * hi, .55); put(comet.x, comet.y, comet.z, .06 * near, 1.3 * hi, 3);
  const V = frame(s), M = META[s.tex], u = pts.u; gl.useProgram(pts.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.uniform2f(u.uRes, W, H); gl.uniform4f(u.uView, V[0], V[1], V[2], 0); gl.uniform1f(u.uIa, M.ia); gl.uniform4f(u.uRect, ...(phone ? M.m : [0, 0, 1, 1])); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex(s.b && s.now > .5 ? s.b : s.tex)[1]); gl.uniform1i(u.uG, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pd.subarray(0, n * 6)); gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16); gl.drawArrays(gl.POINTS, 0, n);
  if (tagB) { const on = s.sweep && pass > .85 && m < 2; tagB.style.opacity = on && s.now < .72 ? 1 : 0; tagA.style.opacity = on && s.now > .3 ? 1 : 0; }
}
/* how much of the yard stays lit after the light has touched it */
const litOf = (s, m) => s.home ? .08 + .30 * smooth(.9, 1.6, m) : s.arc ? .015 + .08 * smooth(1, 2, m) : s.sweep ? .12 + .55 * smooth(1.1, 1.9, m) : .04 + .62 * smooth(.8, 1.75, m);
size(); addEventListener('load', size); document.fonts?.ready.then(size); need(0); need(1); requestAnimationFrame(t => { last = t; draw(t); });
})();
