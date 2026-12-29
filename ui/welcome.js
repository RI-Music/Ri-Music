// The first-run welcome: hello, who you are, your music, a theme, then five pointers around the app. Shown once; Settings > About brings it back.
(() => {
const P = window.PLX;
const HELLO = {   // [hello, welcome to RI Music, written right to left]
  en: ['Hello', 'Welcome to RI Music'], ar: ['مرحبا', 'أهلا بك في RI Music', 1], fr: ['Bonjour', 'Bienvenue dans RI Music'], de: ['Hallo', 'Willkommen bei RI Music'],
  es: ['Hola', 'Te damos la bienvenida a RI Music'], it: ['Ciao', 'Ti diamo il benvenuto in RI Music'], pt: ['Olá', 'Boas-vindas ao RI Music'], tr: ['Merhaba', 'RI Music’e hoş geldin'],
  nl: ['Hallo', 'Welkom bij RI Music'], sv: ['Hej', 'Välkommen till RI Music'], pl: ['Cześć', 'Witaj w RI Music'], ru: ['Привет', 'Добро пожаловать в RI Music'],
  hi: ['नमस्ते', 'RI Music में आपका स्वागत है'], ja: ['こんにちは', 'RI Music へようこそ'], zh: ['你好', '欢迎使用 RI Music'], ko: ['안녕하세요', 'RI Music에 오신 것을 환영합니다'],
  he: ['שלום', 'ברוכים הבאים ל־RI Music', 1], fa: ['سلام', 'به RI Music خوش آمدید', 1], id: ['Halo', 'Selamat datang di RI Music'],
};
const mine = () => (navigator.languages?.[0] || navigator.language || 'en').slice(0, 2).toLowerCase();
const KINDS = [['gamer', 'Gamer', 'neon'], ['student', 'Student', 'lavender'], ['creator', 'Creator', 'sunset'], ['coder', 'Developer', 'midnight'], ['night', 'Night owl', 'obsidian'], ['gym', 'Gym', 'ember'], ['music', 'Music lover', 'apple']];
const WHO = ['Just me', 'My family', 'Friends', 'At work'];
const PLACES = [['youtube', 'YouTube Music'], ['spotify', 'Spotify'], ['soundcloud', 'SoundCloud'], ['local', 'Files on this computer'], ['subsonic', 'Navidrome / Subsonic'], ['jellyfin', 'Jellyfin'], ['plex', 'Plex']];
const LINKS = [['GitHub', 'https://github.com/OmarHawash-Ri'], ['@ri.projects', 'https://www.instagram.com/ri.projects'], ['@omar.hawash', 'https://www.instagram.com/omar.hawash'], ['@me.omar.hawash', 'https://www.instagram.com/me.omar.hawash'], ['TikTok', 'https://www.tiktok.com/@me.omar.hawash'], ['YouTube', 'https://www.youtube.com/@omarhawash'], ['Snapchat', 'https://www.snapchat.com/@omarhk1']];

let box = null, at = 0, picked = [], timer = 0;
const me = () => (S.me ||= { name: '', who: '', kinds: [] });
const h = s => esc(s);

const STEPS = [
  { /* hello */
    html: () => { const [hi, wel, rtl] = HELLO[mine()] || HELLO.en; return `<div class="wl-hello"><div class="wl-rec"><img src="ri.png" alt=""></div><h1 id="wlHi" ${rtl ? 'dir="rtl"' : ''}>${hi}</h1><p ${rtl ? 'dir="rtl"' : ''}>${wel}</p></div>`; },
    next: 'Start',
    bind() {
      // a few hellos pass by, and it settles on yours
      const own = HELLO[mine()] ? mine() : 'en', round = ['en', 'ar', 'fr', 'ja', 'es', 'ko', 'de'].filter(k => k !== own).slice(0, 5).concat(own), el = box.querySelector('#wlHi'); let i = 0;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const show = () => { if (!el.isConnected) return; const [t, , rtl] = HELLO[round[i]]; el.textContent = t; el.dir = rtl ? 'rtl' : 'ltr'; el.classList.remove('in'); el.offsetWidth; el.classList.add('in'); if (++i < round.length) timer = setTimeout(show, 620); };
      show();
    },
  },
  { /* who */
    html: () => `<h2>What should we call you?</h2><input id="wlName" class="wl-name" maxlength="24" placeholder="Your name" value="${h(me().name)}" autocomplete="off" spellcheck="false">
      <h3>Who listens here?</h3><div class="wl-chips" id="wlWho">${WHO.map(w => `<button class="${me().who === w ? 'on' : ''}">${w}</button>`).join('')}</div>
      <h3>What kind of person are you?</h3><div class="wl-chips" id="wlKind">${KINDS.map(([k, n]) => `<button data-k="${k}" class="${me().kinds.includes(k) ? 'on' : ''}">${n}</button>`).join('')}</div>`,
    bind() {
      const n = box.querySelector('#wlName'); n.oninput = () => { me().name = n.value; save(); }; n.onkeydown = e => { if (e.key === 'Enter') go(1); }; setTimeout(() => n.focus(), 350);
      box.querySelector('#wlWho').onclick = e => { const b = e.target.closest('button'); if (!b) return; me().who = b.textContent; save(); [...b.parentNode.children].forEach(x => x.classList.toggle('on', x === b)); };
      box.querySelector('#wlKind').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k, l = me().kinds; l.includes(k) ? l.splice(l.indexOf(k), 1) : l.push(k); b.classList.toggle('on'); save(); };
    },
  },
  { /* which places */
    html: () => `<h2>Where is your music?</h2><p>Pick all that you use. You connect them next, or later.</p>
      <div class="wl-places" id="wlPlaces">${PLACES.map(([k, n]) => `<button data-k="${k}" class="${picked.includes(k) ? 'on' : ''}">${n}</button>`).join('')}</div>`,
    bind() { box.querySelector('#wlPlaces').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k; picked.includes(k) ? picked.splice(picked.indexOf(k), 1) : picked.push(k); b.classList.toggle('on'); }; },
  },
  { /* connect them, one tab each. The panel is the same one Settings uses, so playlists come in and are sorted the usual way */
    skipIf: () => !picked.length,
    html: () => `<h2>Connect them</h2><div class="wl-tabs" id="wlTabs">${picked.map((k, i) => `<button data-k="${k}" class="${i ? '' : 'on'}">${PLACES.find(p => p[0] === k)[1]}</button>`).join('')}</div><div class="popish wl-src" id="wlSrc"></div>`,
    bind() {
      const src = box.querySelector('#wlSrc'), tabs = box.querySelector('#wlTabs');
      const open = k => { P.accountsMenu(0, 0, src); src.querySelector(`.tile[data-t="${k}"]`)?.click(); [...tabs.children].forEach(b => b.classList.toggle('on', b.dataset.k === k)); };
      tabs.onclick = e => { const b = e.target.closest('button'); if (b) open(b.dataset.k); };
      open(picked[0]);
    },
  },
  { /* theme */
    html: () => {
      const want = [...new Set(me().kinds.map(k => KINDS.find(x => x[0] === k)?.[2]).concat('obsidian', 'apple', 'midnight').filter(Boolean))].slice(0, 3), rest = Object.keys(P.THEMES).filter(k => !want.includes(k));
      const sw = k => { const c = P.THEMES[k] || ({ obsidian: ['#fa2d55', '#6a4cff', '#12b5ff'], apple: ['#fa2d48', '#2c2c2e', '#8e8e93'], midnight: ['#3b82f6', '#0f172a', '#22d3ee'] })[k]; return `<button data-t="${k}" class="${P.U().theme === k ? 'on' : ''}" style="--a:${c[0]};--b:${c[1]};--c:${c[2]}"><i></i>${P.THEME_NAMES[k]}</button>`; };
      return `<h2>Pick a look</h2><h3>${me().kinds.length ? 'Suggested for you' : 'Good places to start'}</h3><div class="wl-themes big">${want.map(sw).join('')}</div><h3>More</h3><div class="wl-themes">${rest.map(sw).join('')}</div>`;
    },
    bind() { box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { P.U().theme = b.dataset.t; P.U().accent = ''; P.applyUi(); save(); box.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b)); }); },
  },
  { /* the maker, then begin */
    html: () => `<h2>${me().name.trim() ? `All set, ${h(me().name.trim())}` : 'All set'}</h2><p>RI Music is made by Omar. Say hi.</p><div class="wl-links">${LINKS.map(([n, u]) => `<button data-u="${u}">${n}</button>`).join('')}</div>`,
    next: 'Let’s begin',
    bind() { box.querySelectorAll('[data-u]').forEach(b => b.onclick = () => invoke('open_url', { url: b.dataset.u }).catch(e => toast(String(e)))); },
  },
];

