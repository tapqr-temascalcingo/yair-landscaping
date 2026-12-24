/* ---------- Settings you may need to change ---------- */
const SITE = {
  // Where quote requests are sent (Formspree, your own API...). It must accept a JSON POST.
  // While it is empty, the form prepares a text or email for the visitor to send.
  formEndpoint: '',
  phone: '+12052033712',
  whatsapp: '12052033712', // country code + number, digits only
  email: 'Yairlandscaping1@gmail.com',
  // Ad tags from the previous site. They only load on the real domain.
  liveHosts: ['yairlandscaping.com', 'www.yairlandscaping.com'],
  gtm: 'GTM-PZKP3V48',
  googleAds: 'AW-16503099411',
  openaiPixel: 'D9MAA5Be8THBz3ic18x5AC',
};
const PRICES = {
  straw: { service: 'Pine Straw Installation', unit: 'roll', start: 10, step: 1, max: 2000, presets: [10, 25, 50, 100], ask: 'How many rolls?', low: 24, high: 24 },
  mulch: { service: 'Mulch Installation', unit: 'yard', start: 3, step: 1, max: 2000, presets: [3, 5, 10, 20], ask: 'How many yards?', low: 115, high: 115 },
  turf: { service: 'Synthetic Turf', unit: 'sq ft', start: 500, step: 50, max: 1000000, presets: [250, 500, 1000, 2500], ask: 'How many square feet?',
    types: { 'Residential': [14, 16], 'Commercial': [20, 20] } },
  wash: { service: 'Pressure Washing', unit: 'sq ft', start: 1000, step: 100, max: 1000000, presets: [500, 1000, 2500, 5000], ask: 'How many square feet?',
    types: { 'Standard wash': [0.15, 0.30], 'Chemical wash': [0.30, 0.60] } },
};

/* ---------- Ad tags ---------- */
if (SITE.liveHosts.includes(location.hostname)) {
  const load = src => { const s = document.createElement('script'); s.async = true; s.src = src; document.head.append(s); };
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  gtag('js', new Date());
  gtag('config', SITE.googleAds);
  load('https://www.googletagmanager.com/gtm.js?id=' + SITE.gtm);
  load('https://www.googletagmanager.com/gtag/js?id=' + SITE.googleAds);
  window.oaiq = function () { window.oaiq.q.push(arguments); };
  window.oaiq.q = [];
  load('https://bzrcdn.openai.com/sdk/oaiq.min.js');
  oaiq('init', { pixelId: SITE.openaiPixel });
}
function trackLead() {
  if (window.oaiq) oaiq('measure', 'lead_created', { type: 'customer_action' });
  if (window.dataLayer) dataLayer.push({ event: 'lead_created' });
}

/* ---------- Estimate ---------- */
const est = document.getElementById('estimator');
if (est) {
  const $ = id => document.getElementById(id);
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const rate = n => '$' + (n < 1 ? n.toFixed(2) : n);
  const chips = (name, items, on) => items.map(([v, t]) =>
    `<label><input type="radio" name="${name}" value="${v}"${v == on ? ' checked' : ''}><span>${t}</span></label>`).join('');
  let p, type, summary = '';

  const shown = { lo: 240, hi: 240 };
  function showPrice(lo, hi) {
    const paint = () => { $('price').textContent = lo === hi ? money(shown.lo) : `${money(shown.lo)} – ${money(shown.hi)}`; };
    if (window.gsap && document.documentElement.classList.contains('fx')) gsap.to(shown, { lo, hi, duration: .9, ease: 'power3.out', overwrite: true, onUpdate: paint, onComplete: paint });
    else { Object.assign(shown, { lo, hi }); paint(); }
  }

  function choose(key) {
    p = PRICES[key];
    type = p.types ? Object.keys(p.types)[0] : null;
    $('typeBox').hidden = !p.types;
    $('types').innerHTML = p.types ? chips('type', Object.keys(p.types).map(t => [t, t]), type) : '';
    $('ask').textContent = p.ask;
    $('qty').value = p.start;
    update();
  }
  function update() {
    const n = Math.max(1, Math.min(p.max, parseInt($('qty').value, 10) || 1));
    const [lo, hi] = p.types ? p.types[type] : [p.low, p.high];
    const unit = p.unit === 'sq ft' ? p.unit : p.unit + (n === 1 ? '' : 's');
    const total = lo === hi ? money(n * lo) : `${money(n * lo)} – ${money(n * hi)}`;
    $('presets').innerHTML = chips('preset', p.presets.map(x => [x, x.toLocaleString('en-US')]), n);
    $('price').classList.toggle('range', lo !== hi);
    showPrice(n * lo, n * hi);
    $('math').textContent = `${n.toLocaleString('en-US')} ${unit} at ${lo === hi ? rate(lo) : rate(lo) + '–' + rate(hi)} per ${p.unit}, installed`.replace(p.service === 'Pressure Washing' ? ', installed' : '\0', '');
    summary = `Estimate from the website: ${type ? type + ', ' : ''}${n.toLocaleString('en-US')} ${unit}, ${total}`;
  }
  est.addEventListener('change', e => {
    if (e.target.name === 'svc') choose(e.target.value);
    if (e.target.name === 'type') { type = e.target.value; update(); }
    if (e.target.name === 'preset') {
      const v = e.target.value;
      $('qty').value = v; update();
      est.querySelector(`[name=preset][value="${v}"]`).focus();
    }
    if (e.target.id === 'qty') { $('qty').value = Math.max(1, Math.min(p.max, parseInt($('qty').value, 10) || 1)); update(); }
  });
  $('qty').addEventListener('input', update);
  const bump = d => { $('qty').value = Math.max(1, Math.min(p.max, (parseInt($('qty').value, 10) || 0) + d * p.step)); update(); };
  $('less').addEventListener('click', () => bump(-1));
  $('plus').addEventListener('click', () => bump(1));
  $('useEstimate').addEventListener('click', () => {
    $('service').value = p.service;
    const kept = $('message').value.split('\n').filter(l => l && !l.startsWith('Estimate from the website:'));
    $('message').value = [...kept, summary].join('\n');
  });
  choose('straw');
}

