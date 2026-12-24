// Bölümler. Yeni bölüm eklemek için listeye bir tane daha yazmak yeterli.
// rig: 'tir' (çekici + dorse) veya 'cift' (arkada ikinci römork)
// theme: gun, aksam, gece, sis, sonbahar
// cargo: yükler [tür, sağ, ileri, kat, araç (1 dorse, 2 römork)]; need: en az kaç yük ulaşmalı; par: 3. yıldız için süre (sn)
const row = (type, n, z0, step, layer = 0, unit = 1, x = 0.55) => Array.from({ length: n * 2 }, (_, i) => [type, i % 2 ? x : -x, z0 - (i >> 1) * step, layer, unit]);
const beams = [...row('beam', 2, -1.3, 3.4, 0, 1, 0.75), ...row('beam', 2, -1.3, 3.4, 0, 1, 0.22), ...row('beam', 2, -1.3, 3.4, 1, 1, 0.4)];

export const LEVELS = [
  {
    name: 'İlk Teslimat', theme: 'gun', hint: 'Bütün tekerlekleri yeşil alana sok ve dur. Camlara sakın dokunma!',
    cargo: row('crate', 3, -0.2, 1.15), need: 3, par: 62,
    build(t) {
      t.road(16).slalom([1, -1], { w: 10 }).turn(70, 22).road(8, { w: 4.8 }).road(20, { dh: 3 }).road(4).corner(-1, 7).road(18, { dh: -3 }).road(10, { w: 5.2 }).walls(8, 4.2).turn(50, 22).road(14).lot(46, 14);
      t.gate(0, -34, 4.8).aisle(0, -14, 3, [-4.5, 4.5]).put('container', -5.4, -14).put('container', 5.4, -14).put('barrier', 0, -2);
      t.zone(0, -14);
    },
  },
  {
    name: 'Kasisli Yol', theme: 'gun', hint: 'Kasislerde yavaşla. Yan yatan yolda yükün kaymasın.',
    cargo: beams, need: 6, par: 115,
    build(t) {
      t.road(26); t.put('bump', 0, -8).put('bump', 0, -3);
      t.road(18, { dh: 3.4 }).corner(-1, 6.6).road(12, { w: 5 }).road(6, { w: 5.4 }).turn(180, 14).road(10, { bank: 7 }).road(6).road(10, { bank: 0 });
      t.put('bump', 0, -4).road(16, { dh: -3.4, w: 4.8 }).corner(-1, 6.6).slalom([-1, 1, -1], { gap: 27 }).turn(70, 20).road(16, { w: 5.4 }).park('yan', 1);
    },
  },
  {
    name: 'Geri Vites', theme: 'aksam', hint: 'Dönüş tek hamlede olmaz: önce ileri, sonra geri geri karşı bölmeye, sonra yola.',
    cargo: [...row('barrel', 4, -0.2, 1.05), ['barrel', 0, -4.6]], need: 6, par: 145,
    build(t) {
      t.road(17).walls(7, 3.8).road(24, { dh: 4.5 }).corner(-1, 6.6).road(12, { w: 4.8 }).road(6, { w: 5.4 }).uturn(1).turn(-60, 20).road(22, { dh: -3.5, w: 5 }).road(4).corner(1, 6.6).road(10).park('geri', 1);
    },
  },
  {
    name: 'İki Tahta', theme: 'sonbahar', hint: 'Tahtalara düz gir. C tuşu yukarıdan gösterir.',
    cargo: row('crate', 3, -0.2, 1.15), need: 3, par: 145,
    build(t) {
      t.road(20).road(18, { dh: 3, w: 4.4 }).road(8, { w: 5.4 }).turn(80, 20).road(10, { w: 4.5, bank: 7 }).road(12, { bank: 0 });
      t.rails(20).road(14, { w: 5.2 }).corner(-1, 6.4).slalom([1, -1, 1]).road(8, { w: 6.6 }).turn(50, 20, { wall: true }).road(24, { w: 5 }).walls(10, 3.6);
      t.rails(26, { dh: 1.5 }).road(18, { w: 5 }).turn(-60, 21).road(16).park('ters', 1);
    },
  },
  {
    name: 'Tahterevalli', theme: 'gun', hint: 'Ortayı yavaş geç, öbür uç aniden iner.',
    cargo: [...row('ball', 3, -0.3, 1.2), ['ball', 0, -4.2]], need: 4, par: 145,
    build(t) {
      t.smoothRun = true; t.road(22).corner(-1, 6.6).slalom([-1, 1]).road(12, { w: 5 }).seesaw(21, 1.3).road(20).turn(180, 15).road(18, { dh: 3, bank: 4 }).road(12, { bank: 0 }).seesaw(21, 1.6).road(20).snake([-60, 50], 20, 8).walls(5, 3.8).park('u', -1);
    },
  },
  {
    name: 'Çift Römork', theme: 'aksam', rig: 'cift', hint: 'Arkada ikinci bir römork var. Virajlara geniş gir.',
    cargo: [...row('crate', 3, -0.2, 1.15), ...row('barrel', 2, -3.2, 1.1, 0, 2)], need: 7, par: 110,
    build(t) {
      t.road(26).turn(70, 26).makas(3, { half: 38, open: 4.8 }).road(10, { w: 5 }).turn(-180, 18).road(14, { w: 5.4 }).road(24, { dh: 3.4 }).turn(60, 26).road(10, { w: 4.5, bank: 6 }).road(24, { dh: -3.4, bank: 0 }).walls(10, 3.8).turn(-60, 26).road(20, { w: 5.4 }).lot(62, 14);
      t.gate(0, -48, 4.6).aisle(0, -20, 3, [-8, 0, 8]).put('container', -5.5, -20).put('container', 5.5, -20, { color: 1 }).put('barrier', 0, -3);
      t.zone(0, -20, 0, { l: 22 });
    },
  },
  {
    name: 'Yamuk Yol', theme: 'sis', hint: 'Yol yana yatıyor, yavaş git. Dolaplar uzun ve devrilmeye meraklı.',
    cargo: [...row('fridge', 2, -0.2, 1.1), ['fridge', 0, -2.6]], need: 3, par: 110,
    build(t) {
      t.road(20).road(16, { bank: 9 }).road(14, { w: 4.6 }).road(16, { bank: 0 }).corner(-1, 6.6).road(20, { dh: 3 }).road(8);
      t.road(14, { bank: -10 }).road(10).road(20, { bank: 8, w: 5 }).road(14, { bank: 0 }).snake([-80, 50], 20, 8).road(8, { w: 5 }).walls(6, 3.7).park('yan', -1);
    },
  },
  {
    name: 'Engelli Parkur', theme: 'gun', hint: 'Beton bloklara hızlı çarparsan tekerlek kopar, cama değersen biter.',
    cargo: beams, need: 6, par: 145,
    build(t) {
      t.road(24, { w: 7 }).lot(96, 13, { path: false });
      t.way(0, -95).way(2.6, -84).way(3.2, -78).way(3.2, -70).way(-0.5, -58).way(-3.2, -50).way(-3.2, -42).way(0.5, -30).way(3.2, -22).way(3.2, -14).way(1.5, -5).way(0, 2);
      t.put('block', 0.7, -76).put('block', -0.6, -76).put('block', -1.9, -76).put('wall', -4.4, -72);
      t.put('block', -0.7, -47).put('cam', 2, -47, { rot: 180 }).put('cam', -3.2, -60, { rot: 180 });
      t.put('block', 0.6, -18).put('cam', -2, -18, { rot: 180 });
      t.road(20, { w: 5.2 }).corner(1, 6.6).makas(3).road(20, { dh: 3.5, w: 5 }).road(6, { w: 6.6 }).turn(-60, 21, { wall: true }).road(10, { w: 5.4 }).park('geri', -1);
    },
  },
  {
    name: 'Uçuş', theme: 'aksam', y: 5, hint: 'Boşluk geniş: sonuna kadar gaza bas, yoksa denize düşersin.',
    cargo: row('crate', 3, -0.2, 1.15), need: 3, par: 85,
    build(t) {
      t.smoothRun = true; t.road(50).road(14, { dh: 1.1, shape: 'kick' }).gap(9, -2).road(18, { w: 7, dh: -3.2, shape: 'linear' }).road(8).road(24, { w: 5 });
      t.turn(90, 21).slalom([1, -1]).corner(-1, 7).road(42).road(12, { dh: 0.7, shape: 'kick' }).gap(8, -1.9).road(18, { w: 7, dh: -3, shape: 'linear' }).road(8).road(28, { w: 5 }).walls(6, 4).lot(46, 13);
      t.gate(0, -34, 4.4).aisle(0, -14, 2.85).put('container', -5, -14).put('container', 5, -14, { color: 1 }).put('barrier', 0, -2);
      t.zone(0, -14);
    },
  },
  {
    name: 'Asansör', theme: 'sis', hint: 'Bütün tekerlekler platformdayken tamamen dur ve bekle.',
    cargo: [...row('crate', 2, -0.2, 1.15), ...row('barrel', 2, -2.6, 1.1)], need: 6, par: 165,
    build(t) {
      t.road(18).corner(-1, 6.4).road(20).lift(19, 5).road(18).uturn(1).turn(-60, 20).road(12, { w: 4.5, bank: -7 }).road(12, { bank: 0 }).rails(22).road(20, { w: 5.4 }).turn(70, 20).slalom([-1, 1, -1]).turn(-50, 20).road(16, { w: 5.4 }).park('u', 1);
    },
  },
  {
    name: 'Tren Gibi', theme: 'sonbahar', rig: 'cift', hint: 'Başlar başlamaz tam gaz! Tren 10,5. saniyede geçitten geçiyor.',
    cargo: [...row('barrel', 3, -0.2, 1.1), ...row('ball', 2, -3.2, 1.2, 0, 2)], need: 6, par: 150,
    build(t) {
      t.road(18, { w: 6 }).turn(-24, 42).road(16).turn(24, 42).road(6, { w: 5.4 }).train(10.5).road(24, { dh: 3 }).turn(-80, 26).road(34, { w: 5 }).rails(26, { w: 1.2 }).road(28, { w: 5.4 }).turn(50, 26).road(32).seesaw(26, 1.3).road(24).turn(70, 26).road(10, { w: 5.2 }).turn(-40, 26).road(22, { w: 5.2 }).walls(8, 3.8).lot(62, 14);
      t.gate(0, -48, 4.5).aisle(0, -20, 3, [-8, 0, 8]).put('container', -5.5, -20).put('container', 5.5, -20).put('wall', 0, -4);
      t.zone(0, -20, 0, { l: 22 });
    },
  },
  {
    name: 'Cam Sokağı', theme: 'gece', hint: 'En ufak hatada biter. Dorsenin arkasını da düşün!',
    cargo: row('crate', 3, -0.2, 1.15), need: 5, par: 115,
    build(t) {
      t.road(24).corner(1, 6.4).road(22, { dh: 4, w: 5 }).road(4).corner(-1, 6.4).road(20, { w: 5 }).rails(24).road(18, { w: 5.2 }).turn(60, 20).road(14).lot(132, 17.4, { path: false });
      t.way(0, -131).way(0, -112).way(1.2, -105).way(3.4, -95).way(4, -89).way(4, -80).way(2.4, -74).way(-2.4, -63).way(-4, -56).way(-4, -50).way(-2.5, -43).way(-0.4, -36).way(0, -31).way(0, -4);
      t.gate(0, -118, 4.2).gate(4, -84, 4.2).gate(-4, -52, 4.2).gate(0, -26, 3.9).aisle(0, -13.5, 2.7);
      t.put('container', -4, -84).put('container', 4.4, -52, { color: 1 }).put('barrier', 0, -2);
      t.zone(0, -13.5);
    },
  },
  {
    name: 'Yılan Yolu', theme: 'sonbahar', hint: 'Duvarlar bir sağda bir solda. Geniş dön, dorse arkandan içeri kayar.',
    cargo: beams, need: 8, par: 175,
    build(t) {
      t.road(20).slalom([1, -1, 1, -1]).road(4, { w: 5.4 }).corner(1, 6.6).makas(3, { first: -1 }).road(6, { w: 5.4 }).uturn(1, { exit: -1, apart: 15 }).turn(60, 20).road(14, { w: 5 }).walls(9, 3.6).road(10, { w: 5.4 }).park('ters', 1);
    },
  },
  {
    name: 'Zikzak', theme: 'gun', hint: 'Yol bitince duvarın önünde dur, yandaki yoldan geri geri in. Oklar yönü gösterir.',
    cargo: row('crate', 3, -0.2, 1.15), need: 4, par: 180,
    build(t) {
      t.road(20).road(24, { dh: 4.5 }).road(8).zigzag(1, 38, { dh: -3, off: 12, w: 5 }).road(18, { dh: 2.5 }).corner(1, 6.4).road(14).park('yan', 1);
    },
  },
  {
    name: 'Dağ Yolu', theme: 'sis', hint: 'Dik rampalar ve U dönüşleri. Yokuşta yük arkaya kayar, inişte erken fren yap.',
    cargo: [...row('barrel', 3, -0.2, 1.1), ...row('crate', 1, -4, 1.15)], need: 5, par: 135,
    build(t) {
      t.road(20).road(30, { dh: 5.5, w: 4.8 }).road(8, { w: 5.4 }).turn(180, 14).road(6).road(30, { dh: 5.5, w: 4.8 }).road(8, { w: 5.4 }).turn(-180, 14).road(6, { w: 6.6 }).turn(40, 20, { wall: true }).road(26, { dh: 4, w: 4.8, bank: 5 }).road(6, { w: 5.2, bank: 0 });
      t.corner(1, 6.4).road(34, { dh: -7 }).road(8).corner(-1, 6.4).road(34, { dh: -5 }).road(12).walls(8, 3.7).park('u', -1);
    },
  },
  {
    name: 'Dar Avlu', theme: 'gece', hint: 'İki kez geri manevra var. Önce dorseyi düzelt, sonra geri gel.',
    cargo: beams, need: 6, par: 250,
    build(t) {
      t.road(14).corner(1, 6.4).road(6).zigzag(-1, 40, { off: 11.5, w: 5 }).road(16, { dh: 2.5 }).corner(-1, 6.4).road(16, { w: 6.6 }).turn(80, 20, { wall: true }).road(10, { w: 5.4 }).park('geri', -1);
    },
  },
  {
    name: 'Yokuş Aşağı', theme: 'gun', y: 27, hint: 'Freni erken bırakma! Yol düzleşir düzleşmez sağa park var.',
    cargo: row('crate', 3, -0.2, 1.15), need: 4, par: 70,
    build(t) {
      t.pitsOnly = true; t.road(16, { w: 4.6 }).road(140, { dh: -27 }).road(3, { w: 5 }).park('yan', 1);
    },
  },
  {
    name: 'Burgu', theme: 'sonbahar', y: 25, hint: 'Dönerek iniyorsun. Hızlanırsan yük dışarı savrulur.',
    cargo: [...row('barrel', 3, -0.2, 1.1), ...row('ball', 1, -4.2, 1.2)], need: 5, par: 110,
    build(t) {
      t.pitsOnly = true; t.road(16); for (let i = 0; i < 6; i++) t.turn(90, 14 + i * 4.4, { dh: -4 }); t.road(20).park('ters', -1);
    },
  },
  {
    name: 'Gülle', theme: 'aksam', hint: 'Gülle savrulunca hemen geç! Aralarda durup sıradakini bekleyebilirsin.',
    cargo: row('crate', 3, -0.2, 1.15), need: 3, par: 130,
    build(t) {
      t.road(20).hammer(0).road(6).corner(1, 6.6).hammer(4).hammer(7).road(6).turn(-90, 20).road(10, { dh: 1.5 }).hammer(2).road(4).park('yan', 1);
    },
  },
  {
    name: 'Buz Yolu', theme: 'kar', hint: 'Mavi yol buz! Virajdan önce yavaşla, buzda sert fren yapma.',
    cargo: row('crate', 3, -0.2, 1.15), need: 4, par: 125,
    build(t) {
      t.pitsOnly = true; t.road(24, { w: 6 }).ice().road(18, { w: 7 }).turn(60, 26).road(16).turn(-90, 26).road(26, { dh: -2.5 }).turn(70, 28).road(10).ice(false).road(12, { w: 5.4 }).corner(-1, 6.6).road(8).ice().road(24, { w: 6.4 }).ice(false).road(10, { w: 5.4 }).park('u', 1);
    },
  },
  {
    name: 'Açılır Köprü', theme: 'gun', hint: 'Zil çalınca köprü kalkar. Üstünde yakalanma!',
    cargo: [...row('barrel', 4, -0.2, 1.05), ['barrel', 0, -4.6]], need: 6, par: 150,
    build(t) {
      t.road(22).drawbridge(15, 0).turn(80, 20).road(8).drawbridge(15, 6).road(8).corner(-1, 6.6).road(14).walls(5, 3.8).drawbridge(17, 12).turn(-60, 20).road(8).park('geri', 1);
    },
  },
  {
    name: 'Rüzgâr', theme: 'sis', wind: { f: 9000, every: 8, dur: 2.8 }, hint: 'Rüzgâr yandan eser. Uyarıyı görünce yavaşla ve ters yöne kır.',
    cargo: [...row('fridge', 2, -0.2, 1.1), ['fridge', 0, -2.6]], need: 3, par: 130,
    build(t) {
      t.pitsOnly = true; t.road(24).road(30, { dh: 4, w: 5 }).turn(60, 22).road(24, { w: 4.8 }).rails(22, { w: 1.3 }).road(18, { w: 5.4 }).turn(-100, 20).road(36, { w: 5 }).turn(40, 24).road(12, { w: 5.4 }).park('ters', 1);
    },
  },
  {
    name: 'Feribot', theme: 'aksam', hint: 'Bütün tekerlekler feribottayken dur. Yolculukta frende kal.',
    cargo: [...row('crate', 2, -0.2, 1.15), ...row('ball', 2, -2.8, 1.2)], need: 5, par: 165,
    build(t) {
      t.road(24).ferry(36).road(14).corner(1, 6.6).makas(2).road(6, { w: 5.4 }).ferry(30).road(16).turn(70, 20).road(10).park('u', -1);
    },
  },
  {
    name: 'Döner Tabla', theme: 'gun', hint: 'Tablanın ortasında dur, seni yeni yola çevirsin.',
    cargo: beams, need: 6, par: 165,
    build(t) {
      t.road(24).table(90).road(12).road(20, { dh: 3 }).table(-120).road(22).slalom([1, -1]).road(4, { w: 5.4 }).table(90).road(14).park('geri', 1);
    },
  },
  {
    name: 'Beşik Köprü', theme: 'gece', hint: 'Köprü sağa sola yatıyor. Düz geçtiği anı yakala, ortasından git.',
    cargo: [...row('barrel', 3, -0.2, 1.1), ...row('crate', 1, -4, 1.15)], need: 5, par: 130,
    build(t) {
      t.road(22).cradle(30, 7, 7).road(14).turn(-80, 20).road(8).cradle(34, 8, 6).road(12).corner(1, 6.6).road(8).cradle(26, 9, 5).road(14).park('yan', -1);
    },
  },
];
