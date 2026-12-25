import { initPhysics, Sim, DT } from './sim.js';
import { LEVELS } from './levels.js';
import { View, PAINTS } from './view.js';
import { Audio } from './audio.js';
import * as skor from './scores.js';
import { YAPIMCI } from './config.js';

const $ = s => document.querySelector(s);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } }, write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
// Yollar değiştiğinde yıldızlar kalır, en iyi süreler yeniden başlar
const saves = read('devirme.kayit9', null) || Object.fromEntries(Object.entries(read('devirme.kayit8', null) || read('devirme.kayit7', null) || read('devirme.kayit6', null) || read('devirme.kayit5', {})).map(([k, v]) => [k, { stars: v.stars }]));
const garage = { owned: [0], paint: 0, ...read('devirme.garaj', {}) }, stars = () => LEVELS.reduce((a, _, i) => a + (saves[i]?.stars || 0), 0);
const audio = new Audio();
let view, sim, cur = 0, state = 'load', acc = 0, last = 0, doneAt = 0;
const TOUCH = matchMedia('(pointer: coarse)').matches, held = new Map(); // held: basılı tutulan dokunmatik düğmeler
// Bölüm biterken basılı kalan düğme bırakılmış sayılır, yoksa sonraki bölümde fren basılı kalabilir
const letGo = () => { for (const k in touch) touch[k] = 0; for (const [id, b] of held) { b.classList.remove('down'); try { b.releasePointerCapture(id); } catch { /* zaten bırakılmış */ } } held.clear(); };
const keys = new Set(), touch = { l: 0, r: 0, gas: 0, brake: 0, horn: 0 };
const fmt = x => { const t = Math.round(x * 1000); return `${Math.floor(t / 60000)}:${(t % 60000 / 1000).toFixed(3).padStart(6, '0')}`; };
const starRow = n => [0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}">★</i>`).join('');

function load(i) { if (sim) sim.free(); cur = i; sim = new Sim(LEVELS[i]); acc = 0;
  sim.step({ throttle: 0, steer: 0 }); // 120 Hz ve üstü ekranlarda ilk kare fizik adımından önce gelebilir; bütün değerler baştan dolu olsun
  view.load(sim); }