/* ---------- Links such as index.html?service=Concrete#contact pick the service ---------- */
const form = document.getElementById('lead-form');
const pick = service => { if ([...form.service.options].some(o => o.value === service)) form.service.value = service; };
if (form) {
  const wanted = new URLSearchParams(location.search).get('service');
  if (wanted) pick(wanted);
  document.querySelectorAll('[data-service]').forEach(a => a.addEventListener('click', () => pick(a.dataset.service)));

  const done = document.getElementById('done'), err = document.getElementById('err');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    err.hidden = true;
    const lead = Object.fromEntries(new FormData(form));
    lead.name = lead.name.trim(); lead.phone = lead.phone.trim(); lead.message = lead.message.trim();
    if (!lead.name || lead.phone.replace(/\D/g, '').length < 10) {
      err.textContent = 'Add your name and a 10-digit phone number so we can call you back.';
      err.hidden = false;
      (lead.name ? form.phone : form.name).focus();
      return;
    }
    const text = `Hi, I'd like a free quote.\nName: ${lead.name}\nPhone: ${lead.phone}\nService: ${lead.service}` + (lead.message ? `\n${lead.message}` : '');
    if (SITE.formEndpoint) {
      const b = form.querySelector('button');
      b.disabled = true; b.textContent = 'Sending…';
      try {
        const r = await fetch(SITE.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(lead) });
        if (!r.ok) throw new Error(r.status);
        trackLead();
        document.getElementById('doneTitle').textContent = 'Request received';
        document.getElementById('doneText').textContent = 'Most quotes go out within 1–2 hours. We’ll call or text you at ' + lead.phone + '.';
        document.getElementById('sendRow').hidden = true;
      } catch (x) {
        err.textContent = 'Your request didn’t go through. Try again, or call (205) 203-3712.';
        err.hidden = false;
        return;
      } finally { b.disabled = false; b.textContent = 'Request a free quote'; }
    } else {
      document.getElementById('sendWhats').href = `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(text)}`;
      document.getElementById('sendText').href = `sms:${SITE.phone}?&body=${encodeURIComponent(text)}`;
      document.getElementById('sendMail').href = `mailto:${SITE.email}?subject=${encodeURIComponent('Quote request: ' + lead.service)}&body=${encodeURIComponent(text)}`;
    }
    document.getElementById('recap').textContent = text;
    form.hidden = true; done.hidden = false;
    document.getElementById('doneTitle').focus();
  });
  ['sendWhats', 'sendText', 'sendMail'].forEach(id => document.getElementById(id).addEventListener('click', trackLead));
  document.getElementById('edit').addEventListener('click', () => { done.hidden = true; form.hidden = false; form.name.focus(); });
}
document.querySelectorAll('.year').forEach(y => { y.textContent = new Date().getFullYear(); });
