/*
 * Uzbek hints for the English sounds Uzbek learners most often get wrong.
 * Azure gives each word its sounds in IPA ({p, score}) and a `tip`: the weakest sound
 * when it scored below 60. soundHint(tip, word) turns that into one practical line.
 */

// Azure's en-US IPA has no length marks (i, u, ɝ); other spellings map onto it
const ALIAS = {
  'iː': 'i', 'uː': 'u', 'ɜː': 'ɝ', 'ɜ': 'ɝ', 'ɜr': 'ɝ', 'ər': 'ɚ', 'r': 'ɹ', 'ɾ': 't', 'ʔ': 't', 'g': 'ɡ',
  'ʧ': 'tʃ', 'ʤ': 'dʒ', 'ɑː': 'ɑ', 'ɔː': 'ɔ', 'ɒ': 'ɔ', 'ɐ': 'ʌ', 'əʊ': 'oʊ', 'e': 'ɛ', 'eə': 'ɛ',
  'y': 'j', 'juː': 'ju', 'ɫ': 'l', 'ɪə': 'ɪ', 'ʊə': 'ʊ',
}

export function normSound(p) {
  const s = String(p || '').replace(/[ˈˌ./\s]/g, '')
  if (ALIAS[s]) return ALIAS[s]
  const short = s.replace(/ː/g, '')
  return ALIAS[short] || short
}