function show(s) {
  state = s; document.body.dataset.state = s; letGo(); if (TOUCH) localStorage.setItem('devirme.acik', s === 'play' && !document.hidden ? '1' : '');
  if (s === 'menu') {
    $('#levels').innerHTML = LEVELS.map((l, i) => `<button data-l="${i}"><b>${i + 1}</b><span>${l.name}${l.rig === 'cift' ? ' <u>2 römork</u>' : ''}</span><em>${starRow(saves[i]?.stars || 0)}</em><small>${saves[i]?.time ? 'En iyi ' + fmt(saves[i].time) : saves[i] ? 'Yolu yenilendi' : 'Oynanmadı'}</small></button>`).join('');
    $('#total').textContent = `${stars()} / ${LEVELS.length * 3} yıldız`;
    $('#who').textContent = skor.player(); $('#pick').value = cur; drawBoard();
    drawGarage();
  }
  tune();
}
// Sıralama tablosu; isimler başkalarından geldiği için düz yazı olarak basılır
const best = {};
function fillBoard(box, list, n) {
  const me = skor.id(), at = list.findIndex(x => x.id === me), rows = list.slice(0, n).map((x, i) => [i, x]); if (at >= n) rows.push([at, list[at]]);
  box.replaceChildren(...rows.map(([i, x]) => { const li = document.createElement('li'); li.className = x.id === me ? 'me' : ''; for (const t of [`${i + 1}.`, String(x.n).slice(0, 16), `${x.c}/${x.a}`, fmt(x.t)]) { const c = document.createElement('span'); c.textContent = t; li.append(c); } if (YAPIMCI.includes(x.id)) { const u = document.createElement('u'); u.textContent = 'yapımcı'; li.children[1].append(' ', u); } return li; }));
}
async function drawBoard() {
  const i = +$('#pick').value, b = await skor.board(i); if (+$('#pick').value !== i) return; best[i] = b.list[0];
  fillBoard($('#board'), b.list, 10); $('#boardN').textContent = b.error ? 'Ortak sıralamaya ulaşılamadı.' : !b.list.length ? 'Bu bölümü henüz bitiren yok. İlk sen ol!' : b.world ? 'Dünya sıralaması: önce yük, sonra süre' : 'Bu bilgisayardaki sıralama: önce yük, sonra süre';
}
function drawGarage() {
  const n = stars();
  $('#paints').innerHTML = PAINTS.map((p, i) => { const own = n >= p.need || garage.owned.includes(i), hex = c => '#' + c.toString(16).padStart(6, '0'); return `<button data-p="${i}" class="${i === garage.paint ? 'on' : ''}" ${own ? '' : 'disabled'} title="${p.name}"><i style="background:linear-gradient(90deg, ${hex(p.cab)} 45%, ${hex(p.bed)} 45%)"></i><span>${p.name}</span><small>${i === garage.paint ? 'Seçili' : own ? 'Açık' : p.need + ' yıldız'}</small></button>`; }).join('');
}
function play(i) { load(i); $('#lv').textContent = `${i + 1}. ${LEVELS[i].name}`; const rec = x => { $('#rec').textContent = x ? `${fmt(x.t)} ${x.n}${YAPIMCI.includes(x.id) && !TOUCH ? ' (yapımcı)' : ''}` : 'yok'; }; rec(best[i]); skor.board(i).then(b => { best[i] = b.list[0]; if (cur === i) rec(best[i]); }); $('#hint').textContent = LEVELS[i].hint; $('#hint').className = ''; view.setMode(view.mode); keys.clear(); show('play'); stayOn(); audio.start(); document.activeElement?.blur(); }
function result() {
  const r = sim.result, l = LEVELS[cur]; show('end');
  $('#end').className = r.win ? 'win' : 'fail';
  $('#endT').textContent = r.win ? (r.stars === 3 ? 'Kusursuz park!' : 'Teslim edildi!') : r.why;
  $('#endS').innerHTML = r.win ? starRow(r.stars) : '';
  $('#endD').innerHTML = r.win ? `<li class="ok">Düzgün park</li><li class="${r.full ? 'ok' : ''}">Yük ${r.cargo} / ${r.total}</li><li class="${r.lost ? '' : 'ok'}">Hasar %${Math.round(r.damage * 100)} (en çok %30)</li><li class="${r.fast ? 'ok' : ''}">Süre ${fmt(r.time)} (hedef ${fmt(l.par)})</li>` : `<li>${r.why.startsWith('Cam') ? 'Cam arabalarına dokunmak oyunu bitirir.' : `Kasada kalan yük ${r.cargo} / ${r.total}, en az ${l.need} gerekli`}</li>`;
  $('#endB').innerHTML = ''; if (r.win) { const i = cur; skor.submit(i, r).then(me => skor.board(i)).then(b => { if (cur === i && state === 'end') { fillBoard($('#endB'), b.list, 5); best[i] = b.list[0]; } }); }
  $('#share').hidden = !r.win; $('#share').textContent = 'Paylaş';
  $('#next').hidden = !r.win || cur === LEVELS.length - 1; (r.win && !$('#next').hidden ? $('#next') : $('#again')).focus();
  if (r.win) { const s = saves[cur]; saves[cur] = { stars: Math.max(s?.stars || 0, r.stars), time: Math.min(s?.time ?? 1e9, r.time) }; write('devirme.kayit9', saves); }
}
function input() {
  const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0;
  return {
    throttle: Math.max(k('KeyW', 'ArrowUp'), touch.gas) - Math.max(k('KeyS', 'ArrowDown'), touch.brake),
    steer: Math.max(k('KeyD', 'ArrowRight'), touch.r) - Math.max(k('KeyA', 'ArrowLeft'), touch.l),
    brake: !!k('Space'),
  };
}
let forced = null, stuck = 0;
function advance(dt) {
  if (state === 'play' || state === 'end' || state === 'menu' || state === 'load') {
    acc += Math.min(dt, TOUCH ? 0.042 : 0.066);
    while (acc >= DT) { acc -= DT; sim.step(state === 'play' ? (forced ? forced() : input()) : { throttle: 0, steer: 0 }); }
  }
  const p = sim.truck.translation(), tryIn = input();
  stuck = sim.damage > 0.2 && Math.abs(sim.speed) < 0.3 && tryIn.throttle ? stuck + dt : 0;
  for (const e of sim.events) {
    if (state === 'menu' || state === 'load') continue; try { audio.event(e); } catch (x) { console.error(x); }
    if (e.type === 'crash' || e.type === 'land') { const v = e.v / 7; if (v > 0.2) view.shake = Math.min(1, Math.max(view.shake, v)); }
    if (e.type === 'crash' && e.v > 2) { if (document.body.classList.contains('touch')) navigator.vibrate?.(Math.min(120, e.v * 15)); view.burst(e.p, 0xffc93c, 6, 4); view.burst(e.p, 0x8d8790, 7, 3); }
    if (e.type === 'glass') view.shatter(e.it);
    if (e.type === 'splash') view.burst({ x: e.p.x, y: e.p.y + 1, z: e.p.z }, 0xe8fffb, 26, 8);
    if (e.type === 'win') for (const c of [0xffb928, 0xe5483d, 0x2a9d9a, 0xfffaf0]) view.burst({ x: p.x, y: p.y + 3, z: p.z }, c, 14, 8);
  }
  sim.events.length = 0;
  if (state === 'play' && sim.result) { doneAt += dt; if (doneAt > 1.1) { doneAt = 0; result(); } } else doneAt = 0;
  hud();
  try { audio.engine(sim, state === 'play' && !sim.result, keys.has('KeyH') || touch.horn); } catch (x) { console.error(x); } // ses hatası oyunu durdurmasın
}
const nearTrain = () => { const k = sim.track.crossing, p = sim.truck.translation(); return Math.hypot(p.x - k.x, p.z - k.z) < 32; };
function hud() {
  if (state !== 'play') return;
  $('#time').textContent = fmt(sim.time); $('#cargo').textContent = `${sim.cargoOn} / ${sim.cargo.length}`; $('#cargo').parentElement.classList.toggle('bad', sim.cargoOn < sim.cargo.length);
  $('#kmh').textContent = Math.round(Math.abs(sim.speed) * 3.6);
  const lift = sim.lift && sim.lift.wait > 0 && sim.lift.t < 1;
  const msg = sim.result ? '' : sim.wrongWay ? 'Ters yöndesin, oka göre park et' : sim.inZone ? (sim.hold ? 'Bekle…' : 'Dur!') : sim.inside > 1 ? `Tekerlek ${sim.inside} / ${sim.wheelCount}` : stuck > 3 ? 'Takıldın mı? R ile baştan başla' : sim.alarm && nearTrain() ? 'Tren geliyor!' : lift ? (sim.lift.o.go ? 'Yolculuk var, frende kal…' : sim.lift.o.spin ? 'Tabla dönüyor, frende kal…' : 'Yükseliyor, bekle…') : sim.gustDir ? (sim.gustDir > 0 ? 'Rüzgâr soldan!  ▶▶' : '◀◀  Rüzgâr sağdan!') : sim.bridgeBell ? 'Köprü kalkıyor!' : '';
  $('#dmg').textContent = `%${Math.round(sim.damage * 100)}`; $('#dmg').parentElement.classList.toggle('bad', sim.damage > 0.4);
  $('#msg').textContent = msg; $('#msg').style.setProperty('--p', Math.min(1, sim.hold / 1.5)); $('#msg').hidden = !msg;
  if (sim.time > 7) $('#hint').className = 'gone';
}
function frame(t) {
  requestAnimationFrame(frame); const gap = t - last, dt = Math.min(0.1, gap / 1000 || 0); last = t; // sonraki kare önce istenir: bir hata oyunu dondurmasın
  if (window.__manual || lost) return;
  try { if (state === 'play') view.pace(gap); advance(dt); view.render(acc / DT, dt, state === 'menu' || state === 'load'); bad = 0; } catch (e) { broke(e); }
}
// Kendini toparlama: hata çıkarsa bölüm yeniden kurulur; ekran kartı görüntüyü bırakırsa sayfa hafif görüntüyle yeniden açılır
let bad = 0, lost = false;
function broke(e) {
  console.error(e); if (++bad === 3) try { play(cur); return; } catch (x) { console.error(x); } if (bad < 30) return;
  lost = true; trouble(String(e?.message || e).slice(0, 120));
}
function trouble(why) { show('stop'); $('#why').textContent = why; }
const light = v => { localStorage.setItem('devirme.hafif2', v ? '1' : ''); };
function onLost(e) { e.preventDefault(); if (lost) return; lost = true; light(true); trouble('Telefonun ekran kartı görüntüyü bıraktı.'); }
const camera = () => { view.setMode((view.mode + 1) % 3); };
const labels = () => { $('#snd').textContent = audio.on ? 'Ses açık' : 'Ses kapalı'; };
const sound = () => { audio.start(); audio.toggle(); labels(); tune(); };
// Menü müziği: oyunun kendi müziği ya da oyuncunun bilgisayarından seçtiği şarkı
let tuneIs = localStorage.getItem('devirme.muzik3') || 'saz', ownSong = null, siteSong = null;
function tune() {
  audio.musOn = tuneIs !== 'yok'; audio.setSong(tuneIs === 'dosya' ? ownSong : tuneIs === 'sarki' ? siteSong : null); audio.music(state === 'menu' && !document.hidden);
  $('#fromL').hidden = tuneIs !== 'dosya'; $('#tune').value = tuneIs; $('#mp3').textContent = ownSong ? 'Şarkıyı değiştir' : 'MP3 ekle';
}
// Oyun klasöründe menu.mp3 varsa menüde herkese o çalar; oyuncu isterse değiştirir
fetch('menu.mp3').then(r => r.ok && /audio|octet/.test(r.headers.get('content-type') || '') ? r.blob() : null).then(b => { if (!b) return; siteSong = b; $('#tune').prepend(new Option('Menü şarkısı', 'sarki')); if (!localStorage.getItem('devirme.muzik3')) tuneIs = 'sarki'; tune(); }).catch(() => {});
// Seçilen şarkı yalnızca bu tarayıcıda saklanır
const store = (mode, f) => new Promise((ok, no) => { const q = indexedDB.open('devirme', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onerror = () => no(q.error); q.onsuccess = () => { const x = f(q.result.transaction('s', mode).objectStore('s')); x.onsuccess = () => ok(x.result); x.onerror = () => no(x.error); }; });
const pick = v => { tuneIs = v; localStorage.setItem('devirme.muzik3', v); if (v !== 'yok' && !audio.on) { audio.toggle(); labels(); } tune(); };
$('#tune').onchange = e => { if (e.target.value === 'dosya' && !ownSong) { e.target.value = tuneIs; $('#file').click(); } else pick(e.target.value); };
const from = () => { const v = $('#from').value; localStorage.setItem('devirme.sarkiBas', v); audio.clip(v === '' ? NaN : Math.max(0, +v)); if (audio.song && v !== '') audio.song.currentTime = Math.max(0, +v); };
$('#from').value = localStorage.getItem('devirme.sarkiBas') || ''; $('#from').onchange = from; from();
$('#mp3').onclick = () => $('#file').click();
$('#file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; ownSong = f; pick('dosya'); store('readwrite', s => s.put(f, 'song')).catch(() => {}); };
store('readonly', s => s.get('song')).then(b => { if (b) { ownSong = b; tune(); } }).catch(() => {});
const pause = () => { if (state === 'play') show('pause'); else if (state === 'pause') show('play'); };

addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && state === 'play') e.preventDefault();
  if (e.repeat || e.target.matches?.('input, select')) return; keys.add(e.code);
  if (e.code === 'KeyR' && state !== 'menu' && state !== 'load') play(cur); else if (e.code === 'KeyC' && state === 'play') camera();
  else if (e.code === 'KeyM' && state !== 'load') sound(); else if (e.code === 'Escape' || e.code === 'KeyP') pause();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); for (const k in touch) touch[k] = 0; if (state === 'play' && sim.started) pause(); });
