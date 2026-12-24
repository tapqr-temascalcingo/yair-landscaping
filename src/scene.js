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

const stops = $$('.stop'), N = stops.length;
let lenis = null;

/* ------------------------------------------------------------------ scene */
function garden() {
  const canvas = $('#garden');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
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
  const shape = { value: +(root.dataset.shape || 0) }, box = { value: new THREE.Vector2(...SIZE[shape.value]) };
  const panelGeo = shape.value || root.hasAttribute('data-shapes') ? new THREE.PlaneGeometry(5.4, 5.4) : new THREE.PlaneGeometry(PW, PH);
  const SDF = `uniform float shape,open,wob,time,seed,side;
    float sdf(vec2 p){
      if(shape<.5){vec2 q=abs(p)-vec2(${PW / 2},${PH / 2});return max(q.x,q.y);}
      if(shape<1.5){float a=atan(p.y,p.x),R=mix(.50,1.80,open);
        R*=1.+(.018+wob*.10)*sin(a*2.+time*1.3+seed)+(.012+wob*.055)*sin(a*3.-time*1.7+seed*2.)+(.006+wob*.03)*sin(a*5.+time*2.3);return length(p)-R;}
      if(shape<2.5)return length(p)-mix(.42,1.60,open);
      if(shape<3.5){float c=cos(.42*side),n=sin(.42*side);p=mat2(c,-n,n,c)*p;float L=mix(1.25,2.28,open),w=mix(.10,1.06,open)*(1.+wob*.12*sin(time*9.));
        p.x-=.24*side*(1.-pow(p.y/L,2.))*(1.-open*.5);float R=(L*L+w*w)/(2.*w);return length(vec2(abs(p.x)+R-w,p.y))-R;}
      float w=1.375,h=mix(-1.2,.48,open);return p.y>h?length(p-vec2(0.,h))-w:max(abs(p.x)-w,-1.85-p.y);}`;
  stops.forEach((el, i) => {
    const side = i % 2 ? -1 : 1, z = FIRST - i * GAP;
    const u = { map: { value: null }, on: { value: 0 }, near: { value: 0 }, fit: { value: new THREE.Vector2(1, 1) }, time, seed: { value: i * 7.3 }, shape, box, open: { value: 1 }, wob: { value: 0 }, side: { value: side } };
    const m = new THREE.Mesh(panelGeo, new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide, alphaToCoverage: true,
      vertexShader: `uniform vec2 box;varying vec2 v,pp;varying vec3 e;varying float z;
        void main(){pp=position.xy;v=pp/box+.5;vec4 w=modelMatrix*vec4(position,1.);vec3 q=normalize(w.xyz-cameraPosition);
          e=q*mat3(modelMatrix);vec4 p=viewMatrix*w;z=-p.z;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec2 v,pp;varying vec3 e;varying float z;uniform sampler2D map;uniform float on,near;uniform vec2 fit;${NOISE}${SDF}
        void main(){
          float d=sdf(pp),aa=max(fwidth(d),.002),cover=1.-smoothstep(-aa,aa*.5,d);
          float lines=0.;
          if(shape>1.5&&shape<2.5){float a=atan(pp.y,pp.x),r=length(pp),R=mix(.42,1.60,open);
            lines=smoothstep(aa*1.4,0.,abs(r-R-.13)-.006)*smoothstep(-.25,.35,sin(a+time*.35+seed))+smoothstep(aa*1.4,0.,abs(r-R-.27)-.004)*smoothstep(.2,.6,sin(a*2.-time*.5+seed));lines*=.25+.75*near;}
          if(cover<.02&&lines<.02)discard;
          vec2 off=e.xy/max(abs(e.z),.25)*vec2(.145,.11);
          vec2 q=(v-.5)*.80+.5+off;
          float bend=0.;vec2 dir=normalize(pp+1e-4);
          if(shape>.5&&shape<1.5){bend=pow(1.-clamp(-d/mix(.30,.62,open),0.,1.),2.2);q-=dir*bend*.115;q+=(n(pp*1.6+time*.25+seed)-.5)*.02;}
          q=(q-.5)*fit+.5;
          vec3 c=texture2D(map,clamp(q,.003,.997)).rgb;
          if(bend>.01){vec2 s2=dir*bend*.0045;c.r=texture2D(map,clamp(q+s2,.003,.997)).r;c.b=texture2D(map,clamp(q-s2,.003,.997)).b;}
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
      fragmentShader: `varying vec2 v,pp;varying float z;uniform float near;uniform vec3 col;${SDF}void main(){vec2 q=max(abs(v)-vec2(.2,.238),0.);float a=exp(-length(q)*13.)*smoothstep(.5,.3,max(abs(v.x),abs(v.y)));if(shape>.5)a=exp(-max(sdf(pp),0.)*2.1)*smoothstep(.5,.34,max(abs(v.x),abs(v.y)));gl_FragColor=vec4(col*a*(.10+.34*near)*${DAY ? '.25' : '1.'}*exp(-pow(z*.021,2.)),1.);}` }));
    halo.position.z = -.06; halo.renderOrder = 1; m.add(halo);
  });

  /* The ring: half above the water, completed by its reflection */
  const ringU = { time, power: { value: 1 } };
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(R * 3.6, R * 3.6), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: DAY ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: ringU,
    vertexShader: 'varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform float time,power;
      void main(){float r=length(v),d=abs(r-${R}.);float a=atan(v.y,v.x);
        float core=smoothstep(.17,.06,d);float glow=exp(-d*1.15)*.42+exp(-d*.32)*.13;
                float run=.82+.18*sin(a*2.-time*.35);
        vec3 c=vec3(1.,.97,.88)*core*1.15+vec3(.78,.74,.54)*glow*run;
        ${DAY ? 'gl_FragColor=vec4(1.,.995,.95,clamp(core+glow*.75,0.,1.)*power*smoothstep('+R*1.78+','+R*1.2+',r));return;' : ''}
        gl_FragColor=vec4(c*power*smoothstep(${R * 1.78},${R * 1.2},r),1.);}` }));
  ring.position.set(0, 0, END); scene.add(ring);

  /* Banks and grass */
  const shore = (z, s) => 4.15 + Math.sin(z * .31 + s * 1.7) * .42 + Math.sin(z * .83 + s * 4.1) * .2 + Math.sin(z * .11 + s) * .35;
  const zMax = 12, zMin = END - 26;
  for (const s of [-1, 1]) {
    const pos = [], idx = []; let k = 0;
    for (let z = zMax; z > zMin; z -= .6) { pos.push(s * (shore(z, s) - .05), .015, z, s * (shore(z, s) + .7), .1, z, s * 60, .5, z); if (k) for (const o of [0, 1]) { const a = (k - 1) * 3 + o; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } k++; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    scene.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide,
      vertexShader: 'varying float z;void main(){vec4 p=modelViewMatrix*vec4(position,1.);z=-p.z;gl_Position=projectionMatrix*p;}',
      fragmentShader: `varying float z;void main(){gl_FragColor=vec4(mix(${DAY ? 'vec3(.17,.27,.09)' : 'vec3(.008,.02,.012)'},${fogC},1.-exp(-pow(z*.021,2.))),1.);}` })));
  }
  const bladeGeo = (() => { const p = [], ix = [], rows = 4; for (let i = 0; i <= rows; i++) { const y = i / rows, w = (1 - y * y) * .5; if (i < rows) p.push(-w, y, 0, w, y, 0); else p.push(0, 1, 0); } for (let i = 0; i < rows - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const a = (rows - 1) * 2; ix.push(a, a + 1, a + 2); return { p, ix }; })();
  const pointer = { value: new THREE.Vector3(0, 0, 99) };
  const grassMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
    uniforms: { time, gp: { value: glowPos }, gc: { value: glowCol }, ptr: pointer },
    vertexShader: `attribute vec3 at;attribute vec4 pr;uniform float time;uniform vec3 gp[${N}],gc[${N}],ptr;varying vec3 col;varying float z;${NOISE}
      void main(){
        float y=position.y,ht=pr.y;float c=cos(pr.x),s=sin(pr.x);
        vec3 w=at;vec2 side=vec2(c,s)*position.x*.034*(.75+ht);
        float gust=n(at.xz*.22+vec2(time*.34,time*.16));
        float bend=(pr.z+gust*.75+sin(time*1.7+pr.w*30.)*.05)*y*y*ht;
        vec2 away=at.xz-ptr.xz;float pd=length(away);vec2 push=away/max(pd,.01)*exp(-pd*pd*.55)*.55*y*y;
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
      at.set([x, .02 + Math.min(d, 1) * .08 + d * .008, z], i * 3);
      const tuft = .5 + .5 * Math.sin(x * 1.9 + Math.sin(z * 1.3) * 2) * Math.cos(z * 1.1);
      pr.set([rnd() * 6.283, .28 + tuft * .34 + rnd() * .3 + Math.min(d, 6) * .035, rnd() * .35, rnd()], i * 4);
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

  /* Mirror water */
  const drops = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0));
  const water = new Reflector(new THREE.PlaneGeometry(110, 340), { clipBias: .002, textureWidth: 512, textureHeight: 512, multisample: 0, shader: {
    name: 'Water', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, drops: { value: drops } },
    vertexShader: 'uniform mat4 textureMatrix;varying vec4 u;varying vec3 w;varying float z;void main(){u=textureMatrix*vec4(position,1.);vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;vec4 p=viewMatrix*q;z=-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform vec3 color;uniform float time;uniform vec4 drops[6];varying vec4 u;varying vec3 w;varying float z;${NOISE}
      float hgt(vec2 p){float v=n(p*vec2(1.1,.55)+vec2(time*.10,time*.16))*.6+n(p*vec2(2.6,1.2)-vec2(time*.13,-time*.2))*.22+n(p*vec2(7.,3.)+time*.22)*.035;
        for(int i=0;i<6;i++){vec4 d=drops[i];float a=time-d.z;if(a>0.&&a<5.){float r=distance(p,d.xy);v+=sin((r-a*1.5)*9.)*exp(-pow((r-a*1.5)*1.5,2.))*exp(-a*.95)*d.w*.55;}}return v;}
      void main(){vec2 e=vec2(.035,0.);float o=hgt(w.xz);vec2 g=vec2(hgt(w.xz+e.xy)-o,hgt(w.xz+e.yx)-o)/e.x;
        g*=1./(1.+z*.07);
        vec2 q=u.xy/u.w+g*vec2(.0085,.017);
        float sp=.0026+.0012*min(z*.1,2.);
        vec3 c=texture2D(tDiffuse,q).rgb*.36+texture2D(tDiffuse,q+vec2(0.,sp)).rgb*.2+texture2D(tDiffuse,q-vec2(0.,sp)).rgb*.2+texture2D(tDiffuse,q+vec2(0.,sp*2.6)).rgb*.12+texture2D(tDiffuse,q-vec2(0.,sp*2.6)).rgb*.12;
        vec3 view=normalize(cameraPosition-w);float f=.46+.54*pow(1.-max(view.y,0.),3.);
        ${DAY ? 'c=c*(f*.75+.25)+vec3(.05,.15,.15)*(1.-f);' : 'c=c*f+vec3(.004,.009,.009);'}
        c+=vec3(.5,.7,.5)*pow(max(g.y*.5+g.x*.2,0.),2.)*.035/(1.+z*.12);
        c=mix(c,${fogC},(1.-exp(-pow(z*.0115,2.)))*.7);
        gl_FragColor=vec4(c,1.);}` } });
  water.rotation.x = -Math.PI / 2; water.position.set(0, 0, -110);
  water.material.uniforms.time = time; water.material.uniforms.drops = { value: drops };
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
  function route() {
    tall = innerWidth / innerHeight < .85; cam.fov = tall ? 58 : 42;
    keys = [{ p: V(0, 1.35, 9), l: V(0, tall ? 2.6 : 3.7, -20) }];
    panels.forEach(({ side, z }) => keys.push(tall
      ? { p: V(side * 1.5, 1.5, z + 6.4), l: V(side * 2.12, .72, z) }
      : { p: V(-side * 1.0, 1.55, z + 5.9), l: V(side * .42, 1.62, z) }));
    keys.push({ p: V(0, 1.7, END + 40), l: V(0, tall ? 4 : 4.6, END + 6) });
  }
  const pos = V(0, 1.35, 9), look = V(0, 2, -20), P = V(), L = V();
  const smooth = f => { f = clamp((f - .16) / .68); return f * f * f * (f * (f * 6 - 15) + 10); };
  function aim(t) {
    const i = Math.min(keys.length - 2, Math.floor(t)), f = smooth(t - i), a = keys[i], b = keys[i + 1];
    P.lerpVectors(a.p, b.p, f); L.lerpVectors(a.l, b.l, f);
    const dip = Math.sin(f * Math.PI); P.y -= dip * .42;
    return dip;
  }

  /* Pointer: gentle parallax, and the water answers */
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 }, ray = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 1, 0), 0), hit = V(), last = V(0, 0, 999);
  let di = 0, lastDrop = 0;
  const touch = (e, big) => {
    mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2;
    if (calm) return;
    ray.setFromCamera(mouse, cam); if (!ray.ray.intersectPlane(plane, hit) || hit.distanceTo(cam.position) > 40) return;
    pointer.value.copy(hit);
    if (big || (hit.distanceTo(last) > .55 && time.value - lastDrop > .09)) { drops[di++ % 6].set(hit.x, hit.z, time.value, big ? 1.5 : .55); last.copy(hit); lastDrop = time.value; }
  };
  addEventListener('pointermove', e => touch(e, false), { passive: true }); addEventListener('pointerdown', e => touch(e, true), { passive: true });

  /* Size and automatic quality */
  let q = Math.min(devicePixelRatio, phone ? 1.6 : 1.5);
  function size() {
    renderer.setPixelRatio(q); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; route(); cam.updateProjectionMatrix();
    const k = Math.min(q, 1.2) * .62; water.getRenderTarget().setSize(Math.round(innerWidth * k), Math.round(innerHeight * k)); px.value = q * (phone ? 1.4 : 1); dirty = true;
  }
  let dirty = true, wide = innerWidth;
  addEventListener('resize', () => { if (phone && innerWidth === wide) return; wide = innerWidth; size(); });

  /* Photos load in the order they are met */
  const refit = p => { const r = p.ratio, want = box.value.x / box.value.y; if (r) p.u.fit.value.set(r > want ? want / r : 1, r > want ? 1 : r / want); };
  const setShape = k => { shape.value = k; box.value.set(...SIZE[k]); panels.forEach(p => { refit(p); p.o = 0; p.v = 0; p.m.scale.setScalar(1); }); dirty = true; };
  const tl = new THREE.TextureLoader();
  (async () => {
    for (const [i, p] of panels.entries()) {
      const im = $('img', stops[i]), name = im.dataset.src;
      try {
        const t = await tl.loadAsync(phone ? name.replace('.webp', '-m.webp') : name);
        t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
        p.ratio = t.image.width / t.image.height; refit(p); p.u.map.value = t;
        const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(t.image, 0, 0, 1, 1);
        const d = x.getImageData(0, 0, 1, 1).data; p.avg = V(d[0] / 255, d[1] / 255, d[2] / 255).multiplyScalar(1.25);
        gsap.to(p.u.on, { value: 1, duration: calm ? 0 : 1.2, onUpdate: () => { dirty = true; }, onComplete: () => { dirty = true; } });
      } catch (e) { console.warn('Photo not loaded', name); }
    }
  })();

  /* Frame */
  const S = { contact: false, t: 0, target: 0, on: true, open: calm ? 1 : 0 };
  let slow = 0, seen = 0, prev = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = now - prev; prev = now; if (!S.on || document.hidden) return;
    const dt = Math.min(raw / 1000, .05);
    if (calm) { if (!dirty) return; S.t = Math.round(S.target); } else { time.value += dt; S.t += (S.target - S.t) * (1 - Math.exp(-dt * 5.5)); }
    dirty = false;
    const dip = aim(clamp(S.t, 0, keys.length - 1.0001));
    if (calm) { pos.copy(P); look.copy(L); } else {
      mouse.sx += (mouse.x - mouse.sx) * .035; mouse.sy += (mouse.y - mouse.sy) * .035;
      pos.set(P.x + mouse.sx * .42, P.y + mouse.sy * .16 + Math.sin(time.value * .5) * .025 + (1 - S.open) * 2.2, P.z + (1 - S.open) * 7); look.copy(L); look.x -= mouse.sx * .1;
    }
    cam.position.copy(pos); cam.lookAt(look); cam.rotation.z += calm ? 0 : -(S.target - S.t) * .02 * (Math.floor(S.t) % 2 ? 1 : -1) * dip;
    sky.position.copy(pos);
    panels.forEach((p, i) => {
      const d = pos.z - p.z, near = calm ? (Math.round(S.t) === i + 1 ? 1 : .35) : clamp(1.28 - Math.abs(d - 5.9) / 11);
      p.u.near.value = near; if (p.avg) glowCol[i].copy(p.avg).multiplyScalar((.22 + .78 * near) * p.u.on.value); p.m.visible = d > -.5;
      if (shape.value) { /* a spring: the shape swells as you arrive, overshoots a little and settles */
        const goal = clamp((near - .42) / .5); p.o ??= 0; p.v ??= 0;
        if (calm) { p.o = goal; p.v = 0; } else for (let k = 0; k < 2; k++) { const h = dt / 2; p.v += ((goal - p.o) * 46 - p.v * 6.2) * h; p.o += p.v * h; }
        p.u.open.value = Math.max(p.o, 0); p.u.wob.value += (Math.min(Math.abs(p.v) * .55, 1) - p.u.wob.value) * .12;
        p.m.scale.setScalar(tall ? (shape.value === 3 ? .9 : shape.value === 4 ? 1 : .74) : 1);
        const s = shape.value, up = s === 1 ? .5 + 1.55 * p.o : s === 2 ? .8 + 1.28 * p.o : s === 3 ? 1.5 + .62 * p.o : 1.98;
        p.m.position.y = up + (calm || s === 4 ? 0 : Math.sin(time.value * .9 + i * 2) * .045);
      }
    });
    /* the ring stays on the horizon like a moon, and comes closer on arrival */
    const T = clamp(S.t, 0, N + 1), edge = Math.max(1 - T, T - N, 0), calmWater = S.contact ? .28 : 1;
    ring.position.z = pos.z - lerp(46, 37, clamp(T - N));
    ringU.power.value += ((.25 + .75 * S.open) * lerp(.34, 1, smooth(clamp(edge))) * calmWater - ringU.power.value) * (calm ? 1 : .08);
    renderer.render(scene, cam);
    /* drop quality until the scene runs smoothly on this device */
    if (!calm && raw < 250 && ++seen > 40) { slow = slow * .95 + (raw > 27 ? .05 : 0); if (slow > .55 && q > .7) { q = Math.max(.7, q * .8); share = Math.max(.4, share * .75); slow = 0; seen = 0; size(); } }
  }
  size(); requestAnimationFrame(frame);
  if (!calm) gsap.to(S, { open: 1, duration: 3.6, ease: 'power3.out', delay: .15 });
  return { S, setShape, redraw: () => { dirty = true; }, drop: () => drops[di++ % 6].set(0, -2, time.value, 1.6) };
}