/* label: how the learner sees the sound · text: what to do with the mouth */
const HINTS = {
  'θ': { label: 'th (θ)', text: 'Til uchini tishlar orasiga qo‘ying va havoni sekin puflang — «s», «t» yoki «f» emas. Masalan: think, three.' },
  'ð': { label: 'th (ð)', text: 'Til uchi yana tishlar orasida, lekin endi ovoz bilan — tomog‘ingiz titraydi. «d» yoki «z» emas. Masalan: this, mother.' },
  'w': { label: 'w', text: 'Lablarni «u» deganday dumaloq qilib oldinga cho‘zing, keyin tez oching. Tishlar labga tegmasin — «v» emas. Masalan: we, window.' },
  'v': { label: 'v', text: 'Yuqori tishlarni pastki labga tekkizing va ovoz chiqaring. Lablar dumaloq bo‘lmasin — «w» emas. Masalan: very, five.' },
  'ɹ': { label: 'r (ɹ)', text: 'Ingliz «r» i dirillamaydi: til uchini sal orqaga buking va tanglayga tekkizmang. Masalan: red, sorry.' },
  'æ': { label: 'a (æ)', text: 'Og‘izni keng oching, lablarni yonga torting — «a» bilan «e» o‘rtasidagi tovush. Masalan: cat, apple.' },
  'ʌ': { label: 'a (ʌ)', text: 'Qisqa va bo‘sh «a»: og‘iz sal ochiq, lablar tekis. «o» demang. Masalan: cup, but, love.' },
  'ɪ': { label: 'i (ɪ)', text: 'Qisqa, bo‘sh «i» — sal «e» ga o‘xshaydi. Cho‘zmang: sit, ship. Cho‘zsangiz boshqa so‘z bo‘ladi (seat, sheep)!' },
  'i': { label: 'ii (iː)', text: 'Uzun «ii»: lablarni tabassum qilganday yonga torting va cho‘zib ayting. Masalan: see, eat, green.' },
  'ʊ': { label: 'u (ʊ)', text: 'Qisqa, bo‘sh «u»: lablar sal dumaloq, cho‘zmang. Masalan: book, good, put.' },
  'u': { label: 'uu (uː)', text: 'Uzun «uu»: lablarni dumaloq qilib oldinga cho‘zing va cho‘zib ayting. Masalan: food, blue, school.' },
  'ŋ': { label: 'ng (ŋ)', text: 'Til orqasini tanglayga tirang, havo burundan chiqsin. Oxiriga «g» qo‘shmang. Masalan: sing, long, morning.' },
  'h': { label: 'h', text: 'Yengil, issiq havo — oynani hovurlatganday. Tomoqdan «x» deb qirmang. Masalan: hello, house.' },
  'ə': { label: 'ə', text: 'Juda qisqa, bo‘sh tovush — og‘iz deyarli qimirlamaydi. Urg‘usiz bo‘g‘inni harfma-harf o‘qimang. Masalan: about, teacher, banana.' },
  'ɝ': { label: 'er (ɜː)', text: 'Lablar tekis, og‘iz yarim ochiq — «o‘» bilan «e» o‘rtasidagi cho‘ziq tovush. «ar» yoki «yor» demang. Masalan: bird, work, her.' },
  'ɚ': { label: 'er (ɚ)', text: 'So‘z oxiridagi qisqa «ər»: til uchini sal orqaga buking, «r» ni dirillatmang. Masalan: teacher, water, doctor.' },
  'd': { label: 'd', text: 'Til uchini tishlar orqasiga tekkizib, ovoz bilan ayting. So‘z oxirida ham aniq «d» — «t» ga aylantirmang. Masalan: good, bad.' },
  't': { label: 't', text: 'Til uchini tishlar orqasiga tekkizib, havoni qisqa «portlating». Oxirida yutib yubormang. Masalan: time, cat.' },
  'z': { label: 'z', text: '«z» — «s» ning ovozli jufti: tomoq titraydi. So‘z oxirida ham «z» bo‘lib qoladi. Masalan: is, was, his.' },
  's': { label: 's', text: 'Til uchi tishlarga yaqin, ingichka havo oqimi — «sh» emas. Masalan: see, bus, class.' },
  'ʃ': { label: 'sh (ʃ)', text: 'Lablarni sal oldinga cho‘zib «sh» deng. Masalan: she, fish.' },
  'ʒ': { label: 'j (ʒ)', text: 'Yumshoq «j» — «jurnal» dagi kabi, «dj» emas. Masalan: usually, television.' },
  'dʒ': { label: 'j (dʒ)', text: 'Qattiq «dj»: til tanglayga tegib, keyin ajraladi. Masalan: job, orange, bridge.' },
  'tʃ': { label: 'ch (tʃ)', text: '«ch»: til tanglayga tegib, havo bilan ajraladi. Masalan: chair, teacher, watch.' },
  'j': { label: 'y (j)', text: 'Bu «y» tovushi — «j» emas! Masalan: yes, you, year.' },
  'ɡ': { label: 'g', text: 'Til orqasi tanglayga tegadi va ovoz bilan ochiladi — «g‘» emas. Oxirida «k» ga aylantirmang. Masalan: go, big, dog.' },
  'k': { label: 'k', text: 'Til orqasini tanglayga tirab, havoni portlating — «q» emas. Masalan: cat, book, school.' },
  'p': { label: 'p', text: 'Lablarni yopib, havoni kuchli portlating — kaftingizda havoni sezasiz. Masalan: pen, happy, stop.' },
  'b': { label: 'b', text: 'Lablar yopiq, ovoz bilan ayting. So‘z oxirida «p» ga aylantirmang. Masalan: big, job.' },
  'f': { label: 'f', text: 'Yuqori tishlarni pastki labga tekkizib, havoni puflang — «p» emas. Masalan: fish, coffee, laugh.' },
  'l': { label: 'l', text: 'Til uchi tishlar orqasiga tegadi. So‘z oxirida ham to‘liq ayting. Masalan: little, school, feel.' },
  'm': { label: 'm', text: 'Lablarni yoping, ovoz burundan chiqsin. So‘z oxirida yutmang. Masalan: come, time.' },
  'n': { label: 'n', text: 'Til uchi tishlar orqasida, ovoz burundan chiqadi. Masalan: no, sun, ten.' },
  'ɛ': { label: 'e (ɛ)', text: 'Ochiq «e»: og‘iz o‘rtacha ochiq, lablar bo‘sh. Masalan: bed, red, ten.' },
  'eɪ': { label: 'ey (eɪ)', text: 'Ikki tovush: «e» dan «i» ga sirpaning. Faqat «e» demang. Masalan: day, name, rain.' },
  'oʊ': { label: 'ou (oʊ)', text: '«o» dan «u» ga sirpaning, oxirida lablar dumaloqlashadi. Faqat «o» demang. Masalan: go, home, no.' },
  'aɪ': { label: 'ay (aɪ)', text: '«a» dan «i» ga sirpaning. Masalan: my, time, like.' },
  'aʊ': { label: 'au (aʊ)', text: '«a» dan «u» ga sirpaning, oxirida lablar dumaloq. Masalan: now, house, down.' },
  'ɔɪ': { label: 'oy (ɔɪ)', text: '«o» dan «i» ga sirpaning. Masalan: boy, toy, enjoy.' },
  'ɑ': { label: 'a (ɑ)', text: 'Og‘izni keng ochib, chuqur va uzunroq «a» deng. Masalan: father, hot, stop.' },
  'ɔ': { label: 'o (ɔ)', text: 'Lablar sal dumaloq, og‘iz ochiq «o». Masalan: talk, saw, all.' },
  'ju': { label: 'yu (juː)', text: '«y» va uzun «uu» birga. Masalan: you, music, new.' },
}

