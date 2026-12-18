document.title = `${DISTRICT} ${YEAR} · Distribution of preferences`;
document.querySelector('header h1').textContent = DISTRICT;
document.querySelector('header p').textContent = `${YEAR} Victorian state election · Legislative Assembly · Distribution of preferences`;
document.querySelector('#formal').textContent = FORMAL.toLocaleString('en-AU');
document.querySelector('#majority').textContent = MAJORITY.toLocaleString('en-AU');
document.querySelector('#informal').textContent = INFORMAL.toLocaleString('en-AU');
document.querySelector('#turnout').textContent = TURNOUT;
document.querySelector('#source').href = SOURCE;
document.querySelector('#source').textContent = `${DISTRICT} District distribution of preferences`;

const IDS = Object.keys(C);
const LAST = STEPS.length;

/* =========================== STATES =========================== */
const sum = a => a.reduce((s, x) => s + x, 0);
const total = (s, id) => sum(s.segs[id].map(x => x.v));

const states = (() => {
  const s0 = { segs: {}, excluded: [] };
  IDS.forEach(id => s0.segs[id] = [{ from: id, v: C[id].fp }]);
  const out = [s0];
  STEPS.forEach((st, i) => {
    const prev = out[out.length - 1];
    const moved = sum(Object.values(st.to));
    console.assert(moved === total(prev, st.out), `step ${i}: transfer ${moved} != ${total(prev, st.out)}`);
    const segs = {};
    IDS.forEach(id => segs[id] = prev.segs[id].map(x => ({ ...x })));
    segs[st.out] = [];
    Object.entries(st.to).forEach(([id, v]) => segs[id].push({ from: st.out, v }));
    out.push({ segs, excluded: [...prev.excluded, st.out] });
  });
  out.forEach(s => console.assert(sum(IDS.map(id => total(s, id))) === FORMAL, 'formal total mismatch'));
  return out;
})();

function order(s) {
  const live = IDS.filter(id => !s.excluded.includes(id)).sort((a, b) => total(s, b) - total(s, a));
  return [...live, ...[...s.excluded].reverse()];
}

/* =========================== HELPERS =========================== */
const fmt = n => Math.round(n).toLocaleString('en-AU');
const pct = n => (n / FORMAL * 100).toFixed(1) + '%';
const tint = (hex, a = .42) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
const $ = s => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const svgEl = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

const ROW_H = 56, GAP = 6, TOP = 24;
let speed = 1;

/* =========================== BUILD DOM =========================== */
const board = $('#board'), bgLayer = $('#bgLayer'), fgLayer = $('#fgLayer'), svg = $('#flows'), panel = $('#panel');
board.style.height = (TOP + IDS.length * (ROW_H + GAP)) + 'px';

const rows = {};
IDS.forEach(id => {
  const c = C[id];
  const bg = el('div', 'rowbg');
  bg.style.setProperty('--pc', c.color);
  const bar = el('div', 'bar'), segs = el('div', 'segs');
  bar.appendChild(segs); bg.appendChild(bar);
  const fg = el('div', 'rowfg', `
    <div class="who">
      <div class="party">${c.party}${c.mp ? ' <span class="mp">MP</span>' : ''}
        <span class="badge ex">Excluded</span><span class="badge el">Elected ✓</span></div>
      <div class="name">${c.name}</div>
    </div>
    <div class="nums"><div class="pct"></div><div class="raw"></div></div>`);
  fg.style.setProperty('--pc', c.color);
  bgLayer.appendChild(bg); fgLayer.appendChild(fg);
  rows[id] = { bg, fg, bar, segs, pctEl: fg.querySelector('.pct'), rawEl: fg.querySelector('.raw'), segTotal: 0, shown: 0, tween: 0 };
});

// majority line
const majX = `calc(4px + (100% - 4px) * ${MAJORITY / SCALE})`;
const majLine = el('div', 'majline'); majLine.style.left = majX;
const majLabel = el('div', 'majlabel', `Majority ${fmt(MAJORITY)}`); majLabel.style.left = majX;
$('#majLayer').append(majLine, majLabel);

// timeline
const tl = $('#timeline');
const tlButtons = [];
for (let k = 0; k <= LAST; k++) {
  const b = el('button');
  if (k === 0) b.innerHTML = `<span class="n">1</span> First preferences`;
  else {
    const c = C[STEPS[k - 1].out];
    b.innerHTML = `<span class="n">${k + 1}</span><span class="dot" style="background:${c.color}"></span>${c.short}`;
  }
  b.title = k === 0 ? 'First preference count' : `Count ${k + 1}: ${C[STEPS[k - 1].out].short} excluded`;
  b.onclick = () => { cancel(); renderState(k); };
  tl.appendChild(b); tlButtons.push(b);
}

