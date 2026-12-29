// Updates: looks at start and twice a day, installs by itself where it can, and says when a restart will switch over.
(() => {
let info = null, busy = null, note = 'RI Music also looks by itself when it starts', seen = '';
const bar = document.createElement('div'); bar.id = 'updBar'; bar.className = 'glass hidden';
bar.innerHTML = '<span></span><button class="sbtn" data-a="go"></button><button class="upx" data-a="no" title="Later">✕</button>';
$('#app').appendChild(bar);
const auto = () => S.sys?.autoUpd !== false;

/* what the button does now, and the words beside it */
function step() {
  if (busy) return ['Working…', null];
  if (!info?.newer) return ['Check now', () => check(true)];
  if (info.ready) return ['Restart now', restart];
  if (info.how === 'manual') return ['Download', () => invoke('open_url', { url: info.page }).catch(e => toast(String(e)))];
  return ['Update now', () => install(true)];
}
function paint() {
  const [label, run] = step();
  const s = $('#updS'), b = $('#updB');
  if (s) s.textContent = note;
  if (b) { b.textContent = label; b.disabled = !run; b.onclick = run; }
  const key = info?.newer ? `${info.latest} ${info.ready} ${!!busy}` : '';
  bar.classList.toggle('hidden', !key || seen === key || (!!busy && auto() && info.how === 'self'));
  bar.querySelector('span').textContent = note; const go = bar.querySelector('[data-a=go]'); go.textContent = label; go.disabled = !run;
  bar.onclick = e => { const a = e.target.closest('button')?.dataset.a; if (a === 'no') { seen = key; paint(); } else if (a === 'go') run?.(); };
}
function describe() {
  if (!info.newer) return `You have the newest version (${info.current})`;
  if (info.ready) return `RI Music ${info.latest} is ready. Restart to use it`;
  if (info.how === 'password') return `RI Music ${info.latest} is out. Installing asks for your password`;
  return `RI Music ${info.latest} is out`;
}
async function check(asked) {
  if (busy) return;
  busy = 'check'; note = 'Looking…'; if (asked) paint();
  try { info = await invoke('update_check'); note = describe(); if (asked) seen = ''; }
  catch (e) { note = String(e); }
  busy = null; paint();
  if (info?.newer && !info.ready && info.how === 'self' && auto()) install(false);
}
async function install(asked) {
  if (busy) return;
  busy = 'install'; note = `Downloading RI Music ${info.latest}…`; if (asked) seen = ''; paint();
  try { await invoke('update_install'); info.ready = true; note = describe(); seen = ''; alog('update: ready ' + info.latest); }
  catch (e) { note = String(e); alog('update: ' + e); if (asked) toast(String(e), 6000); }
  busy = null; paint();
}
async function restart() { try { await invoke('save_state', { data: JSON.stringify(S) }); await invoke('update_restart'); } catch (e) { toast(String(e), 6000); } }

window.UPD = { bind: () => paint(), check };
invoke('selftest').then(m => { if (m) return; setTimeout(() => check(false), 8000); setInterval(() => check(false), 12 * 3600e3); });
})();