const ENDINGS = {
  ed: { label: '-ed qo‘shimchasi', text: '«-ed» oxirini yutmang: worked — «t», played — «d», wanted — «id». Oxirgi tovushni aniq ayting.' },
  s: { label: '-s qo‘shimchasi', text: '«-s» oxirini yutmang: cats — «s», dogs — «z», boxes — «iz». Oxirgi tovushni aniq ayting.' },
}

const VOWELS = new Set(['i', 'ɪ', 'ɛ', 'æ', 'ɑ', 'ɔ', 'ʊ', 'u', 'ʌ', 'ə', 'ɝ', 'ɚ', 'eɪ', 'oʊ', 'aɪ', 'aʊ', 'ɔɪ', 'ju'])

/* → { label, text } for the word's weakest sound, or null when there is no tip */
export function soundHint(tip, { word = '', phonemes = [] } = {}) {
  if (!tip) return null
  const key = normSound(tip)
  const w = String(word).toLowerCase().replace(/[^a-z']/g, '')
  const lastSound = phonemes?.length ? normSound(phonemes[phonemes.length - 1]?.p) : ''
  const atEnd = !!lastSound && lastSound === key

  // the grammar endings Uzbek learners swallow: worked / played / cats / dogs
  if (atEnd && (key === 't' || key === 'd') && w.length >= 4 && /ed$/.test(w) && !/eed$/.test(w)) return { ...ENDINGS.ed, sound: tip }
  if (atEnd && (key === 's' || key === 'z') && w.length >= 4 && /s$/.test(w) && !/(ss|us|is)$/.test(w)) return { ...ENDINGS.s, sound: tip }

  const base = HINTS[key]
  if (!base) {
    return { label: `«${tip}» tovushi`, sound: tip, text: 'Bu tovushni «To‘g‘risi» tugmasi bilan bir necha marta tinglang, keyin sekin va aniq takrorlang.' }
  }
  const end = atEnd && !VOWELS.has(key) && !/oxiri/.test(base.text) ? ' Bu tovush so‘z oxirida — uni yutib yubormang.' : ''
  return { label: base.label, sound: tip, text: base.text + end }
}

/* the sounds that went wrong most often in a reading → [{ sound, label, count, first }] */
export function topSounds(words, n = 3) {
  const by = new Map()
  for (const w of words || []) {
    if (!w?.tip || (w.status !== 'fix' && w.status !== 'bad')) continue
    const key = normSound(w.tip)
    const cur = by.get(key)
    if (cur) cur.count += 1
    else by.set(key, { key, sound: w.tip, label: HINTS[key]?.label || w.tip, count: 1, first: w.i })
  }
  return [...by.values()].sort((a, b) => b.count - a.count || a.first - b.first).slice(0, n)
}
