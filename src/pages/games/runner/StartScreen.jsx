/*
 * TOBY RUN — start: one full-screen Hero, one tap. Tapping anywhere (or the big "O‘ynash") starts the run
 * at the saved level; that tap also primes the mic (iOS) and unlocks the sound (RunnerGame.start).
 * Besides it only a back arrow and a small level chip for parents (a sheet of the allowed levels).
 *
 * The Hero: on a capable phone the 3D world in attract mode (a slow swing around Toby); on a weak one
 * (navigator.deviceMemory ≤ 3 GB or ≤ 4 cores), without WebGL, or ?rnhero=art, a drawn Tashkent evening
 * with a static Toby — no second WebGL scene to compile and throw away. Its motion is transforms and
 * opacity only (compositor), and stops under prefers-reduced-motion. ?rnhero=3d forces the 3D Hero.
 */
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion as Motion } from 'framer-motion'
import { Check, ChevronDown, ChevronLeft, Loader2, Mic, MoveHorizontal, Play, Trophy, X } from 'lucide-react'
import { RunnerEngine } from './engine/engine.js'
import { LEVEL_ORDER } from './engine/levels.js'
import { ACCENT, LEVEL_INFO, LEVELS_LIST, TITLE } from './content'
import { RunnerLook, TobyLook } from './art'
import { forceCards, webglAvailable } from './webgl'
import RunnerView from './RunnerView'

const CSS = `
@keyframes rnh-slice { 0% { transform: scale(1); opacity: 1 } 10% { transform: scale(.714) } 20% { transform: scale(.556) }
  35% { transform: scale(.417) } 50% { transform: scale(.333); opacity: 1 } 70% { transform: scale(.263); opacity: .55 } 100% { transform: scale(.2); opacity: 0 } }
@keyframes rnh-hop { 0%, 100% { transform: translateY(0) scale(1.035, .965) } 20% { transform: translateY(0) scale(1, 1) }
  50% { transform: translateY(-7%) scale(.985, 1.025) } 80% { transform: translateY(0) scale(1, 1) } }
@keyframes rnh-shadow { 0%, 100% { transform: scale(1); opacity: .65 } 50% { transform: scale(.76); opacity: .3 } }
@keyframes rnh-ring { 0% { transform: scale(1); opacity: .7 } 100% { transform: scale(1.06, 1.38); opacity: 0 } }
@keyframes rnh-shine { 0%, 58% { transform: translateX(-140%) skewX(-18deg) } 100% { transform: translateX(460%) skewX(-18deg) } }
@keyframes rnh-in { from { transform: translateY(18px); opacity: 0 } to { transform: none; opacity: 1 } }
@keyframes rnh-breathe { 0%, 100% { opacity: .5 } 50% { opacity: .95 } }
@media (prefers-reduced-motion: reduce) { .rnh-a { animation: none !important } }
`

/* a weak phone draws the Hero, it does not render it */
function liteHero() {
  try {
    const q = window.location.search
    if (/[?&]rnhero=3d/.test(q)) return false
    if (/[?&]rnhero=art/.test(q)) return true
    const nav = window.navigator || {}
    if (nav.deviceMemory && nav.deviceMemory <= 3) return true
    if (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) return true
    return !webglAvailable() || forceCards()
  } catch {
    return true
  }
}

/* black or white text on a level colour (relative luminance) */
function inkOn(hex) {
  const n = parseInt(String(hex || '').replace('#', ''), 16)
  if (!Number.isFinite(n)) return '#0B0B10'
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#0B0B10' : '#FFFFFF'
}

const fmt = (n) => (n || 0).toLocaleString('en-US')

/* ── the 3D Hero: the run's own world in attract mode ─────────────────────── */

function Hero3D({ equip }) {
  const [gameRef] = useState(() => ({ current: null }))
  const [look] = useState(() => ({ outfit: equip.outfit || '', carpet: equip.carpet, runner: equip.runner }))
  // created in the effect (StrictMode mounts twice: each mount gets a live engine); the scene reads it
  // after its lazy chunk loads, which is always after this effect
  useEffect(() => {
    const game = new RunnerEngine({ attract: true, level: 'A1', noWorld: true, ...look })
    gameRef.current = game
    return () => game.halt()
  }, [gameRef, look])
  return <RunnerView gameRef={gameRef} attract />
}

/* ── the drawn Hero: a Tashkent evening, a lantern-lit road rushing past ─── */