let G = null;
try { G = garden(); root.classList.add('gl'); } catch (e) { console.warn('3D is not available:', e); root.classList.add('nogl'); }

/* ------------------------------------------------------------- page layer */
if (!calm && matchMedia('(hover: hover)').matches) { lenis = new Lenis({ lerp: .085 }); lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
const go = y => lenis ? lenis.scrollTo(y, { duration: 1.6, force: true }) : typeof y === 'number' ? scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' }) : y.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });

if (G) {
  const cards = [$('.hero'), ...stops, $('.arrive')], dots = $$('.way button'); let cur = -1;
  const show = i => {
    if (i === cur) return; const dir = i > cur ? 1 : -1, first = cur < 0; cur = i;
    cards.forEach((c, k) => {
      c.classList.toggle('on', k === i); c.inert = k !== i;
      gsap.killTweensOf([c, ...c.querySelectorAll('.a')]);
      if (k !== i) gsap.to(c, { autoAlpha: 0, duration: calm ? 0 : .28 });
      else { gsap.set(c, { autoAlpha: 1 }); if (!calm) gsap.fromTo(c.querySelectorAll('.a'), { opacity: 0, y: 34 * dir, filter: 'blur(10px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: first ? 1.6 : .85, delay: first ? .7 : .12, stagger: { amount: .2, ease: 'power2.out' }, ease: 'power3.out', clearProps: 'filter' }); }
    });
    dots.forEach((d, k) => d.setAttribute('aria-current', k === i - 1)); $('.way').classList.toggle('off', i === 0 || i === cards.length - 1);
    if (calm) { const c = $('#garden'); c.style.opacity = 0; setTimeout(() => { G.redraw(); c.style.opacity = 1; }, 160); }
  };
  const M = cards.length - 1;
  const st = ScrollTrigger.create({ trigger: '.trip', start: 'top top', end: 'bottom bottom', onUpdate: s => { G.S.target = s.progress * M; show(Math.round(G.S.target)); }, onRefresh: s => { G.S.target = s.progress * M; show(Math.round(G.S.target)); } });
  const yOf = i => st.start + (st.end - st.start) * i / M;
  dots.forEach((d, i) => d.addEventListener('click', () => go(yOf(i + 1))));
  window.tripTo = () => yOf(1);
  /* keep the 3D asleep while solid sections cover it */
  const cover = $('.solid'), see = () => { const b = cover.getBoundingClientRect(); root.classList.toggle('past', b.top < 44); const was = G.S.on; G.S.contact = b.bottom < innerHeight * .8; G.S.on = b.top > 0 || b.bottom < innerHeight; if (G.S.on) G.redraw(); };
  addEventListener('scroll', see, { passive: true }); see();
}

/* Shape tester (formas.html) */
$$('.shapes button').forEach((b, i) => b.addEventListener('click', () => { G?.setShape(i + 1); $$('.shapes button').forEach(x => x.setAttribute('aria-pressed', x === b)); }));

/* Menu */
const menu = $('#menu'), mb = $('#menuBtn'), head = $('header');
const toggle = open => { mb.setAttribute('aria-expanded', open); $('span', mb).textContent = open ? 'Close' : 'Menu'; menu.inert = !open; root.classList.toggle('menu', open); if (lenis) open ? lenis.stop() : lenis.start(); };
mb.addEventListener('click', () => toggle(mb.getAttribute('aria-expanded') !== 'true'));
addEventListener('keydown', e => { if (e.key === 'Escape' && root.classList.contains('menu')) { toggle(false); mb.focus(); } });
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a || a.id.startsWith('send')) return;
  const id = a.getAttribute('href').slice(1), t = id === 'top' ? 0 : id === 'services' && window.tripTo ? window.tripTo() : document.getElementById(id);
  if (t === null) return; e.preventDefault(); toggle(false); go(t);
});
let ly = 0; addEventListener('scroll', () => { if (Math.abs(scrollY - ly) > 8) { head.classList.toggle('away', scrollY > ly && scrollY > innerHeight); ly = scrollY; } }, { passive: true });

/* Motion switch */
$$('.motion').forEach(b => { b.textContent = calm ? 'Turn motion on' : 'Turn motion off'; b.addEventListener('click', () => { save('motion', calm ? 'on' : 'off'); location.reload(); }); });

/* Before / after */
const setX = (r, v) => { r.value = v; $('.after', r.parentElement).style.clipPath = `inset(0 0 0 ${v}%)`; $('i', r.parentElement).style.transform = `translateX(${v}%)`; };
$$('.ba').forEach(b => {
  const r = $('input', b), o = { x: 100 }; r.addEventListener('input', () => { gsap.killTweensOf(o); setX(r, r.value); });
  if (calm) return; setX(r, 100);
  gsap.timeline({ scrollTrigger: { trigger: b, start: 'top 70%' } }).to(o, { x: 8, duration: 1.7, ease: 'power3.inOut', onUpdate: () => setX(r, o.x) }).to(o, { x: 50, duration: 1.1, ease: 'power3.out', onUpdate: () => setX(r, o.x) });
});
if (!calm) $$('.tilt').forEach(b => gsap.fromTo(b, { rotateX: 24, y: 90, scale: .92 }, { rotateX: 0, y: 0, scale: 1, ease: 'none', scrollTrigger: { trigger: b, start: 'top bottom', end: 'top 35%', scrub: true } }));

/* Reviews */
const quotes = $$('.revs blockquote'), who = $$('.revs .who button');
who.forEach((b, i) => b.addEventListener('click', () => { who.forEach((x, k) => x.setAttribute('aria-pressed', k === i)); quotes.forEach((x, k) => x.classList.toggle('on', k === i)); if (!calm) gsap.fromTo(quotes[i], { opacity: 0, filter: 'blur(12px)', y: 18 }, { opacity: 1, filter: 'blur(0px)', y: 0, duration: .6, ease: 'power3.out' }); }));
if (!calm) root.classList.add('fx');
document.fonts.ready.then(() => ScrollTrigger.refresh()); addEventListener('load', () => ScrollTrigger.refresh());
