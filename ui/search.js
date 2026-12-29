// RI Music search: suggestions while you type (your own library first, at once, then YouTube's), recent searches, and a results page with your own songs beside it.
(() => {
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const box = $('#searchbox'), el = document.createElement('div'); el.id = 'sugg'; el.className = 'hidden'; el.setAttribute('role', 'listbox'); $('#app').appendChild(el);
const recent = () => (S.searches ||= []);
const glass = IC('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'), clock = IC('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>');
function remember(q) { S.searches = [q, ...recent().filter(x => norm(x) !== norm(q))].slice(0, 12); save(); }

/* ---------- your library, searched as you type ---------- */
let idx = null, idxAt = 0;
function library() {
  if (idx && Date.now() - idxAt < 60000) return idx; const seen = new Map(), add = t => { if (t?.title && kindOf(t) === 'music' && !seen.has(t.id)) seen.set(t.id, t); };
  S.liked.forEach(id => add(tr(id))); Object.values(S.plays).sort((a, b) => b.count - a.count).forEach(p => add(p.track)); S.playlists.forEach(p => p.tracks.forEach(add));
  const l = (window.RI?.dedupe ? RI.dedupe([...seen.values()]) : [...seen.values()]).map(t => ({ t, n: norm(t.title), a: norm(t.artist), c: S.plays[t.id]?.count || 0 })), art = new Map();
  for (const x of l) for (const name of (x.t.artist || '').split(/\s*(?:,|&)\s*/)) { if (!name) continue; const k = norm(name), r = art.get(k) || { name, k, n: 0, thumb: '' }; r.n++; r.thumb ||= x.t.thumb; art.set(k, r); }
  idx = { songs: l, artists: [...art.values()] }; idxAt = Date.now(); return idx;
}
const starts = (s, q) => s.startsWith(q) || s.includes(' ' + q);
function mine(q, n) {
  const L = library(), w = q.split(/\s+/).filter(Boolean);
  const songs = L.songs.map(x => { const all = x.n + ' ' + x.a; if (!w.every(k => all.includes(k))) return null; return [x.t, (x.n.startsWith(q) ? 6 : starts(x.n, q) ? 4 : starts(x.a, q) ? 2 : 0) + Math.min(3, x.c / 4)]; }).filter(Boolean).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
  return { songs, artists: L.artists.filter(a => starts(a.k, q)).sort((a, b) => b.n - a.n).slice(0, 2), lists: S.playlists.map((p, i) => ({ p, i })).filter(({ p }) => starts(norm(p.name), q)).slice(0, 2) };
}

/* ---------- the list under the search field ---------- */
const online = new Map(); let items = [], sel = -1, typed = '', tok = 0, wait = 0;
const bold = (s, q) => { const i = norm(s).indexOf(q); return i < 0 || norm(s).length !== s.length ? `<b>${esc(s)}</b>` : `<b>${esc(s.slice(0, i))}</b>${esc(s.slice(i, i + q.length))}<b>${esc(s.slice(i + q.length))}</b>`; };
const hide = () => { el.classList.add('hidden'); sel = -1; };
function draw() {
  const raw = qEl.value.trim(), q = norm(raw), music = MODE() === 'music'; items = []; let h = '';
  const row = (o, html, cls = '') => { items.push(o); return `<button class="sg ${cls}" role="option" data-i="${items.length - 1}" type="button">${html}</button>`; };
  if (MODE() === 'radio') return hide();
  if (!q) {
    if (!recent().length) return hide();
    h = '<h5>Recent searches<button data-clr type="button">Clear</button></h5>' + recent().slice(0, 7).map(r => row({ q: r }, `${clock}<span><b>${esc(r)}</b></span><i class="rm" title="Forget this one">${I.close}</i>`)).join('');
  } else {
    const m = music ? mine(q, 4) : { songs: [], artists: [], lists: [] }, on = (online.get(MODE() + q) || []).filter(x => norm(x) !== q).slice(0, 6), had = recent().filter(r => starts(norm(r), q) && norm(r) !== q).slice(0, 2);
    h = [...had.map(r => row({ q: r }, `${clock}<span>${bold(r, q)}</span>`)), ...on.filter(x => !had.some(r => norm(r) === norm(x))).map(x => row({ q: x }, `${glass}<span>${bold(x, q)}</span>`))].join('');
    if (m.artists.length || m.lists.length || m.songs.length) h += '<h5>In your library</h5>' + m.artists.map(a => row({ q: a.name }, `<img src="${esc(a.thumb || 'ri.png')}" alt=""><div><b>${esc(a.name)}</b><small>Artist, ${a.n} song${a.n > 1 ? 's' : ''}</small></div>`, 'art')).join('')
      + m.lists.map(({ p, i }) => row({ list: i }, `<img src="${esc(p.tracks.find(t => t.thumb)?.thumb || 'ri.png')}" alt=""><div><b>${esc(p.name)}</b><small>Playlist, ${p.tracks.length} songs</small></div>`)).join('')
      + m.songs.map(t => row({ song: t }, `<img src="${esc(t.thumb || 'ri.png')}" alt=""><div><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></div>`)).join('');
    if (!h) return hide();
  }
  el.innerHTML = h; if (sel >= items.length) sel = -1; mark(); el.classList.remove('hidden');
}
const mark = () => el.querySelectorAll('.sg').forEach((b, i) => { b.classList.toggle('on', i === sel); if (i === sel) b.scrollIntoView({ block: 'nearest' }); });
function ask() {                                         // waits for a short pause in your typing, and remembers every answer
  clearTimeout(wait); const q = norm(qEl.value.trim()), k = MODE() + q; if (S.sys?.suggest === false || q.length < 2 || online.has(k) || MODE() === 'radio') return;
  const me = ++tok; wait = setTimeout(async () => { const l = await invoke('suggest', { query: q, video: MODE() === 'video' }).catch(() => null); if (!Array.isArray(l)) return; online.set(k, l); if (online.size > 200) online.delete(online.keys().next().value); if (me === tok && document.activeElement === qEl) draw(); }, 140);
}
function choose(o) {
  hide(); if (!o) return; if (o.song) { qEl.blur(); return playList([o.song], 0); } if (o.list !== undefined) { qEl.value = ''; $('#clearq').classList.add('hidden'); qEl.blur(); SHELL.closePanels(); return openList(S.playlists[o.list].name, S.playlists[o.list].tracks, 'pl' + o.list, o.list); }
  qEl.value = o.q; $('#clearq').classList.remove('hidden'); qEl.blur(); doSearch(o.q);
}
qEl.addEventListener('input', () => { typed = qEl.value; sel = -1; draw(); ask(); });
qEl.addEventListener('focus', () => { typed = qEl.value; draw(); ask(); });
qEl.addEventListener('blur', () => setTimeout(() => { if (!el.matches(':active')) hide(); }, 120));
qEl.addEventListener('keydown', e => {                   // runs before the plain "Enter = search"
  const open = !el.classList.contains('hidden');
  if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); const n = items.length; sel = e.key === 'ArrowDown' ? (sel + 1 >= n ? -1 : sel + 1) : sel < 0 ? n - 1 : sel - 1; qEl.value = sel >= 0 && items[sel].q ? items[sel].q : typed; mark(); }
  else if (e.key === 'Enter') { clearTimeout(wait); tok++; if (open && sel >= 0) { e.stopImmediatePropagation(); choose(items[sel]); } else { hide(); qEl.blur(); } }
  else if (e.key === 'Escape' && open) { e.stopImmediatePropagation(); qEl.value = typed; hide(); }
}, true);
el.addEventListener('pointerdown', e => e.preventDefault());
el.addEventListener('click', e => { if (e.target.closest('[data-clr]')) { S.searches = []; save(); return hide(); } const b = e.target.closest('.sg'); if (!b) return; const o = items[+b.dataset.i]; if (e.target.closest('.rm')) { S.searches = recent().filter(x => x !== o.q); save(); return draw(); } choose(o); });