// one depth slice of the road (two lane dashes and two lanterns); scaling it about the vanishing point
// at the box's top centre is exact perspective for everything at one depth
const SLICES = [0, 1, 2, 3]
const SLICE_STILL = [{ s: 1, o: 1 }, { s: 0.556, o: 1 }, { s: 0.333, o: 1 }, { s: 0.22, o: 0.35 }]

function RoadSlice({ i }) {
  const still = SLICE_STILL[i]
  return (
    <div className="rnh-a absolute inset-0 origin-top"
      style={{ transform: `scale(${still.s})`, opacity: still.o, animation: `rnh-slice 1.2s linear ${-i * 0.3}s infinite`, willChange: 'transform, opacity' }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <polygon points="34.73,78 35.63,78 32.31,96 31.21,96" fill="#F6EBD9" fillOpacity="0.5" />
        <polygon points="64.37,78 65.27,78 68.79,96 67.69,96" fill="#F6EBD9" fillOpacity="0.5" />
      </svg>
      {['-14%', '114%'].map(left => (
        <div key={left} className="absolute bottom-0 -ml-[3px] h-[150%] w-[6px] rounded-t-full bg-gradient-to-b from-[#4a3b6b] to-[#1a1428]" style={{ left }}>
          <span className="absolute -left-[8px] -top-[4px] h-[18px] w-[22px] rounded-[7px] bg-[#FFD58A] shadow-[0_0_22px_8px_rgba(245,177,76,0.5)]" />
        </div>
      ))}
    </div>
  )
}

function Skyline() {
  // our own skyline: blocks with lit windows, a turquoise dome between two minarets, a needle tower, chinar trees
  const lit = [[318, 152], [338, 168], [358, 152], [318, 184], [652, 142], [672, 158], [700, 142], [712, 174], [652, 190], [690, 190],
    [222, 134], [242, 166], [978, 132], [1000, 150], [1020, 132], [1000, 182], [1132, 146], [1160, 170], [120, 172], [80, 160]]
  return (
    <svg viewBox="0 0 1200 220" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id="rnh-dome" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#47c9d3" />
          <stop offset="0.55" stopColor="#1f7d8a" />
          <stop offset="1" stopColor="#103e4a" />
        </linearGradient>
      </defs>
      {/* far blocks */}
      <g fill="#231b3d">
        <rect x="0" y="150" width="70" height="70" /><rect x="60" y="128" width="54" height="92" /><rect x="110" y="160" width="80" height="60" />
        <rect x="205" y="118" width="62" height="102" /><rect x="580" y="150" width="70" height="70" /><rect x="880" y="140" width="64" height="80" />
        <rect x="960" y="116" width="74" height="104" /><rect x="1040" y="150" width="62" height="70" /><rect x="1110" y="128" width="90" height="92" />
      </g>
      {/* the needle tower */}
      <g fill="#2a2148">
        <path d="M796 220L816 148h8l20 72z" />
        <rect x="817" y="34" width="6" height="120" />
        <ellipse cx="820" cy="94" rx="17" ry="9" />
        <ellipse cx="820" cy="72" rx="9" ry="5" />
        <rect x="819" y="10" width="2" height="26" />
      </g>
      <circle cx="820" cy="10" r="2.6" fill="#D94A5A" />
      {/* mid blocks */}
      <g fill="#1b1531">
        <rect x="296" y="140" width="84" height="80" /><rect x="640" y="130" width="92" height="90" /><rect x="740" y="168" width="70" height="52" />
        <rect x="380" y="176" width="40" height="44" />
      </g>
      {/* the dome between two minarets */}
      <g fill="#1b1531">
        <rect x="404" y="98" width="18" height="122" /><rect x="578" y="98" width="18" height="122" />
        <rect x="440" y="148" width="120" height="72" />
      </g>
      <path d="M400 102h26l-4-10h-18z M574 102h26l-4-10h-18z" fill="#1b1531" />
      <path d="M406 92q7-18 14 0z M580 92q7-18 14 0z" fill="url(#rnh-dome)" />
      <path d="M440 150Q440 92 500 86Q560 92 560 150z" fill="url(#rnh-dome)" />
      <rect x="498" y="68" width="4" height="20" fill="#F5B14C" />
      <circle cx="500" cy="66" r="4" fill="#F5B14C" />
      <path d="M470 220v-46q30-30 60 0v46z" fill="#120e22" />
      <path d="M486 220v-32q14-16 28 0v32z" fill="#F5B14C" fillOpacity="0.28" />
      {/* lit windows */}
      <g fill="#F5B14C" fillOpacity="0.75">
        {lit.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="7" height="9" rx="1" />)}
      </g>
      {/* chinar trees, nearest */}
      <g fill="#130f22">
        <circle cx="150" cy="190" r="30" /><circle cx="178" cy="180" r="24" /><circle cx="126" cy="200" r="22" />
        <circle cx="356" cy="196" r="24" /><circle cx="380" cy="204" r="18" />
        <circle cx="706" cy="198" r="22" /><circle cx="730" cy="190" r="26" />
        <circle cx="1010" cy="194" r="28" /><circle cx="1040" cy="204" r="20" /><circle cx="1180" cy="196" r="26" />
      </g>
    </svg>
  )
}