/* =========================== RENDER =========================== */
function setY(id, i) {
  const t = `translateY(${TOP + i * (ROW_H + GAP)}px)`;
  rows[id].bg.style.transform = t; rows[id].fg.style.transform = t;
}

function renderSegs(id, segs) {
  const r = rows[id];
  r.segs.innerHTML = '';
  let cum = 0;
  segs.forEach(s => {
    const d = el('div', 'seg');
    d.style.left = (cum / SCALE * 100) + '%';
    d.style.width = (s.v / SCALE * 100) + '%';
    d.style.background = tint(C[s.from].color);
    d.title = s.from === id ? `${fmt(s.v)} first preferences` : `${fmt(s.v)} from ${C[s.from].party}`;
    r.segs.appendChild(d);
    cum += s.v;
  });
  r.segTotal = cum;
  r.segs.style.clipPath = 'inset(0 0% 0 0)';
}

function growSeg(id, from, v) {
  const r = rows[id];
  const d = el('div', 'seg');
  d.style.left = (r.segTotal / SCALE * 100) + '%';
  d.style.width = '0%';
  d.style.background = tint(C[from].color);
  d.title = `${fmt(v)} from ${C[from].party}`;
  r.segs.appendChild(d);
  d.getBoundingClientRect();           // force layout so the width transitions
  d.style.width = (v / SCALE * 100) + '%';
  r.segTotal += v;
}

