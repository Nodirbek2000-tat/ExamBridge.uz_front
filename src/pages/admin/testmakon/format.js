/** Labels, formatters and class names shared by the TestMakon admin tabs (no components here). */

export const EXAM_LABEL = { cefr: 'CEFR', ielts: 'IELTS' }
export const SECTION_LABEL = { reading: 'Reading', listening: 'Listening', writing: 'Writing', speaking: 'Speaking' }
export const STATUS_LABEL = { in_progress: 'Jarayonda', scoring: 'Baholanmoqda', ready: 'Tayyor', failed: 'Xato' }

export const TH = 'text-left px-4 py-3 text-xs font-bold text-gray-500 uppercase whitespace-nowrap'
export const TD = 'px-4 py-3'
export const INPUT = 'rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-400'

/** "61/75 · B2" for CEFR, "Band 6.5" for IELTS, "—" before scoring. */
export function scoreText(row) {
  if (row.exam === 'cefr') {
    if (row.score === null || row.score === undefined) return '—'
    return `${row.score}/${row.max_score ?? 75}${row.level ? ` · ${row.level}` : ''}`
  }
  return row.band === null || row.band === undefined ? '—' : `Band ${row.band}`
}

export function dateTime(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function dateOnly(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function errorText(error) {
  const data = error?.response?.data
  return data?.detail || data?.error?.message || error?.message || "Noma'lum xato"
}
