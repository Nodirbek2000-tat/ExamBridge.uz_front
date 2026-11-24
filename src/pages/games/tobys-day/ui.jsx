/*
 * TOBY'S DAY — small UI pieces shared by the map, play and end screens:
 * the coin (and the play HUD wallet / end-screen tally built on it), the star
 * (drawn here, not an icon font), n-of-3 medals, the minimal ✓ / ✗ verdict pill
 * on the scene, confetti, and the thin progress bar.
 */
import { useEffect, useId, useRef } from 'react'
import { AnimatePresence, animate, motion as Motion, useMotionValue, useTransform } from 'framer-motion'
import { Check, RotateCcw, X } from 'lucide-react'

/* the paw on the coin (a pad and four toes), centred on (0, 0) */
function Paw({ fill, x = 0, y = 0, alpha }) {
  return (
    <g transform={`translate(${x} ${y})`} fill={fill} fillOpacity={alpha}>
      <path d="M0-.4C2.3-.4 3.6 1.7 3.6 3 3.6 4.3 2.6 4.9 1.5 4.6 .9 4.45.5 4.25 0 4.25s-.9.2-1.5.35C-2.6 4.9-3.6 4.3-3.6 3-3.6 1.7-2.3-.4 0-.4z" />
      <ellipse cx="-1.85" cy="-3" rx="1.25" ry="1.65" transform="rotate(-8 -1.85 -3)" />
      <ellipse cx="1.85" cy="-3" rx="1.25" ry="1.65" transform="rotate(8 1.85 -3)" />
      <ellipse cx="-4.35" cy="-.75" rx="1.15" ry="1.5" transform="rotate(-30 -4.35 -.75)" />
      <ellipse cx="4.35" cy="-.75" rx="1.15" ry="1.5" transform="rotate(30 4.35 -.75)" />
    </g>
  )
}

// the shine band is clipped to the rim's circle: centre (0, -0.6), r 10.4 of the 24-unit box
const SHINE_CLIP = { left: '6.67%', top: '4.17%', width: '86.67%', height: '86.67%' }
const SHINE_BG = 'linear-gradient(90deg, rgba(255,250,225,0) 0%, rgba(255,250,225,0.78) 50%, rgba(255,250,225,0) 100%)'
const SHINE = ['translateX(-180%) rotate(22deg)', 'translateX(-180%) rotate(22deg)', 'translateX(330%) rotate(22deg)']

/*
 * The coin: chunky gold lit from the upper left (like the rooms) — a bronze edge
 * below, a rim with a bevel, a face with a soft highlight and a warm shade at the
 * bottom, and an embossed paw print (no letters). Under 20 px the inner raised ring
 * is left out and the paw is a little bigger, so it still reads at 14 px.
 * `shine`: a slow diagonal light sweep (an HTML band moved by transform only —
 * pass `shine={!reduced}`).
 */
