/* Colours, level names and time formats of the Speaking game. */
export const ACCENT = '#7C3AED'
export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
export const LEVEL_NAMES = {
  A1: 'Boshlang‘ich', A2: 'Elementar', B1: 'O‘rta', B2: 'O‘rtadan yuqori', C1: 'Yuqori', C2: 'Mukammal',
}

const OK = { name: 'ok', hex: '#34D399', text: 'text-emerald-300', soft: 'bg-emerald-400/10', ring: 'border-emerald-400/25' }
const FIX = { name: 'fix', hex: '#FBBF24', text: 'text-amber-300', soft: 'bg-amber-400/10', ring: 'border-amber-400/25' }
const BAD = { name: 'bad', hex: '#FB7185', text: 'text-rose-300', soft: 'bg-rose-400/10', ring: 'border-rose-400/30' }
const SKIP = { name: 'skip', hex: '#9CA3AF', text: 'text-white/50', soft: 'bg-white/[0.04]', ring: 'border-white/[0.12]' }

/* the same bands as a word: green ≥ 80 · amber 60–79 · red below 60 */
export function tone(score) {
  if (score >= 80) return OK
  if (score >= 60) return FIX
  return BAD
}
/* a word's colour by its status: said right · needs work · said wrong · not said (grey) */
export const STATUS_TONE = { ok: OK, fix: FIX, bad: BAD, skip: SKIP }
export const PROBLEM = new Set(['fix', 'bad', 'skip'])

export const fmtClock = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
export const fmtTimer = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
export const aboutTime = (sec) => (sec >= 60 ? `~${Math.round(sec / 60)} daq` : `~${Math.max(10, Math.round(sec / 5) * 5)} sek`)
/* a 0–100 score from the server (may be a float or missing) → whole number or null */
export const pct = (v) => (v == null || Number.isNaN(Number(v)) ? null : Math.max(0, Math.min(100, Math.round(Number(v)))))