function showNum(id, v) {
  const r = rows[id];
  r.shown = v;
  r.pctEl.textContent = pct(v);
  r.rawEl.textContent = fmt(v);
}
function showExcluded(id, count) {
  const r = rows[id];
  r.tween++;
  r.pctEl.textContent = '–';
  r.rawEl.textContent = `out at count ${count}`;
}
function tweenNum(id, to, dur) {
  const r = rows[id], from = r.shown, t0 = performance.now(), my = ++r.tween;
  dur /= speed;
  const tick = now => {
    if (r.tween !== my) return;
    const t = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - t, 3);
    showNum(id, from + (to - from) * e);
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

let cur = 0;

function renderState(k) {
  clearOverlay();
  cur = k;
  const s = states[k], ord = order(s);
  IDS.forEach(id => {
    const r = rows[id];
    setY(id, ord.indexOf(id));
    const ex = s.excluded.indexOf(id);
    [r.bg, r.fg].forEach(e => {
      e.classList.remove('excluding');
      e.classList.toggle('excluded', ex >= 0);
      e.classList.toggle('elected', k === LAST && id === WINNER);
    });
    renderSegs(id, s.segs[id]);
    r.tween++;
    if (ex >= 0) showExcluded(id, ex + 2); else showNum(id, total(s, id));
  });
  updateCaption(k, false);
  updateTimeline(k);
  updateButtons();
}

function updateTimeline(k) {
  tlButtons.forEach((b, i) => { b.classList.toggle('active', i === k); b.classList.toggle('done', i < k); });
}

/* =========================== CAPTION =========================== */
function updateCaption(k, pending) {
  if (k === 0) {
    const ord = order(states[0]);
    panel.innerHTML = `
      <div class="count">Count 1 of ${LAST + 1}</div>
      <h2>First preferences</h2>
      <p>To win, a candidate needs an absolute majority: <b>${fmt(MAJORITY)}</b> of the ${fmt(FORMAL)} formal votes.
      ${C[ord[0]].name} (${C[ord[0]].party}) leads with ${pct(C[ord[0]].fp)}${C[ord[0]].fp >= MAJORITY ? ', already a majority.' : ', short of a majority.'}</p>
      <p>The candidate with the fewest votes is excluded, and each ballot moves to the next continuing candidate
      the voter numbered. The VEC continues the distribution until two candidates remain, even if a candidate has already reached a majority.</p>
      <ul class="flowlist">${ord.map(id => `
        <li><span class="dest"><span class="dot" style="background:${C[id].color}"></span>${C[id].short} <span class="share">${C[id].party}</span></span>
        <span class="v">${fmt(C[id].fp)}</span>
        <span class="track"><span class="fill" style="width:${C[id].fp / C[ord[0]].fp * 100}%;background:${C[id].color}"></span></span></li>`).join('')}
      </ul>`;
    return;
  }
  const st = STEPS[k - 1], c = C[st.out];
  const moved = sum(Object.values(st.to));
  const dests = Object.entries(st.to).sort((a, b) => b[1] - a[1]);
  const max = dests[0][1];
  let html = `
    <div class="count">Count ${k + 1} of ${LAST + 1}</div>
    <h2><span class="dot" style="background:${c.color};width:12px;height:12px"></span> ${c.short} excluded</h2>
    <p><b>${c.name}</b> (${c.party}) has the fewest votes and is excluded.
    ${k > 1 ? `That includes votes ${c.short} picked up from earlier exclusions. ` : ''}
    All <b>${fmt(moved)}</b> ballots now move to each voter's next preference:</p>
    <ul class="flowlist">${dests.map(([id, v]) => `
      <li data-id="${id}" class="${pending ? 'wait' : ''}">
        <span class="dest"><span class="dot" style="background:${C[id].color}"></span>${C[id].short} <span class="share">${C[id].party}</span></span>
        <span class="v">+${fmt(v)}<span class="share">${(v / moved * 100).toFixed(1)}%</span></span>
        <span class="track"><span class="fill" style="width:${v / max * 100}%;background:${c.color}"></span></span>
      </li>`).join('')}
    </ul>`;
  if (k === LAST && !pending) {
    const fin = states[LAST], loser = IDS.find(id => id !== WINNER && !fin.excluded.includes(id));
    const winner = C[WINNER], runner = C[loser], w = total(fin, WINNER), l = total(fin, loser);
    html += `
      <div class="result">
        <p><b>${winner.name} is elected</b> with ${fmt(w)} votes, ${fmt(w - MAJORITY)} above the majority. ${winner.short} started on ${fmt(winner.fp)} first preferences and gained ${fmt(w - winner.fp)} through preferences.</p>
        <div class="tcp-head">After preferences</div>
        <div class="tcp-wrap">
          <span class="tcp-pct" style="color:${winner.color}">${pct(w)}</span>
          <div class="tcp-col"><div class="tcp-bar"><div style="width:${w / FORMAL * 100}%;background:${winner.color}"></div><div style="flex:1;background:${runner.color}"></div></div><div class="tcp-mid"></div></div>
          <span class="tcp-pct" style="color:${runner.color}">${pct(l)}</span>
        </div>
        <div class="tcp-names"><span>${winner.short} <span style="color:var(--muted)">${winner.party}</span></span><span>${runner.short} <span style="color:var(--muted)">${runner.party}</span></span></div>
      </div>`;
  }
  panel.innerHTML = html;
}

/* =========================== ANIMATION =========================== */
let runToken = 0, busy = false, playing = false, animTarget = 0;
const anims = [];

const wait = (ms, token) => new Promise((res, rej) =>
  setTimeout(() => token === runToken ? res() : rej('cancel'), ms / speed));

function clearOverlay() {
  anims.splice(0).forEach(a => { try { a.cancel(); } catch (e) {} });
  svg.innerHTML = '';
  fgLayer.querySelectorAll('.pop').forEach(p => p.remove());
}

function cancel() {
  runToken++;
  busy = false; playing = false;
  clearOverlay();
  updateButtons();
}

function pop(x, y, text, color, token) {
  const p = el('div', 'pop', text);
  p.style.left = x + 'px'; p.style.top = y + 'px';
  p.style.setProperty('--pc', color);
  fgLayer.appendChild(p);
  setTimeout(() => p.classList.add('out'), 1700 / speed);
  setTimeout(() => p.remove(), 2300 / speed);
}

async function animateStep(k, token) {
  const st = STEPS[k], prev = states[k], next = states[k + 1];
  const out = st.out, R = rows[out], color = C[out].color;

  // 1. announce: highlight the candidate being excluded
  updateCaption(k + 1, true);
  updateTimeline(k + 1);
  R.bg.classList.add('excluding'); R.fg.classList.add('excluding');
  await wait(1100, token);

  // 2. geometry (rows are at rest now)
  const B = board.getBoundingClientRect();
  svg.setAttribute('width', B.width); svg.setAttribute('height', B.height);
  const sb = R.bar.getBoundingClientRect();
  const srcTotal = total(prev, out);
  const xs = sb.left - B.left + sb.width * srcTotal / SCALE;
  const bundle = sb.height * 0.74;
  let cy = sb.top - B.top + (sb.height - bundle) / 2;
  const prevOrder = order(prev);
  const strands = prevOrder.filter(id => st.to[id]).map(id => {
    const v = st.to[id], share = bundle * v / srcTotal;
    const s = { id, v, th: Math.max(2, share), ys: cy + share / 2 };
    cy += share;
    return s;
  });

  // 3. send each bundle of votes along its own ribbon, top destination first
  let remaining = srcTotal;
  await Promise.all(strands.map((s, i) => (async () => {
    await wait(i * 420, token);
    const T = rows[s.id], tb = T.bar.getBoundingClientRect();
    const before = T.segTotal;
    const xt = tb.left - B.left + tb.width * before / SCALE;
    const yt = tb.top - B.top + tb.height / 2;
    const a = 46 + Math.abs(yt - s.ys) * 0.32;
    const path = svgEl('path', {
      d: `M${xs},${s.ys} C${xs + a},${s.ys} ${xt + a},${yt} ${xt},${yt}`,
      stroke: color, 'stroke-width': s.th, fill: 'none', 'stroke-opacity': .6, 'stroke-linecap': 'butt',
    });
    svg.appendChild(path);
    const L = path.getTotalLength();
    path.style.strokeDasharray = `${L} ${L}`;
    path.style.strokeDashoffset = L;

    remaining -= s.v;
    R.segs.style.clipPath = `inset(0 ${100 - remaining / SCALE * 100}% 0 0)`;
    tweenNum(out, remaining, 900);

    const an = path.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }],
      { duration: 1050 / speed, easing: 'cubic-bezier(.45,0,.3,1)', fill: 'forwards' });
    anims.push(an);
    await wait(1050, token);

    // landed
    growSeg(s.id, out, s.v);
    tweenNum(s.id, before + s.v, 700);
    pop(tb.left - B.left + tb.width * (before + s.v) / SCALE, tb.top - B.top, '+' + fmt(s.v), color, token);
    const li = panel.querySelector(`li[data-id="${s.id}"]`);
    if (li) li.classList.remove('wait');
  })()));

  // 4. tidy up: fade ribbons, retire the excluded candidate, re-rank
  await wait(650, token);
  svg.querySelectorAll('path').forEach(p => anims.push(p.animate([{ opacity: 1 }, { opacity: 0 }],
    { duration: 500 / speed, fill: 'forwards' })));
  R.bg.classList.remove('excluding'); R.fg.classList.remove('excluding');
  R.bg.classList.add('excluded'); R.fg.classList.add('excluded');
  showExcluded(out, k + 2);
  const nord = order(next);
  IDS.forEach(id => setY(id, nord.indexOf(id)));
  if (k + 1 === LAST) {
    rows[WINNER].bg.classList.add('elected'); rows[WINNER].fg.classList.add('elected');
  }
  await wait(900, token);
}

