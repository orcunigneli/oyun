// Bölümler. Yeni bölüm eklemek için listeye bir tane daha yazmak yeterli.
// cargo: kasadaki yükler [tür, sağ, ileri, kat]; need: en az kaç yük ulaşmalı; par: 3. yıldız için süre (sn)
const crates = [['crate', -0.55, 1.1], ['crate', 0.55, 1.1], ['crate', -0.55, -0.2], ['crate', 0.55, -0.2]];

export const LEVELS = [
  {
    name: 'İlk Teslimat', hint: 'Yeşil alana gir, tüm tekerlekler içerideyken dur.',
    cargo: crates, need: 2, par: 22,
    build(t) {
      t.road(34).turn(90, 20).road(20).turn(-60, 22).road(10).lot(34, 18);
      t.put('container', -6.5, -14).put('container', 6.5, -14);
      for (const x of [-2.6, 2.6]) for (const z of [-9, -20]) t.put('cone', x, z);
      t.zone(0, -14);
    },
  },
  {
    name: 'Kasisli Yol', hint: 'Kasislerde yavaşla, yoksa yük zıplar.',
    cargo: [...crates, ['crate', -0.55, 1.1, 1], ['crate', 0.55, 1.1, 1]], need: 4, par: 38,
    build(t) {
      t.road(30);
      t.put('bump', 0, -8).put('bump', 0, -3);
      t.road(16, { dh: 2.4 }).turn(-90, 16).road(26);
      t.put('bump', 0, -18).put('bump', 0, -13).put('bump', 0, -8);
      t.road(16, { dh: -2.4 }).turn(90, 16).road(8).lot(40, 20, { path: false });
      t.way(0, -39).way(1.2, -33).way(4.3, -26).way(5.5, -20).way(5.5, -16).way(5.5, -6);
      t.put('container', 0, -14).put('barrier', 9.4, -10, { rot: 90 });
      for (const z of [-5, -16.5]) t.put('cone', 3.2, z).put('cone', 7.8, z);
      t.zone(5.5, -11);
    },
  },
  {
    name: 'Geri Vites', hint: 'Oka dikkat: burnun dışarı bakacak şekilde geri geri yanaş.',
    cargo: [['barrel', -0.6, 1.3], ['barrel', 0.6, 1.3], ['barrel', -0.6, 0.2], ['barrel', 0.6, 0.2], ['barrel', 0, -0.9]], need: 3, par: 45,
    build(t) {
      t.road(20).road(24, { dh: 4 }).road(8).road(24, { dh: -3 }).road(8).lot(34, 42, { path: false });
      t.way(0, -34).way(0, -30);
      for (let a = 15; a <= 90; a += 15) t.way(11 - 11 * Math.cos(a * Math.PI / 180), -29 + 11 * Math.sin(a * Math.PI / 180));
      t.way(13.5, -18).way(8, -18, true).way(0, -18, true).way(-8, -18, true).way(-15.5, -18, true);
      t.put('container', -13.5, -22.2, { rot: 90 }).put('container', -13.5, -13.8, { rot: 90, color: 1 });
      t.put('barrier', -20.4, -18);
      t.zone(-13, -18, 90, { dir: true });
    },
  },
  {
    name: 'Dar Köprü', hint: 'C tuşuyla yukarıdan bakabilirsin. Acele etme!',
    cargo: crates, need: 2, par: 55,
    build(t) {
      t.road(22).road(20, { dh: 3, w: 3.8 }).road(16).road(8, { w: 6.5 }).turn(90, 14).road(10);
      t.rails(18).road(12).turn(-90, 14).road(8);
      t.rails(16, { dh: 1.5 }).road(12).lot(26, 14);
      t.put('container', -4.6, -12, { color: 1 }).put('container', 4.6, -12);
      t.zone(0, -11);
    },
  },
  {
    name: 'Tahterevalli', hint: 'Ortayı yavaş geç, öbür uç aniden iner.',
    cargo: [['ball', -0.55, 1.2], ['ball', 0.55, 1.2], ['ball', -0.55, 0], ['ball', 0.55, 0], ['ball', 0, -1.2]], need: 3, par: 48,
    build(t) {
      t.road(28).seesaw(16, 1.1).road(16).turn(90, 16).road(12).seesaw(16, 1.4).road(14).turn(90, 15).road(10).lot(38, 22, { path: false });
      t.way(0, -37).way(-1.2, -31).way(-4.5, -24).way(-6, -18).way(-6, -14).way(-6, -5);
      t.put('barrier', 0, -4, { rot: 0 }).put('container', -1, -12, { color: 1 }).put('container', 4, -10);
      t.zone(-6, -9.5);
    },
  },
  {
    name: 'Yamuk Yol', hint: 'Yol yana yatıyor, yavaş git. Dolaplar uzun ve devrilmeye meraklı.',
    cargo: [['fridge', -0.55, 1.1], ['fridge', 0.55, 1.1], ['fridge', 0, -0.4]], need: 2, par: 60,
    build(t) {
      t.road(24).road(14, { bank: 13 }).road(20).road(14, { bank: 0 }).turn(-90, 17);
      t.road(12, { bank: -14 }).road(12).road(18, { bank: 12 }).road(8).road(12, { bank: 0 });
      t.turn(-90, 17).road(8).lot(28, 16);
      for (const z of [-6, -12, -18]) t.put('cone', -2.7, z).put('cone', 2.7, z);
      t.zone(0, -12);
    },
  },
  {
    name: 'Uçuş', hint: 'Boşluğu geçmek için gaza bas, sonra hemen toparlan.',
    cargo: crates, need: 2, par: 30,
    build(t) {
      t.road(46).road(12, { dh: 1.3, shape: 'kick' }).gap(7, -1.0).road(18, { w: 9, dh: -1.6 }).road(26, { w: 7 });
      t.turn(90, 18).road(36).road(10, { dh: 0.9, shape: 'kick' }).gap(5, -0.8).road(16, { w: 9, dh: -1.2 }).road(22).lot(26, 16);
      t.put('barrier', 0, -1).put('container', -5.5, -12).put('container', 5.5, -12, { color: 1 });
      t.zone(0, -11);
    },
  },
  {
    name: 'Asansör', hint: 'Platformun üstünde tamamen dur. Sonunda kenara paralel park var.',
    cargo: [...crates, ['barrel', -0.6, -1.6], ['barrel', 0.6, -1.6]], need: 4, par: 75,
    build(t) {
      t.road(26).lift(15, 5).road(18).turn(90, 14).road(17).rails(14).road(14).turn(90, 16).road(8).lot(54, 15, { path: false });
      t.way(0, -54).way(-1, -46).way(-1.5, -36).way(-1.5, -26).way(-1.5, -16.5);
      t.way(-1.4, -18.5, true).way(-0.6, -21.5, true).way(0.9, -25, true).way(2.6, -28.5, true).way(4.0, -32, true).way(4.6, -34.5, true).way(4.6, -36, true);
      t.put('container', 4.8, -42, { rot: 0 }).put('container', 4.8, -21, { color: 1 });
      t.put('barrier', 0, -2);
      t.zone(4.5, -31.5);
    },
  },
];