function paint() {
  clearTimeout(timer);
  const s = STEPS[at], body = box.querySelector('.wl-body');
  body.innerHTML = `<div class="wl-step">${s.html()}</div>`; s.bind?.();
  box.querySelector('.wl-next').textContent = s.next || 'Next';
  box.querySelector('.wl-back').style.visibility = at ? 'visible' : 'hidden';
  box.querySelector('.wl-dots').innerHTML = STEPS.map((_, i) => `<i class="${i === at ? 'on' : ''}"></i>`).join('');
}
function go(d) {
  do at += d; while (STEPS[at]?.skipIf?.());
  if (at >= STEPS.length) { close(); return tour(); }
  at = Math.max(0, at); paint();
}
function close() {
  clearTimeout(timer); box?.remove(); box = null; document.body.classList.remove('welcoming');
  S.welcomed = 1; save(); renderHome();
}
function start() {
  if (box) return;
  endTour(); at = 0; picked = []; window.SHELL?.nav('home');
  document.body.classList.add('welcoming');
  box = document.createElement('section'); box.id = 'welcome';
  box.innerHTML = '<button class="wl-skip">Skip</button><div class="wl-body"></div><footer><button class="wl-back">Back</button><div class="wl-dots"></div><button class="wl-next"></button></footer>';
  $('#app').appendChild(box);
  box.querySelector('.wl-skip').onclick = close;
  box.querySelector('.wl-back').onclick = () => go(-1);
  box.querySelector('.wl-next').onclick = () => go(1);
  // the player's keys (space, arrows) stay quiet while this is up
  box.addEventListener('keydown', e => e.stopPropagation());
  paint();
}