export function Coin({ size = 18, className = '', shine = false }) {
  const uid = `coin${useId().replace(/[^\w-]/g, '')}`
  const fine = size >= 20
  const k = fine ? 0.9 : 1         // the paw's scale
  const e = fine ? 0.42 : 0.62     // how far its light / dark lips stick out
  const svg = (
    <svg viewBox="-12 -12 24 24" width={size} height={size} className={shine ? 'block' : className} aria-hidden>
      <defs>
        <linearGradient id={`${uid}r`} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor="#FFE27C" />
          <stop offset="0.5" stopColor="#F6BA2A" />
          <stop offset="1" stopColor="#D2870C" />
        </linearGradient>
        <linearGradient id={`${uid}b`} x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0" stopColor="#B06B08" />
          <stop offset="1" stopColor="#FFE68E" />
        </linearGradient>
        <radialGradient id={`${uid}f`} cx="0.34" cy="0.28" r="0.8">
          <stop offset="0" stopColor="#FFF2A6" />
          <stop offset="0.5" stopColor="#FFD03E" />
          <stop offset="1" stopColor="#F1AC1D" />
        </radialGradient>
      </defs>
      {/* the edge (the coin's thickness), the rim, and the bevel down into the face */}
      <circle cy="0.8" r="10.4" fill="#A9630A" stroke="#87490A" strokeWidth="0.9" />
      <circle cy="-0.6" r="10.4" fill={`url(#${uid}r)`} stroke="#9C5A07" strokeWidth="0.9" />
      <circle cy="-0.6" r="8.4" fill={`url(#${uid}b)`} />
      {/* the face: bright up-left, a warm shade along the bottom */}
      <circle cy="-0.6" r="7.6" fill={`url(#${uid}f)`} />
      <path d="M7.34 1.37A7.6 7.6 0 0 1-7.34 1.37 8.49 8.49 0 0 0 7.34 1.37z" fill="#DE930E" fillOpacity="0.45" />
      {fine && <circle cy="-0.6" r="6.55" fill="none" stroke={`url(#${uid}r)`} strokeWidth="0.6" />}
      {/* the paw, embossed: a light lip up-left, a dark one down-right */}
      <g transform={`translate(0 -0.6) scale(${k})`}>
        <Paw fill="#FFF7CF" x={-e} y={-e} />
        <Paw fill="#AE6B0A" x={e} y={e * 1.1} alpha={0.85} />
        <Paw fill="#EDA91D" />
      </g>
      {/* the gleam on the rim */}
      <path d="M-8.84-3.81A9.4 9.4 0 0 1-3.52-9.32" fill="none" stroke="#FFF9DC" strokeWidth={fine ? 1 : 1.3} strokeLinecap="round" strokeOpacity="0.9" />
    </svg>
  )
  if (!shine) return svg
  return (
    <span className={`relative inline-flex flex-shrink-0 ${className}`} style={{ width: size, height: size }}>
      {svg}
      {/* isolate: WebKit (iOS / Telegram) can skip the rounded clip for a child animated on the compositor */}
      <span className="pointer-events-none absolute isolate overflow-hidden rounded-full" style={SHINE_CLIP} aria-hidden>
        <Motion.span className="absolute left-0 top-[-25%] h-[150%] w-[40%]" style={{ background: SHINE_BG }}
          initial={{ transform: SHINE[0] }} animate={{ transform: SHINE }}
          transition={{ duration: 3.6, times: [0, 0.6, 1], ease: ['linear', 'easeInOut'], repeat: Infinity }} />
      </span>
    </span>
  )
}

/* the coins flying into the HUD wallet: seconds from the moment a line passes */
const FLY_POP = 0.16       // a coin bursts out of the scene…
const FLY_FIRST = 0.48     // …the first one reaches the wallet…
const FLY_GAP = 0.075      // …each next one this much later…
const FLY_FADE = 0.06      // …and sinks into the wallet coin
const FLY_SIZE = 22
const TICK = 0.06          // the total rolls to its next value
const arrive = (i) => FLY_FIRST + i * FLY_GAP
const flyCount = (coins) => Math.max(3, Math.min(6, 2 + Math.ceil(coins / 10)))   // 10 → 3 … 35 → 6

const at = (x, y, s, sx, r) =>
  `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(s * sx).toFixed(3)}, ${s.toFixed(3)}) rotate(${r.toFixed(1)}deg)`

/* one coin's keyframes, relative to the wallet coin at (0, 0): it pops out of (ox, oy),
   then bends up and home (a quadratic curve, sampled), spinning (its width squashes)
   and speeding up; framer-motion hands transform / opacity keyframes to WAAPI */
