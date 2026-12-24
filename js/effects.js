/* Motion. The page stays complete and readable without this file or with reduced motion. */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fx = !calm && window.gsap && window.ScrollTrigger;

  /* Clip shape made of strips that advance one after another, like rolls of sod */
  const STRIPS = 6, ease = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
  const heights = (p, n = STRIPS) => Array.from({ length: n }, (_, i) => ease(clamp(p * 1.75 - i / (n - 1) * .75)));
  const comb = (p, up, n = STRIPS) => {
    const y = heights(p, n), base = up ? 100 : 0, pts = [`0% ${base}%`, `100% ${base}%`];
    for (let i = n - 1; i >= 0; i--) {
      const v = (up ? 100 - y[i] * 100 : y[i] * 100).toFixed(2);
      pts.push(`${((i + 1) / n * 100 + .05).toFixed(2)}% ${v}%`, `${(i / n * 100).toFixed(2)}% ${v}%`);
    }
    return `polygon(${pts.join(',')})`;
  };

  /* Before / after sliders */
  const setX = (r, v) => {
    r.value = v;
    r.parentElement.querySelector('.after').style.clipPath = `inset(0 0 0 ${v}%)`;
    r.parentElement.querySelector('i').style.transform = `translateX(${v}%)`;
  };
  $$('.ba input').forEach(r => r.addEventListener('input', () => { if (window.gsap) gsap.killTweensOf(r._p || {}); setX(r, r.value); }));

  let lenis = null;
  const go = el => lenis ? lenis.scrollTo(el, { duration: 1.5, force: true }) : el.scrollIntoView();

  /* Menu */
  const menu = $('#menu'), mb = $('#menuBtn'), head = $('header'), m = { p: 0 };
  function toggle(open) {
    mb.setAttribute('aria-expanded', open); $('span', mb).textContent = open ? 'Close' : 'Menu';
    menu.inert = !open; head.dataset.menu = open ? 1 : '';
    if (lenis) open ? lenis.stop() : lenis.start();
    menu.style.visibility = 'visible';
    const paint = () => { menu.style.clipPath = m.p >= 1 ? 'none' : comb(m.p); if (!m.p) menu.style.visibility = 'hidden'; };
    if (fx) {
      gsap.to(m, { p: open ? 1 : 0, duration: open ? .75 : .42, ease: 'none', overwrite: true, onUpdate: paint });
    } else { m.p = open ? 1 : 0; paint(); }
    tone();
  }
  mb.addEventListener('click', () => toggle(mb.getAttribute('aria-expanded') !== 'true'));
  addEventListener('keydown', e => { if (e.key === 'Escape' && mb.getAttribute('aria-expanded') === 'true') { toggle(false); mb.focus(); } });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a || a.id.startsWith('send')) return;
    const id = a.getAttribute('href').slice(1), t = id === 'top' ? document.body : document.getElementById(id);
    if (!t) return;
    e.preventDefault();
    if (mb.getAttribute('aria-expanded') === 'true') toggle(false);
    go(t);
  });

  /* Header colour follows the section under it */
  const secs = $$('[data-tone]'); let lastY = 0;
  function tone() {
    let t = 'dark';
    for (const s of secs) { const b = s.getBoundingClientRect(); if (b.top <= 40 && b.bottom > 40) t = s.dataset.tone; }
    head.classList.toggle('on-light', t === 'light' && !head.dataset.menu);
    const y = scrollY; if (Math.abs(y - lastY) > 6) { head.classList.toggle('away', y > lastY && y > innerHeight * .6 && !head.dataset.menu); lastY = y; }
  }
  addEventListener('scroll', tone, { passive: true }); tone();

  /* Reviews */
  const quotes = $$('.revs blockquote'), who = $$('.revs .who button');
  function review(i) {
    who.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
    quotes.forEach((q, k) => q.classList.toggle('on', k === i));
    if (fx) gsap.fromTo($$('.w>span', quotes[i]), { yPercent: 110 }, { yPercent: 0, duration: .6, stagger: { amount: .35, ease: 'power2.out' }, ease: 'power3.out', overwrite: true });
  }
  who.forEach((b, i) => b.addEventListener('click', () => review(i)));

  if (!fx) return;
  document.documentElement.classList.add('fx');
  gsap.registerPlugin(ScrollTrigger);
  if (window.Lenis && matchMedia('(hover: hover)').matches) {
    lenis = new Lenis({ lerp: .1 }); lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
  }

  /* Hero: bare ground grows into lawn, the pointer uncovers the ground again */
  const H = { grow: 0, zoom: 0 }, ground = $('.ground');
  gsap.timeline()
    .from('.hero h1 .ln>span', { yPercent: 115, duration: 1.5, stagger: .16, ease: 'power4.out' }, .1)
    .from('.hero .under > *, header > *', { opacity: 0, y: 18, duration: 1, stagger: .08, ease: 'power2.out', clearProps: 'all' }, .7);
  gsap.set('.hint', { opacity: 0 });
  /* The headline does not wait for the photos; the lawn starts growing once they are in */
  const grow = () => gsap.timeline().to(H, { grow: 1, duration: 2.8, ease: 'power1.inOut' }, .15).to('.hint', { opacity: 1, duration: .8 }, 2.6);

  async function lawn() {
    const cv = $('canvas', ground), gl = cv.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) return;
    const m = innerWidth / innerHeight < .8 ? '-m' : '';
    let src = [`img/hero-before${m}.webp`, `img/hero-after${m}.webp`];
    if (location.protocol === 'file:') {
      await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/hero-local.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
      src = window.HERO_LOCAL;
    } else src = await Promise.all(src.map(async u => URL.createObjectURL(await (await fetch(u)).blob())));
    const pics = await Promise.all(src.map(u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; })));
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(o); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float;
      varying vec2 v;uniform sampler2D A,B,T;uniform vec2 res,pa,pb,mouse;uniform float grow,zoom,time;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float fbm(vec2 p){return n(p)*.55+n(p*2.1+7.)*.28+n(p*4.3+3.)*.17;}
      vec2 cover(vec2 u,vec2 s){float r=res.x/res.y,q=s.x/s.y;vec2 k=r>q?vec2(1.,q/r):vec2(r/q,1.);return (u-.5)*k*(1.-.05-zoom*.12)+.5+mouse*.012;}
      void main(){
        float asp=res.x/res.y;vec2 u=v,p=vec2(u.x*asp,u.y);
        float big=fbm(p*2.6);
        float blade=n(vec2(p.x*95.+sin(u.y*9.+time*.8)*.5,u.y*7.));
        blade=mix(blade,n(vec2(p.x*230.,u.y*13.)),.4);
        float g=grow*1.95-(u.y*.62+big*.75)-.12;
        float m=smoothstep(0.,.05,g+(blade-.5)*.3);
        float t=texture2D(T,u).r;
        m*=1.-smoothstep(.34,.42,t+(big-.5)*.35+(blade-.5)*.24);
        vec3 a=texture2D(A,cover(u,pa)).rgb,b=texture2D(B,cover(u+vec2((blade-.5)*.004*(1.-m),0.),pb)).rgb;
        float la=dot(a,vec3(.3,.59,.11));a=mix(a,vec3(la)*vec3(1.02,.96,.86),.35)*.86;
        float lb=dot(b,vec3(.3,.59,.11));b=mix(b,lb*vec3(.8,1.1,.68),.42);
        vec3 c=mix(a,b,m);
        float e=m*(1.-m)*4.;c=mix(c,vec3(.42,.6,.22)*(.55+blade*.8),e*.75);
        gl_FragColor=vec4(c,1.);}`));
    gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a');
    const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = k => gl.getUniformLocation(pr, k);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const tex = (i, img) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    };
    const tr = document.createElement('canvas'); tr.width = 160; tr.height = 90;
    const tc = tr.getContext('2d'); tc.fillRect(0, 0, 160, 90);
    tex(0, pics[0]); tex(1, pics[1]); tex(2, tr);
    ['A', 'B', 'T'].forEach((k, i) => gl.uniform1i(U(k), i));
    gl.uniform2f(U('pa'), pics[0].naturalWidth, pics[0].naturalHeight); gl.uniform2f(U('pb'), pics[1].naturalWidth, pics[1].naturalHeight);
    const u = { res: U('res'), mouse: U('mouse'), grow: U('grow'), zoom: U('zoom'), time: U('time') };
    const size = () => { const d = Math.min(devicePixelRatio, innerWidth < 860 ? 1.25 : 1.5); cv.width = innerWidth * d; cv.height = ground.clientHeight * d; gl.viewport(0, 0, cv.width, cv.height); };
    size(); addEventListener('resize', size);
    let mx = 0, my = 0, sx = 0, sy = 0, last = null, on = true;
    $('.hero .pin').addEventListener('pointermove', e => {
      const b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
      mx = x - .5; my = .5 - y;
      if (H.grow < .98) return;
      const a = last || [x, y], k = 10 * Math.max(1, b.height / b.width);
      for (let i = 1; i <= 8; i++) {
        const px = (a[0] + (x - a[0]) * i / 8) * 160, py = (a[1] + (y - a[1]) * i / 8) * 90;
        const rx = Math.max(12, k * 1.5) * Math.max(1, b.height / b.width), g = tc.createRadialGradient(px, py, 0, px, py, rx);
        g.addColorStop(0, 'rgba(255,255,255,.34)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        tc.fillStyle = g; tc.fillRect(px - rx, py - rx, rx * 2, rx * 2);
      }
      last = [x, y];
    });
    $('.hero .pin').addEventListener('pointerleave', () => { last = null; });
    new IntersectionObserver(([e]) => { on = e.isIntersecting; }).observe(ground);
    ground.classList.add('live');
    gsap.ticker.add(t => {
      if (!on) return;
      sx += (mx - sx) * .05; sy += (my - sy) * .05;
      tc.fillStyle = 'rgba(0,0,0,.022)'; tc.fillRect(0, 0, 160, 90);
      gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, tr);
      gl.uniform2f(u.res, cv.width, cv.height); gl.uniform2f(u.mouse, sx, sy);
      gl.uniform1f(u.grow, H.grow); gl.uniform1f(u.zoom, H.zoom); gl.uniform1f(u.time, t % 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }
  lawn().then(() => { if (!ground.classList.contains('live')) throw 'no disponible'; grow(); })
    .catch(e => { console.warn('Hero sin WebGL:', e); ground.style.backgroundImage = 'url(img/hero-after.webp)'; });

  /* Leaving the hero: the photo closes into a frame and the headline parts */
  gsap.timeline({ scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom bottom', scrub: true } })
    .fromTo(ground, { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(13% 24% 13% 24%)', ease: 'none' }, 0)
    .to(H, { zoom: 1, ease: 'none' }, 0)
    .to('.hero h1 .ln:nth-child(1)', { xPercent: -70, opacity: 0, ease: 'power1.in' }, 0)
    .to('.hero h1 .ln:nth-child(2)', { xPercent: 70, opacity: 0, ease: 'power1.in' }, 0)
    .to('.hero .under, .hint', { autoAlpha: 0, duration: .2 }, 0);

  /* Statement lights up word by word */
  const say = $('.say p'); say.innerHTML = say.textContent.split(' ').map(w => `<span>${w}</span>`).join(' ');
  gsap.fromTo('.say span', { opacity: .14 }, { opacity: 1, stagger: .1, ease: 'none', scrollTrigger: { trigger: '.say', start: 'top 72%', end: 'bottom 62%', scrub: true } });

  /* Services */
  const svc = $$('.svc'), N = svc.length, fig = svc.map(s => $('figure', s)), im = svc.map(s => $('img', s)), txt = svc.map(s => $('.txt', s));
  const idx = $$('.svcs ol button'), box = $('.rolls');
  box.innerHTML = Array.from({ length: STRIPS }, (_, i) => `<i style="left:${i / STRIPS * 100}%;width:${100 / STRIPS + .1}%"></i>`).join('');
  const rolls = [...box.children]; let cur = -1;
  /* Load the service photos just before they are needed */
  const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { im.forEach(i => { i.loading = 'eager'; }); near.disconnect(); } }, { rootMargin: '100% 0px' });
  near.observe($('.svcs'));
  function show(i) {
    if (i === cur) return;
    const dir = i > cur ? 1 : -1;
    txt.forEach((t, k) => {
      if (k === i) { gsap.set(t, { autoAlpha: 1 }); gsap.fromTo(t.children, { y: 48 * dir, opacity: 0 }, { y: 0, opacity: 1, duration: .7, stagger: { amount: .12, ease: 'power2.out' }, ease: 'power3.out', overwrite: true }); }
      else if (k === cur) gsap.to(t, { autoAlpha: 0, duration: .25, overwrite: true });
      else gsap.set(t, { autoAlpha: 0 });
      svc[k].classList.toggle('on', k === i);
      idx[k].setAttribute('aria-current', k === i);
    });
    cur = i;
  }
  const st = ScrollTrigger.create({
    trigger: '.svcs', start: 'top top', end: 'bottom bottom', scrub: true,
    onUpdate: s => unroll(s.progress), onRefresh: s => unroll(s.progress),
  });
  function unroll(progress) {
    const P = progress * (N - 1), H = box.clientHeight; let act = null;
    fig.forEach((f, k) => {
      const p = k ? clamp((P - (k - 1) - .22) / .66) : 1, up = k % 2 === 0;
      f.style.clipPath = p >= 1 ? 'none' : comb(p, up);
      f.style.visibility = p > 0 && (k === N - 1 || clamp((P - k - .22) / .66) < 1) ? 'visible' : 'hidden';
      im[k].style.transform = `translateY(${clamp((P - k + 1) / 2) * -10}%)`;
      if (p > 0 && p < 1) act = { p, up };
    });
    const y = act ? heights(act.p) : null;
    rolls.forEach((r, i) => {
      const v = y ? y[i] : 0;
      r.style.opacity = v > 0 && v < 1 ? 1 : 0;
      if (v > 0 && v < 1) r.style.transform = `translateY(${(act.up ? 1 - v : v) * H}px) scaleY(${(1.25 - v * .75).toFixed(3)})`;
    });
    show(Math.round(P));
  }
  idx.forEach((b, i) => b.addEventListener('click', () => {
    const y = st.start + (st.end - st.start) * i / (N - 1);
    lenis ? lenis.scrollTo(y, { duration: 1.4 }) : scrollTo({ top: y, behavior: 'smooth' });
  }));

  /* Headings rise, sliders open by themselves, photos settle */
  $$('h2').forEach(h => gsap.from($$('.ln>span', h), { yPercent: 115, duration: 1.3, stagger: .12, ease: 'power4.out', scrollTrigger: { trigger: h, start: 'top 86%' } }));
  $$('.ba').forEach((b, i) => {
    const r = $('input', b), o = r._p = { x: 100, c: 0 }; setX(r, 100);
    b.style.clipPath = comb(0);
    gsap.timeline({ scrollTrigger: { trigger: b, start: 'top 82%' } })
      .to(o, { c: 1, duration: 1.3, ease: 'none', onUpdate: () => { b.style.clipPath = o.c >= 1 ? 'none' : comb(o.c); } }, i > 1 ? (i - 1) * .15 : 0)
      .to(o, { x: 12, duration: 1.5, ease: 'power2.inOut', onUpdate: () => setX(r, o.x) }, '>-.35')
      .to(o, { x: 50, duration: 1.1, ease: 'power3.out', onUpdate: () => setX(r, o.x) });
  });
  gsap.fromTo('.contact .bg', { yPercent: -7 }, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: '.contact', scrub: true } });

  quotes.forEach(q => { q.innerHTML = q.textContent.split(' ').map(w => `<span class="w"><span>${w.replace('&', '&amp;')}</span></span>`).join(' '); });
  gsap.set('.revs blockquote.on .w>span', { yPercent: 110 });
  ScrollTrigger.create({ trigger: '.revs', start: 'top 62%', once: true, onEnter: () => review(0) });

  const gi = $('.giant'); gi.innerHTML = [...gi.textContent].map(c => `<span>${c === ' ' ? '&nbsp;' : c}</span>`).join('');
  gsap.from('.giant span', { yPercent: 105, stagger: .05, ease: 'power2.out', scrollTrigger: { trigger: 'footer', start: 'top 92%', end: 'bottom bottom', scrub: .6 } });

  document.fonts.ready.then(() => ScrollTrigger.refresh());
  addEventListener('load', () => ScrollTrigger.refresh());
})();
