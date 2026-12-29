// DJ Ri's ears: finds the beat, the loud part, the ending and the key of one song. Runs beside the app, so the screen never waits for it.
// Gets the song as one channel at 11025 Hz. Only the first 50 and last 60 seconds are looked at closely, which keeps it to a fraction of a second.
const SR = 11025, N = 512, HOP = 110, FPS = SR / HOP;
const tables = {};
function fft(re, im) {                                   // in place, power of two
  const n = re.length, t = tables[n] ||= (() => { const c = new Float32Array(n / 2), s = new Float32Array(n / 2), r = new Uint16Array(n), b = Math.log2(n); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = -Math.sin(2 * Math.PI * i / n); } for (let i = 0; i < n; i++) { let x = i, y = 0; for (let k = 0; k < b; k++) { y = y << 1 | x & 1; x >>= 1; } r[i] = y; } return { c, s, r }; })();
  for (let i = 0; i < n; i++) { const j = t.r[i]; if (j > i) { let a = re[i]; re[i] = re[j]; re[j] = a; a = im[i]; im[i] = im[j]; im[j] = a; } }
  for (let h = 1; h < n; h *= 2) for (let i = 0, st = n / (2 * h); i < n; i += 2 * h) for (let j = 0; j < h; j++) {
    const c = t.c[j * st], s = t.s[j * st], a = i + j, b = a + h, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; }
}
const hann = n => { const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = .5 - .5 * Math.cos(2 * Math.PI * i / n); return w; };
const W = hann(N), WK = hann(4096);

