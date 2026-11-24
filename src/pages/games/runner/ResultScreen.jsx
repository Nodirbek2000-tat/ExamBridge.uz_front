/*
 * TOBY RUN — results: one look, one tap. Toby cheers, the big score counts up (the server's when it
 * answered, otherwise the client's), "Yangi rekord!" with confetti, "So‘zlar: N" (first-try passes)
 * and "Rekord", the pictures of the words said right (tap one: the teacher says it again), and one huge
 * "Yana o‘ynash" that starts the next run at once (the next deck is prefetched). A small "Chiqish" goes
 * to the games hub. Motion is transforms and opacity only, and stops under prefers-reduced-motion.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { motion as Motion } from 'framer-motion'
import { Loader2, LogOut, Mic, RotateCcw, Trophy, Volume2 } from 'lucide-react'
import { sayLine, stopVoice } from '../../../games/voice/voiceTts'
import { ACCENT, LEVEL_INFO } from './content'
import { RunnerLook } from './art'
import { Picture } from './PromptCard'

const CSS = `
@keyframes rnr-hop { 0%, 100% { transform: translateY(0) scale(1.03, .97) } 45% { transform: translateY(-9%) scale(.98, 1.03) } 70% { transform: translateY(0) scale(1, 1) } }
@keyframes rnr-confetti { 0% { transform: translate(0, 0) rotate(0) scale(1); opacity: 1 } 80% { opacity: 1 }
  100% { transform: translate(var(--dx), var(--dy)) rotate(var(--rot)) scale(.7); opacity: 0 } }
@keyframes rnr-pop { from { transform: scale(.6); opacity: 0 } to { transform: none; opacity: 1 } }
@keyframes rnr-badge { 0% { transform: scale(.4) rotate(-8deg); opacity: 0 } 60% { transform: scale(1.12) rotate(2deg); opacity: 1 } 100% { transform: none; opacity: 1 } }
@keyframes rnr-ring { 0% { transform: scale(1); opacity: .7 } 100% { transform: scale(1.06, 1.38); opacity: 0 } }
.rnr-more { display: none }
@media (min-height: 760px) { .rnr-more { display: flex } }
@media (prefers-reduced-motion: reduce) { .rnr-a { animation: none !important } }
`

const PALETTE = ['#A98BFF', '#F5B14C', '#2BB3C0', '#D94A5A', '#F6EBD9', '#3BAA6B']
// a burst of 18 pieces, fixed (no randomness during render)
const CONFETTI = Array.from({ length: 18 }, (_, i) => {
  const a = (i * 137.5 * Math.PI) / 180
  const d = 90 + ((i * 37) % 70)
  return {
    dx: `${Math.round(Math.cos(a) * d * 1.25)}px`, dy: `${Math.round(Math.sin(a) * d - 40)}px`,
    rot: `${(i % 2 ? 1 : -1) * (160 + i * 23)}deg`, color: PALETTE[i % PALETTE.length],
    w: i % 3 === 0 ? 10 : 7, h: i % 3 === 0 ? 10 : 14, round: i % 3 === 0, delay: (i % 6) * 0.03,
  }
})

const fmt = (n) => Math.round(n || 0).toLocaleString('en-US')
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/* the score counts up (written straight into the DOM: no React render per frame) */
function CountUp({ value, className = '' }) {
  const ref = useRef(null)
  const shown = useRef(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const from = shown.current
    const to = value
    if (from === to || reducedMotion()) {
      shown.current = to
      el.textContent = fmt(to)
      return undefined
    }
    const delay = from === 0 ? 250 : 0
    const dur = Math.min(1200, 600 + Math.abs(to - from) * 0.04)
    const t0 = performance.now() + delay
    let raf = 0
    const tick = (now) => {
      const k = Math.max(0, Math.min(1, (now - t0) / dur))
      const v = from + (to - from) * (1 - (1 - k) ** 3)
      shown.current = v
      el.textContent = fmt(v)
      if (k < 1) raf = requestAnimationFrame(tick)
      else shown.current = to
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <span ref={ref} className={className}>0</span>
}

function Confetti() {
  return (
    <div className="pointer-events-none absolute left-1/2 top-[42%] h-0 w-0" aria-hidden="true">
      {CONFETTI.map((c, i) => (
        <span key={i} className="rnr-a absolute"
          style={{
            width: c.w, height: c.h, marginLeft: -c.w / 2, background: c.color, borderRadius: c.round ? '50%' : 3, opacity: 0,
            '--dx': c.dx, '--dy': c.dy, '--rot': c.rot,
            animation: `rnr-confetti 1.15s cubic-bezier(.15,.7,.3,1) ${0.1 + c.delay}s forwards`,
          }} />
      ))}
    </div>
  )
}

/* the words said right in this run, with a picture (at most 8, each once) */
function stickersOf(outcomes) {
  const seen = new Set()
  const out = []
  for (const o of outcomes) {
    if ((o.v !== 'ok' && o.v !== 'close') || !o.picture || !o.text) continue
    const key = `${o.k}:${o.id}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ key, text: o.text, picture: o.picture, voice: o.kind === 'word' ? 'teacher' : o.voice || 'teacher' })
    if (out.length >= 8) break
  }
  return out
}

export default function ResultScreen({ result, progress, loading, onAgain, onHub, onSfx }) {
  const { summary, server, pending } = result
  const level = summary.level
  const L = LEVEL_INFO[level] || LEVEL_INFO.A1
  const score = server?.score ?? summary.score_client
  const said = server?.passes ?? summary.passes ?? 0
  const record = Math.max(server?.best || 0, progress.best[level] || 0, score || 0)
  // creditRun has already raised the local best by this run: a tie with it means this run set it
  const isNew = !pending && score > 0 && (server ? !!server.new_best : score >= (progress.best[level] || 0))
  const stickers = useMemo(() => stickersOf(summary.outcomes || []), [summary])
  const [playing, setPlaying] = useState('')
  const cheered = useRef(false)

  useEffect(() => () => stopVoice(), [])
  useEffect(() => {
    if (!isNew || cheered.current) return
    cheered.current = true
    onSfx?.('perfect')
  }, [isNew, onSfx])

  const hear = (st) => {
    stopVoice()
    setPlaying(st.key)
    Promise.race([sayLine(st.text, { voice: st.voice }), new Promise(r => setTimeout(r, 6000))])
      .then(() => setPlaying(p => (p === st.key ? '' : p)))
  }

  return (
    <div className="fixed inset-0 overflow-y-auto overflow-x-hidden bg-[#0B0B10] text-white">
      <style>{CSS}</style>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[60%] bg-[radial-gradient(ellipse_70%_60%_at_50%_0%,rgba(169,139,255,0.26),rgba(169,139,255,0)_70%)]" />

      <div className="relative mx-auto flex min-h-full w-full max-w-md flex-col items-center px-5 pb-[max(18px,env(safe-area-inset-bottom))] pt-[max(18px,env(safe-area-inset-top))] text-center lg:max-w-lg">
        <div className="flex w-full flex-1 flex-col items-center justify-center py-2">
          {/* Toby cheers */}
          <div className="relative">
            <div className="pointer-events-none absolute inset-[-28%] rounded-full bg-[radial-gradient(closest-side,rgba(169,139,255,0.35),rgba(169,139,255,0))]" />
            <div className="relative aspect-[228/262] w-[min(36vw,17vh,170px)]">
              <div className="rnr-a h-full w-full origin-bottom" style={{ animation: 'rnr-hop .8s ease-in-out infinite' }}>
                <RunnerLook runner={progress.equip.runner} outfit={progress.equip.outfit} cheer className="h-full w-full" />
              </div>
            </div>
            {isNew && <Confetti />}
          </div>

          {/* the level, or — once the server agrees — the new record */}
          <div className="mt-3 flex h-8 items-center justify-center">
            {isNew ? (
              <span className="rnr-a inline-flex items-center gap-1.5 rounded-full bg-[#F5B14C] px-4 py-1.5 text-[15px] font-black text-[#0B0B10] shadow-[0_10px_30px_-10px_rgba(245,177,76,0.9)]"
                style={{ animation: 'rnr-badge .55s cubic-bezier(.2,.8,.2,1) both' }}>
                <Trophy size={16} /> Yangi rekord!
              </span>
            ) : (
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-white/45">
                <span style={{ color: L.color }}>{level}</span> · {L.title}
              </p>
            )}
          </div>
          <div className="mt-1 flex items-center justify-center gap-2">
            <CountUp value={score} className="text-[72px] font-black leading-none tracking-tight tabular-nums lg:text-[88px]" />
            {pending && <Loader2 size={20} className="animate-spin text-white/35" aria-label="Tekshirilmoqda" />}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex h-11 items-center gap-2 rounded-full border border-white/[0.08] bg-[#111118] px-4 text-[15px] font-bold text-white/80">
              <Mic size={16} className="text-[#A98BFF]" /> So‘zlar: <b className="tabular-nums text-white">{said}</b>
            </span>
            <span className="inline-flex h-11 items-center gap-2 rounded-full border border-white/[0.08] bg-[#111118] px-4 text-[15px] font-bold text-white/80">
              <Trophy size={16} className="text-[#F5B14C]" /> Rekord: <b className="tabular-nums text-white">{fmt(record)}</b>
            </span>
          </div>

          {stickers.length > 0 && (
            <div className="mt-4 flex max-w-[360px] flex-wrap justify-center gap-2">
              {stickers.map((st, i) => (
                <button key={st.key} type="button" onClick={() => hear(st)} aria-label={`Tinglash: ${st.text}`}
                  className={`rnr-a relative w-[76px] flex-col items-center gap-1 rounded-[20px] p-1 transition-transform active:scale-95 ${i >= 4 ? 'rnr-more' : 'flex'}`}
                  style={{ animation: `rnr-pop .35s cubic-bezier(.2,.8,.2,1) ${0.45 + i * 0.06}s backwards` }}>
                  <span className="relative">
                    <Picture name={st.picture} size={60} />
                    <span className={`absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#0B0B10] ${playing === st.key ? 'bg-[#A98BFF] text-[#0B0B10]' : 'bg-[#1d1d28] text-white/70'}`}>
                      {playing === st.key ? <Loader2 size={12} className="animate-spin" /> : <Volume2 size={12} />}
                    </span>
                  </span>
                  <span className="w-full truncate text-[12px] font-bold text-white/70">{st.text}</span>
                </button>
              ))}
            </div>
          )}

          {result.error && <p className="mt-4 text-[13px] font-medium text-white/40">Internet yo‘q — natija shu qurilmada saqlandi.</p>}
        </div>

        <div className="w-full pt-5">
          <div className="relative">
            {!loading && (
              <span className="rnr-a pointer-events-none absolute inset-0 rounded-[26px] border-2 border-[#A98BFF]/70"
                style={{ animation: 'rnr-ring 1.8s 1s ease-out infinite' }} />
            )}
            <Motion.button type="button" onClick={onAgain} disabled={loading} whileTap={{ scale: 0.97 }}
              initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2, type: 'spring', stiffness: 420, damping: 32 }}
              className="relative flex h-[78px] w-full items-center justify-center gap-3 rounded-[26px] text-[24px] font-black tracking-tight text-[#0B0B10] shadow-[0_24px_50px_-18px_rgba(169,139,255,0.85),inset_0_-4px_0_rgba(0,0,0,0.16)] disabled:opacity-90"
              style={{ background: `linear-gradient(180deg, #C4AEFF 0%, ${ACCENT} 55%, #957BF0 100%)` }}>
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0B0B10]">
                {loading ? <Loader2 size={22} className="animate-spin text-[#A98BFF]" /> : <RotateCcw size={22} strokeWidth={2.6} className="text-[#A98BFF]" />}
              </span>
              {loading ? 'Bir lahza…' : 'Yana o‘ynash'}
            </Motion.button>
          </div>
          <button type="button" onClick={onHub}
            className="mx-auto mt-2 flex h-12 items-center gap-2 rounded-full px-5 text-[15px] font-bold text-white/50 transition hover:bg-white/[0.06] hover:text-white/80">
            <LogOut size={17} /> Chiqish
          </button>
        </div>
      </div>
    </div>
  )
}