function flight(i, n, ox, oy) {
  const start = i * 0.03
  const travel = arrive(i) - start - FLY_POP
  const dur = arrive(i) + FLY_FADE - start
  const a = (i / n) * Math.PI * 2 - 1.1                  // spread round the circle
  const dx = Math.cos(a)
  const dy = Math.sin(a)
  const px = ox + dx * (36 + (i % 3) * 9)                // where it pops to
  const py = oy + dy * (36 + (i % 3) * 9)
  const d = Math.hypot(px, py) || 1
  const sg = px > 0 ? 1 : -1                             // the normal to the way home that points up
  const bend = d * (0.12 + (i % 2) * 0.08)
  const cx = px / 2 + (sg * py / d) * bend + dx * 40
  const cy = py / 2 + (-sg * px / d) * bend + dy * 40
  const tilt = i % 2 ? 14 : -14
  const tf = [at(ox, oy, 0.3, 1, 0), at(px, py, 1.15, 1, tilt)]
  const op = [0, 1]
  const times = [0, FLY_POP / dur]
  const K = 8
  for (let s = 1; s <= K; s++) {
    const u = s / K
    const t = u * u * (1.6 - 0.6 * u)                     // ease-in: fastest as it lands
    const m = 1 - t
    tf.push(at(m * m * px + 2 * m * t * cx, m * m * py + 2 * m * t * cy, 1.15 - 0.27 * u, 0.72 + 0.28 * Math.cos(u * Math.PI * 4), tilt * (1 - u)))
    op.push(1)
    times.push((FLY_POP + travel * u) / dur)
  }
  tf.push(at(0, 0, 0.55, 1, 0))
  op.push(0)
  times.push(1)
  return [{ transform: tf, opacity: op }, { delay: start, duration: dur, times, ease: ['easeOut', ...Array(K + 1).fill('linear')] }]
}

/* [time, ...values] points → keyframes for one animate() call */
function track(points, toKeyframes) {
  const end = points[points.length - 1][0]
  return [toKeyframes(points), { duration: end, times: points.map(p => p[0] / end), ease: 'linear' }]
}

const WALLET_GLOW = 'radial-gradient(closest-side, rgba(255,214,92,0.62), rgba(255,176,32,0.22) 55%, rgba(255,176,32,0) 100%)'
const PILL = ['translateY(12px) scale(0.6)', 'translateY(2px) scale(1.08)', 'translateY(0px) scale(1)', 'translateY(-12px) scale(0.92)']

/*
 * The wallet in the play HUD: the coin and the total. A new `gain` ({ id, coins })
 * sends 3–6 coins from the middle of `fromRef` (the scene) along curves into this
 * coin, one after another; the total ticks up as each lands, the coin bumps and glows,
 * and the «+N» pill (while `live`) rises into the wallet. Positions are measured once,
 * everything moves by transform / opacity, and React does not re-render meanwhile.
 * Reduced motion: no flight and no bump — the total just changes.
 */
