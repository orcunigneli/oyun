// Bölümler. Yeni bölüm eklemek için listeye bir tane daha yazmak yeterli.
// rig: 'tir' (çekici + dorse) veya 'cift' (arkada ikinci römork)
// cargo: yükler [tür, sağ, ileri, kat, araç (1 dorse, 2 römork)]; need: en az kaç yük ulaşmalı; par: 3. yıldız için süre (sn)
const row = (type, n, z0, step, layer = 0, unit = 1, x = 0.55) => Array.from({ length: n * 2 }, (_, i) => [type, i % 2 ? x : -x, z0 - (i >> 1) * step, layer, unit]);
const beams = [...row('beam', 2, -1.3, 3.4, 0, 1, 0.75), ...row('beam', 2, -1.3, 3.4, 0, 1, 0.22), ...row('beam', 2, -1.3, 3.4, 1, 1, 0.4)];

export const LEVELS = [
  {
    name: 'İlk Teslimat', hint: 'Bütün tekerlekleri yeşil alana sok ve dur.',
    cargo: row('crate', 3, -0.2, 1.15), need: 3, par: 30,
    build(t) {
      t.road(34).turn(90, 22).road(20).turn(-60, 24).road(16).lot(40, 18);
      t.put('container', -6.5, -16).put('container', 6.5, -16);
      for (const x of [-2.8, 2.8]) for (const z of [-9, -24]) t.put('cone', x, z);
      t.put('poster', 7, -28, { rot: 180 });
      t.zone(0, -16);
    },
  },
  {
    name: 'Kasisli Yol', hint: 'Kasislerde yavaşla. Posterlere sakın dokunma!',
    cargo: beams, need: 6, par: 48,
    build(t) {
      t.road(30);
      t.put('bump', 0, -8).put('bump', 0, -3);
      t.road(16, { dh: 2.4 }).turn(-90, 19).road(30, { w: 8 });
      t.put('bump', 0, -22).put('poster', -4.2, -15, { rot: 180, y: 0 }).put('bump', 0, -8);
      t.road(16, { dh: -2.4, w: 7 }).turn(90, 19).road(12).lot(54, 22, { path: false });
      t.way(0, -53).way(1.2, -46).way(4.3, -38).way(5.5, -31).way(5.5, -25).way(5.5, -4);
      t.put('container', 0.4, -14).put('poster', 0.4, -21, { rot: 180 }).put('barrier', 5.5, -2);
      for (const z of [-7, -21]) t.put('cone', 2.8, z).put('cone', 8.2, z);
      t.zone(5.5, -14);
    },
  },
  {
    name: 'Geri Vites', hint: 'Önce ileri geç ve hizalan, sonra okun yönünü koruyarak geri yanaş.',
    cargo: [...row('barrel', 4, -0.2, 1.05), ['barrel', 0, -4.6]], need: 6, par: 75,
    build(t) {
      t.road(16).road(24, { dh: 4 }).road(12).road(24, { dh: -3 }).road(10).lot(80, 30, { path: false });
      t.way(0, -78).way(0, -66).way(-1, -58).way(-4, -48).way(-6.6, -40).way(-7, -34).way(-7, -28).way(-7, -14);
      t.way(-7, -20, true).way(-7, -61.4, true);
      t.put('container', -10.7, -60).put('container', -10.7, -66.5).put('container', -3.6, -62, { color: 1 });
      t.put('wall', -7, -72.5).put('poster', 5, -30, { rot: 180 }).put('barrier', -7, -3);
      t.zone(-7, -63.2, 0, { dir: true });
    },
  },
  {
    name: 'Dar Köprü', hint: 'Dorse virajda içeriden gelir, geniş dön. C tuşu yukarıdan gösterir.',
    cargo: row('crate', 3, -0.2, 1.15), need: 3, par: 62,
    build(t) {
      t.road(22).road(20, { dh: 3, w: 4.4 }).road(16).road(8, { w: 8 }).turn(90, 18).road(24, { w: 7 });
      t.rails(18, { w: 1.15 }).road(16, { w: 8 }).turn(-90, 18).road(22, { w: 7 });
      t.rails(16, { dh: 1.5, w: 1.15 }).road(16).lot(32, 15);
      t.put('container', -4.8, -14, { color: 1 }).put('container', 4.8, -14).put('poster', -5, -22, { rot: 180 });
      t.zone(0, -14);
    },
  },
  {
    name: 'Tahterevalli', hint: 'Ortayı yavaş geç, öbür uç aniden iner.',
    cargo: [...row('ball', 3, -0.3, 1.2), ['ball', 0, -4.2]], need: 4, par: 70,
    build(t) {
      t.road(28).seesaw(21, 1.3).road(20).turn(90, 19).road(18).seesaw(21, 1.6).road(20).turn(90, 19).road(10).lot(52, 22, { path: false });
      t.way(0, -51).way(-1.2, -45).way(-4.5, -37).way(-6, -30).way(-6, -24).way(-6, -4);
      t.put('barrier', -6, -2).put('container', -0.8, -14, { color: 1 }).put('container', 5, -11).put('poster', 1, -26, { rot: 180 });
      t.zone(-6, -13.5);
    },
  },
  {
    name: 'Çift Römork', rig: 'cift', hint: 'Arkada ikinci bir römork var. Virajlara geniş gir.',
    cargo: [...row('crate', 3, -0.2, 1.15), ...row('barrel', 2, -3.2, 1.1, 0, 2)], need: 7, par: 62,
    build(t) {
      t.road(30).turn(60, 26).road(12).turn(-120, 26).road(20).road(18, { dh: 2 }).road(8).road(18, { dh: -2 }).turn(60, 26).road(14).lot(50, 18);
      t.put('container', -5.5, -18).put('container', 5.5, -18, { color: 1 }).put('container', -5.5, -26, { color: 1 }).put('poster', 5.5, -26, { rot: 180 });
      t.zone(0, -20, 0, { l: 22 });
    },
  },
  {
    name: 'Yamuk Yol', hint: 'Yol yana yatıyor, yavaş git. Dolaplar uzun ve devrilmeye meraklı.',
    cargo: [...row('fridge', 2, -0.2, 1.1), ['fridge', 0, -2.6]], need: 3, par: 75,
    build(t) {
      t.road(24).road(16, { bank: 9 }).road(20).road(16, { bank: 0 }).turn(-90, 20);
      t.road(14, { bank: -10 }).road(12).road(20, { bank: 8 }).road(8).road(14, { bank: 0 });
      t.turn(-90, 20).road(12).lot(36, 16);
      for (const z of [-7, -14, -21]) t.put('cone', -2.9, z).put('cone', 2.9, z);
      t.put('poster', -6, -26, { rot: 180 }).put('poster', 6, -26, { rot: 180 });
      t.zone(0, -14);
    },
  },
  {
    name: 'Engelli Parkur', hint: 'Beton bloklara hızlı çarparsan tekerlek kopar.',
    cargo: beams, need: 6, par: 62,
    build(t) {
      t.road(24, { w: 11 }).lot(96, 13, { path: false });
      t.way(0, -95).way(2.6, -84).way(3.2, -78).way(3.2, -70).way(-0.5, -58).way(-3.2, -50).way(-3.2, -42).way(0.5, -30).way(3.2, -22).way(3.2, -14).way(1.5, -5).way(0, 2);
      t.put('block', -1.2, -76).put('block', -2.5, -76).put('block', -3.8, -76).put('wall', -4.4, -72);
      t.put('block', 1.2, -47).put('block', 2.5, -47).put('poster', 4.4, -47, { rot: 180 });
      t.put('block', -1.2, -18).put('block', -2.5, -18).put('container', -4.8, -14);
      t.road(24, { w: 8 }).turn(90, 20).road(12).lot(36, 18);
      t.put('container', -5, -14).put('container', 5, -14).put('wall', 0, -2);
      t.zone(0, -14);
    },
  },
  {
    name: 'Uçuş', hint: 'Boşluğu geçmek için gaza bas, sonra hemen toparlan.',
    cargo: row('crate', 3, -0.2, 1.15), need: 3, par: 40,
    build(t) {
      t.road(50).road(14, { dh: 1.1, shape: 'kick' }).gap(5, -0.9).road(22, { w: 9, dh: -1.4 }).road(30, { w: 7 });
      t.turn(90, 21).road(40).road(12, { dh: 0.7, shape: 'kick' }).gap(4, -0.7).road(20, { w: 9, dh: -1 }).road(26).lot(36, 16);
      t.put('barrier', 0, -2).put('container', -5.5, -14).put('container', 5.5, -14, { color: 1 }).put('poster', 5.5, -21, { rot: 180 });
      t.zone(0, -14);
    },
  },
  {
    name: 'Asansör', hint: 'Bütün tekerlekler platformdayken tamamen dur ve bekle.',
    cargo: [...row('crate', 2, -0.2, 1.15), ...row('barrel', 2, -2.6, 1.1)], need: 6, par: 85,
    build(t) {
      t.road(26).lift(19, 5).road(18).turn(90, 18).road(24).rails(14, { w: 1.15 }).road(16).turn(90, 19).road(12).lot(72, 15, { path: false });
      t.way(0, -71).way(-1.5, -60).way(-2.6, -50).way(-1, -42).way(2.6, -33).way(4.4, -26).way(4.6, -20).way(4.6, -4);
      t.put('container', 4.8, -44).put('poster', -3, -24, { rot: 180 }).put('container', -0.6, -13, { color: 1 }).put('wall', 4.6, -2.5);
      t.zone(4.6, -14);
    },
  },
  {
    name: 'Tren Gibi', rig: 'cift', hint: 'İki römorkla köprü ve tahterevalli. Hiç acele etme.',
    cargo: [...row('barrel', 3, -0.2, 1.1), ...row('ball', 2, -3.2, 1.2, 0, 2)], need: 6, par: 95,
    build(t) {
      t.road(20).road(24, { dh: 3 }).road(10).turn(-90, 26).road(26).rails(20, { w: 1.2 }).road(26).seesaw(26, 1.3).road(24).turn(90, 26).road(16).lot(50, 18);
      t.put('container', -5.5, -18).put('container', 5.5, -18).put('poster', -5.5, -27, { rot: 180 }).put('poster', 5.5, -27, { rot: 180 });
      t.zone(0, -20, 0, { l: 22 });
    },
  },
];
