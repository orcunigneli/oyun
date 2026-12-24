// İsim kuralları: küfür süzgeci ve aynı ismin tek kişide kalması
const FOLD = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' }, LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const fold = n => n.normalize('NFC').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, c => FOLD[c]);
const once = s => s.replace(/(.)\1+/g, '$1');
// Tek başına yazılınca küfür olanlar (içinde geçtiği temiz isimler var: Sıkıntı, Kamkar gibi)
const WORDS = new Set('am amk amq aq amcik oc sik sikim sikis got gotu pic pust yarak yarrak yarrag pezo ibne ipne seks sex dick cock ass cum fag'.split(' '));
const PARTS = 'orospu orosbu oruspu amcik amcig aminak aminis aminiy ananiska ananisk ananisi siktir siktim sikeyim sikerim sikecem sikici sikik sikko yarrak yarrag gotver gotlek gotune pezevenk pezeven kahpe ibnelik gavat kaltak surtuk serefsiz dalyarak tassak gerizekali picler piclik oruspucocug fuck fuk shit bitch asshole nigger nigga cunt pussy penis vagina porno whore hitler motherf'.split(' ');
export function rude(name) {
  const f = fold(name), leet = f.replace(/[013457@$!]/g, c => LEET[c]).replace(/[^a-z]/g, ''), plain = f.replace(/[^a-z]/g, '');
  if ([...f.split(/[^a-z]+/), leet, plain].some(w => WORDS.has(w) || WORDS.has(once(w)))) return true;
  return PARTS.some(p => [leet, plain].some(w => w.includes(p) || (p.length > 4 && !/nigg|sikko/.test(p) && once(w).includes(once(p)))));
}
// Büyük küçük harf, boşluk ve işaret farkı yeni isim sayılmaz: "Ali", "ALİ" ve "a li" aynıdır
export const nameKey = n => n.normalize('NFC').toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/[^\p{L}\p{N}]/gu, '');
