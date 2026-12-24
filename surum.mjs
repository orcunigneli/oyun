// Yayından önce çalıştır: node surum.mjs
// Dosyaların içeriğinden bir sürüm numarası çıkarır ve index.html ile sw.js içine yazar.
// Böylece tarayıcı eski bir dosyayı yeni dosyalarla karıştıramaz (karışınca oyun bölüm seçerken donuyordu).
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const files = ['style.css', ...['lib', 'src'].flatMap(d => fs.readdirSync(d).filter(f => /\.m?js$/.test(f)).sort().map(f => `${d}/${f}`))];
const h = createHash('sha256'); for (const f of files) h.update(f).update(fs.readFileSync(f));
const v = h.digest('hex').slice(0, 10), js = files.filter(f => f !== 'style.css');
const swap = (file, pairs) => { let s = fs.readFileSync(file, 'utf8'); const was = s; for (const [re, to] of pairs) { if (!re.test(s)) throw new Error(`${file}: ${re} yok`); s = s.replace(re, to); } if (s === was) return false; if (process.argv.includes('--check')) { console.error(`${file} eski sürümde, "node surum.mjs" çalıştır`); process.exit(1); } fs.writeFileSync(file, s); return true; };
swap('index.html', [
  [/<script type="importmap">.*?<\/script>/s, `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(js.map(f => [`./${f}`, `./${f}?v=${v}`])) })}</script>`],
  [/href="style\.css[^"]*"/, `href="style.css?v=${v}"`], [/src="src\/main\.js[^"]*"/, `src="src/main.js?v=${v}"`],
]);
swap('sw.js', [[/const V = '.*?', FILES = \[.*?\];/s, `const V = '${v}', FILES = ${JSON.stringify(files).replaceAll('"', "'").replaceAll(',', ', ')};`]]);
console.log('sürüm', v);