export function CoinCounter({ value, gain = null, live = true, fromRef = null, reduced = false, size = 20 }) {
  const anchor = useRef(null)
  const coinEl = useRef(null)
  const glowEl = useRef(null)
  const numEl = useRef(null)
  const flyEls = useRef([])
  const count = useMotionValue(value)
  const shown = useTransform(count, v => Math.round(v))
  const gid = gain?.id || 0
  const n = gid ? flyCount(gain.coins) : 0
  const fly = n > 0 && !reduced

  useEffect(() => {
    const from = count.get()
    if (!gid || reduced || value <= from) { count.set(value); return undefined }
    const runs = []
    const stopAll = () => runs.forEach(r => r.stop())
    const a = anchor.current?.getBoundingClientRect()
    const s = fromRef?.current?.getBoundingClientRect()
    const els = flyEls.current.slice(0, n)
    if (!a || !s?.width || els.length < n || els.some(el => !el)) {
      // nothing to fly from: just a quick count-up
      runs.push(animate(count, value, { duration: 0.5, ease: 'easeOut' }))
      return stopAll
    }
    const ox = s.left + s.width / 2 - (a.left + a.width / 2)
    const oy = s.top + s.height / 2 - (a.top + a.height / 2)
    els.forEach((el, i) => runs.push(animate(el, ...flight(i, n, ox, oy))))

    const last = arrive(n - 1)
    // the total: a quick roll at each landing
    const tick = [[0, from]]
    let v = from
    for (let i = 0; i < n; i++) {
      const next = from + Math.round(((value - from) * (i + 1)) / n)
      tick.push([arrive(i), v], [arrive(i) + TICK, next])
      v = next
    }
    runs.push(animate(count, ...track(tick, p => p.map(q => q[1]))))
    // the wallet coin: a bump (and a little tilt) per landing, a bigger one for the last, then it settles
    const bump = [[0, 1, 0], [arrive(0) - 0.03, 1, 0]]
    for (let i = 0; i < n; i++) bump.push([arrive(i), i === n - 1 ? 1.34 : 1.22, i % 2 ? 6 : -6], [arrive(i) + 0.05, 1.08, 0])
    bump.push([last + 0.17, 0.94, 0], [last + 0.3, 1, 0])
    if (coinEl.current) runs.push(animate(coinEl.current, ...track(bump, p => ({ transform: p.map(q => `scale(${q[1]}) rotate(${q[2]}deg)`) }))))
    // a warm glow behind it while the coins come in
    const glow = [[0, 0, 0.6], [arrive(0) - 0.02, 0, 0.6], [arrive(0) + 0.08, 0.95, 1.05], [last + 0.06, 0.9, 1.15], [last + 0.42, 0, 1.3]]
    if (glowEl.current) runs.push(animate(glowEl.current, ...track(glow, p => ({ opacity: p.map(q => q[1]), transform: p.map(q => `scale(${q[2]})`) }))))
    // the number pops once the last coin is in
    const pop = [[0, 1], [last, 1], [last + 0.08, 1.14], [last + 0.26, 1]]
    if (numEl.current) runs.push(animate(numEl.current, ...track(pop, p => ({ transform: p.map(q => `scale(${q[1]})`) }))))
    return stopAll
  }, [gid, n, value, reduced, count, fromRef])

  return (
    <>
      <span ref={anchor} className="relative flex flex-shrink-0">
        <span ref={glowEl} className="pointer-events-none absolute -inset-[80%] rounded-full opacity-0" style={{ background: WALLET_GLOW }} aria-hidden />
        <span ref={coinEl} className="relative flex"><Coin size={size} /></span>
        {fly && (
          // the flying coins start from this coin's centre (above the scene)
          <span className="pointer-events-none absolute left-1/2 top-1/2 z-40 h-0 w-0" aria-hidden>
            {Array.from({ length: n }, (_, i) => (
              <span key={`${gid}-${i}`} ref={(el) => { flyEls.current[i] = el }} className="absolute flex opacity-0"
                style={{ left: -FLY_SIZE / 2, top: -FLY_SIZE / 2 }}>
                <Coin size={FLY_SIZE} />
              </span>
            ))}
          </span>
        )}
      </span>
      {/* room for the final total at once: the wallet must not grow (and move the coin) while coins fly to it */}
      <span ref={numEl} className="relative inline-block" style={{ minWidth: `${String(value).length}ch` }}><Motion.span>{shown}</Motion.span></span>
      <AnimatePresence>
        {gain && live && (
          // pops as the first coin lands, then rises into the wallet and is gone
          <Motion.span key={gain.id} initial={reduced ? { opacity: 0 } : { opacity: 0, transform: PILL[0] }}
            animate={reduced ? { opacity: [0, 1, 1, 0] } : { opacity: [0, 1, 1, 0], transform: PILL }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            transition={{ delay: fly ? arrive(0) - 0.04 : 0.1, duration: reduced ? 1.8 : 1.5, times: [0, 0.14, 0.72, 1], ease: ['easeOut', 'linear', 'easeIn'] }}
            className="pointer-events-none absolute right-0 top-full z-40 mt-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px] font-extrabold text-[#3A2202] lg:text-[14px]"
            style={{ background: 'linear-gradient(180deg, #FFE68A 0%, #FFB020 100%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.65), 0 0 0 1px rgba(160,90,6,0.45), 0 6px 18px rgba(0,0,0,0.35)' }}>
            +{gain.coins}
          </Motion.span>
        )}
      </AnimatePresence>
    </>
  )
}

const TALLY_S = 1.1
const TALLY_GLOW = 'radial-gradient(closest-side, rgba(255,205,80,0.45), rgba(255,176,32,0.14) 60%, rgba(255,176,32,0) 100%)'

/*
 * End screen: «+N» coins counting up from 0 next to a shining coin; when the count
 * lands, a short warm glow pulses behind it and the coin and the number pop once.
 */
export function CoinTally({ to, delay = 0, reduced = false, size = 26 }) {
  const count = useMotionValue(reduced ? to : 0)
  const shown = useTransform(count, v => Math.round(v))
  useEffect(() => {
    if (reduced || !to) { count.set(to); return undefined }
    const c = animate(count, to, { duration: TALLY_S, delay, ease: 'easeOut' })
    return () => c.stop()
  }, [to, delay, reduced, count])
  const pop = !reduced && to > 0
  const done = delay + TALLY_S
  return (
    <span className="relative inline-flex items-center gap-1.5">
      {pop && (
        <Motion.span className="pointer-events-none absolute -inset-x-5 -inset-y-4 rounded-full" style={{ background: TALLY_GLOW }} aria-hidden
          initial={{ opacity: 0, transform: 'scale(0.7)' }} animate={{ opacity: [0, 1, 0], transform: ['scale(0.7)', 'scale(1.05)', 'scale(1.2)'] }}
          transition={{ delay: done - 0.08, duration: 0.85, times: [0, 0.3, 1], ease: ['easeOut', 'easeIn'] }} />
      )}
      <Motion.span className="relative flex" initial={{ transform: 'scale(1) rotate(0deg)' }}
        animate={pop ? { transform: ['scale(1) rotate(0deg)', 'scale(1.28) rotate(-10deg)', 'scale(0.96) rotate(4deg)', 'scale(1) rotate(0deg)'] } : undefined}
        transition={{ delay: done - 0.05, duration: 0.55, times: [0, 0.35, 0.7, 1], ease: ['easeOut', 'easeInOut', 'easeOut'] }}>
        <Coin size={size} shine={!reduced} />
      </Motion.span>
      <Motion.span className="relative inline-block" initial={{ transform: 'scale(1)' }}
        animate={pop ? { transform: ['scale(1)', 'scale(1.12)', 'scale(1)'] } : undefined}
        transition={{ delay: done, duration: 0.4, times: [0, 0.4, 1], ease: ['easeOut', 'easeInOut'] }}>
        +<Motion.span>{shown}</Motion.span>
      </Motion.span>
    </span>
  )
}

const STAR_D = 'M12 2.2l2.95 6.2 6.8.85-5 4.68 1.3 6.73L12 17.4l-6.05 3.26 1.3-6.73-5-4.68 6.8-.85z'

/* one star: on = gold with a soft highlight, off = a quiet outline */
export function StarIcon({ on = true, size = 16, className = '' }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden>
      <path d={STAR_D} fill={on ? '#FDE047' : 'rgba(255,255,255,0.08)'} stroke={on ? '#F59E0B' : 'rgba(255,255,255,0.25)'} strokeWidth="1.4" strokeLinejoin="round" />
      {on && <path d="M9 9.6l1.6-2.6" stroke="#FEF9C3" strokeWidth="1.5" strokeLinecap="round" />}
    </svg>
  )
}