// how much new sound starts in each hundredth of a second: everything, and only the bass (the kick)
function onsets(x, from, to) {
  const n = Math.max(0, Math.floor((to - from - N) / HOP)), all = new Float32Array(n), low = new Float32Array(n), re = new Float32Array(N), im = new Float32Array(N), prev = new Float32Array(N / 2);
  for (let i = 0; i < n; i++) {
    const o = from + i * HOP; for (let k = 0; k < N; k++) { re[k] = x[o + k] * W[k]; im[k] = 0; } fft(re, im);
    let a = 0, l = 0; for (let k = 1; k < N / 2; k++) { const m = Math.log1p(30 * Math.hypot(re[k], im[k])), d = m - prev[k]; if (i && d > 0) { a += d; if (k < 8) l += d; } prev[k] = m; }
    all[i] = a / 60; low[i] = l / 3;
  }
  const e = new Float32Array(n); for (let i = 0; i < n; i++) e[i] = all[i] + low[i];
  const out = new Float32Array(n); let s = 0; const R = 40;                              // minus the local average, so only the hits stay
  for (let i = -R; i < n; i++) { if (i + R < n) s += e[i + R]; if (i - R - 1 >= 0) s -= e[i - R - 1]; if (i >= 0) out[i] = Math.max(0, e[i] - s / (2 * R + 1)); }
  return { e: out, low };
}
function beat({ e, low }, t0) {
  const n = e.length; if (n < 8 * FPS) return null; let mean = 0; for (const v of e) mean += v; mean /= n; if (mean < 1e-4) return null;
  const pull = bpm => { const w = 2 * Math.PI * bpm / 60 / FPS; let a = 0, b = 0; const c = Math.cos(w), s = Math.sin(w); let x = 1, y = 0; for (let i = 0; i < n; i++) { a += e[i] * x; b += e[i] * y; const z = x * c - y * s; y = x * s + y * c; x = z; } return Math.hypot(a, b) / n / mean; };
  let best = 0, bs = -1; const score = b => (pull(b) + .5 * pull(2 * b)) * Math.exp(-.5 * (Math.log2(b / 116) / .75) ** 2);
  for (let b = 66; b <= 180; b += .5) { const s = score(b); if (s > bs) { bs = s; best = b; } }
  for (const st of [.1, .02]) { const c = best; for (let b = c - 5 * st; b <= c + 5 * st; b += st) { const s = pull(b) + .5 * pull(2 * b); if (b === c - 5 * st) bs = -1; if (s > bs) { bs = s; best = b; } } }
  const P = 60 / best * FPS, at = i => { const k = i | 0, f = i - k; return k + 1 < n ? e[k] * (1 - f) + e[k + 1] * f : 0; };
  let ph = 0, pv = -1; for (let p = 0; p < P; p += .25) { let s = 0, c = 0; for (let i = p; i < n; i += P) { s += at(i); c++; } s /= c; if (s > pv) { pv = s; ph = p; } }
  const bar = [0, 0, 0, 0]; let k = 0; for (let i = ph; i < n - 3; i += P, k++) bar[k % 4] += low[i | 0] + low[(i | 0) + 1];
  const one = bar.indexOf(Math.max(...bar));
  return { bpm: best, off: t0 + ph / FPS + LATE, conf: Math.max(0, Math.min(1, (pv / mean - 1.4) / 4)), one };
}
const LATE = .036;                                     // a hit shows up this much before the middle of its window (measured with test songs)
const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function keyOf(x, a, b) {
  const ch = new Float32Array(12), re = new Float32Array(4096), im = new Float32Array(4096);
  for (let o = a; o + 4096 < b; o += 8192) { for (let k = 0; k < 4096; k++) { re[k] = x[o + k] * WK[k]; im[k] = 0; } fft(re, im); for (let k = 72; k < 750; k++) { const p = Math.round(12 * Math.log2(k * SR / 4096 / 261.63)); ch[((p % 12) + 12) % 12] += Math.sqrt(Math.hypot(re[k], im[k])); } }
  const m = ch.reduce((p, c) => p + c, 0) / 12; let best = -1, bv = -1e9; for (let r = 0; r < 12; r++) for (const [md, pr] of [[0, MAJ], [1, MIN]]) { let s = 0; for (let i = 0; i < 12; i++) s += (ch[(i + r) % 12] - m) * (pr[i] - 3.5); if (s > bv) { bv = s; best = r + 12 * md; } }
  return best;                                          // 0-11 major, 12-23 minor
}
function analyse(x) {
  const d = x.length / SR, q = Math.max(1, SR >> 1), n = Math.floor(x.length / q), loud = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * q; k < (i + 1) * q; k++) s += x[k] * x[k]; loud[i] = Math.sqrt(s / q); }
  const so = Array.from(loud).sort((a, b) => a - b), ref = so[Math.floor(n * .7)] || 0, quiet = Math.max(.0015, ref * .06), run = (i, f) => { let s = 0, c = 0; for (let k = i; k < i + 6 && k < n; k++, c++) s += loud[k]; return c && s / c > ref * f; };
  let first = 0; while (first < n - 1 && loud[first] < quiet) first++;                                  // the first and last thing you can hear
  let last = n - 1; while (last > 0 && loud[last] < quiet) last--;
  let drop = first; while (drop < n / 2 && !run(drop, .72)) drop++; if (drop >= n / 2) drop = first;       // where the song is properly going
  let end = last; while (end > n / 2 && loud[end] < ref * .55) end--;                                    // where it starts to say goodbye
  const L = x.length, h = beat(onsets(x, 0, Math.min(L, 50 * SR)), 0), ta = Math.max(0, L - 60 * SR), t = beat(onsets(x, ta, L), ta / SR), r = v => Math.round(v * 1000) / 1000;
  const g = b => b ? [r(b.bpm), r(b.off), r(b.conf), b.one] : null;
  return { d: r(d), h: g(h), t: g(t), first: first / 2, last: (last + 1) / 2, drop: drop / 2, end: (end + 1) / 2, key: keyOf(x, 0, L), lv: r(ref) };
}
onmessage = e => { const { id, x } = e.data; try { postMessage({ id, r: analyse(x) }); } catch (err) { postMessage({ id, err: String(err) }); } };