const SKY = [
  'radial-gradient(ellipse 75% 20% at 50% 46%, rgba(240,138,92,0.55), rgba(240,138,92,0) 70%)',
  ...[[10, 9], [24, 17], [37, 7], [63, 12], [72, 24], [88, 8], [93, 20], [17, 28], [55, 26], [44, 31]]
    .map(([x, y], i) => `radial-gradient(circle at ${x}% ${y}%, rgba(255,255,255,${i % 3 ? 0.55 : 0.9}) 0, rgba(255,255,255,${i % 3 ? 0.55 : 0.9}) 1px, rgba(255,255,255,0) 1.8px)`),
  'linear-gradient(180deg, #0B0B10 0%, #141029 20%, #241943 33%, #43244f 40.5%, #8c4358 44.5%, #d8784f 46%, #100c19 46.05%, #0d0a15 100%)',
].join(',')

function ArtHero({ equip }) {
  const toby = !equip.runner || equip.runner === 'toby'
  return (
    <div className="absolute inset-0" style={{ background: SKY }}>
      {/* the moon */}
      <div className="absolute right-[13%] top-[16%] h-12 w-12 rounded-full bg-[radial-gradient(circle_at_38%_36%,#FFF6E4_0%,#F6EBD9_55%,#E9D6B6_100%)] shadow-[0_0_40px_12px_rgba(246,235,217,0.18)]" />
      <div className="absolute inset-x-0 bottom-[54%] h-[19%] lg:h-[24%]"><Skyline /></div>
      {/* the road: converging on the horizon, with violet rails */}
      <div className="absolute inset-x-0 bottom-0 top-[46%]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <defs>
            <linearGradient id="rnh-road" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3b2d55" />
              <stop offset="0.3" stopColor="#262039" />
              <stop offset="1" stopColor="#15111f" />
            </linearGradient>
          </defs>
          <polygon points="50,0 106,100 -6,100" fill="url(#rnh-road)" />
          <line x1="50" y1="0" x2="31" y2="100" stroke="#FFFFFF" strokeOpacity="0.08" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          <line x1="50" y1="0" x2="69" y2="100" stroke="#FFFFFF" strokeOpacity="0.08" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          <line x1="50" y1="0" x2="-6" y2="100" stroke="#A98BFF" strokeOpacity="0.16" strokeWidth="9" vectorEffect="non-scaling-stroke" />
          <line x1="50" y1="0" x2="106" y2="100" stroke="#A98BFF" strokeOpacity="0.16" strokeWidth="9" vectorEffect="non-scaling-stroke" />
          <line x1="50" y1="0" x2="-6" y2="100" stroke="#C9B8FF" strokeOpacity="0.75" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
          <line x1="50" y1="0" x2="106" y2="100" stroke="#C9B8FF" strokeOpacity="0.75" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        </svg>
        {SLICES.map(i => <RoadSlice key={i} i={i} />)}
      </div>
      {/* Toby, hopping toward us while the road runs away behind him */}
      <div className="rnh-a absolute inset-x-0 bottom-[17%] mx-auto h-[min(36vw,22vh)] w-[min(80vw,48vh)] rounded-full bg-[radial-gradient(closest-side,rgba(169,139,255,0.42),rgba(169,139,255,0))]"
        style={{ animation: 'rnh-breathe 2.6s ease-in-out infinite' }} />
      <div className="rnh-a absolute inset-x-0 bottom-[calc(19%-9px)] mx-auto h-[20px] w-[min(34vw,21vh,170px)] rounded-[50%] bg-black/60"
        style={{ animation: 'rnh-shadow .62s ease-in-out infinite' }} />
      <div className="absolute inset-x-0 bottom-[19%] mx-auto aspect-[228/262] w-[min(50vw,29vh,250px)]">
        <div className="rnh-a h-full w-full origin-bottom" style={{ animation: 'rnh-hop .62s ease-in-out infinite' }}>
          {toby
            ? <TobyLook outfit={equip.outfit} pose="wave" className="h-full w-full" />
            : <RunnerLook runner={equip.runner} outfit={equip.outfit} className="h-full w-full" />}
        </div>
      </div>
    </div>
  )
}

