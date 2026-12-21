// Search that works across Cyrillic / Latin spelling: "Шерзод" finds "Sherzod" and vice versa,
// and English role words find the Russian role ("loader" -> "Грузчик").

const CYR: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'c', ш: 's', щ: 's',
  ъ: '', ы: 'i', ь: '', э: 'e', ю: 'u', я: 'a', ў: 'o', қ: 'k', ғ: 'g', ҳ: 'h',
}

/** Brings any spelling (RU or Latin) to one rough phonetic skeleton. */
export function canon(input: string): string {
  let s = String(input || '').toLowerCase()
  s = s.replace(/[ʻʼ`´’‘']/g, '')                       // o' g' apostrophes
  s = s.replace(/[а-яёўқғҳ]/g, (ch) => CYR[ch] ?? ch)
  // Latin digraphs -> same single letters the Cyrillic side produced
  s = s.replace(/shch|sch/g, 's').replace(/sh/g, 's').replace(/ch/g, 'c').replace(/zh/g, 'j').replace(/kh/g, 'h')
       .replace(/ts/g, 'c').replace(/yo/g, 'e').replace(/yu/g, 'u').replace(/ya/g, 'a').replace(/ye/g, 'e')
       .replace(/x/g, 'h').replace(/q/g, 'k').replace(/w/g, 'v')
  s = s.replace(/[^a-z0-9\s]/g, ' ')
  s = s.replace(/(.)\1+/g, '$1')                          // Dilshod / Dilshood, Abdurahmon / Abdurrahmon
  return s.replace(/\s+/g, ' ').trim()
}

// English / Latin words for the role part of a contact
const ROLE_WORDS: [RegExp, string][] = [
  [/приемосдатчик/i, 'receiver acceptance checker priemosdatchik'],
  [/бригадир/i, 'foreman brigadier team leader'],
  [/грузчик/i, 'loader porter gruzchik'],
  [/таможенник/i, 'customs broker officer tamozhennik'],
  [/опасник/i, 'dangerous goods dg dgr hazmat opasnik'],
  [/кара/i, 'forklift kara'],
  [/охрана/i, 'security guard okhrana'],
  [/прибытие/i, 'arrival pribytie'],
  [/x-ray/i, 'xray x ray scanner'],
  [/ops manager/i, 'ops manager operations'],
]

export function searchKey(name: string): string {
  const extra = ROLE_WORDS.filter(([re]) => re.test(name)).map(([, w]) => w).join(' ')
  return canon(name + ' ' + extra)
}

/** All words of the query must be found (in any order). */
export function matches(name: string, query: string): boolean {
  const q = canon(query)
  if (!q) return true
  const key = searchKey(name)
  return q.split(' ').every((t) => key.includes(t))
}
