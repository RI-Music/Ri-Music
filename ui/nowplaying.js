// RI Music Now Playing: Default / Vinyl / Poster skins, vinyl finishes, queue with Familiar & Discovery autoplay.
// Design ideas follow ReChord (GPL-3.0): this is a fresh HTML/CSS/JS implementation, no code copied.
(() => {
const st = $('#stage'), qd = $('#queue');
const NP0 = { skin: 'vinyl', fin: 'marbled', col: 'art', custom: '#7c3aed', auto: true, mode: 'taste' };
const N = () => { if (!S.np) S.np = {}; for (const k in NP0) if (!(k in S.np)) S.np[k] = NP0[k]; return S.np; };
const FROM = { ytmusic: 'YouTube Music', youtube: 'YouTube', spotify: 'Spotify', soundcloud: 'SoundCloud', local: 'Local files', subsonic: 'Navidrome', jellyfin: 'Jellyfin', plex: 'Plex', radio: 'Live radio' };
const open = () => !st.classList.contains('hidden');
const logm = m => invoke('log', { msg: String(m) }).catch(() => {});

/* ---------- skins + record ---------- */
const FINS = [['plain', 'Plain'], ['translucent', 'Clear'], ['smoked', 'Smoked'], ['marbled', 'Marbled'], ['swirl', 'Swirl'], ['galaxy', 'Galaxy'], ['splatter', 'Splatter'], ['split', 'Split'], ['shimmer', 'Shimmer'], ['gold', 'Gold'], ['picture', 'Picture']];
function recColor() { const n = N(); return n.col === 'black' ? '#15161a' : n.col === 'custom' ? n.custom : 'var(--c1)'; }
window.NPX = { N: () => N(), applySkin: () => applySkin(), FINS, renderQueue: () => renderQueue() };
function applySkin() {
  const n = N(); st.dataset.skin = n.skin; st.style.setProperty('--rec', recColor()); $('#record').dataset.fin = n.fin;
  $('#npAuto').classList.toggle('on', n.auto); $('#qAutoSw').classList.toggle('on', n.auto);
  qd.querySelectorAll('.q-seg button').forEach(b => b.classList.toggle('on', b.dataset.m === n.mode));
  $('#qAutoSub').textContent = n.mode === 'discovery' ? 'Similar music, selected to play next' : 'More of what you already love';
  layoutArc(); arm(true);
}

/* ---------- track + state painting ---------- */
function paint(t) {
  if (!t) return; const art = t.thumb || 'ri.png';
  $('#npArt').src = art; $('#posterArt').src = art; $('#record').style.setProperty('--art', `url('${art}')`);
  $('#stFrom').textContent = 'Playing from ' + (FROM[t.source] || 'your library'); $('#npLine').textContent = ''; $('#npUpH').textContent = 'Up next'; heart(); renderUp();
  $('#npQn').textContent = Math.max(0, queue.length - qi - 1) || ''; if (qd.classList.contains('open')) renderQueue();
}
const heart = () => setHeart($('#npHeart'), !!cur && S.liked.includes(cur.id));
function renderUp() {
  const up = queue.slice(qi + 1, qi + 4), L = $('#npUpList');
  L.innerHTML = up.length ? up.map((t, i) => `<div class="upi" data-i="${qi + 1 + i}"><img loading="lazy" src="${esc(t.thumb || 'ri.png')}" onerror="this.src='ri.png'"><div><b>${esc(t.title)}</b><span>${esc(t.artist)}</span></div></div>`).join('') : '<div class="q-empty">Nothing queued yet. AutoPlay will pick similar songs.</div>';
  L.querySelectorAll('.upi').forEach(el => el.onclick = () => { qi = +el.dataset.i; playCurrent(); });
}
function setLyrState(r) { if (cur) $('#npUpH').textContent = (r.synced || r.plain) ? 'Up next' : 'No lyrics exist for this song · Up next'; }
new MutationObserver(heart).observe($('#likeBtn'), { attributes: true, attributeFilter: ['class'] });
hooks.onBegin.push(paint);
$('#npPlay').innerHTML = I.play;
hooks.onState.push(p => { $('#npPlay').innerHTML = p.paused ? I.play : I.pause; st.classList.toggle('playing', !p.paused); arm(true); });
hooks.onBegin.push(t => { lyricsFor(t).then(r => { if (cur === t) setLyrState(r); }); setTimeout(() => arm(true), 500); });
let lastArm = 0;
hooks.onTime.push((p, ct, d) => {
  if (!open() || !d) return; const k = ct / d;
  if (!npSeeking) { $('#npSeek').value = k * 1000; $('#npFill').style.width = k * 100 + '%'; }
  $('#npCur').textContent = fmt(ct); $('#npDur').textContent = fmt(d); $('#arcCur').textContent = fmt(ct); $('#arcDur').textContent = fmt(d);
  if (arcLen) { $('#arcProg').style.strokeDashoffset = arcLen * (1 - k); }
  const now = performance.now(); if (now - lastArm > 900) { lastArm = now; arm(); }
});
const fillR = el => el.style.setProperty('--p', (el.value - el.min) / (el.max - el.min) * 100 + '%');

/* ---------- poster arc ---------- */
let arcLen = 0;
function layoutArc() {
  const v = $('.v-poster'); if (!v || st.dataset.skin !== 'poster') return; const w = v.clientWidth, h = v.clientHeight; if (!w || !h) return;
  const r = .72 * Math.sqrt((w * w + h * h) / 2), x0f = rr => Math.sqrt(Math.max(rr * rr - (h / 2) * (h / 2), 0));
  const svg = $('#arcSvg'); svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  const ra = r + 8, x0 = x0f(ra), rt = r + 24, x1 = x0f(rt);
  const d = `M ${x0} ${h} A ${ra} ${ra} 0 0 0 ${x0} 0`; $('#arcTrack').setAttribute('d', d); $('#arcProg').setAttribute('d', d);
  $('#arcTicks').setAttribute('d', `M ${x1} ${h} A ${rt} ${rt} 0 0 0 ${x1} 0`);
  arcLen = $('#arcProg').getTotalLength(); const pr = $('#arcProg').style; pr.strokeDasharray = arcLen; pr.strokeDashoffset = arcLen;
  $('#arcCur').style.left = Math.max(x0 - 62, 8) + 'px'; $('#arcDur').style.left = Math.max(x0 - 62, 8) + 'px';
}
new ResizeObserver(() => layoutArc()).observe($('#npVisual'));

/* ---------- tonearm: the needle travels inwards as the song plays. Stopped, the arm rests beside the record.
   Click it to play or pause; drag it over the record to move through the song. ---------- */
const armEl = $('.tonearm'), AX = 930, AY = 90, ARM = 560, FAR = Math.hypot(AX - 500, AY - 500), TO_MID = Math.atan2(500 - AY, 500 - AX) * 180 / Math.PI;
const OUT = 405, IN = 205, PARK = -13;                                    // first groove, last groove (on a 1000 wide deck), and the resting angle
const degFor = r => TO_MID - Math.acos((FAR * FAR + ARM * ARM - r * r) / (2 * FAR * ARM)) * 180 / Math.PI - 90;
let armDeg = -999, armPlaying = null, armDrag = null;
function setArm(deg) { armDeg = deg; armEl.style.setProperty('--arm', deg.toFixed(2) + 'deg'); }
function arm(force) {
  if (armDrag?.moved) return; const p = au(), k = finiteDur(p) ? Math.min(1, Math.max(0, p.currentTime / p.duration)) : 0, down = !p.paused && !!cur, deg = down ? degFor(OUT - (OUT - IN) * k) : PARK;
  if (armPlaying !== down) { armPlaying = down; armEl.classList.toggle('down', down); armEl.classList.add('swing'); clearTimeout(arm.t); arm.t = setTimeout(() => armEl.classList.remove('swing'), 1000); }   // glides over when it lifts or lands
  else if (!force && Math.abs(deg - armDeg) < .06) return;                 // in between it creeps in tiny steps, which costs nothing
  setArm(deg);
}
const armAngle = e => { const b = armEl.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 1000 - AX, y = (e.clientY - b.top) / b.height * 1000 - AY; return Math.atan2(y, x) * 180 / Math.PI - 90; };
const armK = deg => { const a = (TO_MID - 90 - deg) * Math.PI / 180, r = Math.sqrt(Math.max(0, FAR * FAR + ARM * ARM - 2 * FAR * ARM * Math.cos(a))); return (OUT - r) / (OUT - IN); };
const armG = $('#armG');
armG.addEventListener('pointerdown', e => { if (e.button) return; e.stopPropagation(); armDrag = { from: armAngle(e), deg: armDeg, x: e.clientX, y: e.clientY, moved: false }; try { armG.setPointerCapture(e.pointerId); } catch {} });
armG.addEventListener('pointermove', e => {
  if (!armDrag) return; if (!armDrag.moved && Math.hypot(e.clientX - armDrag.x, e.clientY - armDrag.y) < 5) return; if (!finiteDur(au())) return;
  armDrag.moved = true; armEl.classList.add('held'); const deg = Math.max(PARK, Math.min(degFor(IN), armDrag.deg + armAngle(e) - armDrag.from)); setArm(deg); armDrag.k = armK(deg);
  say(armDrag.k < -.04 ? 'Stop' : fmt(Math.max(0, Math.min(1, armDrag.k)) * au().duration));
});
const armUp = ok => { const d = armDrag; armDrag = null; armEl.classList.remove('held'); if (!d || !ok) return arm(true); if (!d.moved) return toggle();
  if (d.k < -.04) { if (!au().paused) toggle(); return arm(true); }        // put back on its rest
  au().currentTime = Math.max(0, Math.min(.995, d.k)) * au().duration; if (au().paused) toggle(); setTimeout(() => arm(true), 60); };
armG.addEventListener('pointerup', () => armUp(true)); armG.addEventListener('pointercancel', () => armUp(false)); armG.addEventListener('click', e => e.stopPropagation());

/* ---------- controls ---------- */
$('#npPlay').onclick = () => toggle(); $('#npPrev').onclick = () => prev(); $('#npNext').onclick = () => next();
$('#npHeart').onclick = () => $('#likeBtn').click(); $('#npShuffle').onclick = e => { $('#shuffleBtn').click(); e.currentTarget.classList.toggle('on', shuffle); };
$('#npRepeat').onclick = e => { $('#repeatBtn').click(); e.currentTarget.classList.toggle('on', repeat); };
$('#npClose').onclick = () => { if (open()) toggleStage(); };
new MutationObserver(() => document.body.classList.toggle('np-open', open())).observe(st, { attributes: true, attributeFilter: ['class'] });

/* ---------- the record is a controller: drag it to scrub, double-click a side to jump 10 seconds ---------- */
const rec = $('#record'), bubble = $('#seekBubble'); let scrub = null;
function say(txt) { bubble.textContent = txt; bubble.classList.add('show'); clearTimeout(say.t); say.t = setTimeout(() => bubble.classList.remove('show'), 750); }
function spinRec(dir) { try { rec.animate([{ transform: 'rotate(0deg)' }, { transform: `rotate(${dir * 300}deg)` }], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)', composite: 'add' }); } catch {} }
function skipBy(sec) { const a = au(); if (!finiteDur(a)) return; a.currentTime = Math.max(0, Math.min(a.duration, a.currentTime + sec)); spinRec(sec > 0 ? 1 : -1); say((sec > 0 ? '+' : '−') + Math.abs(sec) + 's'); }
rec.addEventListener('pointerdown', e => {
  const a = au(); if (!finiteDur(a) || e.button) return; const r = rec.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  scrub = { cx, cy, last: Math.atan2(e.clientY - cy, e.clientX - cx), turn: 0, rot: 0, base: a.currentTime, t: a.currentTime, lt: 0, moved: false }; try { rec.setPointerCapture(e.pointerId); } catch {} rec.classList.add('scrub');
});
rec.addEventListener('pointermove', e => {
  if (!scrub) return; const ang = Math.atan2(e.clientY - scrub.cy, e.clientX - scrub.cx); let d = ang - scrub.last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
  scrub.last = ang; scrub.turn += d; scrub.rot += d * 180 / Math.PI; if (Math.abs(scrub.turn) > .06) scrub.moved = true; rec.style.transform = `rotate(${scrub.rot}deg)`;
  scrub.t = Math.max(0, Math.min(au().duration || 0, scrub.base + scrub.turn / (2 * Math.PI) * 12));   // one full turn = 12 seconds
  const dd = Math.round(scrub.t - scrub.base); say(fmt(scrub.t) + '  ' + (dd >= 0 ? '+' : '−') + Math.abs(dd) + 's');
  const now = performance.now(); if (now - scrub.lt > 140) { au().currentTime = scrub.t; scrub.lt = now; }
});
const endScrub = () => { if (!scrub) return; if (scrub.moved) au().currentTime = scrub.t; rec.classList.remove('scrub'); rec.style.transform = ''; scrub = null; };
rec.addEventListener('pointerup', endScrub); rec.addEventListener('pointercancel', endScrub);
rec.addEventListener('dblclick', e => { const r = rec.getBoundingClientRect(); skipBy(e.clientX < r.left + r.width / 2 ? -10 : 10); });
addEventListener('keydown', e => { if (!open() || /INPUT|TEXTAREA/.test(e.target.tagName)) return; if (e.key === 'ArrowRight') { spinRec(1); say('+10s'); } else if (e.key === 'ArrowLeft') { spinRec(-1); say('−10s'); } });
let npSeeking = false; const sk = $('#npSeek');
sk.oninput = () => { npSeeking = true; $('#npFill').style.width = sk.value / 10 + '%'; $('#npCur').textContent = fmt(sk.value / 1000 * (au().duration || 0)); };
sk.onchange = () => { au().currentTime = sk.value / 1000 * (au().duration || 0); npSeeking = false; };
const nv = $('#npVol'); nv.value = S.vol ?? 80; fillR(nv);
nv.oninput = () => { fillR(nv); $('#vol').value = nv.value; $('#vol').oninput({ target: $('#vol') }); };
$('#vol').addEventListener('input', () => { nv.value = $('#vol').value; fillR(nv); });
// the list was hidden until now, so it could not scroll along: go to the line being sung at once
const jumpLyr = () => { lyrIdx = -1; syncLyrics(au().currentTime - LAG()); };
// what the left side shows: the lyrics, the songs that come next, or similar songs
function showTab(t) {
  st.dataset.tab = t; st.classList.toggle('lyrics-open', t === 'lyrics'); qd.classList.toggle('open', t === 'queue');
  $('#npTabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); $('#npLyrBtn').classList.toggle('on', t === 'lyrics'); $('#npQueue').classList.toggle('on', t === 'queue');
  if (t === 'lyrics') jumpLyr(); if (t === 'queue') { renderQueue(); $('#queueList').scrollTop = 0; if (N().auto) autoplay(); } if (t === 'similar') similar();
}
$('#npTabs').onclick = e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.t); };
$('#npLyrBtn').onclick = $('#npLine').onclick = () => showTab('lyrics'); $('#npQueue').onclick = () => showTab(st.dataset.tab === 'queue' ? 'lyrics' : 'queue');
const openTab = t => { if (!open()) { toggleStage(); showTab(t); } else if (st.dataset.tab === t) toggleStage(); else showTab(t); };
$('#lyricsBtn').onclick = () => openTab('lyrics'); $('#queueBtn').onclick = () => openTab('queue');
Object.assign(window.NPX, { showTab, openTab });
window.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (open()) toggleStage();
});

/* ---------- poster: the half circle is a slider, drag along it to move through the song ---------- */
const pv = $('.v-poster'); let ps = null;
function arcK(e) {
  const r = pv.getBoundingClientRect(), w = r.width, h = r.height, rad = .72 * Math.sqrt((w * w + h * h) / 2) + 8, th = Math.asin(Math.min(1, (h / 2) / rad));
  const ang = Math.atan2(e.clientY - r.top - h / 2, e.clientX - r.left); return Math.max(0, Math.min(1, (th - ang) / (2 * th)));
}
function arcSeek(e, final) {
  const d = finiteDur(au()) ? au().duration : 0; if (!d) return; const t = arcK(e) * d; say(fmt(t) + '  ' + (t >= au().currentTime ? '+' : '−') + Math.abs(Math.round(t - au().currentTime)) + 's');
  if (arcLen) $('#arcProg').style.strokeDashoffset = arcLen * (1 - t / d); $('#arcCur').textContent = fmt(t);
  const now = performance.now(); if (final || now - ps.lt > 130) { au().currentTime = t; ps.lt = now; }
}
pv.addEventListener('pointerdown', e => { if (!finiteDur(au()) || e.button) return; ps = { lt: 0 }; try { pv.setPointerCapture(e.pointerId); } catch {} pv.classList.add('scrub'); arcSeek(e); });
pv.addEventListener('pointermove', e => { if (ps) arcSeek(e); });
const endArc = e => { if (!ps) return; arcSeek(e, true); ps = null; pv.classList.remove('scrub'); };
pv.addEventListener('pointerup', endArc); pv.addEventListener('pointercancel', () => { ps = null; pv.classList.remove('scrub'); });
pv.addEventListener('dblclick', e => { const r = pv.getBoundingClientRect(); skipBy(e.clientX < r.left + r.width / 2 ? -10 : 10); });

/* ---------- skin / record menu ---------- */
$('#npMore').onclick = e => {
  const n = N(), b = e.currentTarget.getBoundingClientRect();
  const sw = (id, t) => `<div class="it ${n.skin === id ? 'sel' : ''}" data-k="skin" data-v="${id}">${t}${n.skin === id ? '<span>●</span>' : ''}</div>`;
  const fins = FINS.map(([id, nm]) => `<button class="fin ${n.fin === id ? 'sel' : ''}" data-k="fin" data-v="${id}"><i class="record" data-fin="${id}" style="--rec:${recColor()};animation:none;width:34px"></i>${nm}</button>`).join('');
  const p = pop(`<div class="hd">Skin</div>${sw('default', 'Default')}${sw('vinyl', 'Vinyl turntable')}${sw('poster', 'Poster')}
    <div class="hd">Record colour</div><div class="chips col"><button class="chip ${n.col === 'art' ? 'on' : ''}" data-k="col" data-v="art">Match art</button><button class="chip" data-k="col" data-v="black">Black</button><input type="color" id="recCol" value="${n.custom}" title="Custom colour"></div>
    <div class="hd">Record finish</div><div class="fins">${fins}</div>`, Math.min(b.left, innerWidth - 340), Math.max(b.top - 470, 70));
  p.onclick = ev => {
    const el = ev.target.closest('[data-k]'); if (!el) return; const k = el.dataset.k, v = el.dataset.v;
    if (k === 'skin') n.skin = v; if (k === 'fin') { n.fin = v; if (n.skin !== 'vinyl') n.skin = 'vinyl'; } if (k === 'col') n.col = v;
    save(); applySkin(); const L = p.style.left, T = p.style.top; $('#npMore').click(); $('#pop').style.left = L; $('#pop').style.top = T;
  };
  const cc = $('#recCol'); cc.oninput = () => { n.custom = cc.value; n.col = 'custom'; save(); applySkin(); };
};

/* ---------- queue: drag a song to move it, or send it to the front ---------- */
const queueChanged = () => { pre = null; planned = -1; renderQueue(); renderUp(); prefetch(); };
function renderQueue() {
  const up = queue.slice(qi + 1), L = $('#queueList'), y = L.scrollTop, row = (t, i) => `<div class="qi" data-i="${qi + 1 + i}"><i class="qg" title="Drag to move">${IC('<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>')}</i><img loading="lazy" src="${esc(t.thumb || 'ri.png')}" onerror="this.src='ri.png'" alt=""><div class="qt"><b>${esc(t.title)}</b><span>${esc(t.artist)}</span></div><span class="qd">${t.duration ? fmt(t.duration) : ''}</span><button class="qf" title="Play next">${IC('<path d="M12 19V6M6 11l6-6 6 6"/>')}</button><button class="qx" title="Remove">${I.close}</button></div>`;
  $('#npQn').textContent = up.length || '';
  const a = up.findIndex(t => t.auto);
  L.innerHTML = up.length ? up.map((t, i) => (i === 0 && a !== 0 ? '<h4>Next in your queue</h4>' : i === a ? '<h4>Then AutoPlay picks</h4>' : '') + row(t, i)).join('') : '<div class="q-empty">Nothing queued. AutoPlay picks similar songs when this one ends.</div>';
  L.scrollTop = y;
}
{ const L = $('#queueList'); let g = null;
  L.addEventListener('click', e => {
    const el = e.target.closest('.qi'); if (!el || e.target.closest('.qg')) return; const i = +el.dataset.i;
    if (e.target.closest('.qx')) { queue.splice(i, 1); return queueChanged(); }
    if (e.target.closest('.qf')) { const [t] = queue.splice(i, 1); delete t.auto; queue.splice(qi + 1, 0, t); return queueChanged(); }
    qi = i; playCurrent();
  });
  L.addEventListener('contextmenu', e => { const el = e.target.closest('.qi'), t = el && queue[+el.dataset.i]; if (t) { e.preventDefault(); trackMenu(t, e.clientX, e.clientY, {}); } });
  L.addEventListener('pointerdown', e => { const h = e.target.closest('.qg'); if (!h || e.button) return; e.preventDefault(); const el = h.closest('.qi'); g = { el, i: +el.dataset.i, y: e.clientY, h: el.offsetHeight, to: +el.dataset.i, top: L.scrollTop }; el.classList.add('drag'); try { L.setPointerCapture(e.pointerId); } catch {} });
  L.addEventListener('pointermove', e => {
    if (!g) return; const b = L.getBoundingClientRect(); if (e.clientY < b.top + 40) L.scrollTop -= 8; else if (e.clientY > b.bottom - 40) L.scrollTop += 8;
    const dy = e.clientY - g.y + L.scrollTop - g.top; g.el.style.transform = `translateY(${dy}px)`; g.to = Math.max(qi + 1, Math.min(queue.length - 1, g.i + Math.round(dy / g.h)));
    L.querySelectorAll('.qi').forEach(x => { if (x === g.el) return; const i = +x.dataset.i; x.style.transform = i > g.i && i <= g.to ? `translateY(${-g.h}px)` : i < g.i && i >= g.to ? `translateY(${g.h}px)` : ''; });
  });
  const drop = () => { if (!g) return; const { i, to } = g; g = null; if (to !== i) { const [t] = queue.splice(i, 1), before = queue[to - 1]; if (!(before?.auto && to - 1 > qi)) delete t.auto; else t.auto = true; queue.splice(to, 0, t); } queueChanged(); };
  L.addEventListener('pointerup', drop); L.addEventListener('pointercancel', drop);
}
$('#qClear').onclick = () => { if (queue.length <= qi + 1) return; queue = queue.slice(0, qi + 1); queueChanged(); toast('Queue emptied', 5000); };
// "Play next" and "Add to queue" from any menu. Your own songs always come before AutoPlay's picks.
window.queueNext = t => { if (!cur) return playList([t], 0); const { auto, ...x } = t; queue.splice(qi + 1, 0, x); queueChanged(); if (shuffle) planned = qi + 1; toast('Playing next'); };
window.queueAdd = t => { if (!cur) return playList([t], 0); const { auto, ...x } = t; let i = queue.findIndex((q, k) => k > qi && q.auto); if (i < 0) i = queue.length; queue.splice(i, 0, x); queueChanged(); toast('Added to queue'); };

/* ---------- similar songs ---------- */
let simFor = null;
async function similar() {
  const L = $('#npSim'), t = cur; if (!t || simFor === t.id) return; simFor = t.id; L.innerHTML = '<div class="spin-l"></div>';
  let l = []; try { if (!isLive(t)) { await getUrl(t).catch(() => {}); const m = (t.url || '').match(/[?&]v=([\w-]{6,})/); if (m) l = await invoke('ytm_radio', { videoId: m[1] }); } } catch (e) { logm('similar: ' + e); }
  if (cur !== t) return; l = l.filter(x => x.id !== t.id).slice(0, 40); ctxLists.similar = l;
  L.innerHTML = l.length ? l.map((x, i) => `<div class="qi" data-i="${i}"><img loading="lazy" src="${esc(x.thumb || 'ri.png')}" onerror="this.src='ri.png'" alt=""><div class="qt"><b>${esc(x.title)}</b><span>${esc(x.artist)}</span></div><span class="qd">${x.duration ? fmt(x.duration) : ''}</span><button class="qf" title="Play next">${IC('<path d="M12 5v14M5 12h14"/>')}</button></div>`).join('') : '<div class="q-empty">No similar songs found for this one.</div>'; if (!l.length) simFor = null;
}
$('#npSim').onclick = e => { const el = e.target.closest('.qi'), t = el && ctxLists.similar?.[+el.dataset.i]; if (!t) return; if (e.target.closest('.qf')) { queueNext(t); el.classList.add('added'); } else { const { auto, ...x } = t; queue.splice(qi + 1, 0, x); qi++; planned = -1; playCurrent(); } };
hooks.onBegin.push(() => { if (st.dataset.tab === 'similar' && open()) similar(); });

/* ---------- autoplay ---------- */
const flipAuto = () => { N().auto = !N().auto; save(); applySkin(); if (N().auto) autoplay(); };
$('#npAuto').onclick = flipAuto; $('#qAuto').onclick = flipAuto;
qd.querySelectorAll('.q-seg button').forEach(b => b.onclick = e => { e.stopPropagation(); N().mode = b.dataset.m; save(); queue = queue.filter((t, i) => i <= qi || !t.auto); pre = null; planned = -1; applySkin(); autoplay().then(renderQueue); });

let filling = false;
async function autoplay() {
  const n = N(); if (!S.tasteMig) { S.tasteMig = 1; n.mode = 'taste'; }
  if (filling || !n.auto || MODE() !== 'music' || !cur || kindOf(cur) !== 'music') return false;
  filling = true;
  try {
    let add = [];
    if (n.mode === 'taste') add = await window.RI.taste(40, cur).catch(e => { logm('taste: ' + e); return []; });
    if (!add.length && n.mode !== 'familiar') {
      await getUrl(cur).catch(() => {});                       // learns the real YouTube id for search-based songs
      const m = (cur.url || '').match(/[?&]v=([\w-]{6,})/);
      if (m) add = await invoke('ytm_radio', { videoId: m[1] }).catch(e => { logm('radio: ' + e); return []; });
    }
    if (!add.length) {                                           // Familiar (or radio unavailable): your own music
      const pool = [...S.liked.map(tr).filter(Boolean), ...Object.values(S.plays).sort((a, b) => b.count - a.count).slice(0, 80).map(p => p.track)].filter(t => kindOf(t) === 'music');
      add = pool.sort(() => Math.random() - .5);
    }
    const have = new Set(queue.map(t => t.id)); S.history.slice(0, 25).forEach(t => have.add(t.id)); const fresh = [];
    // keep about 30 songs lined up: your taste's suggestions, with a song you played before after every two new ones
    const want = Math.max(8, 30 - (queue.length - qi - 1));
    const relist = n.mode === 'discovery' ? [] : (window.RI.relisten ? window.RI.relisten(Math.ceil(want / 3) + 2, have) : []);
    const sug = [], seen2 = new Set(have);
    for (const t of add) { if (!seen2.has(t.id)) { seen2.add(t.id); sug.push(t); } }
    let si = 0, ri = 0;
    while (fresh.length < want && (si < sug.length || ri < relist.length)) {
      const pickRelist = fresh.length % 3 === 2 && ri < relist.length;
      const t = pickRelist ? relist[ri++] : si < sug.length ? sug[si++] : relist[ri++];
      if (t && !have.has(t.id)) { have.add(t.id); fresh.push({ ...t, auto: true }); }
    }
    if (!fresh.length) return false;
    queue.push(...fresh); renderUp(); if (qd.classList.contains('open')) renderQueue(); window.prepareAhead?.(); return true;   // the new songs start getting ready at once
  } catch (e) { logm('autoplay: ' + e); return false; } finally { filling = false; }
}

/* ---------- desktop widget feed (http://127.0.0.1:8991/now, read by the RI Lyrics Plasma widget) ---------- */
let wl = { id: null, lines: [], synced: false, plain: '' };
const accentRGB = () => { const c = (getComputedStyle(document.documentElement).getPropertyValue('--c1').match(/[\d.]+/g) || [250, 45, 85]).slice(0, 3).map(Math.round); return c; };
function pushNow() {
  const a = au(); if (!cur) { invoke('now_set', { json: '{}' }).catch(() => {}); return; }
  const mine = wl.id === cur.id;
  invoke('now_set', { json: JSON.stringify({ v: 1, id: cur.id, title: cur.live || clean(cur.title), artist: cur.live ? cur.title : (cur.artist || ''), art: cur.thumb || '', playing: !a.paused, dur: finiteDur(a) ? a.duration : (cur.duration || 0), pos: a.currentTime || 0, ts: Date.now(), accent: accentRGB(), mode: MODE(), synced: mine && wl.synced, lyrics: mine && wl.synced ? wl.lines : [], plain: mine && !wl.synced ? (wl.plain || '').slice(0, 6000) : '' }) }).catch(() => {});
}
async function widgetLyrics(t) {
  wl = { id: t.id, lines: [], synced: false, plain: '' }; pushNow();
  const r = await lyricsFor(t); if (cur !== t) return;
  wl.lines = r.lines.map(l => [Math.round(l.t * 100) / 100, l.x]); wl.synced = r.synced; wl.plain = r.plain; pushNow();
}
hooks.onBegin.push(t => widgetLyrics(t));
hooks.onState.push(() => pushNow());
players.forEach(p => p.addEventListener('seeked', () => { if (p === au()) pushNow(); }));
setInterval(() => { if (cur && !au().paused) pushNow(); }, 6000);   // keeps the widget's clock honest

/* ---------- pick up where you left off (idea from Rustle) ---------- */
let lastSave = 0;
function remember(force) {
  if (!cur || !queue.length) return; const now = Date.now(); if (!force && now - lastSave < 5000) return; lastSave = now;
  try { const from = Math.max(0, qi - 2); localStorage.setItem('ri.last', JSON.stringify({ queue: queue.slice(from, from + 40).map(t => ({ ...t, auto: undefined })), qi: qi - from, pos: au().currentTime || 0 })); } catch {}
}
hooks.onTime.push(() => remember(false));
hooks.onBegin.push(() => setTimeout(() => remember(true), 400));
addEventListener('beforeunload', () => remember(true));
function restoreLast() {
  try {
    const L = JSON.parse(localStorage.getItem('ri.last') || 'null'); if (!L || !L.queue || !L.queue.length || cur) return;
    queue = L.queue; qi = Math.min(L.qi || 0, queue.length - 1); cur = queue[qi]; resumeAt = L.pos > 3 ? L.pos - 1 : 0; resumeId = cur.id;
    setNow(cur, true); paint(cur); $('#art').src = cur.thumb || 'ri.png';
    if (resumeAt) { $('#cur').textContent = fmt(resumeAt); if (cur.duration) { $('#dur').textContent = fmt(cur.duration); $('#prog i').style.width = resumeAt / cur.duration * 100 + '%'; } }
  } catch {}
}

/* ---------- song-change notifications (idea from youtube-music) ---------- */
hooks.onBegin.push(t => { if (S.fx.notify && !document.hasFocus()) invoke('notify', { title: clean(t.title), body: t.artist || '' }).catch(() => {}); });

/* ---------- glue ---------- */
Object.assign(window.RI = window.RI || {}, {
  openNP: () => { if (!open()) toggleStage(); },
  autoplay,
  onLyricsState: setLyrState,
  onLyric: line => {
    const el = $('#npLine'); if (!line) { el.textContent = ''; return; }
    const w = line.trim().split(/\s+/); el.innerHTML = `<span class="big">${esc(w[0])}</span>${esc(w.slice(1).join(' '))}`;
  },
});
const oldInit = window.RI.init; window.RI.init = async function () { applySkin(); showTab('lyrics'); nv.value = S.vol ?? 80; fillR(nv); if (cur) paint(cur); restoreLast(); return oldInit?.apply(this, arguments); };
applySkin();
})();
