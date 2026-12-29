
/* ---------- Mac only, added by mac.yml at build time (RI_SELFTEST=mac): real streams, clock speed, lyrics ---------- */
invoke('selftest').then(async m => {
  if (m !== 'mac') return; const sl = ms => new Promise(r => setTimeout(r, ms)), L = x => alog('mac test: ' + x);
  const rate = async get => { const c0 = get(), w0 = performance.now(); await sl(3000); return ((get() - c0) / (performance.now() - w0) * 1000).toFixed(2); };
  await sl(3000);
  try { // how fast do the clocks of this computer run, without any of the app's sound effects?
    const dir = await invoke('gapless_files'), r = await invoke('stream_info', { url: 'direct:file:' + dir + '/_gl_a.wav' });
    const a = new Audio(r.url); a.loop = false; a.volume = .02; await a.play(); await sl(500); const plain = await rate(() => a.currentTime); a.pause();
    const c = new AudioContext(); await c.resume(); await sl(500); L(`clock rate: plain player ${plain}, sound engine ${await rate(() => c.currentTime)} (${c.state})`); c.close();
  } catch (e) { L('clock test failed ' + e); }
  try { // a live radio station, from the internet through the app's own proxy
    const list = await invoke('radio_search', { query: 'jazz', limit: 12 }); L(`radio stations found: ${list.length}`); let ok = false;
    for (const s of list.slice(0, 6)) { const a = new Audio(); a.crossOrigin = 'anonymous'; a.volume = .02;
      try { a.src = await invoke('radio_play', { url: s.url, hls: !!s.hls }); a.play().catch(() => {}); await sl(8000); } catch (e) { L('radio ' + e); }
      if (a.currentTime > 2) { L(`PASS radio "${s.name || s.title}" played ${a.currentTime.toFixed(1)} s`); ok = true; a.pause(); a.src = ''; break; } a.pause(); a.src = ''; }
    if (!ok) L('FAIL radio: no station played');
  } catch (e) { L('FAIL radio ' + e); }
  try { // a song from SoundCloud, the way a click plays it
    const all = await invoke('search', { query: 'lofi chill beats' }); const sc = all.filter(t => t.source === 'soundcloud'); L(`search: ${all.length} results, ${sc.length} from SoundCloud`);
    const im = new Image(); im.src = (all.find(t => t.thumb) || {}).thumb || ''; let ok = false;
    for (const t of sc.slice(0, 3)) { playList([t], 0); for (let k = 0; k < 80 && !(au().currentTime > 5); k++) await sl(250);
      if (au().currentTime > 5) { L(`PASS song "${t.title}" played ${au().currentTime.toFixed(1)} s, level ${window.PLX.level()}`); ok = true; break; } }
    if (!ok) L('FAIL song: nothing from SoundCloud played'); au().pause(); L(`cover picture loaded: ${im.complete && im.naturalWidth > 0}`);
  } catch (e) { L('FAIL song ' + e); }
  try { // lyrics follow a far jump: where is the box right away and a little later?
    if (!$('#stage').classList.contains('hidden')) toggleStage(); toggleStage(); cur = { id: 'gl:x', title: 'x', artist: 'x', duration: 200, thumb: '', source: 'local', url: 'direct:file:/x' }; $('#stage').classList.add('lyrics-open');
    lyrSynced = true; lyr = [...Array(60)].map((_, i) => ({ t: i * 3, x: 'Line number ' + i })); lyrIdx = -1; const b = $('#lyricsBody'); b.innerHTML = lyr.map(l => `<div class="ln">${l.x}</div>`).join('');
    await sl(300); for (const t of [60, 175]) { syncLyrics(t); for (const w of [500, 2000]) { await sl(w); const a = b.querySelector('.act').getBoundingClientRect(), o = b.getBoundingClientRect(); L(`lyrics t=${t} after +${w}ms: line ${a.top | 0}-${a.bottom | 0}, box ${o.top | 0}-${o.bottom | 0}, scroll ${b.scrollTop | 0}/${b.scrollHeight - b.clientHeight}`); } }
  } catch (e) { L('lyrics test failed ' + e); }
  L('done'); await sl(1000); window.__TAURI__?.window?.getCurrentWindow?.()?.close();
});