/* ── the level sheet (for parents) ──────────────────────────────────────── */

function LevelSheet({ open, level, allowed, best, onPick, onClose }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  return createPortal(
    <AnimatePresence>
      {open && (
        <Motion.div key="rn-level" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 sm:items-center" onClick={onClose}>
          <Motion.div initial={{ y: 56 }} animate={{ y: 0 }} exit={{ y: 56, opacity: 0 }} transition={{ type: 'spring', stiffness: 480, damping: 40 }}
            onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Daraja"
            className="w-full max-w-md rounded-t-[30px] border border-white/[0.08] bg-[#111118] px-3 pb-[max(14px,env(safe-area-inset-bottom))] pt-2 text-white shadow-[0_-30px_70px_-30px_rgba(0,0,0,0.9)] sm:rounded-[30px] sm:pb-3">
            <div className="mx-auto mt-1 h-1 w-10 rounded-full bg-white/15 sm:hidden" />
            <div className="flex items-center justify-between px-2 pb-2 pt-2">
              <p className="text-[20px] font-black tracking-tight">Daraja</p>
              <button type="button" onClick={onClose} aria-label="Yopish"
                className="flex h-11 w-11 items-center justify-center rounded-full text-white/60 transition hover:bg-white/[0.06]">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-1.5">
              {LEVELS_LIST.filter(l => allowed.includes(l.id)).map(l => {
                const on = l.id === level
                return (
                  <button key={l.id} type="button" onClick={() => onPick(l.id)} aria-pressed={on}
                    className={`flex min-h-[68px] w-full items-center gap-3 rounded-[22px] border px-3 py-2.5 text-left transition active:scale-[0.99] ${on ? 'border-[#A98BFF]/60 bg-[#A98BFF]/[0.1]' : 'border-white/[0.06] bg-white/[0.03] hover:bg-white/[0.06]'}`}>
                    <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl text-[17px] font-black shadow-[inset_0_-3px_0_rgba(0,0,0,0.18)]"
                      style={{ background: l.color, color: inkOn(l.color) }}>{l.id}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[16px] font-bold">{l.title}</span>
                      <span className="block truncate text-[13px] font-medium text-white/45">{l.note}</span>
                    </span>
                    {best[l.id] > 0 && (
                      <span className="flex flex-shrink-0 items-center gap-1 text-[12px] font-bold tabular-nums text-white/45">
                        <Trophy size={13} className="text-[#F5B14C]" />{fmt(best[l.id])}
                      </span>
                    )}
                    <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full ${on ? 'bg-[#A98BFF] text-[#0B0B10]' : 'border border-white/[0.12]'}`}>
                      {on && <Check size={16} strokeWidth={3} />}
                    </span>
                  </button>
                )
              })}
            </div>
          </Motion.div>
        </Motion.div>
      )}
    </AnimatePresence>, document.body)
}

/* ── the screen ─────────────────────────────────────────────────────────── */

export default function StartScreen({ progress, config, loading, onChange, onStart, onBack, onSfx }) {
  const level = progress.level
  const [lite] = useState(liteHero)
  const [sheet, setSheet] = useState(false)
  const allowed = config?.levels?.length ? config.levels : LEVEL_ORDER
  const best = progress.best[level] || 0
  const info = LEVEL_INFO[level] || LEVEL_INFO.A1
  const [t1, ...rest] = TITLE.split(' ')

  const go = () => { if (!loading && !sheet) onStart() }
  const pick = (id) => {
    setSheet(false)
    if (id !== level) { onChange({ level: id }); onSfx?.('chime') }
  }
  const closeSheet = () => setSheet(false)

  // a keyboard: Enter / Space on the page plays too
  useEffect(() => {
    const onKey = (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target === document.body && !sheet && !loading) { e.preventDefault(); onStart() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheet, loading, onStart])

  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-[#0B0B10] text-white [touch-action:manipulation]">
      <style>{CSS}</style>

      {/* the Hero: a tap anywhere plays */}
      <div className="absolute inset-0 cursor-pointer" onClick={go}>
        {lite ? <ArtHero equip={progress.equip} /> : <Hero3D equip={progress.equip} />}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[38%] bg-gradient-to-b from-[#0B0B10]/85 via-[#0B0B10]/35 to-transparent" />
        <div className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B0B10] via-[#0B0B10]/65 to-transparent ${lite ? 'h-[26%]' : 'h-[34%]'}`} />

        <div className="rnh-a pointer-events-none absolute inset-x-0 top-0 px-5 pt-[calc(max(14px,env(safe-area-inset-top))+58px)] text-center lg:pt-[calc(max(14px,env(safe-area-inset-top))+72px)]"
          style={{ animation: 'rnh-in .5s cubic-bezier(.2,.8,.2,1) both' }}>
          <h1 className="text-[46px] font-black leading-[0.95] tracking-tight [text-shadow:0_6px_28px_rgba(0,0,0,0.55)] sm:text-6xl lg:text-7xl">
            {t1} {rest.length > 0 && <span style={{ color: ACCENT }}>{rest.join(' ')}</span>}
          </h1>
          <p className="mt-2 text-[16px] font-semibold text-white/80 [text-shadow:0_2px_12px_rgba(0,0,0,0.6)] lg:text-xl">Yuguring va inglizcha ayting!</p>
          {best > 0 && (
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0B0B10]/70 px-3 py-1.5 text-[13px] font-bold text-white/85">
              <Trophy size={14} className="text-[#F5B14C]" /> Rekord <span className="tabular-nums text-white">{fmt(best)}</span>
            </span>
          )}
        </div>

        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center px-5 pb-[max(22px,env(safe-area-inset-bottom))] lg:pb-10">
          <div className="rnh-a pointer-events-none mb-3.5 flex items-center gap-2 text-[13px] font-bold text-white/75"
            style={{ animation: 'rnh-in .5s .08s cubic-bezier(.2,.8,.2,1) both' }}>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B0B10]/70 px-3 py-1.5"><MoveHorizontal size={15} className="text-[#A98BFF]" /> Suring</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B0B10]/70 px-3 py-1.5"><Mic size={15} className="text-[#A98BFF]" /> Ayting</span>
          </div>
          <div className="rnh-a relative w-full max-w-[380px]" style={{ animation: 'rnh-in .5s .14s cubic-bezier(.2,.8,.2,1) both' }}>
            {!loading && (
              <span className="rnh-a pointer-events-none absolute inset-0 rounded-[26px] border-2 border-[#A98BFF]/70"
                style={{ animation: 'rnh-ring 1.8s ease-out infinite' }} />
            )}
            <button type="button" onClick={(e) => { e.stopPropagation(); go() }} disabled={loading}
              className="relative flex h-[78px] w-full items-center justify-center gap-3 overflow-hidden rounded-[26px] text-[25px] font-black tracking-tight text-[#0B0B10] shadow-[0_24px_50px_-18px_rgba(169,139,255,0.85),inset_0_-4px_0_rgba(0,0,0,0.16)] transition-transform active:scale-[0.97] disabled:opacity-90"
              style={{ background: `linear-gradient(180deg, #C4AEFF 0%, ${ACCENT} 55%, #957BF0 100%)` }}>
              {!loading && (
                <span className="rnh-a pointer-events-none absolute inset-y-0 left-0 w-1/4 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                  style={{ animation: 'rnh-shine 3s ease-in-out infinite' }} />
              )}
              <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-[#0B0B10]">
                {loading ? <Loader2 size={22} className="animate-spin text-[#A98BFF]" /> : <Play size={22} className="ml-0.5 fill-[#A98BFF] text-[#A98BFF]" />}
              </span>
              <span className="relative">{loading ? 'Bir lahza…' : 'O‘ynash'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* the only other controls: back and the level chip */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 pt-[max(14px,env(safe-area-inset-top))] lg:px-8 lg:pt-6">
        <button type="button" onClick={onBack} aria-label="Orqaga"
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.1] bg-[#0B0B10]/70 text-white/85 transition hover:bg-[#17171F]">
          <ChevronLeft size={22} />
        </button>
        <button type="button" onClick={() => setSheet(true)} aria-label={`Daraja: ${level}. O‘zgartirish`} aria-haspopup="dialog"
          className="pointer-events-auto flex h-11 items-center gap-2 rounded-full border border-white/[0.1] bg-[#0B0B10]/70 pl-3.5 pr-2.5 text-[15px] font-black text-white transition hover:bg-[#17171F]">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: info.color, boxShadow: `0 0 10px ${info.color}` }} />
          {level}
          <ChevronDown size={16} className="text-white/55" />
        </button>
      </div>

      <LevelSheet open={sheet} level={level} allowed={allowed} best={progress.best} onPick={pick} onClose={closeSheet} />
    </div>
  )
}
