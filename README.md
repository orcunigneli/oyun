# Devirme!

TIR ile yük taşıyıp engelleri geçtiğin ve düzgünce park ettiğin 3B tarayıcı oyunu. Three.js (görüntü) ve Rapier (fizik) ile yapıldı.

**Oyna:** https://orcunigneli.github.io/oyun/

## Kontroller

| Tuş | İş |
| --- | --- |
| W A S D veya oklar | Gaz, direksiyon, fren ve geri |
| Boşluk | El freni |
| H | Korna |
| C | Kamera: arkadan, yukarıdan, şoför kabini (çalışan aynalar ve göstergeler) |
| R | Bölümü baştan başlat |
| P veya Esc | Durdur |
| M | Ses |

Telefonda ekrandaki düğmeler çıkar.

## Dosyalar

- `src/levels.js`: bölümler (yol, engeller, yük, hedef süre)
- `src/sim.js`: fizik ve kurallar. TIR ayarları en üstte `CFG` ve `UNITS` içinde
- `src/track.js`: yol kurma komutları
- `src/isim.js`: küfür süzgeci ve isim kuralları
- `src/view.js`: modeller, ışık, kamera
- `src/audio.js`: sesler
- `src/main.js`: menü ve oyun döngüsü
- `src/scores.js`: isim ve sıralama (önce yük, sonra süre)
- `src/config.js`: ortak sıralamanın Firebase adresi; boşsa sıralama oynanan bilgisayarda kalır
- `manifest.webmanifest`, `sw.js`, `icon-*.png`: telefona uygulama gibi kurulma ve internetsiz oynama
- `firebase-kurallari.json`: Firebase Realtime Database kuralları
- `menu.mp3` (isteğe bağlı): ana klasöre bu adla konan şarkı menüde herkese çalar
- `lib/`: Three.js 0.188.0 ve Rapier 0.21.0 (kendi lisanslarıyla)

Derleme adımı yok. Bilgisayarda denemek için klasörde `npx http-server` çalıştır.

`node tests/bot.mjs` bütün bölümleri otomatik oynar ve bitirilebildiklerini kontrol eder.

## Yayınlamadan önce

`node surum.mjs` çalıştır: sürüm numarasını yeniler, tarayıcılarda eski ve yeni dosyaların karışmasını önler.