async function run() {
  const token = ++runToken;
  busy = true; updateButtons();
  try {
    while (cur < LAST) {
      animTarget = cur + 1;
      await animateStep(cur, token);
      renderState(cur + 1);
      busy = true; updateButtons();
      if (!playing || cur >= LAST) break;
      await wait(1200, token);
      if (!playing) break;
    }
  } catch (e) {
    if (e !== 'cancel') throw e;
    return;
  }
  busy = false; playing = false; updateButtons();
}

/* =========================== CONTROLS =========================== */
const playBtn = $('#play');
function updateButtons() {
  playBtn.textContent = playing ? '❚❚ Pause' : (busy ? '▶ Play' : (cur === LAST ? '↻ Replay' : '▶ Play'));
  $('#prev').disabled = cur === 0 && !busy;
  $('#next').disabled = cur === LAST && !busy;
}

function togglePlay() {
  if (playing) { playing = false; updateButtons(); return; }   // finishes the current count, then stops
  playing = true;
  if (busy) { updateButtons(); return; }
  if (cur === LAST) renderState(0);
  playing = true;
  run();
}
function nextStep() {
  if (busy) { const t = animTarget; cancel(); renderState(t); return; }
  if (cur < LAST) { playing = false; run(); }
}
function prevStep() {
  const t = busy ? cur : Math.max(0, cur - 1);
  cancel(); renderState(t);
}

playBtn.onclick = togglePlay;
$('#next').onclick = nextStep;
$('#prev').onclick = prevStep;
$('#restart').onclick = () => { cancel(); renderState(0); };
$('#speed').onchange = e => {
  speed = parseFloat(e.target.value);
  document.documentElement.style.setProperty('--spd', speed);
};
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'SELECT') return;
  if (e.key === ' ') { e.preventDefault(); togglePlay(); }
  else if (e.key === 'ArrowRight') nextStep();
  else if (e.key === 'ArrowLeft') prevStep();
  else if (e.key === 'Home') { cancel(); renderState(0); }
});
let rz;
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (!busy) renderState(cur); }, 150); });

renderState(0);
setTimeout(() => { if (!busy && cur === 0) togglePlay(); }, 1500);