/* n of 3 stars, optionally popping in one by one */
export function Medal({ n = 0, size = 16, pop = false, gap = 'gap-0.5' }) {
  return (
    <span className={`inline-flex items-center ${gap}`} aria-label={`${n} / 3`}>
      {[0, 1, 2].map(i => (
        <Motion.span key={i} className="flex" initial={pop ? { scale: 0, rotate: -40 } : false} animate={{ scale: 1, rotate: 0 }}
          transition={{ delay: pop ? 0.35 + i * 0.22 : 0, type: 'spring', stiffness: 320, damping: 14 }}>
          <StarIcon on={i < n} size={size} />
        </Motion.span>
      ))}
    </span>
  )
}

const VERDICTS = {
  perfect: { ok: true, text: 'A’lo!' },
  good: { ok: true, text: 'Yaxshi!' },
  retry: { ok: true, text: 'Barakalla!' },
  almost: { ok: false, text: 'Deyarli' },
  wrong: { ok: false, text: 'Qaytadan' },
}

/*
 * The ✓ / ✗ of a try: one calm pill in the corner of the scene (the middle stays
 * free for what Toby does) — a round mark, a word, the stars and XP won.
 */
export function Verdict({ verdict, stars = 0, xp = 0, show, reduced = false }) {
  const v = VERDICTS[verdict]
  const tone = v?.ok ? 'bg-emerald-400 text-[#06281B]' : verdict === 'almost' ? 'bg-amber-300 text-[#2B1D02]' : 'bg-rose-400 text-[#3A0A14]'
  return (
    <AnimatePresence>
      {show && v && (
        <Motion.div key={verdict} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6 }} transition={{ type: 'spring', stiffness: 420, damping: 26 }} role="status"
          className="pointer-events-none flex items-center gap-2 rounded-full bg-[#0B0B10]/75 py-1.5 pl-1.5 pr-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.28)] backdrop-blur-md lg:gap-3 lg:py-2 lg:pl-2 lg:pr-5">
          <Motion.span className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full lg:h-11 lg:w-11 ${tone}`}
            initial={reduced ? false : { scale: 0.4, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 14 }}>
            {v.ok ? <Check className="h-[58%] w-[58%]" strokeWidth={3.2} /> : verdict === 'almost' ? <RotateCcw className="h-[50%] w-[50%]" strokeWidth={2.8} /> : <X className="h-[54%] w-[54%]" strokeWidth={3.2} />}
          </Motion.span>
          <span className="text-[15px] font-extrabold text-white lg:text-[20px]">{v.text}</span>
          {v.ok && stars > 0 && <Medal n={stars} size={17} pop={!reduced} gap="gap-0.5" />}
          {/* a phone scene is short: the pill stays small there and keeps clear of Toby */}
          {v.ok && xp > 0 && <span className="hidden text-[12.5px] font-bold tabular-nums text-white/55 sm:inline lg:text-[15px]">+{xp} XP</span>}
        </Motion.div>
      )}
    </AnimatePresence>
  )
}

const CONFETTI = ['#FDE047', '#F472B6', '#A5F3FC', '#86EFAC', '#C4B5FD', '#FDBA74', '#93C5FD']

/* one burst of confetti from the middle of its (relative) parent — remount (key) to fire again */
export function ConfettiBurst({ reduced, n = 18, spread = 120 }) {
  if (reduced) return null
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + (i % 3) * 0.25
        const d = spread * (0.6 + (i % 4) * 0.18)
        return (
          <Motion.span key={i} className={`absolute left-1/2 top-1/2 h-2 w-2 ${i % 3 ? 'rounded-[2px]' : 'rounded-full'}`}
            style={{ background: CONFETTI[i % CONFETTI.length] }}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.5 }}
            animate={{ x: Math.cos(a) * d, y: [0, Math.sin(a) * d - 34, Math.sin(a) * d + 46], opacity: [1, 1, 0], rotate: 300 + i * 37, scale: 1 }}
            transition={{ duration: 1.25, ease: 'easeOut' }} />
        )
      })}
    </div>
  )
}

/* confetti falling through its (relative, overflow-hidden) parent, again and again */
export function ConfettiRain({ reduced, n = 22, height = 560 }) {
  if (reduced) return null
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <Motion.span key={i} className={`absolute top-0 ${i % 4 === 0 ? 'h-2 w-2 rounded-full' : 'h-3 w-1.5 rounded-sm'}`}
          style={{ left: `${(i * 37 + 7) % 97}%`, background: CONFETTI[i % CONFETTI.length] }}
          initial={{ y: -24, opacity: 0, rotate: 0 }}
          animate={{ y: [-24, height], x: [0, (i % 2 ? 14 : -14), 0], opacity: [0, 1, 1, 0.2], rotate: i % 2 ? 540 : -540 }}
          transition={{ duration: 2.8 + (i % 5) * 0.35, delay: (i % 8) * 0.3, repeat: Infinity, repeatDelay: 0.4 + (i % 3) * 0.5, ease: 'linear' }} />
      ))}
    </div>
  )
}

/* thin progress bar (one accent colour; pass `color` for another) */
export function Bar({ pct, color = '#FFB020', height = 'h-1.5', reduced, track = 'bg-white/[0.08]' }) {
  return (
    <div className={`${height} w-full overflow-hidden rounded-full ${track}`}>
      <Motion.div className="h-full rounded-full" style={{ background: color }} initial={false}
        animate={{ width: `${Math.max(0, Math.min(1, pct)) * 100}%` }} transition={{ duration: reduced ? 0 : 0.6, ease: 'easeOut' }} />
    </div>
  )
}
