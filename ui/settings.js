// RI Music Settings: one glass sheet for every option (gear button, Ctrl+, or the Sources button).
// Ideas from YesPlayMusic (accent palette, lyric options, shortcut recorder) and Pear Desktop (plugin toggles); fresh code.
(() => {
const P = window.PLX, NP = window.NPX;
const SYS0 = { cacheMb: 0, close: 'quit', lyrSize: 1, lyrAlign: 'left', cards: 'disc', autoUpd: true, theme: 'dark', css: '', lyrBg: 'blur', lyrTime: false, mini: 'solid', skipDis: true, suggest: true, songGb: 3 };
const Y = () => { S.sys ||= {}; for (const k in SYS0) if (!(k in S.sys)) S.sys[k] = SYS0[k]; return S.sys; };
const ACCENTS = [['Lilac', '#a78bfa'], ['Sky', '#38bdf8'], ['Mint', '#34d399'], ['Sun', '#fbbf24'], ['Rose', '#fb7185'], ['Flame', '#f97316']];
const ACT_NAMES = { toggle: 'Play / pause', next: 'Next', prev: 'Previous', fwd: 'Forward 10 s', back: 'Back 10 s', volUp: 'Volume up', volDown: 'Volume down', mute: 'Mute', like: 'Like current', search: 'Search', lyrics: 'Lyrics', queue: 'Up next', mini: 'Mini player', settings: 'Settings' };
const keyLabel = k => k.replace('Arrow', '').replace('Space', 'Space').split('+').map(x => x.length === 1 ? x.toUpperCase() : x).map(x => `<kbd>${esc(x === 'Up' ? '↑' : x === 'Down' ? '↓' : x === 'Left' ? '←' : x === 'Right' ? '→' : x)}</kbd>`).join('');

/* everything that changes the page: applied at start and after each change */
function applySys() {
  const y = Y(), b = document.body.classList;
  b.toggle('sleeves', y.cards === 'sleeve'); P.U().square = y.cards === 'square'; P.applyUi(); if (!applySys.lim) { applySys.lim = 1; if (y.songGb !== 3) invoke('store_limit', { mb: Math.round(y.songGb * 1024) }).catch(() => {}); }
  document.documentElement.style.setProperty('--lyrk', y.lyrSize); b.toggle('lyrc', y.lyrAlign === 'center'); window.DESKX?.applyDesk();
}
const _init = window.RI.init; window.RI.init = function () { applySys(); return _init.apply(this, arguments); };
if (S.history.length || S.sys) applySys();   // the library may already be loaded when this file runs

const sheet = document.createElement('section'); sheet.id = 'settings'; sheet.className = 'hidden glass';
sheet.innerHTML = `<nav id="setNav"><div class="set-h">Settings</div></nav><div id="setBody"></div><button id="setX" title="Close (Esc)">${I.close}</button>`;
$('#app').appendChild(sheet);
const body = $('#setBody');

const SEC = [
  ['appearance', 'Appearance', '<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.56-2.5 5.56-5.55C21.97 6.01 17.46 2 12 2z"/>'],
  ['playback', 'Playback & DJ', '<polygon points="6 3 20 12 6 21 6 3"/>'],
  ['audio', 'Audio & equalizer', '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'],
  ['lyrics', 'Lyrics & Now Playing', '<path d="M22 17a2 2 0 0 1-2 2H6.8a2 2 0 0 0-1.4.6l-2.2 2.2A.7.7 0 0 1 2 21.3V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"/><path d="M7 9h10M7 13h6"/>'],
  ['mods', 'Mods', '<path d="M12 2 2 7l10 5 10-5z"/><path d="M12 22V12M2 7v10l10 5 10-5V7"/>'],
  ['downloads', 'Downloads', '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>'],
  ['sources', 'Sources & accounts', '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'],
  ['scrobble', 'Scrobbling & Discord', '<path d="M4 13h2.5l2-6 3.5 11 3-9 1.5 4H20"/>'],
  ['shortcuts', 'Keyboard shortcuts', '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>'],
  ['system', 'System', '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>'],
  ['about', 'About', '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>'],
];
$('#setNav').insertAdjacentHTML('beforeend', SEC.map(([id, name, ic]) => `<button data-s="${id}">${IC(ic)}<span>${name}</span></button>`).join(''));
let curSec = 'appearance';

/* row builders: each returns { html, bind(el) } */
const row = (l, d, ctl) => `<div class="srow"><div class="sl"><b>${l}</b>${d ? `<small>${d}</small>` : ''}</div><div class="sc">${ctl}</div></div>`;
const R = {
  h: t => ({ html: `<h3 class="sh">${t}</h3>` }),
  toggle: (l, d, get, set) => ({ html: row(l, d, `<i class="sw ${get() ? 'on' : ''}"></i>`), bind: el => el.querySelector('.sw').onclick = () => { set(!get()); done(); } }),
  seg: (l, d, opts, get, set) => ({ html: row(l, d, `<div class="sseg">${opts.map(([t, v], i) => `<button data-i="${i}" class="${get() === v ? 'on' : ''}">${t}</button>`).join('')}</div>`), bind: el => el.querySelectorAll('.sseg button').forEach(b => b.onclick = () => { set(opts[+b.dataset.i][1]); done(); }) }),
  range: (l, d, min, max, get, set, f = v => v) => ({ html: row(l, d, `<input type="range" min="${min}" max="${max}" value="${get()}"><span class="rv">${f(get())}</span>`), bind: el => { const r = el.querySelector('input'); fill(r); r.oninput = () => { set(+r.value); fill(r); el.querySelector('.rv').textContent = f(+r.value); save(); }; } }),
  btn: (l, d, text, fn) => ({ html: row(l, d, `<button class="sbtn">${text}</button>`), bind: el => el.querySelector('.sbtn').onclick = () => fn(el) }),
  html: (html, bind) => ({ html, bind }),
};
const SITE = 'https://ri-music.github.io/Ri-Music/', copy = (t, said) => navigator.clipboard.writeText(t).then(() => toast(said), () => toast('Could not copy it'));
const done = () => { save(); applySys(); render(); };

function sections(id) {
  const u = P.U(), y = Y(), n = NP.N();
  if (id === 'appearance') return [
    R.seg('Light or dark', 'Auto follows your system', [['Dark', 'dark'], ['Auto', 'auto'], ['Light', 'light']], () => y.theme, v => y.theme = v),
    R.h('Theme'),
    R.html('<div class="note" style="margin:12px 0 0">Obsidian and Midnight take their colour from the cover that is playing. Midnight and Apple have no glass, so they are the lightest.</div>'),
    R.html(`<div class="themes big">${Object.keys(P.THEMES).map(k => { const t = P.THEMES[k] || ['#fa2d55', '#6a4cff', '#12b5ff']; return `<button class="theme ${u.theme === k ? 'sel' : ''}" data-t="${k}" style="--a:${t[0]};--b:${t[1]};--c:${t[2]}"><i></i><span>${P.THEME_NAMES[k]}</span></button>`; }).join('')}</div>`,
      el => el.querySelectorAll('.theme').forEach(b => b.onclick = () => { u.theme = b.dataset.t; done(); })),
    R.html(row('Accent colour', 'Buttons, switches and highlights', `<div class="accs"><button class="acc auto ${u.accent ? '' : 'on'}" data-c="" title="Follow theme"></button>${ACCENTS.map(([nm, c]) => `<button class="acc ${u.accent === c ? 'on' : ''}" data-c="${c}" style="--c:${c}" title="${nm}"></button>`).join('')}<input type="color" value="${u.accent || '#fa2d55'}" title="Custom"></div>`),
      el => { el.querySelectorAll('.acc').forEach(b => b.onclick = () => { u.accent = b.dataset.c; done(); }); el.querySelector('input').onchange = e => { u.accent = e.target.value; done(); }; }),
    R.h('Library look'),
    R.seg('Covers', 'How songs and playlists show on the home screen', [['Discs', 'disc'], ['Vinyl sleeves', 'sleeve'], ['Square', 'square']], () => y.cards, v => y.cards = v),
    R.html(`<div class="cardprev ${y.cards}"><div class="card ${y.cards === 'sleeve' ? '' : ''}"><div class="cv" style="background-image:url('ri.png')"><span class="hole"></span></div><div class="n">Not playing</div></div><div class="card now"><div class="cv" style="background-image:url('${esc(cur?.thumb || 'ri.png')}')"><span class="hole"></span></div><div class="n">Playing</div></div></div>`),
    R.toggle('Aurora background', 'Soft colour from the album art behind everything', () => u.aurora, v => u.aurora = v),
    R.toggle('Moving background', 'The aurora drifts slowly (uses more battery)', () => u.aurAnim, v => u.aurAnim = v),
    R.toggle('Animations', 'Cards rising, discs spinning, smooth transitions', () => u.anim, v => u.anim = v),
    R.toggle('Light mode', 'No blur and nothing spins. For older laptops, or when the fan gets loud. Turns on by itself on small computers', () => u.saver, v => u.saver = v),
    R.toggle('Auto-save power when idle', 'After 20 s untouched, or when the window is in the background, animations and the visualizer pause. Move the mouse and it wakes instantly', () => u.idleSave !== false, v => u.idleSave = v),
    R.range('Glass blur', 'How frosted the glass panels look', 6, 50, () => u.blur, v => { u.blur = v; P.applyUi(); }, v => v + 'px'),
    R.h('Custom style'),
    R.html(`<div class="note">Your own CSS, applied on top of everything. Load a .css file or type below. Handy variables: <code>--c1 --c2 --c3 --accent --blur</code>.</div><textarea class="cssbox" id="cssBox" spellcheck="false" placeholder="/* e.g. :root { --accent: #ff8a00; } */">${esc(y.css || '')}</textarea>
      <div class="srow" style="border:0;padding:8px 0"><div class="sc"><button class="sbtn" id="cssApply">Apply</button><button class="sbtn" id="cssFile">Load .css file…</button><button class="sbtn" id="cssClear">Clear</button><input type="file" id="cssPick" accept=".css,text/css" hidden></div></div>`, el => {
      const set = t => { y.css = t; save(); window.DESKX.applyDesk(); };
      el.querySelector('#cssApply').onclick = () => { set(el.querySelector('#cssBox').value); toast('Style applied'); };
      el.querySelector('#cssClear').onclick = () => { set(''); el.querySelector('#cssBox').value = ''; toast('Style cleared'); };
      el.querySelector('#cssFile').onclick = () => el.querySelector('#cssPick').click();
      el.querySelector('#cssPick').onchange = async e => { const f = e.target.files[0]; if (!f) return; const t = await f.text(); el.querySelector('#cssBox').value = t; set(t); toast('Loaded ' + f.name); };
    }),
  ];
  if (id === 'playback') return [
    R.h('Between two songs'),
    R.html(`<div class="mixopts">${[['off', 'Off', 'One song ends, the next begins', '<path d="M2 24V10h44v14M54 24V10h44v14"/>'], ['cross', 'Crossfade', 'The end fades into the next song', '<path d="M2 24V10h38l24 14M36 24l24-14h38v14"/>'], ['dj', 'DJ Ri', 'Mixed on the beat, like a DJ', '<path d="M2 24V10h54M44 24V10h54v14"/><path d="M12 15v5M22 15v5M32 15v5M44 13v9M50 13v9M56 13v9M68 15v5M78 15v5M88 15v5" stroke-width="2.6"/>']].map(([k, nm, d, p]) => `<button class="mixopt ${window.DJ.mode() === k ? 'on' : ''}" data-m="${k}"><svg viewBox="0 0 100 34" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" preserveAspectRatio="none">${p}</svg><b>${nm}</b><small>${d}</small></button>`).join('')}</div>`,
      el => el.querySelectorAll('.mixopt').forEach(b => b.onclick = () => { window.DJ.set(b.dataset.m); done(); })),
    ...(DJ.mode() === 'cross' ? [R.seg('Crossfade length', '', [['3 s', 3], ['6 s', 6], ['10 s', 10], ['14 s', 14]], () => S.fx.cross, v => S.fx.cross = v)] : []),
    ...(DJ.mode() === 'dj' ? [R.toggle('Best order for AutoPlay', 'Of the next three songs AutoPlay picked, the one that fits best in tempo and key plays first. Songs you queued keep their place', () => S.fx.djSort !== false, v => S.fx.djSort = v),
      R.html(`<div class="note">DJ Ri listens to each song once (about half a second of work) and remembers its beat: ${Object.keys(DJ.known()).length} songs so far. It blends when the tempos are close, rides a filter when they are not, and waits for the last sung line.</div>`)] : []),
    ...(DJ.mode() === 'off' ? [R.toggle('Gapless playback', 'The next song starts right as this one ends, with no silence in between', () => S.fx.gapless !== false, v => S.fx.gapless = v)] : []),
    R.h('Playing'),
    R.seg('Speed', '', [['0.75×', .75], ['1×', 1], ['1.25×', 1.25], ['1.5×', 1.5]], () => S.fx.speed, v => { S.fx.speed = v; players.forEach(q => q.playbackRate = v); }),
    R.toggle('Skip non-music parts', 'SponsorBlock: intros, outros and talking in music videos', () => S.fx.sb, v => { S.fx.sb = v; if (!v) segs = []; else if (cur) loadSegments(cur); }),
    R.h('AutoPlay'),
    R.toggle('AutoPlay', 'Keep playing similar music when the queue runs out', () => n.auto, v => { n.auto = v; NP.applySkin(); }),
    R.seg('AutoPlay picks', '', [['For you', 'taste'], ['Familiar', 'familiar'], ['Discovery', 'discovery']], () => n.mode, v => { n.mode = v; NP.applySkin(); }),
    R.h('More'),
    R.seg('Sleep timer', sleepT ? `Stops in about ${sleepT.m} min` : 'Fade out and stop', [['Off', 0], ['15 min', 15], ['30 min', 30], ['60 min', 60]], () => sleepT ? sleepT.m : 0, v => { clearTimeout(sleepT?.id); sleepT = v ? { m: v, id: setTimeout(fadeOutStop, v * 60000) } : null; }),
    R.toggle('Search suggestions', 'What you type is sent to YouTube to suggest searches. Off: only your own library and recent searches', () => y.suggest !== false, v => y.suggest = v),
    R.toggle('Skip songs I disliked', 'Songs marked “Don\'t play this again” are skipped when they come up by themselves', () => y.skipDis !== false, v => y.skipDis = v),
    R.toggle('Song notifications', 'A desktop notification when the song changes and RI Music is in the background', () => !!S.fx.notify, v => S.fx.notify = v),
    R.seg('Video quality', 'Video mode', [['480p', 480], ['720p', 720], ['1080p', 1080]], () => S.fx.vh || 720, v => P.setVq(v)),
  ];
  if (id === 'audio') return [
    R.h('Output'),
    R.html(row('Output device', 'Where RI Music plays: speakers, headphones, Bluetooth, HDMI…', `<select class="ssel" id="outSel"><option>Looking…</option></select><button class="sbtn" id="outRe" title="Look again">↻</button>`), el => {
      const fillOut = async () => {
        const sel = el.querySelector('#outSel');
        try {
          const o = await invoke('audio_outputs');
          sel.innerHTML = `<option value="">System default${o.default ? ' (' + esc((o.list.find(x => x.name === o.default) || {}).desc || o.default) + ')' : ''}</option>` + o.list.map(d => `<option value="${esc(d.name)}" ${S.fx.out === d.name ? 'selected' : ''}>${esc(d.desc)}</option>`).join('');
        } catch (e) { sel.innerHTML = `<option>${esc(String(e))}</option>`; sel.disabled = true; }
      };
      el.querySelector('#outSel').onchange = async e => { S.fx.out = e.target.value; save(); const n = await invoke('audio_route', { sink: S.fx.out }).catch(err => (toast('Could not switch: ' + err, 5000), -1)); if (n >= 0) toast(n ? 'Sound moved to ' + e.target.selectedOptions[0].textContent : 'Saved: it switches as soon as something plays'); };
      el.querySelector('#outRe').onclick = fillOut; fillOut();
    }),
    R.seg('Audio quality', 'Streaming quality for songs (new songs use it right away)', [['Data saver', 'low'], ['Standard', 'std'], ['High', 'high']], () => S.fx.aq || 'std', v => { S.fx.aq = v; urlCache.clear(); pre = null; }),
    R.h('Equalizer'),
    R.html(`<div class="popish" id="eqBox"></div>`, el => P.eqMenu(0, 0, el.querySelector('#eqBox'))),
    R.h('Sound'),
    R.toggle('Normalize volume', 'Quiet and loud songs play at a similar level', () => u.norm, v => P.setNorm(v)),
    R.toggle('Natural volume curve', 'Finer steps at low volume, closer to how loud it sounds to you', () => !!S.fx.curve, v => { S.fx.curve = v; if (!fading) players.forEach(p => p.volume = VOL()); }),
    R.toggle('Skip silences', 'Jump over long quiet stretches: slow intros, gaps, silent endings', () => u.skipSil, v => P.audio('skipSil', v)),
    R.toggle('Mono', 'Both channels mixed together, handy with one earbud', () => u.mono, v => P.audio('mono', v)),
    R.range('Balance', 'Lean the sound left or right', -100, 100, () => u.bal || 0, v => P.audio('bal', v), v => v === 0 ? 'Centre' : (v < 0 ? 'L ' : 'R ') + Math.abs(v)),
    R.seg('Visualizer', 'Shows on the Now Playing screen (costs some CPU)', [['Ring', 'ring'], ['Bars', 'bars'], ['Wave', 'wave'], ['Off', 'off']], () => u.viz, v => P.setViz(v)),
  ];
  if (id === 'lyrics') return [
    R.h('Lyrics'),
    R.seg('Lyrics size', '', [['S', .8], ['M', 1], ['L', 1.2], ['XL', 1.45]], () => y.lyrSize, v => y.lyrSize = v),
    R.seg('Lyrics alignment', '', [['Left', 'left'], ['Centre', 'center']], () => y.lyrAlign, v => y.lyrAlign = v),
    R.toggle('Show timestamps', 'The time of each line, in front of it (synced lyrics)', () => !!y.lyrTime, v => y.lyrTime = v),
    R.seg('Background', 'Behind the lyrics on Now Playing', [['Plain', 'off'], ['Blurred cover', 'blur'], ['Dynamic', 'dyn']], () => y.lyrBg || 'blur', v => y.lyrBg = v),
    R.h('Now Playing'),
    R.seg('Skin', '', [['Default', 'default'], ['Vinyl turntable', 'vinyl'], ['Poster', 'poster']], () => n.skin, v => { n.skin = v; NP.applySkin(); }),
    R.seg('Record colour', 'Vinyl skin', [['Match art', 'art'], ['Black', 'black'], ['Custom', 'custom']], () => n.col, v => { n.col = v; NP.applySkin(); }),
    R.html(`<div class="fins">${NP.FINS.map(([fid, nm]) => `<button class="fin ${n.fin === fid ? 'sel' : ''}" data-f="${fid}"><i class="record" data-fin="${fid}" style="--rec:${n.col === 'black' ? '#15161a' : n.col === 'custom' ? n.custom : 'var(--c1)'};animation:none;width:34px"></i>${nm}</button>`).join('')}</div>`,
      el => el.querySelectorAll('.fin').forEach(b => b.onclick = () => { n.fin = b.dataset.f; n.skin = 'vinyl'; NP.applySkin(); done(); })),
  ];
  if (id === 'downloads') {
    const items = DLX.items.slice().reverse(), done = items.filter(d => d.state === 'done'), size = done.reduce((a, d) => a + (d.size || 0), 0);
    return [
      R.html(`<div class="note">Downloaded songs play with no internet and are saved as normal audio files in <code>~/Music/RI Music</code>. Download from a song's ⋯ menu or the ⇩ button in Now Playing.</div><div class="sub" style="margin:4px 0 8px">${done.length} song${done.length === 1 ? '' : 's'} · ${(size / 1048576).toFixed(size > 1e8 ? 0 : 1)} MB</div>`),
      R.html(items.length ? `<div class="dls">${items.map(d => `<div class="dl" data-id="${esc(d.id)}"><img src="${esc(d.thumb || 'ri.png')}" onerror="this.src='ri.png'" alt=""><div><b>${esc(d.title)}</b><small>${esc(d.artist)} · ${d.state === 'done' ? (d.size / 1048576).toFixed(1) + ' MB' : d.state === 'running' ? 'downloading…' : 'failed: ' + esc(d.err || '')}</small></div><button class="sbtn" data-a="rm">${d.state === 'error' ? 'Remove' : 'Delete'}</button></div>`).join('')}</div>` : '<div class="empty">Nothing downloaded yet.</div>',
        el => el.querySelectorAll('[data-a=rm]').forEach(b => b.onclick = () => DLX.remove(b.closest('.dl').dataset.id))),
      R.btn('Open the folder', 'In your file manager', 'Open', () => invoke('dl_open').catch(() => {})),
    ];
  }
  if (id === 'sources') return [R.html(`<div class="popish" id="srcBox"></div>`, el => P.accountsMenu(0, 0, el))];
  if (id === 'scrobble') return [
    R.html(`<div class="note">Last.fm sign-in is under <b>Sources &amp; accounts</b> → the pulse tile.</div><div class="popish" id="connBox"></div>`, el => P.connMenu(0, 0, el.querySelector('#connBox'))),
  ];
  if (id === 'shortcuts') {
    const K = KEYS();
    return [
      R.html(`<div class="note">Click a shortcut, then press the new key combination. Esc cancels. Shortcuts don't fire while you type.</div><div class="keys">${Object.keys(ACT_NAMES).map(a => `<div class="krow"><span>${ACT_NAMES[a]}</span><button class="kbtn" data-a="${a}">${keyLabel(K[a] || '')}</button></div>`).join('')}</div>`,
        el => el.querySelectorAll('.kbtn').forEach(b => b.onclick = () => {
          el.querySelectorAll('.kbtn').forEach(x => x.classList.remove('rec')); b.classList.add('rec'); b.innerHTML = 'Press keys…'; window.__recKey = true;
          const h = e => {
            if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); removeEventListener('keydown', h, true); window.__recKey = false;
            if (e.key !== 'Escape') { const k = keyOf(e), K2 = KEYS(); const clash = Object.keys(K2).find(a => a !== b.dataset.a && K2[a] === k); S.keys ||= {}; if (clash) S.keys[clash] = ''; S.keys[b.dataset.a] = k; if (clash) toast(`Moved from "${ACT_NAMES[clash]}"`); }
            done();
          };
          addEventListener('keydown', h, true);
        })),
      R.btn('Restore defaults', '', 'Reset', () => { S.keys = {}; done(); }),
    ];
  }
  if (id === 'system') return [
    R.h('Storage'),
    R.html('<div class="stor" style="padding:14px 0"><b id="stT">…</b><small id="stS"></small><div class="sbar" id="stB"></div><div class="sleg" id="stL"></div></div>', async el => {
      const [a, c] = await Promise.all([invoke('store_info').catch(() => ({ bytes: 0, songs: 0 })), invoke('cache_info').catch(() => ({ bytes: 0 }))]), dl = DLX.items.filter(d => d.state === 'done').reduce((n, d) => n + (d.size || 0), 0);
      const mb = b => b > 1e9 ? (b / 1073741824).toFixed(1) + ' GB' : Math.round(b / 1048576) + ' MB', P3 = [['Saved songs', a?.bytes || 0, '#8b7bff'], ['Downloads', dl, '#34c98a'], ['Pictures and web data', c?.bytes || 0, '#ffb04a']], sum = P3.reduce((n, x) => n + x[1], 0) || 1; if (!el.isConnected) return;
      el.querySelector('#stT').textContent = mb(sum); el.querySelector('#stS').textContent = `${a?.songs || 0} songs start at once from this computer`; el.querySelector('#stB').innerHTML = P3.filter(x => x[1]).map(x => `<i style="width:${x[1] / sum * 100}%;background:${x[2]}"></i>`).join(''); el.querySelector('#stL').innerHTML = P3.map(x => `<span><i style="background:${x[2]}"></i>${x[0]} ${mb(x[1])}</span>`).join('');
    }),
    R.seg('Space for saved songs', 'The ones not played for longest go first', [['500 MB', .5], ['1 GB', 1], ['3 GB', 3], ['10 GB', 10]], () => y.songGb, v => { y.songGb = v; invoke('store_limit', { mb: Math.round(v * 1024) }).then(() => render()).catch(() => {}); }),
    R.html(row('Cache', '<span id="cacheTxt">Measuring…</span>', `<button class="sbtn" id="cacheGo">Clear</button>`), async el => {
      const paint = async () => { const c = await invoke('cache_info').catch(() => ({ bytes: 0 })); $('#cacheTxt').textContent = c.pending ? 'Clears the next time RI Music starts' : `Pictures and web data: ${(c.bytes / 1048576).toFixed(c.bytes > 1e8 ? 0 : 1)} MB`; $('#cacheGo').disabled = !!c.pending; };
      $('#cacheGo').onclick = async () => { await invoke('cache_clear').catch(e => toast(String(e))); paint(); }; paint();
    }),
    R.seg('Cache limit', 'Pictures and web data are cleared at start when they grow past this (downloads are never touched)', [['No limit', 0], ['200 MB', 200], ['500 MB', 500], ['1 GB', 1024]], () => y.cacheMb || 0, v => y.cacheMb = v),
    R.h('Window'),
    R.seg('Close button', 'Keep playing in the background: open RI Music again to bring the window back', [['Quit', 'quit'], ['Keep playing', 'hide']], () => y.close, v => y.close = v),
    R.html(row('Start at login', 'Open RI Music when you sign in', `<i class="sw" id="autoSw"></i>`), async el => {
      const sw = el.querySelector('.sw'); sw.classList.toggle('on', await invoke('autostart_get').catch(() => false));
      sw.onclick = async () => { const on = !sw.classList.contains('on'); try { await invoke('autostart_set', { on }); sw.classList.toggle('on', on); toast(on ? 'RI Music will open when you sign in' : 'Start at login is off'); } catch (e) { toast('Could not change it: ' + e, 5000); } };
    }),
    R.h('Mini player'),
    R.seg('Mini player look', 'Ctrl+M shrinks RI Music to a small player', [['Solid', 'solid'], ['Glass', 'glass'], ['Ghost', 'ghost']], () => y.mini || 'solid', v => y.mini = v),
    R.html(`<div class="note">Ghost is see-through and fades while you are not pointing at it. Media keys, the tray menu and the KDE media widget control RI Music too.</div>`),
    R.h('Reset'),
    R.btn('Reset look', 'Theme, accent, covers and lyrics options back to default', 'Reset', () => { delete S.ui; delete S.sys; P.U(); window.MODS?.reset(); done(); toast('Look reset'); }),
  ];
  if (id === 'mods') return window.MODS ? window.MODS.rows(R, row, done) : [];
  if (id === 'about') return [
    R.h('RI Music'),
    R.html(`<div class="about"><img src="ri.png" alt=""><div><b>RI Music</b><span id="aboutV">version …</span><p>Ad-free music, videos and live radio. Free and open source.</p></div></div>`,
      async () => { try { $('#aboutV').textContent = 'version ' + await T.app.getVersion(); } catch { $('#aboutV').textContent = ''; } }),
    R.h('Updates'),
    R.html(row('Check for updates', '<span id="updS">RI Music also looks by itself when it starts</span>', '<button class="sbtn" id="updB">Check now</button>'), el => window.UPD?.bind(el)),
    R.toggle('Update automatically', 'Download and install new versions by themselves. They start the next time you open RI Music', () => Y().autoUpd, v => Y().autoUpd = v),
    R.btn('Welcome tour', 'Name, accounts, theme and the five pointers again', 'Show', () => { close(); window.WELCOME?.start(); }),
    R.h('Tell a friend'),
    R.btn('Share RI Music', 'Copies a short text with the download link', 'Copy', () => copy(`I listen with RI Music: no ads, a real turntable and a DJ that mixes on the beat. Free for Linux and Windows. ${SITE}\n#RIMusic #opensource #linux #musicplayer`, 'Copied. Paste it anywhere')),
    R.btn('Website', 'Downloads and pictures', 'Open', () => invoke('open_url', { url: SITE }).catch(e => toast(String(e)))),
    R.btn('Source code', 'Stars help other people find it', 'Open', () => invoke('open_url', { url: 'https://github.com/RI-Music/Ri-Music' }).catch(e => toast(String(e)))),
    R.h('Thanks to'),
    R.html(`<div class="note" style="margin:14px 0">Ideas from YesPlayMusic, Appy Music, AutoMix Engine, ReChord, Pear Desktop, OpenRadio, ytm-rs, Sonora, Rustle and Spotifast. Lyrics: LRCLIB and YouTube Music. Radio: Radio Browser. Skips: SponsorBlock. Font: Archivo.</div>`),
  ];
  return [];
}

function render() {
  if (sheet.classList.contains('hidden')) return;
  const y0 = body.scrollTop, rows = sections(curSec), name = SEC.find(s => s[0] === curSec)[1];
  let html = '', openC = false;                          // every heading starts a new card
  rows.forEach((r, i) => { const h = /^<h3 class="sh">(.*)<\/h3>$/.exec(r.html); if (h || !openC) { html += (openC ? '</div></section>' : '') + `<section class="scol">${h ? `<h3>${h[1]}</h3>` : i ? '' : `<h3>${name}</h3>`}<div class="scard">`; openC = true; } if (!h) html += `<div class="sr" data-r="${i}">${r.html}</div>`; });
  body.innerHTML = `<div id="setCards" class="${rows.length < 6 || ['mods', 'shortcuts', 'sources', 'downloads'].includes(curSec) ? 'wide' : ''}">${html}${openC ? '</div></section>' : ''}</div>`;
  rows.forEach((r, i) => r.bind && r.bind(body.querySelector(`[data-r="${i}"]`)));
  $('#setNav').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.s === curSec));
  body.scrollTop = y0;
}
function open(sec) { if (sec) curSec = sec; unpop(); sheet.classList.remove('hidden'); body.scrollTop = 0; render(); }
function close() { sheet.classList.add('hidden'); window.__recKey = false; }
$('#setNav').onclick = e => { const b = e.target.closest('button[data-s]'); if (b) { curSec = b.dataset.s; body.scrollTop = 0; render(); } };
$('#setX').onclick = close;
// clicking anything outside Settings closes it (and the click still does its job)
document.addEventListener('pointerdown', e => {
  if (sheet.classList.contains('hidden') || !e.target.closest || e.target.closest('#settings,#pop,#toast,#dots,#setBtn,#spBtn') || !e.target.isConnected) return;
  if (e.target.closest('#npBtn,#lyricsBtn') && !$('#stage').classList.contains('hidden')) window.__keepStage = Date.now();
  close();
}, true);
// nothing may ever scroll the window itself: only the lists inside it
document.addEventListener('scroll', e => { const t = e.target === document ? document.scrollingElement : e.target; if (t && (t === document.scrollingElement || t === document.body || t.id === 'app' || t.id === 'stage') && (t.scrollTop || t.scrollLeft)) { t.scrollTop = 0; t.scrollLeft = 0; } }, true);
addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.classList.contains('hidden') && !window.__recKey) close(); });
$('#setBtn').onclick = () => sheet.classList.contains('hidden') ? open() : close();
$('#spBtn').onclick = () => open('sources');
window.SETTINGS = { refresh: () => render(), refreshDl: () => { if (!sheet.classList.contains('hidden') && curSec === 'downloads') render(); }, open, close, toggle: () => sheet.classList.contains('hidden') ? open() : close() };

/* headless check (RI_SELFTEST=settings): open every section, log what rendered */
invoke('selftest').then(async m => {
  if (m !== 'settings') return; const sleep = ms => new Promise(r => setTimeout(r, ms));
  await sleep(2500); const out = [];
  for (const [id] of SEC) { open(id); await sleep(400); out.push(`${id}:${body.querySelectorAll('.sr').length} rows/${body.querySelectorAll('.sw,.sseg button,input,.kbtn,.tile,.theme').length} controls`); }
  alog('settings test: ' + out.join(' | '));
  open('appearance'); const before = Y().cards; [...body.querySelectorAll('.srow')].find(r => /Covers/.test(r.textContent)).querySelectorAll('.sseg button')[1].click(); await sleep(200);
  alog(`settings test: covers ${before} -> ${Y().cards}, body.sleeves=${document.body.classList.contains('sleeves')}, card style=${getComputedStyle(document.querySelector('.cardprev .cv')).borderRadius}`);
  Y().cards = before; applySys(); save(); close();
  alog('settings test: done'); await sleep(6000); T?.window?.getCurrentWindow?.()?.close();
});
})();