/* ---------- results ---------- */
const plain = window.doSearch; let run = 0;
window.doSearch = async function (q) {
  q = (q || '').trim(); hide(); if (!q || MODE() === 'radio') return plain(q);
  const me = ++run, r = $('#results'), music = MODE() === 'music', M = music ? mine(norm(q), 12) : { songs: [], artists: [], lists: [] }; SHELL.closePanels(); remember(q);
  $('#home').classList.add('hidden'); r.classList.remove('hidden'); $('#main').scrollTop = 0; ctxLists.mylib = M.songs;
  let tab = 'all', list = null, err = '';
  const paint = () => {
    const side = M.songs.length ? trackRows(M.songs, 'mylib') : '', n = list?.length;
    const top = list?.[0], main = err ? `<div class="empty">Search did not work: ${esc(err)}</div>` : !list ? '<div class="spin-l"></div>' : n ? trackRows(list, 'search') : '<div class="empty">Nothing found. Try fewer words.</div>';
    r.innerHTML = `<h1>${esc(q)}</h1>${side ? `<div class="stabs"><button data-t="all" class="${tab === 'all' ? 'on' : ''}">All</button><button data-t="web" class="${tab === 'web' ? 'on' : ''}">Songs<sup>${n ?? ''}</sup></button><button data-t="lib" class="${tab === 'lib' ? 'on' : ''}">Your library<sup>${M.songs.length}</sup></button></div>` : ''}`
      + (top && music && tab !== 'lib' ? `<div class="topres" title="Play"><img src="${esc(top.thumb || 'ri.png')}" onerror="this.src='ri.png'" alt=""><div><b>${esc(top.title)}</b><small>Top result, ${esc(top.artist)}</small></div><span class="go">${I.play}</span></div>` : '')
      + (tab === 'lib' ? side : tab === 'all' && side ? `<div class="sres"><div><h2>Songs</h2>${main}</div><div><h2>Your library</h2>${side}</div></div>` : main);
    bindRows(r); r.querySelectorAll('.stabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; paint(); }); const t = r.querySelector('.topres'); if (t) { t.onclick = () => playList(list, 0); t.oncontextmenu = e => { e.preventDefault(); trackMenu(list[0], e.clientX, e.clientY, { key: 'search' }); }; }
  };
  paint();
  try { const l = await invoke('search', { query: q, mode: MODE() }); if (me !== run) return; list = ctxLists.search = l; } catch (e) { if (me !== run) return; err = String(e); }
  if (norm(qEl.value.trim()) !== norm(q) && !qEl.value) return;   // the field was emptied meanwhile
  paint();
};
window.SEARCH = { hide, mine, norm };
})();
