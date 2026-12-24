// Sıralama: önce en çok yük, eşitlikte en kısa süre. SKOR_URL boşsa yalnızca bu bilgisayarda tutulur.
import { SKOR_URL } from './config.js';

const SURUM = 'v3'; // yollar değişip eski süreler anlamsız kalırsa artır
const LOCAL = 'devirme.skor.' + SURUM, NAME = 'devirme.isim', IDS = 'devirme.kimlik';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const url = SKOR_URL.trim().replace(/\/+$/, ''), YENI = { 10: '-2' }, key = i => 'b' + (i + 1) + (YENI[i] || ''); // YENI: yolu tek başına değişen bölümün sıralaması baştan başlar
const order = o => Object.entries(o || {}).filter(([, v]) => v && typeof v.p === 'number').map(([id, v]) => ({ id, ...v })).sort((a, b) => a.p - b.p);
const ask = (path, opt = {}) => fetch(`${url}/skor/${SURUM}/${path}`, { signal: AbortSignal.timeout(7000), ...opt }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });

export const online = !!url;
export const player = () => read(NAME, '');
export function setPlayer(name) { const n = name.replace(/\s+/g, ' ').trim().slice(0, 16); if (n) localStorage.setItem(NAME, JSON.stringify(n)); return n; }
// Her isim için bu tarayıcıda bir kimlik: aynı isimli iki kişi birbirinin süresini silmez
export function id() { const ids = read(IDS, {}), n = player().toLocaleLowerCase('tr'); if (!ids[n]) { ids[n] = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => (b % 36).toString(36)).join(''); localStorage.setItem(IDS, JSON.stringify(ids)); } return ids[n]; }

const cache = {};
export const localBoard = i => order(read(LOCAL, {})[key(i)]);
export async function board(i) {
  if (!online) return { list: localBoard(i), world: false };
  try { cache[i] = order(await ask(`${key(i)}.json?orderBy=%22p%22&limitToFirst=50`)); return { list: cache[i], world: true }; }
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
