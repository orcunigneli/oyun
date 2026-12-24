// Bölümler. Yeni bölüm eklemek için listeye bir tane daha yazmak yeterli.
// rig: 'tir' (çekici + dorse) veya 'cift' (arkada ikinci römork)
// cargo: yükler [tür, sağ, ileri, kat, araç (1 dorse, 2 römork)]; need: en az kaç yük ulaşmalı; par: 3. yıldız için süre (sn)
const row = (type, n, z0, step, layer = 0, unit = 1, x = 0.55) => Array.from({ length: n * 2 }, (_, i) => [type, i % 2 ? x : -x, z0 - (i >> 1) * step, layer, unit]);
const beams = [...row('beam', 2, -1.3, 3.4, 0, 1, 0.75), ...row('beam', 2, -1.3, 3.4, 0, 1, 0.22), ...row('beam', 2, -1.3, 3.4, 1, 1, 0.4)];

export const LEVELS = [
  {
    name: 'İlk Teslimat', hint: 'Bütün tekerlekleri yeşil alana sok ve dur. Posterlere sakın dokunma!',
    cargo: row('crate', 3, -0.2, 1.15), need: 3, par: 58,
    build(t) {
      t.road(16).slalom([1, -1]).turn(70, 22).road(8, { w: 5.5 }).road(20, { dh: 3 }).road(8, { w: 7 }).corner(-1, 18).road(22, { dh: -3 }).turn(50, 22).road(14).lot(46, 18);
      t.gate(0, -34, 5.4).aisle(0, -14, 3.4, [-4.5, 4.5]);
      t.put('container', -6.8, -14).put('container', 6.8, -14).put('barrier', 0, -2);
      t.zone(0, -14);
    },
  },
  {
    name: 'Kasisli Yol', hint: 'Kasislerde yavaşla. Parka iki poster kapısından geçerek giriliyor.',
    cargo: beams, need: 6, par: 110,
    build(t) {
      t.road(26); t.put('bump', 0, -8).put('bump', 0, -3);
      t.road(18, { dh: 3.4 }).corner(-1, 17).road(16, { w: 5 }).road(8, { w: 7 }).turn(180, 14).road(24);
      t.put('bump', 0, -18).put('bump', 0, -12).put('bump', 0, -6);
      t.road(20, { dh: -3.4, w: 5.5 }).road(6, { w: 7 }).corner(-1, 17).slalom([-1, 1]).turn(70, 20).road(16, { w: 7 }).lot(64, 22, { path: false });
      t.way(0, -63).way(0, -54).way(1.2, -47).way(4.3, -38).way(5.5, -31).way(5.5, -25).way(5.5, -4);
      t.gate(0, -56, 4.8).gate(5.5, -25, 4.2).aisle(5.5, -13.5, 3.1);
      t.put('container', 0, -14).put('wall', -4, -40).put('barrier', 5.5, -2);
      t.zone(5.5, -13.5);
    },
  },
  {
    name: 'Geri Vites', hint: 'Önce ileri geç ve hizalan, sonra posterlerin arasına geri geri gir.',
    cargo: [...row('barrel', 4, -0.2, 1.05), ['barrel', 0, -4.6]], need: 6, par: 115,
    build(t) {
      t.road(16).road(24, { dh: 4.5 }).corner(-1, 17).road(12, { w: 5.5 }).road(8, { w: 7 }).turn(180, 14).road(24, { dh: -3.5 }).road(8).corner(-1, 17).road(14, { w: 7 }).lot(84, 30, { path: false });
      t.way(0, -82).way(0, -70).way(-1, -60).way(-4, -48).way(-6.6, -40).way(-7, -34).way(-7, -28).way(-7, -14);
      t.way(-7, -20, true).way(-7, -63.4, true);
      t.aisle(-7, -65.2, 3.1).put('wall', -7, -75.5).put('container', -11.8, -65);
      t.put('poster', 6, -56, { rot: 180 }).put('poster', 6, -34, { rot: 180 }).put('barrier', -7, -3).put('cone', -9.2, -52).put('cone', -4.8, -52);
      t.zone(-7, -65.2, 0, { dir: true });
    },
  },
  {
    name: 'İki Tahta', hint: 'Tahtalara düz gir. C tuşu yukarıdan gösterir.',
    cargo: row('crate', 3, -0.2, 1.15), need: 3, par: 118,
    build(t) {
      t.road(20).road(18, { dh: 3, w: 4.4 }).road(8, { w: 7 }).turn(80, 20).road(22, { w: 5 });
      t.rails(20).road(18, { w: 7 }).corner(-1, 16).slalom([1, -1, 1]).road(8, { w: 5 }).turn(50, 20).road(24, { w: 6 });
      t.rails(26, { dh: 1.5 }).road(18, { w: 7 }).turn(-60, 21).road(16).lot(46, 16);
      t.gate(0, -34, 4.4).aisle(0, -14, 2.9).put('container', -5, -14, { color: 1 }).put('container', 5, -14).put('wall', 0, -3);
      t.zone(0, -14);
    },
  },
  {
    name: 'Tahterevalli', hint: 'Ortayı yavaş geç, öbür uç aniden iner.',
    cargo: [...row('ball', 3, -0.3, 1.2), ['ball', 0, -4.2]], need: 4, par: 125,
    build(t) {
      t.road(24).corner(-1, 17).slalom([-1, 1]).road(12, { w: 7 }).seesaw(21, 1.3).road(20).turn(180, 15).road(18, { dh: 3 }).road(12).seesaw(21, 1.6).road(20).snake([-60, 50], 20, 8).lot(62, 22, { path: false });
      t.way(0, -61).way(0, -54).way(-1.2, -47).way(-4.5, -39).way(-6, -32).way(-6, -26).way(-6, -4);
      t.gate(0, -55, 4.6).gate(-6, -25, 4.0).aisle(-6, -13.5, 2.9);
      t.put('barrier', -6, -2).put('container', 0, -14, { color: 1 }).put('container', 5, -11).put('wall', 4, -38);
      t.zone(-6, -13.5);
    },
  },
  {
    name: 'Çift Römork', rig: 'cift', hint: 'Arkada ikinci bir römork var. Virajlara geniş gir.',
    cargo: [...row('crate', 3, -0.2, 1.15), ...row('barrel', 2, -3.2, 1.1, 0, 2)], need: 7, par: 100,
    build(t) {
      t.road(26).turn(70, 26).slalom([1, -1], { gap: 40, w: 12, off: 2.9 }).road(10, { w: 6 }).turn(-180, 18).road(14, { w: 7.5 }).road(24, { dh: 3.4 }).turn(60, 26).road(10, { w: 5.5 }).road(24, { dh: -3.4 }).turn(-60, 26).road(20, { w: 7 }).lot(62, 18);
      t.gate(0, -48, 5).aisle(0, -20, 3.1, [-8, 0, 8]).put('container', -5.8, -20).put('container', 5.8, -20, { color: 1 }).put('barrier', 0, -3);
      t.zone(0, -20, 0, { l: 22 });
    },
  },
  {
    name: 'Yamuk Yol', hint: 'Yol yana yatıyor, yavaş git. Dolaplar uzun ve devrilmeye meraklı.',
    cargo: [...row('fridge', 2, -0.2, 1.1), ['fridge', 0, -2.6]], need: 3, par: 100,
    build(t) {
      t.road(20).road(16, { bank: 9 }).road(14, { w: 5.5 }).road(16, { bank: 0 }).corner(-1, 17).road(22, { dh: 3 }).road(8);
      t.road(14, { bank: -10 }).road(10).road(20, { bank: 8, w: 6.5 }).road(14, { bank: 0 }).snake([-80, 50], 20, 8).road(8, { w: 7 }).lot(48, 16);
      t.gate(0, -36, 4.4).gate(0, -26, 4.2).aisle(0, -13, 2.9).put('barrier', 0, -2);
      t.zone(0, -13);
    },
  },
  {
    name: 'Engelli Parkur', hint: 'Beton bloklara hızlı çarparsan tekerlek kopar, postere değersen biter.',
    cargo: beams, need: 6, par: 112,
    build(t) {
      t.road(24, { w: 11 }).lot(96, 13, { path: false });
      t.way(0, -95).way(2.6, -84).way(3.2, -78).way(3.2, -70).way(-0.5, -58).way(-3.2, -50).way(-3.2, -42).way(0.5, -30).way(3.2, -22).way(3.2, -14).way(1.5, -5).way(0, 2);
      t.put('block', -1.2, -76).put('block', -2.5, -76).put('block', -3.8, -76).put('wall', -4.4, -72);
      t.put('block', 1.2, -47).put('poster', 3.4, -47, { rot: 180 }).put('poster', -3.2, -60, { rot: 180 });
      t.put('block', -1.2, -18).put('poster', -3.4, -18, { rot: 180 }).put('container', -4.8, -11);
      t.road(24, { w: 7 }).corner(1, 17).slalom([-1, 1, -1]).road(20, { dh: 3.5 }).turn(-60, 21).road(10, { w: 7 }).lot(48, 18);
      t.gate(0, -36, 4.4).aisle(0, -14, 2.9).put('container', -5, -14).put('container', 5, -14).put('wall', 0, -3);
      t.zone(0, -14);
    },
  },
  {
    name: 'Uçuş', hint: 'Boşluğu geçmek için gaza bas, sonra hemen toparlan.',
    cargo: row('crate', 3, -0.2, 1.15), need: 3, par: 78,
    build(t) {
      t.road(50).road(14, { dh: 1.1, shape: 'kick' }).gap(5, -0.9).road(22, { w: 9, dh: -1.4 }).road(24, { w: 6 });
      t.turn(90, 21).slalom([1, -1]).turn(-70, 21).road(42, { w: 7 }).road(12, { dh: 0.7, shape: 'kick' }).gap(4, -0.7).road(20, { w: 9, dh: -1 }).road(28, { w: 7 }).lot(46, 16);
      t.gate(0, -34, 4.6).aisle(0, -14, 2.9).put('container', -5.5, -14).put('container', 5.5, -14, { color: 1 }).put('barrier', 0, -2);
      t.zone(0, -14);
    },
  },
  {
    name: 'Asansör', hint: 'Bütün tekerlekler platformdayken tamamen dur ve bekle.',
    cargo: [...row('crate', 2, -0.2, 1.15), ...row('barrel', 2, -2.6, 1.1)], need: 6, par: 135,
    build(t) {
      t.road(20).corner(-1, 17).road(26).lift(19, 5).road(18).turn(180, 15).road(24, { w: 5 }).rails(22).road(20, { w: 7 }).turn(70, 20).slalom([-1, 1, -1]).turn(-50, 20).road(16, { w: 7 }).lot(76, 16, { path: false });
      t.way(0, -75).way(0, -68).way(-1.5, -60).way(-2.8, -50).way(-1, -42).way(2.6, -34).way(4.4, -28).way(4.6, -23).way(4.6, -4);
      t.put('container', 4.2, -48).gate(4.6, -24, 4.2).aisle(4.6, -13.5, 2.9).put('wall', 4.6, -2.5);
      t.zone(4.6, -13.5);
    },
  },
  {
    name: 'Tren Gibi', rig: 'cift', hint: 'İki römorkla tahta köprü ve tahterevalli. Hiç acele etme.',
    cargo: [...row('barrel', 3, -0.2, 1.1), ...row('ball', 2, -3.2, 1.2, 0, 2)], need: 6, par: 125,
    build(t) {
      t.road(20).road(24, { dh: 3 }).turn(-80, 26).road(34, { w: 6 }).rails(26, { w: 1.2 }).road(28, { w: 7 }).turn(50, 26).road(32).seesaw(26, 1.3).road(24).turn(70, 26).road(10, { w: 5.5 }).turn(-40, 26).road(22, { w: 7 }).lot(62, 18);
      t.gate(0, -48, 4.8).aisle(0, -20, 3.1, [-8, 0, 8]).put('container', -5.8, -20).put('container', 5.8, -20).put('wall', 0, -4);
      t.zone(0, -20, 0, { l: 22 });
    },
  },
  {
    name: 'Poster Sokağı', hint: 'En ufak hatada biter. Dorsenin arkasını da düşün!',
    cargo: row('crate', 3, -0.2, 1.15), need: 5, par: 105,
    build(t) {
      t.road(24).corner(1, 16).road(24, { dh: 4 }).road(8).corner(-1, 16).road(20, { w: 5 }).rails(24).road(18, { w: 7 }).turn(60, 20).road(14).lot(132, 18, { path: false });
      t.way(0, -131).way(0, -112).way(1.2, -105).way(3.4, -95).way(4, -89).way(4, -80).way(2.4, -72).way(-2.4, -60).way(-4, -53).way(-4, -44).way(-3, -37).way(-0.8, -30).way(0, -24).way(0, -4);
      t.gate(0, -118, 4.4).gate(4, -84, 4.4).gate(-4, -48, 4.4).gate(0, -26, 4.0).aisle(0, -13.5, 2.75);
      t.put('container', -4, -84).put('container', 4.4, -48, { color: 1 }).put('block', -7, -66).put('block', 7, -66).put('barrier', 0, -2);
      t.zone(0, -13.5);
    },
  },
  {
    name: 'Yılan Yolu', hint: 'Duvarlar bir sağda bir solda. Geniş dön, dorse arkandan içeri kayar.',
    cargo: beams, need: 8, par: 110,
    build(t) {
      t.road(20).slalom([1, -1, 1, -1]).road(8, { w: 7 }).corner(1, 17).slalom([-1, 1, -1], { gap: 26, w: 10.5 }).road(8, { w: 7 }).turn(-180, 15).road(14, { w: 5 }).road(10, { w: 7 }).lot(48, 16);
      t.gate(0, -36, 4.4).aisle(0, -14, 2.8).put('container', -5, -14).put('container', 5, -14, { color: 1 }).put('wall', 0, -3);
      t.zone(0, -14);
    },
  },
  {
    name: 'Zikzak', hint: 'Yol bitince duvarın önünde dur, yandaki yoldan geri geri in. Oklar yönü gösterir.',
    cargo: row('crate', 3, -0.2, 1.15), need: 4, par: 170,
    build(t) {
      t.road(20).road(24, { dh: 4.5 }).road(8).zigzag(1, 38, { dh: -3, off: 12 }).road(18, { dh: 2.5 }).corner(1, 16).road(14).lot(46, 16);
      t.gate(0, -34, 4.6).aisle(0, -14, 2.9).put('container', -5.5, -14).put('container', 5.5, -14, { color: 1 }).put('wall', 0, -3);
      t.zone(0, -14);
    },
  },
  {
    name: 'Dağ Yolu', hint: 'Dik rampalar ve U dönüşleri. Yokuşta yük arkaya kayar, inişte erken fren yap.',
    cargo: [...row('barrel', 3, -0.2, 1.1), ...row('crate', 1, -4, 1.15)], need: 5, par: 130,
    build(t) {
      t.road(20).road(30, { dh: 5.5, w: 6 }).road(8, { w: 7.5 }).turn(180, 14).road(6).road(30, { dh: 5.5, w: 6 }).road(8, { w: 7.5 }).turn(-180, 14).road(6).road(26, { dh: 4, w: 6 }).road(8, { w: 7 });
      t.corner(1, 17).road(34, { dh: -7 }).road(10).corner(-1, 17).road(34, { dh: -5 }).road(12).lot(46, 16);
      t.gate(0, -34, 4.4).aisle(0, -14, 2.9).put('container', -5, -14).put('container', 5, -14).put('barrier', 0, -3);
      t.zone(0, -14);
    },
  },
  {
    name: 'Dar Avlu', hint: 'İki kez geri manevra var. Önce dorseyi düzelt, sonra geri gel.',
    cargo: beams, need: 6, par: 240,
    build(t) {
      t.road(18).corner(1, 16).road(10).zigzag(-1, 36, { off: 11.5 }).road(18, { dh: 2.5 }).corner(-1, 16).road(10).corner(1, 16).road(12).lot(84, 30, { path: false });
      t.way(0, -82).way(0, -70).way(1, -60).way(4, -48).way(6.6, -40).way(7, -34).way(7, -28).way(7, -14);
      t.way(7, -20, true).way(7, -63.4, true);
      t.aisle(7, -65.2, 2.95).put('wall', 7, -75.5).put('container', 11.7, -65).put('poster', -6, -56, { rot: 180 }).put('container', -8, -30, { color: 1 }).put('barrier', 7, -3).put('cone', 9.2, -52).put('cone', 4.8, -52);
      t.zone(7, -65.2, 0, { dir: true });
    },
  },
];