/* ---------- five pointers ---------- */
const POINTS = [
  ['#npBtn', 'The player', 'What is playing. Click it for the turntable and lyrics.'],
  ['#quick [data-pl="liked"]', 'Liked songs', 'Press the heart on a song and it lands here.'],
  ['#quick [data-pl="new"]', 'Playlists', 'Make your own. They line up beside Liked songs.'],
  ['#importBtn', 'Add a playlist', 'Paste a link and the list comes in.'],
  ['#setBtn', 'Settings', 'Sound, DJ, themes and your accounts.'],
];
let tEl = null, tAt = 0;
function endTour() { tEl?.remove(); tEl = null; removeEventListener('resize', place); }
function place() {
  const [sel, title, text] = POINTS[tAt], el = $(sel); if (!el) return next();
  el.scrollIntoView({ block: 'nearest' });
  const r = el.getBoundingClientRect(), a = $('#app').getBoundingClientRect(), hole = tEl.querySelector('.tr-hole'), card = tEl.querySelector('.tr-card');
  Object.assign(hole.style, { left: r.left - a.left - 8 + 'px', top: r.top - a.top - 8 + 'px', width: r.width + 16 + 'px', height: r.height + 16 + 'px' });
  card.querySelector('b').textContent = title; card.querySelector('p').textContent = text; card.querySelector('small').textContent = `${tAt + 1} of ${POINTS.length}`; card.querySelector('.tr-next').textContent = tAt === POINTS.length - 1 ? 'Done' : 'Next';
  const below = r.bottom - a.top + 20 + card.offsetHeight < a.height;
  card.style.top = (below ? r.bottom - a.top + 20 : Math.max(12, r.top - a.top - card.offsetHeight - 20)) + 'px';
  card.style.left = Math.max(12, Math.min(r.left - a.left + r.width / 2 - card.offsetWidth / 2, a.width - card.offsetWidth - 12)) + 'px';
}
function next() { if (++tAt >= POINTS.length) return endTour(); place(); }
function tour() {
  endTour(); tAt = 0;
  tEl = document.createElement('div'); tEl.id = 'tour';
  tEl.innerHTML = '<div class="tr-hole"></div><div class="tr-card"><small></small><b></b><p></p><div><button class="tr-skip">Skip</button><button class="tr-next"></button></div></div>';
  $('#app').appendChild(tEl);
  tEl.querySelector('.tr-skip').onclick = endTour; tEl.querySelector('.tr-next').onclick = next;
  addEventListener('resize', place);
  setTimeout(() => tEl && place(), 700);   // after the home screen has finished rising in
}

window.WELCOME = { start, tour };
// only for someone new: a library with anything in it means RI Music was already in use
const _init = window.RI.init;
window.RI.init = function () {
  const r = _init.apply(this, arguments);
  invoke('selftest').then(m => { if (!m && !S.welcomed && !S.history.length && !S.liked.length && !S.playlists.length) start(); });
  return r;
};
})();
