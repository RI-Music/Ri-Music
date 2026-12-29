// DJ Ri: listens to the playing song and the next one, then blends them on the beat like a DJ.
// Ideas learned from Appy Music's Automix (GPL-3) and AutoMix Engine (LGPL-2.1): cue points, one kick drum at a time, filter ride when the tempos
// are too far apart, wait for the last sung line. This is new, much lighter code: no AI models and no extra download, about half a second of work per song.
(() => {
const P = window.PLX, dlog = m => alog('dj: ' + m), clampD = (v, a, b) => Math.max(a, Math.min(b, v));
const on = () => !!S.fx.dj && MODE() === 'music';
/* ---------- what is known about each song (kept on disk, a song is only ever listened to once) ---------- */
let known = {}; try { known = JSON.parse(localStorage.getItem('ri.dj') || '{}'); } catch {}
let keepT = 0; const keep = () => { clearTimeout(keepT); keepT = setTimeout(() => { const k = Object.keys(known); k.slice(0, Math.max(0, k.length - 1500)).forEach(x => delete known[x]); try { localStorage.setItem('ri.dj', JSON.stringify(known)); } catch {} }, 2000); };
let worker = null, wid = 0, restT = 0; const waiting = new Map(), busy = new Map(), failed = new Map();
function ears() {
  clearTimeout(restT); restT = setTimeout(() => { if (!waiting.size) { worker?.terminate(); worker = null; } }, 60000);   // costs nothing while it is not needed
  if (worker) return worker; worker = new Worker('dj.worker.js');
  worker.onmessage = e => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (w) e.data.r ? w[0](e.data.r) : w[1](new Error(e.data.err)); };
  worker.onerror = e => { for (const w of waiting.values()) w[1](new Error(e.message || 'worker')); waiting.clear(); worker = null; }; return worker;
}
let tail = null;                                        // the end of the playing song at 11025 Hz: finds the exact spot you hear, to the millisecond
const onDisk = async t => { if (!prepOk(t)) return true; try { return (await invoke('prep_state', { items: [prepIn(t)], quality: S.fx.aq || 'std' }))[0] === 'full'; } catch { return true; } };
async function listen(t, wantTail) {
  if (!t || isLive(t) || (t.duration || 0) > 900) return null;
  if (known[t.id] && !(wantTail && tail?.id !== t.id)) return known[t.id];
  if (busy.has(t.id)) return busy.get(t.id); if ((failed.get(t.id) || 0) > Date.now()) return known[t.id] || null;
  const job = (async () => {
    if (!(await onDisk(t))) return null;                // still downloading: ask again later instead of loading it twice
    const url = await getUrl(t), r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
    if (+r.headers.get('content-length') > 40e6) throw new Error('too big');
    const buf = await new OfflineAudioContext(1, 1, 11025).decodeAudioData(await r.arrayBuffer()), n = buf.length, x = new Float32Array(n), c = buf.numberOfChannels;
    for (let k = 0; k < c; k++) { const d = buf.getChannelData(k); for (let i = 0; i < n; i++) x[i] += d[i] / c; }
    if (wantTail && cur === t) { const from = Math.max(0, n - 90 * 11025); tail = { id: t.id, from: from / 11025, x: x.slice(from) }; }
    if (known[t.id]) return known[t.id];
    const id = ++wid, t0 = performance.now(), res = await new Promise((a, b) => { waiting.set(id, [a, b]); ears().postMessage({ id, x }, [x.buffer]); });
    known[t.id] = res; keep(); dlog(`"${t.title}" ${res.t ? res.t[0] + ' bpm' : 'no beat'}, ${Math.round(performance.now() - t0)} ms`); return res;
  })().catch(e => { failed.set(t.id, Date.now() + 120000); dlog(`could not listen to "${t.title}": ${e}`); return null; }).finally(() => busy.delete(t.id));
  busy.set(t.id, job); return job;
}

/* ---------- the plan ---------- */
const SURE = .22;
function plan(a, b, lastWord) {                         // a = playing, b = next; all times in the songs' own seconds
  const d = a.d, okA = a.t && a.t[2] >= SURE, okB = b.h && b.h[2] >= SURE; let rate = 1, style = 'fade', len = 6;
  if (okA && okB) { let k = a.t[0] / b.h[0]; while (k > 1.42) k /= 2; while (k < .71) k *= 2; if (Math.abs(k - 1) <= .06 && !(/Macintosh/.test(navigator.userAgent) && k < .9985)) { rate = Math.abs(k - 1) < .0015 ? 1 : k; style = 'beat'; } }
  // (a Mac cannot play a song slower through the sound engine, so it never lines beats up by slowing the next one down)
  if (style === 'fade' && okA) style = 'sweep';
  const beatA = okA ? 60 / a.t[0] : 0;
  if (style === 'beat') { let n = 16; while (n * beatA < 7) n *= 2; while (n * beatA > 14) n /= 2; len = n * beatA; } else if (style === 'sweep') { let n = 8; while (n * beatA < 3.6) n *= 2; while (n * beatA > 8) n /= 2; len = n * beatA; }
  let at = Math.min(a.end + 2 * beatA, a.last) - len;
  if (lastWord && at < lastWord + 2.5) at = lastWord + 2.5;                                      // let the singer finish
  at = clampD(at, Math.max(d * .5, d - 80), Math.max(1, Math.min(a.last, d - .4) - len));
  if (beatA) { let n = Math.round((at - a.t[1]) / beatA); n -= (((n - a.t[3]) % 4) + 4) % 4; at = a.t[1] + n * beatA; if (lastWord && at < lastWord + 1 && at + 4 * beatA + len < d - .4) at += 4 * beatA; }   // on the first beat of a bar
  const span = len * rate; let from = b.first > .6 ? b.first - .1 : 0;
  if (style !== 'fade') { from = Math.max(from, Math.min(b.drop - span, 20)); if (okB) { const bt = 60 / b.h[0]; let n = Math.ceil((from - b.h[1]) / bt - .02); n += (((b.h[3] - n) % 4) + 4) % 4; if (style === 'sweep' && b.h[1] + n * bt - from > 2 * bt) n -= 2; from = Math.max(0, b.h[1] + n * bt); } }
  return { at, len, from, rate, style, bpm: okA ? Math.round(a.t[0]) : 0 };
}
/* which of the songs AutoPlay lined up fits best after this one: close in tempo, in a friendly key, about as loud */
const wheel = k => k < 12 ? (k * 7) % 12 : ((k - 12 + 3) * 7) % 12;                            // circle of fifths, a minor key sits on its major twin
function fit(a, b) {
  if (!a || !b) return 9; let s = 0; if (a.t && b.h && a.t[2] >= SURE && b.h[2] >= SURE) { let k = Math.abs(Math.log2(a.t[0] / b.h[0])) % 1; k = Math.min(k, 1 - k); s += Math.min(3, k * 28); } else s += 2;
  const w = Math.abs(wheel(a.key) - wheel(b.key)); return s + Math.min(w, 12 - w) * .35 + Math.min(1, Math.abs(Math.log2((a.lv + .01) / (b.lv + .01))));
}

/* ---------- the mix ---------- */
let st = { s: 'off' }, timers = [], mixing = null, settleT = 0, lead0 = .012, sorted = null;
const later = (f, ms) => { const t = setTimeout(f, Math.max(0, ms)); timers.push(t); return t; };
const curve = f => { const c = new Float32Array(65); for (let i = 0; i < 65; i++) c[i] = f(i / 64); return c; };
const rise = p => Math.sin(clampD(p, 0, 1) * Math.PI / 2), fall = p => Math.cos(clampD(p, 0, 1) * Math.PI / 2);
const open = d => { const t = P.ctx().currentTime; for (const [x, v] of [[d.gain.gain, 1], [d.shelf.gain, 0], [d.low.frequency, 22000]]) { try { x.cancelScheduledValues(0); x.setValueAtTime(v, t); } catch {} } };
// where in the song is the sound you hear right now? Compare it with the song itself.
function heardAt(p) {
  const deck = P.deck(p), sr = P.ctx().sampleRate, guess = p.currentTime - LAG(p); if (!deck || !tail || !cur || tail.id !== cur.id || p.playbackRate !== 1) return guess;
  const an = deck.tap, raw = new Float32Array(an.fftSize); an.getFloatTimeDomainData(raw);
  const step = sr / 5512.5, n = Math.floor(raw.length / step), y = new Float32Array(n), w = Math.floor(step); let ey = 0;
  for (let i = 0; i < n; i++) { let s = 0; const o = i * step | 0; for (let k = 0; k < w; k++) s += raw[o + k]; y[i] = s / w; ey += y[i] * y[i]; } if (ey < 1e-4) return guess;
  const len = raw.length / sr, X = tail.x, half = X.length >> 1, x = i => (X[2 * i] + X[2 * i + 1]) / 2, c0 = Math.round((guess - len - tail.from) * 5512.5), R = 5512 * .35 | 0, z = new Float32Array(n + 2 * R + 1);
  for (let i = 0; i < z.length; i++) { const k = c0 - R + i; z[i] = k >= 0 && k < half ? x(k) : 0; }
  let best = -1, bi = 0; for (let l = 0; l <= 2 * R; l++) { let s = 0, e = 1e-6; for (let i = 0; i < n; i += 3) { const v = z[l + i]; s += y[i] * v; e += v * v; } const q = s / Math.sqrt(e * ey / 3) - .12 * Math.abs(l - R) / R; if (q > best) { best = q; bi = l; } }
  if (best < .5) { dlog('could not line up by ear (' + best.toFixed(2) + ')'); return guess; }
  return (c0 - R + bi) / 5512.5 + tail.from + len;
}
function reset() { if (st.s === 'armed' && P.ctx()) players.forEach(p => open(P.deck(p))); timers.forEach(clearTimeout); timers = []; st = { s: 'off' }; paintDj(); }
// anything you do yourself (skip, pause, seek, pick a song) ends a running mix at once
function cancel() {
  const m = mixing; mixing = null; reset(); clearTimeout(settleT); if (!P.ctx()) return;
  players.forEach(p => open(P.deck(p))); if (m) { fading = false; if (m.old !== au()) m.old.pause(); if (m.nw === au()) settle(m.nw, m.sp); }
}
// back to the song's own tempo. The engine on Linux holds a second of sound in hand, so it has to step back by that much or it would jump ahead.
function settle(p, sp) {
  if (Math.abs(p.playbackRate - sp) < 1e-4) return; const g = P.deck(p).gain.gain, c = P.ctx().currentTime, lag = LAG(p); if (p.paused || p !== au()) { p.playbackRate = sp; return; }
  g.cancelScheduledValues(0); g.setValueAtTime(1, c); g.linearRampToValueAtTime(.25, c + .03); g.setValueAtTime(.25, c + .07); g.linearRampToValueAtTime(1, c + .13);
  const song = cur; settleT = setTimeout(() => { if (p !== au() || cur !== song) return; p._djSeek = Date.now(); const to = p.currentTime - lag + .05; p.playbackRate = sp; if (lag) p.currentTime = Math.max(0, to); }, 35);
}
async function cue(i, t, pl) {                          // put the next song on the free deck, needle on the right spot
  const me = st = { s: 'cue', id: t.id, i, pl, from: cur.id }; paintDj();
  try {
    P.graph(); if (P.ctx()?.state !== 'running') throw new Error('sound effects are not running');
    const nw = players[1 - ap], src = pre && pre.id === t.id && nw.src === pre.src ? null : await getUrl(t); if (st !== me) return;
    if (src) { nw.src = src; nw.load(); pre = { id: t.id, src: nw.src }; }
    if (nw.readyState < 2) await new Promise((a, b) => { nw.addEventListener('loadeddata', a, { once: true }); nw.addEventListener('error', b, { once: true }); later(b, 15000); }); if (st !== me) return;
    const sp = S.fx.speed || 1; nw.playbackRate = sp * pl.rate; if (Math.abs(nw.currentTime - pl.from) > .01) { nw.currentTime = pl.from; await new Promise(a => { nw.addEventListener('seeked', a, { once: true }); later(a, 4000); }); }
    if (st === me) st.s = 'ready';
  } catch (e) { if (st === me) { dlog('cue failed: ' + e); st.s = 'no'; } }
}
function start(old, t, pl) {                            // about 1.5 s before the mix: everything is put on the audio clock
  const me = st, i = st.i, nw = players[1 - ap], c = P.ctx(), sp = S.fx.speed || 1, now = c.currentTime; me.s = 'armed';
  const h = heardAt(old), ear = (h - (old.currentTime - LAG(old))) * 1000 | 0, T = now + (pl.at - h) / sp, L = pl.len / sp, A = P.deck(old), B = P.deck(nw); if (T < now + .05) { me.s = 'ready'; me.late = true; return; }
  const beatA = pl.bpm ? 60 / pl.bpm / sp : .5, swap = T + (pl.style === 'beat' ? L / 2 : L * .45);
  open(A); open(B); B.gain.gain.setValueAtTime(0, now); nw.volume = VOL();
  const up = pl.style === 'beat' ? p => rise(p / .55) : p => rise(Math.pow(p, .85)), down = pl.style === 'beat' ? p => p < .5 ? 1 : fall((p - .5) * 2) : pl.style === 'sweep' ? p => fall(Math.pow(p, 1.5)) : fall;
  const trim = p => 1 / Math.max(1, (up(p) + down(p)) / 1.25);                                 // two songs at full volume would clip
  B.gain.gain.setValueCurveAtTime(curve(p => up(p) * trim(p)), T, L); A.gain.gain.setValueCurveAtTime(curve(p => down(p) * trim(p)), T, L);
  if (pl.style !== 'fade') {                            // one kick drum at a time: the bass changes hands on a beat
    B.shelf.gain.setValueAtTime(-26, now); B.shelf.gain.setValueAtTime(-26, swap); B.shelf.gain.linearRampToValueAtTime(0, swap + beatA);
    A.shelf.gain.setValueAtTime(0, swap); A.shelf.gain.linearRampToValueAtTime(-26, swap + beatA);
  }
  if (pl.style === 'sweep') { A.low.frequency.setValueAtTime(16000, T); A.low.frequency.exponentialRampToValueAtTime(420, T + L); }
  const go = () => {
    if (st !== me || au() !== old || old.paused) return;
    const drift = c.currentTime + lead0 - T; if (drift < -.004) { later(go, -drift * 1000); return; }
    mixing = { old, nw, sp, pl }; fading = true; nw._djSeek = Date.now(); hooks.beforePlay.forEach(f => f());
    const r = nw.play(); ap = 1 - ap; qi = i; pre = null; planned = -1; begin(t); loadLyrics(t);
    r?.catch?.(e => { dlog('mix failed: ' + e); if (cur === t) { cancel(); again(t, 0); } });
    dlog(`${pl.style} mix into "${t.title}": ${pl.len.toFixed(1)} s, tempo x${pl.rate.toFixed(3)}, started ${(drift * 1000).toFixed(0)} ms off, ear vs clock ${ear} ms`);
    st = { s: 'mix', id: t.id, pl }; paintDj();
    later(() => { if (mixing?.nw !== nw) return; mixing = null; old.pause(); players.forEach(p => open(P.deck(p))); fading = false; st = { s: 'off' }; paintDj(); prefetch(); settle(nw, sp); }, (T + L - c.currentTime) * 1000 + 60);
  };
  later(go, (T - c.currentTime - lead0) * 1000 - 6);
}
let last = 0;
async function tick(p, ct, d) {
  if (!on() || fading || mixing || p !== au() || p.paused || isLive(cur) || !finiteDur(p) || d < 45 || held) return;
  const now = Date.now(); if (now - last < 200) return; last = now;
  const i = nextIdx(), t = queue[i]; if (!t || isLive(t) || S.disliked?.[t.id] || (repeat && queue.length === 1) || t.id === cur.id) { if (st.s !== 'off') reset(); return; }
  const h = ct - LAG(p), left = d - h;
  if (st.s !== 'off' && (st.id !== t.id || st.from !== cur.id)) reset();
  if (ct < 6) return;
  const a = known[cur.id], b = known[t.id];
  if (!a || !b || (tail?.id !== cur.id && left < 80)) { if (left > 12 && !busy.size) { !a ? listen(cur, left < 80) : !b ? listen(t) : listen(cur, true); } if (left > 14) return; }
  else if (left > 40) sortNext(a, left);
  if (left > 90) { if (a && b) mark(cur, t); return; }
  if (st.s === 'off') { const w = cur, ly = await lyricsFor(w).catch(() => null); if (cur !== w || st.s !== 'off') return; const words = ly?.synced ? ly.lines.filter(l => l.x) : [], lw = words.length ? words[words.length - 1].t : 0;
    const pl = a && b ? plan(a, b, lw) : { at: Math.max(1, d - 6.5), len: 5.5, from: 0, rate: 1, style: 'fade', bpm: 0 }; st = { s: 'plan', id: t.id, from: cur.id, i, pl }; paintDj(); }
  const pl = st.pl, wait = pl.at - h; st.i = i;
  if (st.s === 'armed' && wait < -1.5) { dlog('missed the moment'); players.forEach(x => open(P.deck(x))); reset(); st = { s: 'no', id: t.id, from: cur.id, pl }; return; }
  if (st.s === 'plan' && wait < 14) { if (wait < 2.5) late(h, d); return void cue(i, t, st.pl); }
  if (st.s === 'ready' && (st.late || wait < .4)) { late(h, d); if (st.s === 'no') return; st.late = false; }
  if (st.s === 'ready' && st.pl.at - h < 1.7) start(p, t, st.pl);
}
// you jumped past the planned spot: a short blend from here instead (or none, when the song is almost over)
function late(h, d) { const len = Math.min(5, d - h - 2.6); if (len < 1.5) { st.s = 'no'; return; } const o = st.pl; st.pl = { ...o, at: h + 2, len, rate: 1, style: 'fade' }; }
hooks.onTime.push((p, ct, d) => { tick(p, ct, d).catch(e => dlog('tick: ' + e)); });
const tried = new Map();                               // songs that could not be heard yet (still downloading): try again in a while
async function sortNext(a, left) {                    // only songs AutoPlay or a DJ mix lined up are moved, never the ones you queued yourself
  const set = !!queue[qi + 1]?.dj; if ((!set && S.fx.djSort === false) || sorted === cur.id || shuffle || busy.size) return;
  const w = cur, span = set ? 6 : 3, l = queue.slice(qi + 1, qi + 1 + span), free = []; for (const t of l) { if (!(t.auto || t.dj)) break; free.push(t); }
  if (free.length < 2) { sorted = cur.id; return; }
  const miss = free.find(t => !known[t.id] && !((failed.get(t.id) || 0) > Date.now()) && !((tried.get(t.id) || 0) > Date.now()));
  if (miss && left > 55) { if (!(await listen(miss))) tried.set(miss.id, Date.now() + 15000); return; }
  if (left > 90 && free.some(t => !known[t.id])) return;          // some are still coming: there is time to wait for them
  sorted = w.id; if (cur !== w || st.s !== 'off') return;
  const sc = free.map(t => fit(a, known[t.id])), k = sc.indexOf(Math.min(...sc));
  if (k > 0 && sc[0] - sc[k] > (set ? .3 : .8)) { const at = queue.indexOf(free[k]); if (at <= qi) return; const [t] = queue.splice(at, 1); queue.splice(qi + 1, 0, t); pre = null; planned = -1; prefetch(); window.NPX?.renderQueue?.(); dlog(`"${t.title}" fits better, plays next`); }
}

/* ---------- a whole playlist ---------- */
// each song is followed by the one that fits it best; songs not heard yet keep their own order at the end
function order(list) {
  const heard = list.filter(t => known[t.id]), rest = list.filter(t => !known[t.id]); if (heard.length < 2) return list.slice();
  const out = [heard.shift()];
  while (heard.length) { const a = known[out[out.length - 1].id]; let k = 0, best = 1e9; heard.forEach((t, i) => { const s = fit(a, known[t.id]); if (s < best) { best = s; k = i; } }); out.push(...heard.splice(k, 1)); }
  return out.concat(rest);
}
// listens to every song of the list that is already on this computer (nothing is downloaded for this)
async function hearAll(list, progress) {
  let n = 0;
  for (const t of list) {
    n++; if (known[t.id] || isLive(t)) continue;
    let here = /^direct:/.test(t.url || '') || !!window.DLX?.path(t.id);
    if (!here && prepOk(t)) { try { here = (await invoke('prep_state', { items: [prepIn(t)], quality: S.fx.aq || 'std' }))[0] === 'full'; } catch {} }
    if (here) { progress?.(n, list.length); while (busy.size) await [...busy.values()][0]; await listen(t); }
  }
  return list.filter(t => known[t.id]).length;
}
function playSet(list) {
  const l = order(list.filter(t => !isLive(t))).map(t => ({ ...t, auto: undefined, dj: true })); if (!l.length) return false;
  window.DJ.set('dj'); if (shuffle) { shuffle = false; $('#shuffleBtn').classList.remove('on'); } sorted = null; tried.clear(); playList(l, 0); return true;
}
// pausing or seeking in the middle of a mix ends it
players.forEach(p => { p.addEventListener('pause', () => { if (mixing && p === mixing.nw && p === au()) { mixing.old.pause(); cancel(); } else if (p === au() && st.s === 'armed') cancel(); }); p.addEventListener('seeking', () => { if (Date.now() - (p._djSeek || 0) < 400) return; if (mixing && p === au()) cancel(); else if (p === au() && st.s !== 'off') reset(); }); });

/* ---------- on the screen: where the mix will happen, and what kind ---------- */
const NAME = { beat: 'Beat match', sweep: 'Filter ride', fade: 'Smooth blend' };
function mark(a, b) { if (st.s === 'off') paintDj({ pl: plan(known[a.id], known[b.id], 0) }); }
function paintDj(x) {
  const s = x || st, d = au().duration || 0, m = document.querySelectorAll('.mixmark'), show = on() && s.pl && d && s.s !== 'mix' && s.s !== 'no';
  m.forEach(e => { e.style.display = show ? 'block' : 'none'; if (show) { e.style.left = s.pl.at / d * 100 + '%'; e.style.width = Math.max(.6, s.pl.len / d * 100) + '%'; } });
  document.body.classList.toggle('djmix', s.s === 'mix'); const b = $('#djBadge'); if (b) { b.classList.toggle('hidden', !on()); b.innerHTML = s.s === 'mix' ? `<i></i>Mixing · ${NAME[s.pl.style]}` : show ? `DJ Ri · ${NAME[s.pl.style]}${s.pl.style === 'beat' ? ' ' + s.pl.bpm + ' BPM' : ''}` : 'DJ Ri'; }
}
hooks.onBegin.push(() => { if (!mixing) { reset(); } });
window.DJ = { on, cancel, plan, fit, order, hearAll, playSet, listen, known: () => known, state: () => st, paint: () => paintDj(), clear: () => { known = {}; localStorage.removeItem('ri.dj'); },
  mode: () => S.fx.dj ? 'dj' : S.fx.cross > 0 ? 'cross' : 'off',
  set: m => { if (S.fx.cross > 0) S.fx.crossSec = S.fx.cross; S.fx.dj = m === 'dj'; S.fx.cross = m === 'cross' ? S.fx.crossSec || 6 : 0; if (m !== 'dj') cancel(); else if (cur && !au().paused) P.graph(); save(); paintDj(); } };
})();