$('#levels').onclick = e => { const b = e.target.closest('button'); if (b) play(+b.dataset.l); };
$('#pick').innerHTML = LEVELS.map((l, i) => `<option value="${i}">${i + 1}. ${l.name}</option>`).join(''); $('#pick').onchange = drawBoard;
$('#rename').onclick = async () => { const n = prompt('Sıralamada görünecek adın:', skor.player()); if (!n) return; const no = await skor.claim(n); if (no) return alert(no); $('#who').textContent = skor.player(); drawBoard(); };
$('#paints').onclick = e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.p; garage.paint = view.paint = i; write('devirme.garaj', garage); drawGarage(); load(cur); };
$('#share').onclick = async () => {
  const r = sim.result, text = `Devirme! oyununda "${LEVELS[cur].name}" bölümünü ${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)} ve ${fmt(r.time)} ile bitirdim. Geçebilir misin?`, url = location.origin + location.pathname;
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); $('#share').textContent = 'Kopyalandı'; } } catch { /* vazgeçildi */ }
};
$('#again').onclick = $('#restart').onclick = $('#pAgain').onclick = () => play(cur);
$('#next').onclick = () => play(cur + 1);
$('#resume').onclick = pause; $('#pauseB').onclick = pause; $('#camB').onclick = e => { camera(); e.currentTarget.blur(); };
$('#reload').onclick = () => location.reload();
$('#gfx').textContent = localStorage.getItem('devirme.hafif2') ? 'Görüntü: hafif' : 'Görüntü: normal'; $('#gfx').onclick = () => { light(!localStorage.getItem('devirme.hafif2')); location.reload(); };
$('#toMenu').onclick = $('#pMenu').onclick = () => { load(cur); show('menu'); };
document.addEventListener('visibilitychange', () => { tune(); if (document.hidden) { localStorage.setItem('devirme.acik', ''); if (state === 'play') pause(); } });
addEventListener('pagehide', () => localStorage.setItem('devirme.acik', ''));
$('#snd').onclick = sound; labels();
for (const b of document.querySelectorAll('[data-t]')) {
  const k = b.dataset.t, set = v => e => { e.preventDefault(); touch[k] = v; b.classList.toggle('down', !!v); };
  b.addEventListener('pointerdown', e => { held.set(e.pointerId, b); try { b.setPointerCapture(e.pointerId); } catch { /* parmak kalkmış */ } set(1)(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, e => { if (held.get(e.pointerId) !== b) return; held.delete(e.pointerId); set(0)(e); });
}
if (TOUCH) document.body.classList.add('touch');
// Telefonda tam ekran ve yatay; izin verilmezse sorun değil
const wide = async () => { if (!document.body.classList.contains('touch')) return; try { if (!document.fullscreenElement && !matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch { /* tarayıcı desteklemiyor */ } };
let awake = null; const stayOn = async () => { try { if (state === 'play' && !document.hidden) awake ??= await navigator.wakeLock?.request('screen'); awake?.addEventListener('release', () => { awake = null; }, { once: true }); } catch { /* pil koruması */ } };
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
const cv = $('#c'); let drag = null;
cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (!drag) return; const o = view.orbit; o.yaw -= (e.clientX - drag[0]) * 0.006; o.pitch = Math.max(-0.35, Math.min(0.95, o.pitch + (e.clientY - drag[1]) * 0.004)); drag = [e.clientX, e.clientY]; });
cv.addEventListener('pointerup', () => { drag = null; });
cv.addEventListener('wheel', e => { e.preventDefault(); view.orbit.zoom = Math.max(0.55, Math.min(2.2, view.orbit.zoom * Math.exp(e.deltaY * 0.001))); }, { passive: false });

try {
  // Geçen sefer oyun oynanırken kapanmadan yok olduysa (donma, çökme) bu sefer hafif görüntüyle açılır
  if (TOUCH && localStorage.getItem('devirme.acik')) { light(true); localStorage.setItem('devirme.acik', ''); $('#gfx').textContent = 'Görüntü: hafif'; }
  cv.addEventListener('webglcontextlost', onLost);
  await initPhysics(); view = new View(cv, !!localStorage.getItem('devirme.hafif2')); view.paint = garage.paint; load(0); requestAnimationFrame(frame);
  // Tarayıcılar sese ancak bir tıklamadan sonra izin verir; bu yüzden önce "Başla" düğmesi çıkar
  $('#load').innerHTML = '<form><b>Devirme!</b><label>Adın <input id="name" maxlength="16" required autocomplete="nickname" placeholder="Sıralamada görünür"></label><p id="bad" role="alert" hidden></p><button id="go">Başla</button></form>'; $('#name').value = skor.player();
  $('#load form').onsubmit = async e => { e.preventDefault(); const go = $('#go'); if (go.disabled) return; go.disabled = true; go.textContent = 'Bakılıyor…'; $('#bad').hidden = true; audio.start(); wide(); // izinler tıklama anında istenmeli
    const no = await skor.claim($('#name').value); if (no) { go.disabled = false; go.textContent = 'Başla'; $('#bad').textContent = no; $('#bad').hidden = false; $('#name').focus(); return; }
    $('#load').remove(); show('menu'); }; ($('#name').value ? $('#go') : $('#name')).focus();
  window.__oyun = { audio, play, advance, get sim() { return sim; }, view, set forced(f) { forced = f; }, get state() { return state; }, acc: () => acc / DT };
} catch (e) { console.error(e); $('#load').textContent = 'Oyun açılamadı. Tarayıcın 3B grafikleri desteklemiyor olabilir. Chrome veya Edge ile dene.'; }
