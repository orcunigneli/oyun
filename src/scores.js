// Sıralama: önce en çok yük, eşitlikte en kısa süre. SKOR_URL boşsa yalnızca bu bilgisayarda tutulur.
import { SKOR_URL } from './config.js';
import { rude, nameKey } from './isim.js';

const SURUM = 'v3'; // yollar değişip eski süreler anlamsız kalırsa artır
const LOCAL = 'devirme.skor.' + SURUM, NAME = 'devirme.isim', IDS = 'devirme.kimlik', OWNER = 'devirme.sahip';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const url = SKOR_URL.trim().replace(/\/+$/, ''), YENI = { 10: '-2' }, key = i => 'b' + (i + 1) + (YENI[i] || ''); // YENI: yolu tek başına değişen bölümün sıralaması baştan başlar
const order = o => Object.entries(o || {}).filter(([, v]) => v && typeof v.p === 'number').map(([id, v]) => ({ id, ...v })).sort((a, b) => a.p - b.p);
const ask = (path, opt = {}) => fetch(`${url}/skor/${SURUM}/${path}`, { signal: AbortSignal.timeout(7000), ...opt }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });

export const online = !!url;
export const player = () => read(NAME, '');
// İsmi alır. Sorun varsa oyuncuya gösterilecek yazıyı, yoksa boş yazı döndürür.
// İsim ilk alanındır: kayıt skor/isim/liste/<isim> altına bir kez yazılır, en küçük puanla yazıldığı için kurallar değiştirilmesine izin vermez.
export async function claim(name) {
  const n = name.replace(/\s+/g, ' ').trim().slice(0, 16), k = nameKey(n); if (!k) return 'İsimde en az bir harf olsun.'; if (rude(n)) return 'Bu isim uygun değil. Küfürsüz bir isim yaz.';
  if (online) {
    let mine = read(OWNER, 0); if (!mine) localStorage.setItem(OWNER, mine = Math.floor(Math.random() * 9e15) + 1);
    const file = `${url}/skor/isim/liste/${encodeURIComponent(k)}.json`, get = () => fetch(file, { signal: AbortSignal.timeout(6000) }).then(r => r.ok ? r.json() : null);
    try {
      let old = await get(); if (!old) { await fetch(file, { method: 'PUT', body: JSON.stringify({ n, c: 0, a: 0, t: 15, p: 15, d: mine }), signal: AbortSignal.timeout(6000) }); old = await get(); }
      if (old && old.d !== mine) return `"${n}" ismini başka biri almış. Başka bir isim yaz.`;
    } catch { /* internet yoksa oyun yine açılır, isim bir sonraki girişte denetlenir */ }
  }
  localStorage.setItem(NAME, JSON.stringify(n)); return '';
}
const clean = list => list.map(x => rude(String(x.n)) ? { ...x, n: 'Şoför' } : x); // eski kayıtlardaki küfürlü isimler görünmez
// Her isim için bu tarayıcıda bir kimlik: aynı isimli iki kişi birbirinin süresini silmez
export function id() { const ids = read(IDS, {}), n = player().toLocaleLowerCase('tr'); if (!ids[n]) { ids[n] = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => (b % 36).toString(36)).join(''); localStorage.setItem(IDS, JSON.stringify(ids)); } return ids[n]; }

const cache = {};
export const localBoard = i => clean(order(read(LOCAL, {})[key(i)]));
export async function board(i) {
  if (!online) return { list: localBoard(i), world: false };
  try { cache[i] = clean(order(await ask(`${key(i)}.json?orderBy=%22p%22&limitToFirst=50`))); return { list: cache[i], world: true }; }
  catch { return { list: cache[i] || localBoard(i), world: !!cache[i], error: true }; }
}
// Yalnızca kendi rekorunu geçen sonuç yazılır
export async function submit(i, r) {
  const me = id(), s = { n: player() || 'Şoför', c: r.cargo, a: r.total, t: Math.round(r.time * 1000) / 1000, d: Date.now() }; s.p = (r.total - r.cargo) * 10000 + s.t;
  const all = read(LOCAL, {}), k = key(i), old = all[k]?.[me];
  if (!old || s.p < old.p) { (all[k] ??= {})[me] = s; localStorage.setItem(LOCAL, JSON.stringify(all)); }
  if (online) await ask(`${k}/${me}.json`, { method: 'PUT', body: JSON.stringify((read(LOCAL, {})[k] || {})[me] || s) }).catch(() => {}); // daha kötü sonucu sunucu kabul etmez
  return me;
}
