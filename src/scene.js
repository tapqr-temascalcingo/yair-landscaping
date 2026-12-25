/* The night garden: mirror water, wind-blown grass, photos as windows of light.
   Build with: npm install && npm run build  ->  js/scene.js */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
gsap.registerPlugin(ScrollTrigger);

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const root = document.documentElement;
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { } }, read = k => { try { return localStorage.getItem(k); } catch { return null; } };

/* Motion follows the system setting; the visitor can change it with the button in the footer or hero */
const DAY = root.hasAttribute('data-day'); // dia.html: morning light instead of night
const systemCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let calm = read('motion') ? read('motion') === 'off' : systemCalm;
root.classList.toggle('calm', calm);

const stops = $$('.stop'), N = stops.length, single = root.hasAttribute('data-single'); // service pages: one photo, normal scrolling
let lenis = null, detail = null; // detail: a service page opened from the tour, over the same scene

/* ------------------------------------------------------------------ scene */
/* Devices that cannot draw the garden smoothly get a light page: same words and photos, no 3D (add ?3d to the address to force the garden, ?light to see the light page) */
const asked = new URLSearchParams(location.search), FORCE = asked.has('3d'), LIGHT = asked.has('light');
const light = v => { try { return v ? sessionStorage.setItem('light', v) : sessionStorage.getItem('light'); } catch { return null; } };
function garden() {
  if (LIGHT || light() && !FORCE) throw 'this device was too slow for it';
  const canvas = $('#garden');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  { const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    if (!FORCE && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) { renderer.dispose(); renderer.forceContextLoss(); throw 'no graphics card'; } }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, .1, 260);
  const phone = Math.min(innerWidth, innerHeight) < 700;
  const GAP = 10.5, FIRST = -15, END = FIRST - (N - 1) * GAP - 46, R = 17;
  const time = { value: 0 }, fogC = DAY ? 'vec3(.80,.87,.86)' : 'vec3(.020,.034,.031)';
  const U = { time };

  const NOISE = `float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}`;

  /* Sky with a low glow behind the ring */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);vec4 p=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform float time;${NOISE}
      void main(){float y=max(d.y,0.);float ahead=max(-d.z,0.);
        ${DAY ? `vec3 k=mix(vec3(.93,.93,.86),vec3(.52,.72,.83),smoothstep(.0,.20,y));k=mix(k,vec3(.24,.50,.70),smoothstep(.16,.75,y));
        k+=vec3(.16,.10,.0)*exp(-y*10.)*exp(-d.x*d.x*5.)*ahead;
        float cl=n(vec2(d.x*4.+time*.010,y*15.))*.55+n(vec2(d.x*10.-time*.014,y*34.+4.))*.3+n(vec2(d.x*23.,y*70.))*.15;
        k=mix(k,vec3(.985,.98,.95),smoothstep(.50,.80,cl)*smoothstep(.02,.12,y)*smoothstep(.75,.3,y)*.75);
        gl_FragColor=vec4(k,1.);return;` : ''}
        vec3 c=mix(${fogC},vec3(.006,.013,.012),smoothstep(0.,.55,y));
        float side=exp(-d.x*d.x*3.2);
        c+=vec3(.44,.40,.27)*exp(-y*9.)*exp(-d.x*d.x*7.)*pow(ahead,3.);c+=vec3(.12,.15,.12)*exp(-y*5.)*side*ahead;
        c+=vec3(.045,.085,.088)*exp(-y*3.)*ahead;
        float v=n(vec2(d.x*3.5+time*.012,y*9.))*n(vec2(d.x*9.-time*.02,y*3.+4.));
        c+=vec3(.05,.12,.12)*v*smoothstep(.03,.25,y)*smoothstep(.75,.2,y)*ahead*1.5;
        vec2 sg=d.xy*190.,g=floor(sg),sf=fract(sg)-.5;float s=step(.9965,h(g))*smoothstep(.22,.03,length(sf))*smoothstep(.12,.5,y);
        c+=s*vec3(.55,.65,.6)*(.6+.4*sin(time*1.4+h(g+3.)*40.));
        gl_FragColor=vec4(c,1.);}` }));
  sky.renderOrder = -1; scene.add(sky);

  /* Photos: each one is a window you look into, not a flat picture */
  const PW = 2.75, PH = 3.6, panels = [], glowPos = [], glowCol = [];
  /* 0 rectangle, 1 drop, 2 moon, 3 leaf, 4 arch. Sizes are the photo area in metres. */
  const SIZE = [[PW, PH], [3.9, 3.9], [3.6, 3.6], [3.0, 4.3], [2.75, 3.75]];
  const TN = 6, taps = { value: Array.from({ length: TN }, () => new THREE.Vector3(0, 0, -99)) }, finger = { value: new THREE.Vector3(0, 0, 0) };
  const shape = { value: +(root.dataset.shape || 0) }, box = { value: new THREE.Vector2(...SIZE[shape.value]) };
  const panelGeo = shape.value || root.hasAttribute('data-shapes') ? new THREE.PlaneGeometry(5.4, 5.4) : new THREE.PlaneGeometry(PW, PH);
  const SDF = `uniform float shape,open,wob,time,seed,side,neck,wl;
    float moonR(){return mix(.98,1.58,clamp(open,0.,1.15));}
    float sdf(vec2 p){
      if(shape<.5){vec2 q=abs(p)-vec2(${PW / 2},${PH / 2});return max(q.x,q.y);}
      if(shape<1.5){float a=atan(p.y,p.x),R=mix(.50,1.80,open);
        R*=1.+(.018+wob*.10)*sin(a*2.+time*1.3+seed)+(.012+wob*.055)*sin(a*3.-time*1.7+seed*2.)+(.006+wob*.03)*sin(a*5.+time*2.3);return length(p)-R;}
      if(shape<2.5){float a=atan(p.y,p.x);vec2 q=vec2(p.x*(1.+wob*.10),p.y*(1.-wob*.09));
        float R=moonR()*(1.+wob*(.030*sin(a*3.+time*5.)+.018*sin(a*5.-time*6.5)));float m=length(q)-R;
        if(neck>.004){float w=(p.y-wl)+max(abs(p.x)-.35,0.)*.62;float k=neck*1.5,h=clamp(.5+.5*(w-m)/k,0.,1.);m=mix(w,m,h)-k*h*(1.-h);}
        return m;}
      if(shape<3.5){float c=cos(.42*side),n=sin(.42*side);p=mat2(c,-n,n,c)*p;float L=mix(1.25,2.28,open),w=mix(.10,1.06,open)*(1.+wob*.12*sin(time*9.));
        p.x-=.24*side*(1.-pow(p.y/L,2.))*(1.-open*.5);float R=(L*L+w*w)/(2.*w);return length(vec2(abs(p.x)+R-w,p.y))-R;}
      float w=1.375,h=mix(-1.2,.48,open);return p.y>h?length(p-vec2(0.,h))-w:max(abs(p.x)-w,-1.85-p.y);}`;
  stops.forEach((el, i) => {
    const side = i % 2 ? -1 : 1, z = FIRST - i * GAP;
    const u = { map: { value: null }, on: { value: 0 }, near: { value: 0 }, fit: { value: new THREE.Vector2(1, 1) }, time, seed: { value: i * 7.3 }, taps, finger, shape, box, open: { value: 1 }, wob: { value: 0 }, thru: { value: 0 }, hole: { value: new THREE.Vector3() }, neck: { value: 0 }, wl: { value: -9 }, side: { value: side } };
    const m = new THREE.Mesh(panelGeo, new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide, alphaToCoverage: true,
      vertexShader: `uniform vec2 box;varying vec2 v,pp;varying vec3 e;varying float z;
        void main(){pp=position.xy;v=pp/box+.5;vec4 w=modelMatrix*vec4(position,1.);vec3 q=normalize(w.xyz-cameraPosition);
          e=q*mat3(modelMatrix);vec4 p=viewMatrix*w;z=-p.z;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec2 v,pp;varying vec3 e;varying float z;uniform sampler2D map;uniform float on,near,thru;uniform vec3 hole,taps[${TN}],finger;uniform vec2 fit,box;${NOISE}${SDF}
        void main(){
          float d=sdf(pp),aa=max(fwidth(d),.002),cover=1.-smoothstep(-aa,aa*.5,d);
          float lines=0.;
          if(shape>1.5&&shape<2.5){float a=atan(pp.y,pp.x),r=length(pp),R=moonR(),g=smoothstep(.75,1.,open);
            lines=smoothstep(aa*1.4,0.,abs(r-R-.13*g)-.006)*smoothstep(-.25,.35,sin(a+time*.35+seed))+smoothstep(aa*1.4,0.,abs(r-R-.27*g)-.004)*smoothstep(.2,.6,sin(a*2.-time*.5+seed));lines*=near*g*step(wl,pp.y)*(1.-smoothstep(.1,.45,thru));}
          if(cover<.02&&lines<.02)discard;
          /* going through: a round opening grows from the middle of the view */
          vec2 rel=pp-hole.xy;float rl=length(rel),rim=0.;vec2 rd=rel/max(rl,.001);
          if(hole.z>.0005){float ha=atan(rel.y,rel.x),hr=hole.z*(1.+.055*sin(ha*3.+time*4.)+.03*sin(ha*5.-time*6.));if(rl<hr)discard;rim=exp(-(rl-hr)/(hole.z*.085+.018));}
          vec2 off=e.xy/max(abs(e.z),.25)*vec2(.145,.11);
          vec2 q=(v-.5)*.80+.5+off;
          float bend=0.;vec2 dir=normalize(pp+1e-4);
          if(shape>.5&&shape<1.5){bend=pow(1.-clamp(-d/mix(.30,.62,open),0.,1.),2.2);q-=dir*bend*.115;q+=(n(pp*1.6+time*.25+seed)-.5)*.02;}
          q=(q-.5)*fit+.5;
          float out_=0.;
          if(shape>1.5&&shape<2.5){float len=length(pp),R=moonR();out_=smoothstep(-.02,.34,len-R);}
          /* touched like water: a soft lens under the finger and rings running out from its path */
          float spark=0.;
          if(shape>1.5&&shape<2.5&&thru<.3){
            vec2 g=vec2(0.);
            for(int j=0;j<${TN};j++){float age=time-taps[j].z;if(age<0.||age>2.2)continue;vec2 k=pp-taps[j].xy;float l=length(k),w=(l-age*1.25)*3.4;g+=k/max(l,.02)*sin(w*2.5)*exp(-w*w*.8)*exp(-age*1.9)*smoothstep(0.,.12,l);}
            vec2 k=pp-finger.xy;float b=exp(-dot(k,k)*5.5)*finger.z;
            q+=(g*.066-k*b*.50)/box;spark=max(g.x*-.6+g.y*.8,0.)*.30+smoothstep(.02,.0,abs(length(k)-.40))*.0;
          }
          vec3 c;
          if(thru>.004){
            float rr=rl/1.6,k=thru*thru;
            q-=rel/box*.8*k*.46*exp(-rr*rr*1.3);
            q+=rd*(sin(rr*15.-time*7.)*.017*thru*smoothstep(.0,.5,rr)-rim*.09);
            c=vec3(0.);for(int j=0;j<8;j++)c+=texture2D(map,clamp(q-rel/box*k*.34*(float(j)+h(gl_FragCoord.xy))/8.,.003,.997)).rgb;c/=8.;
            c+=vec3(.86,.95,.84)*(rim*rim*.42+max(sin(rr*15.-time*7.),0.)*.05*thru);
          }else c=texture2D(map,clamp(q,.003,.997)).rgb;
          c+=vec3(1.,.99,.92)*spark;
          if(bend>.01&&shape<1.5){vec2 s2=dir*bend*.0045;c.r=texture2D(map,clamp(q+s2,.003,.997)).r;c.b=texture2D(map,clamp(q-s2,.003,.997)).b;}
          c=pow(c,vec3(1.12))*1.04;
          float edge=-d;
          float r=smoothstep(.12,.92,near);float lum=dot(c,vec3(.3,.59,.11));
          vec3 idle=mix(vec3(lum)*vec3(.62,.70,.62),c,.45)*${DAY ? '.80' : '.34'}+vec3(.012,.022,.018);
          c=mix(vec3(.02,.035,.03),mix(idle,c,r),on);
          float sweep=exp(-pow((v.x*.5+v.y-near*2.1+.35)*5.,2.))*r*(1.-r)*4.;c+=vec3(1.,.95,.8)*sweep*.16*on;
          if(shape<.5||shape>1.5)c*=mix(.55,1.,smoothstep(0.,.22,edge));
          c+=vec3(1.,.96,.84)*smoothstep(.020,.0,edge)*(${DAY ? '.75' : '.18'}+.82*near);
          if(shape>.5&&shape<1.5){
            c*=1.-bend*.42;c+=vec3(.62,.74,.66)*pow(bend,2.2)*.42;
            float R=mix(.50,1.80,open),a=atan(pp.y,pp.x),rr=length(pp)/R;
            float arc=smoothstep(.055,.0,abs(rr-.86))*smoothstep(.75,.0,abs(a-2.25));
            float dot1=smoothstep(.075,.03,length(pp/R-vec2(-.30,.74)*vec2(1.,1.)+vec2(-.62,.17)));
            float low=smoothstep(.05,.0,abs(rr-.90))*smoothstep(.55,.0,abs(a+.85));
            c+=vec3(1.,.98,.92)*(arc*.62+dot1*.7+low*.28);}
          if(shape>1.5&&shape<2.5){
            c=mix(c,c*.30+vec3(.045,.075,.062),out_*.92);
            c+=vec3(.9,1.,.86)*smoothstep(.30,.0,pp.y-wl)*neck*.22;}
          if(shape>2.5&&shape<3.5){float cc=cos(.42*side),nn=sin(.42*side);vec2 l=mat2(cc,-nn,nn,cc)*pp;c+=vec3(1.,.96,.84)*smoothstep(.012,.0,abs(l.x-.24*side*(1.-pow(l.y/2.1,2.))*(1.-open*.5)))*(1.-smoothstep(.55,.98,open))*.8;}
          c=mix(vec3(1.,.96,.84),c,cover);
          c=mix(c,${fogC},1.-exp(-pow(z*.021,2.)));
          gl_FragColor=vec4(c,max(cover,lines));}` }));
    m.position.set(side * 2.2, PH / 2 + .2, z); m.rotation.y = -side * .34;
    scene.add(m); panels.push({ m, u, side, z });
    glowPos.push(new THREE.Vector3(m.position.x, 1.5, z)); glowCol.push(new THREE.Vector3(0, 0, 0));
    /* soft light around the frame */
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(PW * 2.5, PH * 2.1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...u, col: { value: glowCol[i] } },
      vertexShader: 'varying vec2 v,pp;varying float z;void main(){v=uv-.5;pp=position.xy;vec4 p=modelViewMatrix*vec4(position,1.);z=-p.z;gl_Position=projectionMatrix*p;}',
      fragmentShader: `varying vec2 v,pp;varying float z;uniform float near,thru;uniform vec3 col;${SDF}void main(){vec2 q=max(abs(v)-vec2(.2,.238),0.);float a=exp(-length(q)*13.)*smoothstep(.5,.3,max(abs(v.x),abs(v.y)));if(shape>.5)a=exp(-max(sdf(pp),0.)*2.1)*smoothstep(.5,.34,max(abs(v.x),abs(v.y)));gl_FragColor=vec4(col*a*(1.-thru)*(.10+.34*near)*${DAY ? '.25' : '1.'}*exp(-pow(z*.021,2.)),1.);}` }));
    halo.position.z = -.06; halo.renderOrder = 1; m.add(halo);
  });

  /* The ring: half above the water, completed by its reflection */
  const ringU = { time, power: { value: 1 }, draw: { value: calm ? 1.3 : -.3 }, erase: { value: -.3 } };
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(R * 3.6, R * 3.6), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: DAY ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: ringU,
    vertexShader: 'varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform float time,power,draw,erase;
      void main(){float r=length(v),d=abs(r-${R}.);float a=atan(v.y,v.x);
        float core=smoothstep(.17,.06,d);float glow=exp(-d*1.15)*.42+exp(-d*.32)*.13;
                float run=.82+.18*sin(a*2.-time*.35);
        vec3 c=vec3(1.,.97,.88)*core*1.15+vec3(.78,.74,.54)*glow*run;
        ${DAY ? 'gl_FragColor=vec4(1.,.995,.95,clamp(core+glow*.75,0.,1.)*power*smoothstep('+R*1.78+','+R*1.2+',r));return;' : ''}
        /* the light travels along the arch, left to right, like a comet */
        float s=1.-clamp(a/3.14159265,0.,1.);
        float lit=smoothstep(.0,.05,draw-s)*smoothstep(.0,.22,s-erase);
        float tail=exp(-max(draw-s,0.)*5.)*step(s,draw)*step(draw,1.25);
        c*=lit*(1.+tail*1.6);
        float ha=(1.-draw)*3.14159265,hd=length(v-vec2(cos(ha),sin(ha))*${R}.);
        float on=smoothstep(-.02,.03,draw)*smoothstep(1.06,.98,draw);
        c+=(vec3(1.,.99,.94)*(exp(-hd*hd*5.)*2.2+exp(-hd*1.1)*.75)+vec3(.80,.86,.62)*exp(-hd*.34)*.22)*on;
        gl_FragColor=vec4(c*power*smoothstep(${R * 1.78},${R * 1.2},r),1.);}` }));
  ring.position.set(0, 0, END); scene.add(ring);

  /* Banks and grass */
  const inset = { value: 0 }, banks = [];
  const shore = (z, s) => 4.15 + Math.sin(z * .31 + s * 1.7) * .42 + Math.sin(z * .83 + s * 4.1) * .2 + Math.sin(z * .11 + s) * .35;
  const zMax = 12, zMin = END - 26;
  for (const s of [-1, 1]) {
    const pos = [], idx = []; let k = 0;
    for (let z = zMax; z > zMin; z -= .6) { pos.push(s * (shore(z, s) - .05), .015, z, s * (shore(z, s) + .7), .1, z, s * 60, .5, z); if (k) for (const o of [0, 1]) { const a = (k - 1) * 3 + o; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } k++; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const bank = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide,
      vertexShader: 'varying float z;void main(){vec4 p=modelViewMatrix*vec4(position,1.);z=-p.z;gl_Position=projectionMatrix*p;}',
      fragmentShader: `varying float z;void main(){gl_FragColor=vec4(mix(${DAY ? 'vec3(.17,.27,.09)' : 'vec3(.008,.02,.012)'},${fogC},1.-exp(-pow(z*.021,2.))),1.);}` })); scene.add(bank); banks.push([bank, s]);
  }
  const bladeGeo = (() => { const p = [], ix = [], rows = 4; for (let i = 0; i <= rows; i++) { const y = i / rows, w = (1 - y * y) * .5; if (i < rows) p.push(-w, y, 0, w, y, 0); else p.push(0, 1, 0); } for (let i = 0; i < rows - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const a = (rows - 1) * 2; ix.push(a, a + 1, a + 2); return { p, ix }; })();
  const pointer = { value: new THREE.Vector3(0, 0, 99) };
  const grassMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    uniforms: { time, inset, gp: { value: glowPos }, gc: { value: glowCol }, ptr: pointer },
    vertexShader: `attribute vec3 at;attribute vec4 pr;uniform float time,inset;uniform vec3 gp[${N}],gc[${N}],ptr;varying vec3 col;varying float z;${NOISE}
      void main(){
        float y=position.y,ht=pr.y;float c=cos(pr.x),s=sin(pr.x);
        vec3 w=at;w.x-=sign(at.x)*inset;vec2 side=vec2(c,s)*position.x*.034*(.75+ht);
        float gust=n(at.xz*.22+vec2(time*.34,time*.16));
        float bend=(pr.z+gust*.75+sin(time*1.7+pr.w*30.)*.05)*y*y*ht;
        vec2 away=w.xz-ptr.xz;float pd=length(away);vec2 push=away/max(pd,.01)*exp(-pd*pd*.55)*.55*y*y;
        w.xz+=side+vec2(-s,c)*bend*.35+vec2(.62,.25)*bend+push;
        w.y+=y*ht*(1.-bend*.28);
        vec3 tint=mix(vec3(.16,.34,.13),vec3(.36,.50,.17),pr.w);
        float back=.10+.24*gust;
        vec3 l=vec3(.50,.54,.46)*back;
        ${DAY ? 'l=vec3(1.12,.98,1.0)*(.80+.45*gust);tint=mix(tint,vec3(.30,.36,.20),.42);' : ''}
        for(int i=0;i<${N};i++){vec3 q=gp[i]-w;l+=gc[i]*(${DAY ? '.6' : '3.4'}/(1.+dot(q,q)*.62));}
        col=tint*l*(${DAY ? '.42+y*1.15' : '.06+pow(y,1.4)*1.5'})+vec3(.17,.17,.10)*pow(y,5.)*back;
        vec4 p=viewMatrix*vec4(w,1.);z=-p.z;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying vec3 col;varying float z;void main(){gl_FragColor=vec4(mix(col,${fogC},1.-exp(-pow(z*.024,2.))),1.);}` });
  const PER = phone ? 2600 : 5200, CH = 9, chunks = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let z0 = zMax; z0 > zMin; z0 -= CH) for (const s of [-1, 1]) {
    const at = new Float32Array(PER * 3), pr = new Float32Array(PER * 4);
    for (let i = 0; i < PER; i++) {
      const z = z0 - rnd() * CH, d = Math.pow(rnd(), 2.1) * 13, x = s * (shore(z, s) + d);
      const j = i * 3, k = i * 4; at[j] = x; at[j + 1] = .02 + Math.min(d, 1) * .08 + d * .008; at[j + 2] = z;
      const tuft = .5 + .5 * Math.sin(x * 1.9 + Math.sin(z * 1.3) * 2) * Math.cos(z * 1.1);
      pr[k] = rnd() * 6.283; pr[k + 1] = .28 + tuft * .34 + rnd() * .3 + Math.min(d, 6) * .035; pr[k + 2] = rnd() * .35; pr[k + 3] = rnd();
    }
    const g = new THREE.InstancedBufferGeometry(); g.instanceCount = PER;
    g.setAttribute('position', new THREE.Float32BufferAttribute(bladeGeo.p, 3)); g.setIndex(bladeGeo.ix);
    g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 3)); g.setAttribute('pr', new THREE.InstancedBufferAttribute(pr, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(s * 11, .5, z0 - CH / 2), 10);
    const m = new THREE.Mesh(g, grassMat); scene.add(m); chunks.push(m);
  }

  /* Pollen */
  const PN = phone ? 120 : 260, pp = new Float32Array(PN * 3);
  for (let i = 0; i < PN; i++) pp.set([(rnd() - .5) * 16, .3 + rnd() * 4.5, zMax - rnd() * (zMax - END)], i * 3);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const px = { value: 1 };
  const dust = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time, px },
    vertexShader: 'uniform float time,px;varying float a;void main(){vec3 q=position;float k=position.x*7.+position.z;q.x+=sin(time*.3+k)*.5;q.y+=sin(time*.42+k*1.7)*.35;vec4 p=viewMatrix*vec4(q,1.);a=(.5+.5*sin(time*1.1+k*3.))*smoothstep(26.,5.,-p.z)*smoothstep(.6,2.,-p.z);gl_PointSize=px*26./-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.94,.72)*smoothstep(.5,.0,d)*a*.55,1.);}' }));
  dust.frustumCulled = false; scene.add(dust);

  /* Water falling off a photo as it leaves the surface */
  const DN = 150, dp = new Float32Array(DN * 3).fill(-9), dv = new Float32Array(DN * 3), ds = new Float32Array(DN), dg = new THREE.BufferGeometry(); let dn = 0;
  dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('s', new THREE.BufferAttribute(ds, 1));
  const drips = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px },
    vertexShader: 'attribute float s;uniform float px;void main(){vec4 p=viewMatrix*vec4(position,1.);gl_PointSize=px*s*60./-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'void main(){vec2 q=gl_PointCoord-.5;float d=length(q*vec2(1.5,1.));float a=smoothstep(.5,.32,d)*(.28+.9*smoothstep(.2,.48,d))+smoothstep(.16,.0,length(q-vec2(-.1,-.16)))*.9;gl_FragColor=vec4(vec3(.92,1.,.88)*a*.75,1.);}' }));
  drips.frustumCulled = false; scene.add(drips);
  const spill = (x, y, z, vx, vy, vz, size) => { const i = dn++ % DN; dp.set([x, y, z], i * 3); dv.set([vx, vy, vz], i * 3); ds[i] = size; };
  function fall(dt) {
    let any = false;
    for (let i = 0; i < DN; i++) { const k = i * 3; if (dp[k + 1] < -1) continue; any = true; dv[k + 1] -= 7.5 * dt; dp[k] += dv[k] * dt; dp[k + 1] += dv[k + 1] * dt; dp[k + 2] += dv[k + 2] * dt;
      if (dp[k + 1] < 0) { if (ds[i] > .115 && Math.abs(dp[k + 2] - pos.z) < 14) splash(dp[k], dp[k + 2], .5); dp[k + 1] = -9; } }
    if (any) { dg.attributes.position.needsUpdate = true; dg.attributes.s.needsUpdate = true; }
  }

  /* Mirror water */
  const RN = 10, drops = Array.from({ length: RN }, () => new THREE.Vector4(0, 0, -99, 0)); let di = 0;
  const splash = (x, z, a) => drops[di++ % RN].set(x, z, time.value, a);
  const spots = panels.map(p => new THREE.Vector3(p.m.position.x, p.z, 0));
  const water = new Reflector(new THREE.PlaneGeometry(110, 340), { clipBias: .002, textureWidth: 512, textureHeight: 512, multisample: 0, shader: {
    name: 'Water', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, drops: { value: drops }, spots: { value: spots }, gc: { value: glowCol } },
    vertexShader: 'uniform mat4 textureMatrix;varying vec4 u;varying vec3 w;varying float z;void main(){u=textureMatrix*vec4(position,1.);vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;vec4 p=viewMatrix*q;z=-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform vec3 color;uniform float time;uniform vec4 drops[${RN}];uniform vec3 spots[${N}],gc[${N}];varying vec4 u;varying vec3 w;varying float z;${NOISE}
      float hgt(vec2 p){float v=n(p*vec2(1.1,.55)+vec2(time*.10,time*.16))*.6+n(p*vec2(2.6,1.2)-vec2(time*.13,-time*.2))*.22+n(p*vec2(7.,3.)+time*.22)*.035;
        for(int i=0;i<${RN};i++){vec4 d=drops[i];float a=time-d.z;if(a>0.&&a<5.){float r=distance(p,d.xy);v+=sin((r-a*1.5)*9.)*exp(-pow((r-a*1.5)*1.5,2.))*exp(-a*.95)*d.w*.55;}}return v;}
      void main(){vec2 e=vec2(.035,0.);float o=hgt(w.xz);vec2 g=vec2(hgt(w.xz+e.xy)-o,hgt(w.xz+e.yx)-o)/e.x;
        g*=1./(1.+z*.07);
        vec2 q=u.xy/u.w+g*vec2(.0085,.017);
        float sp=.0026+.0012*min(z*.1,2.);
        vec3 c=texture2D(tDiffuse,q).rgb*.36+texture2D(tDiffuse,q+vec2(0.,sp)).rgb*.2+texture2D(tDiffuse,q-vec2(0.,sp)).rgb*.2+texture2D(tDiffuse,q+vec2(0.,sp*2.6)).rgb*.12+texture2D(tDiffuse,q-vec2(0.,sp*2.6)).rgb*.12;
        vec3 view=normalize(cameraPosition-w);float f=.46+.54*pow(1.-max(view.y,0.),3.);
        ${DAY ? 'c=c*(f*.75+.25)+vec3(.05,.15,.15)*(1.-f);' : 'c=c*f+vec3(.004,.009,.009);'}
        c+=vec3(.5,.7,.5)*pow(max(g.y*.5+g.x*.2,0.),2.)*.035/(1.+z*.12);
        for(int i=0;i<${N};i++){vec2 k=(w.xz-spots[i].xy)*vec2(1.,.8)+g*.5;float r2=dot(k,k);c+=(vec3(.62,.80,.52)*.55+gc[i]*.5)*spots[i].z*(exp(-r2*1.5)*.75+exp(-r2*.28)*.22);}
        c=mix(c,${fogC},(1.-exp(-pow(z*.0115,2.)))*.7);
        gl_FragColor=vec4(c,1.);}` } });
  water.rotation.x = -Math.PI / 2; water.position.set(0, 0, -110);
  water.material.uniforms.time = time; water.material.uniforms.drops = { value: drops }; water.material.uniforms.spots = { value: spots }; water.material.uniforms.gc = { value: glowCol };
  scene.add(water);
  /* The reflection uses a third of the grass and skips the dust */
  const reflect = water.onBeforeRender; let share = 1;
  water.onBeforeRender = (...a) => {
    chunks.forEach(c => { c.geometry.instanceCount = Math.round(PER * share * .34); }); dust.visible = false;
    reflect.apply(water, a);
    chunks.forEach(c => { c.geometry.instanceCount = Math.round(PER * share); }); dust.visible = true;
  };

  /* Camera stations */
  let tall = false, keys = [];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  let fov = 42;
  function route() {
    const [w, h] = view(); tall = w / h < .85; fov = tall ? 58 : 42; cam.fov = fov;
    /* phones: one centred column, photo facing you, banks closer in */
    inset.value = tall ? 2.25 : 0; banks.forEach(([b, k]) => { b.position.x = -k * inset.value; });
    panels.forEach((p, i) => { p.m.position.x = tall ? 0 : p.side * 2.2; p.m.rotation.y = tall ? 0 : -p.side * .34; glowPos[i].x = p.m.position.x; spots[i].x = p.m.position.x; });
    keys = [{ p: V(0, 1.35, 9), l: V(0, tall ? 2.6 : 3.7, -20) }];
    panels.forEach(({ side, z }) => keys.push(tall
      ? { p: V(0, 1.5, z + 6.5), l: V(0, 1.12, z), c: V(0, 2.0, z) }
      : { p: V(-side * 1.0, 1.55, z + 5.9), l: V(side * .42, 1.62, z), c: V(side * 2.2, 2.05, z) }));
    keys.push({ p: V(0, 1.7, END + 40), l: V(0, tall ? 4 : 4.6, END + 6) });
  }
  const pos = V(0, 1.35, 9), look = V(0, 2, -20), P = V(), L = V();
  const smooth = f => { f = clamp((f - .02) / .96); return f * f * (3 - 2 * f); };
  const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const A = V(), B = V();
  function aim(t) {
    const i = Math.min(keys.length - 2, Math.floor(t)), f = smooth(t - i), a = keys[i], b = keys[i + 1];
    if (!a.c || shape.value !== 2) { P.lerpVectors(a.p, b.p, f); L.lerpVectors(a.l, b.l, f); const dip = Math.sin(f * Math.PI); P.y -= dip * .42; return dip; }
    /* straight into the photo, out the other side, on to the next stop */
    A.lerpVectors(a.p, a.c, ss(0, 1, f * 2) * .35 + Math.min(f * 2, 1) * .65); B.lerpVectors(a.c, b.p, clamp(f * 2 - 1) * .65 + ss(0, 1, f * 2 - 1) * .35);
    P.copy(f < .5 ? A : B);
    L.copy(a.l).lerp(A.set(a.c.x, a.c.y - .1, a.c.z - 13), ss(0, .34, f)).lerp(b.l, ss(.52, 1, f));
    return Math.sin(f * Math.PI);
  }

  /* Pointer: gentle parallax, and the water answers */
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 }, ray = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 1, 0), 0), hit = V(), last = V(0, 0, 999);
  let lastDrop = 0, tapN = 0, press = 0; const spotAt = V(), lastTap = V(9, 9, 0);
  /* pointer over the photo in front of the camera */
  function stroke() {
    const p = panels.find(p => { const d = cam.position.z - p.z; return p.m.visible && p.o > .8 && d > 5 && d < 8; }); if (!p) return false;
    p.m.updateMatrixWorld(); const n = V(0, 0, 1).transformDirection(p.m.matrixWorld), t = spotAt.copy(p.m.position).sub(ray.ray.origin).dot(n) / ray.ray.direction.dot(n);
    spotAt.copy(ray.ray.origin).addScaledVector(ray.ray.direction, t); p.m.worldToLocal(spotAt);
    if (Math.hypot(spotAt.x, spotAt.y) > (p.u.moon || 1.6)) return false;
    finger.value.x = spotAt.x; finger.value.y = spotAt.y; press = 1;
    if (Math.hypot(spotAt.x - lastTap.x, spotAt.y - lastTap.y) > .17) { lastTap.copy(spotAt); taps.value[tapN++ % TN].set(spotAt.x, spotAt.y, time.value); p.v += .28 * (tapN % 2 ? 1 : -1) * .5; }
    return true;
  }
  const touch = (e, big) => {
    mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / view()[1] * 2;
    if (calm) return;
    ray.setFromCamera(mouse, cam); if (stroke()) return; if (!ray.ray.intersectPlane(plane, hit) || hit.distanceTo(cam.position) > 40) return;
    pointer.value.copy(hit);
    if (big || (hit.distanceTo(last) > .55 && time.value - lastDrop > .09)) { drops[di++ % RN].set(hit.x, hit.z, time.value, big ? 1.5 : .55); last.copy(hit); lastDrop = time.value; }
  };
  addEventListener('pointermove', e => touch(e, false), { passive: true }); addEventListener('pointerdown', e => touch(e, true), { passive: true });

  /* Size and automatic quality */
  /* on phones the canvas is taller than innerHeight while the browser bar shows; using innerHeight stretched the scene */
  const view = () => [canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight];
  let q = Math.min(devicePixelRatio, phone ? 1.6 : 1.5);
  function size() {
    renderer.setPixelRatio(q); const [w, h] = view(); renderer.setSize(w, h, false); cam.aspect = w / h; route(); cam.updateProjectionMatrix();
    const k = Math.min(q, 1.2) * .62; water.getRenderTarget().setSize(Math.round(w * k), Math.round(h * k)); px.value = q * (phone ? 1.4 : 1); dirty = true;
  }
  let dirty = true, wide = innerWidth;
  addEventListener('resize', () => { if (phone && innerWidth === wide) return; wide = innerWidth; size(); });

  /* Photos load in the order they are met */
  const refit = p => { const r = p.ratio, want = box.value.x / box.value.y; if (r) p.u.fit.value.set(r > want ? want / r : 1, r > want ? 1 : r / want); };
  const setShape = k => { shape.value = k; box.value.set(...SIZE[k]); panels.forEach(p => { refit(p); p.o = 0; p.v = 0; p.m.scale.setScalar(1); }); dirty = true; };
  /* Two at a time, decoded away from the main thread and handed to the graphics card before the drop is due */
  const idle = () => new Promise(f => window.requestIdleCallback ? requestIdleCallback(f, { timeout: 400 }) : setTimeout(f, 30));
  const order = [...panels.keys()], photo = window.photo || (n => fetch(n).then(r => { if (!r.ok) throw r.status; return r.blob(); }));
  const next = async () => {
    /* if someone jumps ahead, the photo they are looking at goes first */
    if (!order.length) return; const here = Math.round(S.target) - 1, i = order.splice(Math.max(0, order.indexOf(here)), 1)[0], p = panels[i], im = $('img', stops[i]), name = im.dataset.src;
    try {
      const url = phone ? name.replace('.webp', '-m.webp') : name, blob = await photo(url);
      let img; try { img = await createImageBitmap(blob, { imageOrientation: 'flipY' }); } catch { img = null; }
      const t = new THREE.Texture(img); t.flipY = !img;
      if (!img) { img = new Image(); img.src = URL.createObjectURL(blob); await img.decode(); t.image = img; }
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true;
      p.ratio = img.width / img.height; refit(p);
      /* its average colour lights the grass and the sky around it */
      let dot, w = 1; try { dot = await createImageBitmap(blob, { resizeWidth: 1, resizeHeight: 1, resizeQuality: 'high' }); if (dot.width !== 1) throw 0; } catch { dot = img; w = 48; }
      const c = document.createElement('canvas'); c.width = c.height = w; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(dot, 0, 0, w, w);
      const d = x.getImageData(0, 0, w, w).data, sum = [0, 0, 0]; for (let n = 0; n < d.length; n += 4) for (let j = 0; j < 3; j++) sum[j] += d[n + j] / (w * w * 255); p.avg = V(...sum).multiplyScalar(1.25);
      if (!(p.o >= .02)) await idle(); renderer.initTexture(t); p.u.map.value = t;
      gsap.to(p.u.on, { value: 1, duration: calm ? 0 : 1.2, onUpdate: () => { dirty = true; }, onComplete: () => { dirty = true; } });
    } catch (e) { console.warn('Photo not loaded', name); }
    if (first) { first = false; next(); } /* the first photo has the line to itself */
    return next();
  };
  let first = true; setTimeout(next);

  /* A photo surfaces: light below, the water bulges, it climbs with a neck of water, lets go, drips and settles */
  function rise(p, i, d, dt) {
    const u = p.u, k = tall ? .80 : 1; p.o ??= 0; p.v ??= 0; p.neck ??= 0; p.wet ??= 0; p.up ??= false;
    p.up = S.sink ? false : calm ? d < 8 : p.up ? d < 10.6 : d < 9.7;
    const goal = p.up ? 1 : 0;
    if (calm) { p.o = goal; p.v = p.neck = p.wet = 0; }
    else {
      const was = p.o;
      for (let n = 0; n < 2; n++) { const h = dt / 2; p.v += ((goal - p.o) * 34 - p.v * 6.4) * h; p.o += p.v * h; }
      const x = p.m.position.x, z = p.z, cx = Math.cos(p.m.rotation.y), sx = -Math.sin(p.m.rotation.y);
      if (p.up && was < .06 && p.o >= .06) splash(x, z, 1.6);
      if (p.up && was < .40 && p.o >= .40) { splash(x, z, 2.4); p.wet = 1; for (let n = 0; n < 26; n++) { const a = Math.random() * 6.28, q = .5 + Math.random() * .8; spill(x + Math.cos(a) * q * cx, .05, z + Math.cos(a) * q * sx, Math.cos(a) * (.4 + Math.random()), 1.6 + Math.random() * 2.1, Math.sin(a) * .7, .05 + Math.random() * .08); } }
      if (p.up && was < .93 && p.o >= .93) { p.free = true; splash(x, z, 2.6); for (let n = 0; n < 12; n++) spill(x + (Math.random() - .5) * .5 * cx, .35 + Math.random() * .5, z + (Math.random() - .5) * .4, (Math.random() - .5) * .8, Math.random() * .9, (Math.random() - .5) * .6, .06 + Math.random() * .1); }
      if (!p.up) { if (p.free && p.o < .55) splash(x, z, 2.2); p.free = p.free && p.o >= .55; }
      const hold = p.o > .015 && !p.free ? 1 : 0; p.neck += (hold - p.neck) * (1 - Math.exp(-dt * (hold ? 6 : 7.5)));
      p.wet *= Math.exp(-dt * .62);
      if (p.o > .5 && p.wet > .12 && Math.random() < p.wet * dt * 34) { const a = -Math.PI * (.12 + Math.random() * .76), R = u.moon * k; spill(x + Math.cos(a) * R * cx, p.m.position.y + Math.sin(a) * R, z + Math.cos(a) * R * sx, 0, -.1, 0, .05 + Math.random() * .08); }
    }
    u.open.value = clamp(p.o, 0, 1.15); u.moon = lerp(.98, 1.58, clamp(p.o, 0, 1.15));
    u.wob.value += (Math.min(Math.abs(p.v) * .36, 1) - u.wob.value) * .14; u.neck.value = p.neck;
    p.m.scale.setScalar(k);
    const top = tall ? 2.0 : 2.05; p.m.position.y = lerp(-1.75, top, p.o) + (calm ? 0 : Math.sin(time.value * .8 + i * 2) * .04 * clamp(p.o));
    u.wl.value = -p.m.position.y / k;
    /* going through it */
    const thru = calm ? 0 : clamp((4.9 - d) / 4.3); u.thru.value = thru; p.m.visible = p.o > .012 && d > .24;
    if (thru > 0 && p.m.visible) {
      p.m.updateMatrixWorld(); nrm.set(0, 0, 1).transformDirection(p.m.matrixWorld);
      const den = fwd.dot(nrm), t = hc.copy(p.m.position).sub(cam.position).dot(nrm) / (Math.abs(den) < .05 ? -.05 : den);
      hc.copy(cam.position).addScaledVector(fwd, t); p.m.worldToLocal(hc);
      const open = clamp((2.15 - d) / 1.75), far = Math.tan(cam.fov * Math.PI / 360) * Math.max(1, cam.aspect) * 1.35;
      u.hole.value.set(hc.x, hc.y, open > 0 ? open * open * far * Math.abs(t) / k : 0);
    } else u.hole.value.z = 0;
    if (!calm && p.past !== undefined && (p.past > .7) !== (d > .7) && p.o > .5) { /* droplets fly by as you break the surface */
      splash(p.m.position.x, p.z - .6, 2.6); const s = d < p.past ? 1 : -1;
      for (let n = 0; n < 34; n++) { const a = Math.random() * 6.28, q = .35 + Math.random() * .9; spill(pos.x + Math.cos(a) * q, pos.y + Math.sin(a) * q * .8, pos.z - s * (1.2 + Math.random() * 1.8), Math.cos(a) * (.5 + Math.random()), Math.sin(a) * .9 + 1.1, s * (.4 + Math.random()), .02 + Math.random() * .045); }
    }
    p.past = d;
    const light = clamp((20 - d) / 7) * clamp((d + 1) / 2); spots[i].z += ((calm ? 0 : light * (1 - clamp(p.o * 1.25)) * .8) - spots[i].z) * .08;
    glowCol[i].multiplyScalar(clamp(p.o * 1.3));
  }

  const fwd = V(), nrm = V(), hc = V();
  /* Resting on the first or last view: the ring leaves and comes back. Moving on: it completes itself */
  let phase = 0; const DRAW = 2.3, HOLD = 6, GO = 1.5, REST = .5;
  function comet(dt, T) {
    const rest = !S.contact && !S.behind && (single ? false : T < .12 || T > N + .88);
    if (rest) phase += dt; else phase = phase < DRAW + HOLD ? Math.min(phase + dt * 2.5, DRAW + .01) : phase > DRAW + HOLD + GO ? 0 : DRAW + .01;
    if (phase > DRAW + HOLD + GO + REST) phase = 0;
    const p = phase, e = x => x * x * (3 - 2 * x);
    ringU.draw.value = p < DRAW ? lerp(-.03, 1.3, Math.pow(p / DRAW, 1.25)) : 1.3;
    ringU.erase.value = p > DRAW + HOLD ? lerp(-.24, 1.05, e(clamp((p - DRAW - HOLD) / GO))) : -.3;
    if (p > DRAW + HOLD + GO) ringU.draw.value = -.3;
    const h = ringU.draw.value;
    if (h > .01 && h < .99) for (let n = 0; n < 2; n++) { const a = (1 - h) * Math.PI, k = R + (Math.random() - .5) * .6; spill(ring.position.x + Math.cos(a) * k, ring.position.y + Math.sin(a) * k, ring.position.z, -Math.sin(a) * -1.5 + (Math.random() - .5) * 3, Math.cos(a) * -1.5 + (Math.random() - .3) * 3, 0, .22 + Math.random() * .5); }
  }

  /* Frame */
  const S = { contact: 0, sink: false, peek: 0, t: single ? .42 : 0, target: 0, on: true, open: calm ? 1 : 0 };
  let slow = 0, seen = 0, crawl = 0, odd = false, prev = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    /* behind text sections every other frame is enough */
    if (S.behind && (odd = !odd)) return;
    const raw = now - prev; prev = now; if (!S.on || document.hidden) return;
    const dt = Math.min(raw / 1000, .05);
    if (calm) { if (!dirty) return; S.t = Math.round(S.target); } else { time.value += dt; S.t += (clamp(S.target + S.peek, 0, N + 1) - S.t) * (1 - Math.exp(-dt * (single ? 2.6 : 16))); }
    dirty = false;
    const dip = aim(clamp(S.t, 0, keys.length - 1.0001));
    if (calm) { pos.copy(P); look.copy(L); } else {
      mouse.sx += (mouse.x - mouse.sx) * .035; mouse.sy += (mouse.y - mouse.sy) * .035;
      pos.set(P.x + mouse.sx * .42, P.y + mouse.sy * .16 + Math.sin(time.value * .5) * .025 + (1 - S.open) * 2.2, P.z + (1 - S.open) * 7); look.copy(L); look.x -= mouse.sx * .1;
    }
    if (!calm) pos.z -= S.peek * 9; cam.position.copy(pos); cam.lookAt(look); const kick = calm ? 0 : dip * dip * 13; if (Math.abs(cam.fov - fov - kick) > .02) { cam.fov = fov + kick; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld(); cam.getWorldDirection(fwd);
    if (!calm) comet(dt, S.t);
    sky.position.copy(pos);
    panels.forEach((p, i) => {
      const d = pos.z - p.z, near = calm ? (Math.round(S.t) === i + 1 ? 1 : .35) : clamp(1.28 - Math.abs(d - 5.9) / 11);
      p.u.near.value = near; if (p.avg) glowCol[i].copy(p.avg).multiplyScalar((.22 + .78 * near) * p.u.on.value); p.m.visible = d > -.5;
      if (shape.value === 2) rise(p, i, d, dt);
      else if (shape.value) {
        const goal = clamp((near - .42) / .5); p.o ??= 0; p.v ??= 0;
        if (calm) { p.o = goal; p.v = 0; } else for (let k = 0; k < 2; k++) { const h = dt / 2; p.v += ((goal - p.o) * 46 - p.v * 6.2) * h; p.o += p.v * h; }
        p.u.open.value = Math.max(p.o, 0); p.u.wob.value += (Math.min(Math.abs(p.v) * .55, 1) - p.u.wob.value) * .12;
        const s = shape.value; p.m.scale.setScalar(tall ? (s === 3 ? .9 : s === 4 ? 1 : .74) : 1);
        p.m.position.y = (s === 1 ? .5 + 1.55 * p.o : s === 3 ? 1.5 + .62 * p.o : 1.98) + (calm || s === 4 ? 0 : Math.sin(time.value * .9 + i * 2) * .045);
      }
    });
    /* the ring stays on the horizon like a moon, and comes closer on arrival */
    const T = clamp(S.t, 0, N + 1), edge = Math.max(1 - T, T - N, 0), calmWater = S.contact || 1;
    ring.position.z = pos.z - lerp(46, 37, clamp(T - N));
    ringU.power.value += ((.25 + .75 * S.open) * lerp(single ? .7 : .34, 1, smooth(clamp(edge))) * calmWater - ringU.power.value) * (calm ? 1 : .08);
    press *= Math.exp(-dt * 3.2); finger.value.z += (press - finger.value.z) * .2;
    if (!calm) fall(dt);
    renderer.render(scene, cam);
    /* drop quality until the scene runs smoothly on this device */
    if (!calm && raw < 3000) {
      const bad = raw > 90, k = bad ? .2 : .05; seen += bad ? 5 : 1;
      if (seen > 40) { slow = slow * (1 - k) + (raw > (S.behind ? 45 : 27) ? k : 0); if (slow > .55 && q > .7) { q = Math.max(.7, q * (bad ? .6 : .8)); share = Math.max(.4, share * .75); slow = 0; seen = 0; size(); } }
      /* still crawling at the lowest quality: switch to the light page, never while someone is reading or writing further down */
      if (!FORCE && q <= .7) { crawl = raw > 140 ? crawl + 1 : Math.max(0, crawl - 2); if (crawl > 14) { light('1'); S.on = false; if (scrollY < innerHeight && !root.classList.contains('indetail')) location.reload(); else S.on = true, crawl = -1e9; } }
    }
  }
  size(); requestAnimationFrame(frame);
  /* the photos' shaders get ready in the background, so the first drop does not stutter */
  setTimeout(() => renderer.compileAsync(scene, cam).catch(() => {}), 60);
  if (!calm) gsap.to(S, { open: 1, duration: 3.6, ease: 'power3.out', delay: .15 });
  /* a tap on the drop: rings on the photo and on the water */
  const pulse = i => { const p = panels[i]; if (calm) return; p.v += 1.5; taps.value.forEach((t, k) => { const a = k / TN * 6.283; t.set(Math.cos(a) * .5, Math.sin(a) * .5, time.value + k * .03); }); splash(p.m.position.x, p.z, 2.6); };
  /* where a photo sits on screen, in CSS pixels */
  const spot = i => { const p = panels[i]; if (!p?.u.map.value || p.o < .8) return null; const R = (p.u.moon || 1.6) * p.m.scale.x, a = p.m.position.clone().project(cam), b = p.m.position.clone().add(V(0, R, 0)).project(cam);
    return { x: (a.x + 1) / 2 * innerWidth, y: (1 - a.y) / 2 * view()[1], r: Math.abs(b.y - a.y) / 2 * view()[1], img: p.u.map.value.image }; };
  const on = (x, y) => panels.some((p, i) => { const s = p.m.visible && Math.abs(cam.position.z - p.z - 6) < 2 && spot(i); return s && Math.hypot(x - s.x, y - s.y) < s.r; });
  return { S, spot, on, pulse, setShape, redraw: () => { dirty = true; }, drop: () => drops[di++ % RN].set(0, -2, time.value, 1.6) };
}

let G = null;
if ($('#garden')) try { G = garden(); root.classList.add('gl'); } catch (e) { console.warn('3D is not available:', e); root.classList.add('nogl');
  if (LIGHT) $$('a[href]').forEach(a => { const u = new URL(a.href); if (u.origin === location.origin && !a.getAttribute('href').startsWith('#')) { u.searchParams.set('light', ''); a.href = u; } });
  /* stills of the same scene, one per service */
  const m = innerWidth <= 860 ? '-m' : '', flips = ['concrete', 'drainage', 'lawn'];
  $$('.stop').forEach((el, i) => { const p = $('img', el), k = p.dataset.src.match(/service-(\w+)/)[1]; el.classList.toggle('flip', flips.includes(k)); if (i || !single) p.loading = 'lazy'; else p.fetchPriority = 'high'; p.decoding = 'async'; p.src = `img/still-${k}${m}.webp`; }); }

/* ------------------------------------------------------------- page layer */
if (!calm && matchMedia('(hover: hover)').matches) { lenis = new Lenis({ lerp: .085 }); lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
const glide = y => lenis ? lenis.scrollTo(y, { duration: 1.6, force: true }) : typeof y === 'number' ? scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' }) : y.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });

/* Long jumps dip to dark instead of flying past everything in between */
const veil = $('#veil'); let busy = false;
function go(to) {
  const y = typeof to === 'number' ? to : to.getBoundingClientRect().top + scrollY;
  if (calm || Math.abs(y - scrollY) < innerHeight * 1.6) { glide(y); return; }
  if (busy) return; busy = true;
  gsap.to(veil, { autoAlpha: 1, duration: .16, ease: 'power2.out', onComplete() {
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y);
    ScrollTrigger.update(); requestAnimationFrame(() => { if (G) G.S.t = G.S.target; gsap.to(veil, { autoAlpha: 0, duration: .32, delay: .04, ease: 'power2.out', onComplete() { busy = false; } }); });
  } });
}

if (G && !single) {
  const cards = [$('.hero'), ...stops, $('.arrive')], dots = $$('.way button'); let cur = -2, last = -1;
  const at = t => { const n = Math.round(t); show(calm || n === 0 && t < .3 || Math.abs(t - n) < .27 ? n : -1, n); };
  const show = (i, dot = i) => {
    dots.forEach((d, k) => d.setAttribute('aria-current', k === dot - 1)); $('.way').classList.toggle('off', dot === 0 || dot === cards.length - 1);
    if (i === cur) return; const dir = i > last ? 1 : -1, first = last < 0; cur = i; if (i >= 0) last = i;
    cards.forEach((c, k) => {
      c.classList.toggle('on', k === i); c.inert = k !== i;
      gsap.killTweensOf([c, ...c.querySelectorAll('.a')]);
      if (k !== i) gsap.to(c, { autoAlpha: 0, duration: calm ? 0 : .14 });
      else { gsap.set(c, { autoAlpha: 1 }); if (!calm) gsap.fromTo(c.querySelectorAll('.a'), { opacity: 0, y: 34 * dir, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: first ? 1.6 : .5, delay: first ? .7 : 0, stagger: { amount: first ? .2 : .08, ease: 'power2.out' }, ease: 'power3.out', clearProps: 'filter' }); }
    });
    if (calm) { const c = $('#garden'); c.style.opacity = 0; setTimeout(() => { G.redraw(); c.style.opacity = 1; }, 160); }
  };
  const M = cards.length - 1;
  const st = ScrollTrigger.create({ trigger: '.trip', start: 'top top', end: 'bottom bottom', onUpdate: s => { if (detail) return; G.S.target = s.progress * M; at(G.S.target); count(G.S.target); }, onRefresh: s => { if (detail) return; G.S.target = s.progress * M; at(G.S.target); } });
  const yOf = i => st.start + (st.end - st.start) * i / M;
  const num = $('.count b'); function count(t) { const n = clamp(Math.round(t), 1, M - 1); if (num.textContent !== String(n)) num.textContent = n; $('.guide').classList.toggle('off', t < .5 || t > M - .5); }

  /* One gesture moves one stop, however hard you swipe */
  const exit = () => $('main > .solid').getBoundingClientRect().top + scrollY, inside = () => !detail && scrollY < exit() - 3 && !root.classList.contains('menu') && !root.classList.contains('zooming');
  let quiet = 0, wheel = 0, lock = false, tw = null, aimN = 0;
  function step(dir) {
    /* a new gesture may take over once the current move is half done */
    const chain = tw?.isActive() && tw.progress() > .3; if (busy && !chain) return; const t = (scrollY - st.start) / (st.end - st.start) * M;
    const n = chain ? aimN + dir : scrollY > st.end + 4 ? (dir > 0 ? M + 1 : M) : dir > 0 ? Math.floor(t + .06) + 1 : Math.ceil(t - .06) - 1;
    if (n < 0 || n > M + 1) return; const y = n > M ? exit() : yOf(n); if (Math.abs(y - scrollY) < 2) return;
    if (calm) { scrollTo(0, y); return; }
    tw?.kill(); busy = true; aimN = n; const o = { y: scrollY };
    tw = gsap.to(o, { y, duration: .85, ease: 'power1.out', onUpdate() { lenis ? lenis.scrollTo(o.y, { immediate: true, force: true }) : scrollTo(0, o.y); }, onComplete() { busy = false; G.S.peek = 0; } });
  }
  addEventListener('wheel', e => {
    const now = e.timeStamp, d = e.deltaY * (e.deltaMode ? 30 : 1);
    if (now - quiet > 170) { wheel = 0; lock = false; } quiet = now;
    if (e.ctrlKey || (!inside() && !busy && !lock)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (lock) return;
    wheel += d; if (Math.abs(wheel) > 24) { lock = true; step(Math.sign(wheel)); }
  }, { passive: false, capture: true });
  let t0 = null;
  addEventListener('touchstart', e => { t0 = e.touches.length === 1 && inside() && !(visualViewport?.scale > 1.02) && !e.target.closest('dialog,#menu') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, d: 0, at: e.timeStamp, play: G.on?.(e.touches[0].clientX, e.touches[0].clientY), far: 0 } : null; }, { passive: true });
  addEventListener('touchmove', e => {
    if (!t0 || e.touches.length !== 1) return; const dy = t0.y - e.touches[0].clientY, dx = t0.x - e.touches[0].clientX;
    t0.far = Math.max(t0.far, Math.abs(dx), Math.abs(dy)); if (!t0.on && Math.abs(dx) > Math.abs(dy) && !t0.play) { t0 = null; return; } t0.on = true; if (e.cancelable) e.preventDefault(); t0.d = dy;
    if (!busy && !calm && !t0.play) G.S.peek = Math.sign(dy) * Math.min(Math.abs(dy) / innerHeight, .5) * .34; /* the camera leans with your finger */
  }, { passive: false });
  const lift = e => { if (!t0) return; const { far, play, at } = t0, d = play && (e.timeStamp - at > 420 || Math.abs(t0.d) < far * .7) ? 0 : t0.d; t0 = null; if (far > 7) G.S.dragged = performance.now(); if (Math.abs(d) > 34) step(Math.sign(d)); if (!busy) gsap.to(G.S, { peek: 0, duration: .4 }); else gsap.to(G.S, { peek: 0, duration: .8 }); };
  addEventListener('touchend', lift); addEventListener('touchcancel', lift);
  addEventListener('keydown', e => {
    if (!inside() || e.target.closest('input,select,textarea,button,a,dialog') && e.key === ' ' || e.altKey || e.ctrlKey || e.metaKey) return;
    const d = { ArrowDown: 1, PageDown: 1, ' ': e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1 }[e.key]; if (d) { e.preventDefault(); step(d); }
  });
  /* coming back up from the sections below: stop at the end of the tour */
  let py = scrollY; addEventListener('scroll', () => { const y = scrollY, x = exit(); if (detail) { py = y; return; } if (!busy && !calm && py >= x - 3 && y < x - 3) step(-1); py = y; }, { passive: true });
  dots.forEach((d, i) => d.addEventListener('click', () => go(yOf(i + 1))));
  window.tripTo = () => yOf(1);
}

/* What the scene does behind the text */
let see = () => {};
if (G) {
  const home = $('main > .solid'), box = e => e?.getBoundingClientRect();
  see = () => {
    const h = innerHeight, top = box(detail ? $('.solid', detail.el) : home), last = box(detail ? $('.next', detail.el) : $('#contact')), form = detail ? null : box($('#estimate'));
    G.S.behind = top.top < h * .25 && top.bottom > h * .5;
    G.S.sink = !!detail?.dive || !!(detail || single) && top.top < h * .62;
    if (single) G.S.target = 1;
    G.S.contact = last && last.top < h * .8 ? (detail || single ? .9 : .28) : form && form.top < h * .7 && form.bottom > h * .3 ? .5 : top.top < h * .4 ? .3 : 0;
    root.classList.toggle('past', top.top < 44);
    root.classList.toggle('atform', [last, form].some(b => b && b.top < h * .8 && b.bottom > h * .9));
    if (calm) G.redraw();
  };
  addEventListener('scroll', see, { passive: true }); addEventListener('resize', see); see();
}

/* Enlarge: the drop spreads over the screen; inside, a water lens follows the pointer */
const zoom = $('#zoom');
if (G && zoom) {
  const cv = $('canvas', zoom), gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true }), Z = { t: 0, lens: 0, x: 0, y: 0, tx: 0, ty: 0 };
  let U = null, from = null, back = null, live = false, start = 0;
  const FS = `#version 300 es
    precision highp float;out vec4 o;uniform sampler2D I;uniform vec2 res,ir,c,m;uniform float r0,t,lens,time;
    void main(){vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);vec2 v=p-c;float d=length(v);vec2 n=v/max(d,1.);
      float far=length(max(c,res-c))*1.25,R=mix(r0,far,t);
      float a=atan(v.y,v.x),live=t*(1.-t)*4.;R*=1.+live*(.035*sin(a*3.+time*4.)+.022*sin(a*5.-time*5.));
      float cover=1.-smoothstep(-1.5,.5,d-R);if(cover<=0.){float glow=exp(-(d-R)/(res.y*.05))*.35*live;o=vec4(vec3(.9,1.,.8)*glow,glow*.6);return;}
      float w=(R-d)/(res.y*.16),wave=sin(w*7.-time*3.)*exp(-w*1.1)*live;p-=n*(wave*res.y*.045+exp(-w*2.5)*live*res.y*.06);
      float ar=ir.x/ir.y;vec2 pad=vec2(min(res.x*.05,70.),min(res.y*.09,84.)),area=res-pad*2.;vec2 b=area.x/area.y>ar?vec2(area.y*ar,area.y):vec2(area.x,area.x/ar);
      vec2 q=p;float lr=min(res.x,res.y)*.17;vec2 l=p-m;float ld=length(l)/lr;float shine=0.;
      if(lens>.01&&ld<1.){float k=1.-ld*ld;float mag=mix(1.,.44+.56*pow(ld,5.),lens);q=m+l*mag;shine=(smoothstep(.90,1.,ld)*.32+smoothstep(.06,.0,abs(ld-.86))*smoothstep(.7,.0,abs(atan(l.y,l.x)+2.3))*.4)*lens;}
      vec2 B=(q-res*.5)/b+.5;
      float s=min(1.,ar),sy=min(1.,1./ar);vec2 A=((p-c)/(r0*2.)*.86)*vec2(s/ar*1.,1.)*vec2(ar<1.?ar:1.,ar<1.?ar:1.)+.5;A=((p-c)/(r0*2.)*.86)*(ar<1.?vec2(1.,ar):vec2(1./ar,1.))+.5;
      float e=smoothstep(0.,.85,t);vec2 uv=mix(A,B,e);
      vec3 pic=texture(I,clamp(uv,.002,.998)).rgb;
      vec2 in_=min(uv,1.-uv)/max(fwidth(uv),vec2(1e-5));float mask=clamp(min(in_.x,in_.y)+.5,0.,1.);
      vec2 F=(p-res*.5)/max(res.x,res.y*ar)*vec2(1.,ar)*.8+.5;vec3 bg=textureLod(I,clamp(F,.02,.98),6.5).rgb*mix(.62,.16,smoothstep(.2,.9,t))+vec3(.012,.026,.019);
      vec3 col=mix(bg,pic,mask);col+=vec3(1.,.98,.9)*(max(wave,0.)*.35+exp(-w*9.)*live*.55+shine);
      o=vec4(col*cover,cover);}`;
  function init() {
    const pr = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, FS]]) { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(pr, o); }
    gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); U = Object.fromEntries(['res', 'ir', 'c', 'm', 'r0', 't', 'lens', 'time'].map(k => [k, gl.getUniformLocation(pr, k)]));
  }
  function draw(now) {
    if (!live) return; requestAnimationFrame(draw);
    const d = Math.min(devicePixelRatio, 2), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    Z.x += (Z.tx - Z.x) * .16; Z.y += (Z.ty - Z.y) * .16;
    gl.viewport(0, 0, w, h); gl.uniform2f(U.res, w, h); gl.uniform2f(U.ir, from.img.width, from.img.height); gl.uniform2f(U.c, from.x * d, from.y * d); gl.uniform2f(U.m, Z.x * d, Z.y * d);
    gl.uniform1f(U.r0, from.r * d); gl.uniform1f(U.t, Z.t); gl.uniform1f(U.lens, Z.lens); gl.uniform1f(U.time, (now - start) / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const active = () => stops.findIndex(s => s.classList.contains('on'));
  function open(i, at) {
    const s = G.spot(i); if (!s || live) return; if (!U) init(); from = s; back = document.activeElement; live = true; start = performance.now();
    /* the garden keeps its photos upside down (that is how the graphics card reads them): turn this one upright */
    let up = s.img; if (window.ImageBitmap && up instanceof ImageBitmap) { up = document.createElement('canvas'); up.width = s.img.width; up.height = s.img.height; const x = up.getContext('2d'); x.scale(1, -1); x.drawImage(s.img, 0, -up.height); }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8 && gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, up); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    cv.setAttribute('aria-label', $('img', stops[i]).alt); $('p', zoom).textContent = $('h1,h2', stops[i]).textContent;
    Z.tx = Z.x = at?.x ?? s.x; Z.ty = Z.y = at?.y ?? s.y; zoom.showModal(); root.classList.add('zooming'); if (lenis) lenis.stop();
    requestAnimationFrame(draw); gsap.killTweensOf(Z); Z.lens = 0;
    if (calm) { Z.t = 1; G.S.on = false; } else gsap.fromTo(Z, { t: 0 }, { t: 1, duration: 1.25, ease: 'power2.inOut', onComplete: () => { G.S.on = false; } });
  }
  function close() {
    if (!live || zoom.dataset.out) return; zoom.dataset.out = 1; G.S.on = true; G.redraw(); gsap.killTweensOf(Z);
    const end = () => { live = false; delete zoom.dataset.out; zoom.close(); root.classList.remove('zooming'); if (lenis) lenis.start(); back?.focus?.({ preventScroll: true }); };
    if (calm) end(); else { gsap.to(Z, { lens: 0, duration: .2 }); gsap.to(Z, { t: 0, duration: .7, ease: 'power2.inOut', onComplete: end }); }
  }
  zoom.addEventListener('cancel', e => { e.preventDefault(); close(); });
  $('button', zoom).addEventListener('click', close);
  const lensTo = v => gsap.to(Z, { lens: v, duration: .35, ease: 'power2.out', overwrite: 'auto' });
  let down = null;
  cv.addEventListener('pointermove', e => { Z.tx = e.clientX; Z.ty = e.clientY; if (Z.t > .98 && !zoom.dataset.out && (e.pointerType === 'mouse' || down)) { if (!Z.on) { Z.on = true; lensTo(1); } } });
  cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; Z.tx = Z.x = e.clientX; Z.ty = Z.y = e.clientY; if (e.pointerType !== 'mouse') { Z.on = true; lensTo(1); } });
  cv.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') { Z.on = false; lensTo(0); } else if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) close(); down = null; });
  cv.addEventListener('pointerleave', () => { Z.on = false; if (live && !zoom.dataset.out) lensTo(0); });
  document.addEventListener('click', e => { if (e.target.closest('.see')) open(active()); });
  const over = e => { if (e.target.closest('a,button,header,.bar,dialog')) return null; const i = active(), s = i >= 0 && G.spot(i); return s && Math.hypot(e.clientX - s.x, e.clientY - s.y) < s.r ? i : null; };
  document.addEventListener('click', e => { if (!e.target.closest('.view')) return; const i = over(e); if (i !== null && performance.now() - (G.S.dragged || -999) > 450) open(i, { x: e.clientX, y: e.clientY }); });
  document.addEventListener('pointermove', e => { const view = e.target.closest?.('.view'); if (view) view.style.cursor = over(e) !== null ? 'zoom-in' : ''; }, { passive: true });
}

/* Menu */
const menu = $('#menu'), mb = $('#menuBtn'), head = $('header');
addEventListener('keydown', e => { if (root.classList.contains('zooming') && /^(Page|Arrow|Home|End)/.test(e.key)) e.preventDefault(); });
const toggle = open => { mb.setAttribute('aria-expanded', open); $('span', mb).textContent = open ? 'Close' : 'Menu'; menu.inert = !open; root.classList.toggle('menu', open); if (lenis) open ? lenis.stop() : lenis.start(); };
mb.addEventListener('click', () => toggle(mb.getAttribute('aria-expanded') !== 'true'));
addEventListener('keydown', e => { if (e.key === 'Escape' && root.classList.contains('menu')) { toggle(false); mb.focus(); } });
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.target || a.id.startsWith('send')) return;
  const href = a.getAttribute('href');
  if (a.classList.contains('more') && G && !single && !detail) { e.preventDefault(); openDetail(href, stops.findIndex(s => s.contains(a))); return; }
  const local = href.startsWith('#') ? href : detail && href.startsWith('./') ? href.slice(href.includes('#') ? href.indexOf('#') : 0) : null; if (!local) return;
  if (detail) { const s = new URLSearchParams(href.split('?')[1]?.split('#')[0]).get('service'); e.preventDefault(); toggle(false); if (local === './') { history.back(); return; } closeDetail(); history.replaceState(null, '', detailHome); if (s) $('#service').value = s; }
  const id = local.slice(1), t = id === 'top' ? 0 : id === 'services' && window.tripTo ? window.tripTo() : document.getElementById(id);
  if (t === null) return; e.preventDefault(); toggle(false); go(t);
});

/* A service page opens in place: the drop stays, only the words around it change */
const detailHome = location.pathname + location.search, titleHome = document.title, pages = {};
const load = href => pages[href] ??= fetch(href).then(r => { if (!r.ok) throw r.status; return r.text(); }).then(t => new DOMParser().parseFromString(t, 'text/html'));
const jump = y => lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y);
async function openDetail(href, i, push = true) {
  if (busy || detail) return; G.pulse(i);
  let doc; try { doc = await load(href); } catch { delete pages[href]; location.href = href; return; }
  if (busy || detail) return;
  const main = $('main'), el = document.createElement('div'); el.className = 'detail';
  [...doc.querySelector('main').children].forEach(n => el.append(document.importNode(n, true)));
  $$('[id]', el).forEach(n => n.removeAttribute('id'));
  const first = $('.solid > section > *', el), back = document.createElement('div'); back.className = 'back'; back.innerHTML = '<a class="more" href="./">Back to the tour</a>'; first.parentElement.prepend(back);
  const stop = $('.stop', el), pill = $('.more', el); if (i % 2) stop.classList.add('flip'); pill.textContent = 'Back to the tour';
  detail = { el, i, y: scrollY, dive: true };
  [...main.children].forEach(n => { n.hidden = true; }); main.append(el); root.classList.add('indetail');
  history.scrollRestoration = 'manual'; if (push) history.pushState({ detail: href, i }, '', href); jump(0); document.title = doc.title;
  dress(el); see(); ScrollTrigger.refresh();
  if (!calm) gsap.fromTo($$('p, .mo, .acts', stop), { opacity: 0, filter: 'blur(8px)', y: 14 }, { opacity: 1, filter: 'blur(0px)', y: 0, duration: .55, stagger: .06, ease: 'power3.out', clearProps: 'filter,transform' });
  /* the drop goes under, then the page glides down to the details */
  const me = detail, land = () => { if (detail === me) { me.dive = false; see(); } }, to = () => $('.solid', el).getBoundingClientRect().top + scrollY - (innerWidth > 860 ? 0 : 20);
  if (calm) { jump(to()); land(); }
  else { const ease = t => t < .5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2, stopIt = () => { me.stop = true; }; ['wheel', 'touchstart', 'keydown'].forEach(n => addEventListener(n, stopIt, { once: true, passive: true }));
    setTimeout(() => { if (detail !== me || me.stop) return land(); const o = { y: scrollY }; gsap.to(o, { y: to(), duration: 1.15, ease, onUpdate() { if (detail !== me || me.stop) { this.kill(); land(); return; } jump(o.y); }, onComplete: land }); }, 520); }
  $('h2', el).tabIndex = -1; $('h2', el).focus({ preventScroll: true });
}
function closeDetail() {
  if (!detail) return; const { el, y, i } = detail; ScrollTrigger.getAll().forEach(t => { if (el.contains(t.trigger)) t.kill(); });
  el.remove(); [...$('main').children].forEach(n => { n.hidden = false; }); jump(y); root.classList.remove('indetail'); document.title = titleHome;
  ScrollTrigger.refresh(); jump(y); detail = null; ScrollTrigger.update(); see();
  if (!calm && G) gsap.fromTo($$('p, .mo, .acts', stops[i]), { opacity: 0, filter: 'blur(8px)' }, { opacity: 1, filter: 'blur(0px)', duration: .45, ease: 'power3.out', clearProps: 'filter' });
}
if (G && !single) {
  addEventListener('pagehide', () => { history.scrollRestoration = 'auto'; });
  addEventListener('popstate', e => { if (e.state?.detail) { if (!detail) openDetail(e.state.detail, e.state.i, false); } else if (detail) { const i = detail.i, under = G.S.sink; closeDetail(); if (!under) G.pulse(i); } });
  setTimeout(() => $$('.stop .more').forEach(a => load(a.getAttribute('href')).catch(() => { delete pages[a.getAttribute('href')]; })), 4000);
}
let ly = 0; addEventListener('scroll', () => { root.classList.toggle('under', scrollY > 40 && (!!detail || single || !G || root.classList.contains('past'))); if (Math.abs(scrollY - ly) > 8) { head.classList.toggle('away', scrollY > ly && scrollY > (detail || single ? 60 : innerHeight) && !(G && !detail && !single && !root.classList.contains('past'))); ly = scrollY; } }, { passive: true });

/* Motion switch */
$$('.motion').forEach(b => { b.textContent = calm ? 'Turn motion on' : 'Turn motion off'; b.addEventListener('click', () => { save('motion', calm ? 'on' : 'off'); location.reload(); }); });

/* Before / after */
const setX = (r, v) => { r.value = v; $('.after', r.parentElement).style.clipPath = `inset(0 0 0 ${v}%)`; $('i', r.parentElement).style.transform = `translateX(${v}%)`; };
const dress = scope => {
$$('.ba', scope).forEach(b => {
  const r = $('input', b), o = { x: 100 }; r.addEventListener('input', () => { gsap.killTweensOf(o); setX(r, r.value); });
  if (calm) return; setX(r, 100);
  gsap.timeline({ scrollTrigger: { trigger: b, start: 'top 70%' } }).to(o, { x: 8, duration: 1.7, ease: 'power3.inOut', onUpdate: () => setX(r, o.x) }).to(o, { x: 50, duration: 1.1, ease: 'power3.out', onUpdate: () => setX(r, o.x) });
});
if (!calm) $$('.tilt', scope).forEach(b => gsap.fromTo(b, { rotateX: 24, y: 90, scale: .92 }, { rotateX: 0, y: 0, scale: 1, ease: 'none', scrollTrigger: { trigger: b, start: 'top bottom', end: 'top 35%', scrub: true } }));
};
dress(document);

/* Reviews */
const quotes = $$('.revs blockquote'), who = $$('.revs .who button');
who.forEach((b, i) => b.addEventListener('click', () => { who.forEach((x, k) => x.setAttribute('aria-pressed', k === i)); quotes.forEach((x, k) => x.classList.toggle('on', k === i)); if (!calm) gsap.fromTo(quotes[i], { opacity: 0, filter: 'blur(12px)', y: 18 }, { opacity: 1, filter: 'blur(0px)', y: 0, duration: .6, ease: 'power3.out' }); }));
if (!calm) root.classList.add('fx');
document.fonts.ready.then(() => ScrollTrigger.refresh()); addEventListener('load', () => ScrollTrigger.refresh());
