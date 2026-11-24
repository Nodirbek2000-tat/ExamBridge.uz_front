/*
 * TOBY RUN — small drawn pictures for the screens around the run (RUNNER_PLAN §B1 "UI art is drawn SVG,
 * not plain icons"): power-up badges (magnit, x2, gilam), Shovqin, the teen runners Lola and Bek, and
 * Toby's do'ppi (drawn over the Toby's Day SVG).
 */
import { useId } from 'react'
import { TobyAvatar } from '../tobys-day/Toby'

const PAL = { lapis: '#2E5AAC', turq: '#2BB3C0', saffron: '#F5B14C', pom: '#D94A5A', cream: '#F6EBD9', ink: '#16161D', violet: '#A98BFF' }

/* ── power-ups ─────────────────────────────────────────────────────────── */

export function PowerBadge({ kind, size = 28, className = '' }) {
  return (
    <svg viewBox="-20 -20 40 40" width={size} height={size} className={className} aria-hidden="true">
      {kind === 'magnet' && (
        <g>
          <circle r="19" fill="#FFE1E4" />
          <path d="M-9-9v8a9 9 0 0 0 18 0v-8h-6v8a3 3 0 0 1-6 0v-8z" fill={PAL.pom} stroke="#9E2A3C" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M-9-9h6v4h-6zM3-9h6v4H3z" fill="#E8EDF3" stroke="#9AA3B2" strokeWidth="1" />
          <path d="M-14-12l-3-3M14-12l3-3M0-15v-3" stroke={PAL.saffron} strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}
      {kind === 'x2' && (
        <g>
          <circle r="19" fill="#D8F5F7" />
          <circle r="14" fill={PAL.turq} />
          <path d="M-9-5l7 10M-2-5l-7 10" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M1-4.5q2-2.5 5-2.5t4.5 3q0 3-4 5.5l-5 3.5h9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {kind === 'gilam' && (
        <g>
          <circle r="19" fill="#FFF0D6" />
          <path d="M-14 2q7-6 14-1t14-1l-3 9q-7 4-14-1t-14 1z" fill={PAL.pom} stroke="#9E2A3C" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M-10 4q5-3 10 0t10-1l-1.6 4.6q-5 2-10-1t-10 1z" fill={PAL.lapis} />
          <circle cx="0" cy="5" r="1.8" fill={PAL.saffron} />
          {[-15, -12, -9].map(x => <path key={x} d={`M${x} ${4 + (x + 15) * 0.4}l-2 2`} stroke={PAL.cream} strokeWidth="1.2" strokeLinecap="round" />)}
          <path d="M-6-10q6-4 12 0" stroke={PAL.saffron} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
      )}
    </svg>
  )
}

/* ── Shovqin, the grumpy noise cloud ───────────────────────────────────── */

export function ShovqinArt({ size = 48, className = '' }) {
  return (
    <svg viewBox="-30 -26 60 50" width={size} height={size * 50 / 60} className={className} aria-hidden="true">
      <ShovqinFigure />
    </svg>
  )
}

/* the same, as a <g> centred on 0,0 (≈ 60 × 50) to place inside another drawing */
export function ShovqinFigure() {
  return (
    <g>
      <g fill="#7C5BEF">
        <circle cx="-14" cy="4" r="11" /><circle cx="14" cy="4" r="11" /><circle cx="0" cy="-2" r="15" />
        <circle cx="-7" cy="-12" r="8" fill="#8B6CF6" /><circle cx="8" cy="-12" r="7.5" fill="#8B6CF6" />
        <rect x="-22" y="2" width="44" height="12" rx="6" />
      </g>
      <path d="M-20-6a20 18 0 0 1 40 0" fill="none" stroke={PAL.ink} strokeWidth="2.6" />
      <rect x="-25" y="-8" width="7" height="11" rx="3" fill={PAL.saffron} />
      <rect x="18" y="-8" width="7" height="11" rx="3" fill={PAL.saffron} />
      <path d="M-10-5l6 2M10-5l-6 2" stroke="#3b2a7a" strokeWidth="2" strokeLinecap="round" />
      <circle cx="-6" cy="1" r="3" fill="#fff" /><circle cx="6" cy="1" r="3" fill="#fff" />
      <circle cx="-5.6" cy="1.6" r="1.5" fill={PAL.ink} /><circle cx="6.4" cy="1.6" r="1.5" fill={PAL.ink} />
      <path d="M-4 8q4-2 8 0" stroke="#3b2a7a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </g>
  )
}

/* ── the teen runners ──────────────────────────────────────────────────── */

const KIDS = {
  lola: { skin: '#EDBE95', hair: '#3B2418', shirt: PAL.turq, collar: PAL.saffron, pants: PAL.lapis, shoe: PAL.cream, sole: PAL.pom },
  bek: { skin: '#E0AE84', hair: '#231812', shirt: PAL.saffron, collar: PAL.pom, pants: '#2E3A5C', shoe: '#FFFFFF', sole: PAL.turq },
}

/* Lola / Bek in a 200 × 240 box like Toby's (feet at y ≈ 236) */
export function KidArt({ who = 'lola', className = '', cheer = false }) {
  return (
    <svg viewBox="-14 -16 228 262" className={className} aria-hidden="true">
      <KidFigure who={who} cheer={cheer} />
    </svg>
  )
}

/* Lola / Bek as a <g> in Toby's 200 × 240 box (to place inside another drawing) */
export function KidFigure({ who = 'lola', cheer = false }) {
  const c = KIDS[who] || KIDS.lola
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const lola = who === 'lola'
  return (
    <g>
      <defs>
        <radialGradient id={`${uid}s`} cx=".4" cy=".35" r=".7">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".28" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="236" rx="46" ry="7" fill="#000" opacity=".25" />
      {/* legs and shoes */}
      {[-1, 1].map(sx => (
        <g key={sx}>
          <rect x={100 + sx * 18 - 10} y="176" width="20" height="46" rx="9" fill={c.pants} />
          <path d={`M${100 + sx * 18 - 14} 220h28a6 6 0 0 1 6 6v4h-40v-4a6 6 0 0 1 6-6z`} fill={c.shoe} />
          <rect x={100 + sx * 18 - 14} y="228" width="34" height="4" rx="2" fill={c.sole} />
        </g>
      ))}
      {/* body */}
      <path d="M62 186q-4-46 38-50 42 4 38 50z" fill={c.shirt} />
      <path d="M84 138q16 10 32 0" stroke={c.collar} strokeWidth="7" fill="none" strokeLinecap="round" />
      {lola && <path d="M70 172l60 0" stroke={PAL.saffron} strokeWidth="4" strokeDasharray="8 6" opacity=".9" />}
      {!lola && <path d="M100 146v34M92 150v8M108 150v8" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" opacity=".7" />}
      {/* arms */}
      {cheer ? (
        <g>
          <path d="M66 150q-18-24-14-50" stroke={c.shirt} strokeWidth="16" fill="none" strokeLinecap="round" />
          <path d="M134 150q18-24 14-50" stroke={c.shirt} strokeWidth="16" fill="none" strokeLinecap="round" />
          <circle cx="52" cy="96" r="9" fill={c.skin} /><circle cx="148" cy="96" r="9" fill={c.skin} />
        </g>
      ) : (
        <g>
          <path d="M66 150q-12 14-10 34" stroke={c.shirt} strokeWidth="16" fill="none" strokeLinecap="round" />
          <path d="M134 150q12 14 10 34" stroke={c.shirt} strokeWidth="16" fill="none" strokeLinecap="round" />
          <circle cx="56" cy="188" r="9" fill={c.skin} /><circle cx="144" cy="188" r="9" fill={c.skin} />
        </g>
      )}
      {/* head */}
      {lola && [-1, 1].map(sx => (
        <g key={sx}>
          {[0, 1, 2, 3].map(i => <circle key={i} cx={100 + sx * 58} cy={104 + i * 15} r={11 - i} fill={c.hair} />)}
          <circle cx={100 + sx * 58} cy="166" r="5" fill={PAL.pom} />
        </g>
      ))}
      <circle cx="100" cy="88" r="62" fill={c.skin} />
      <circle cx="100" cy="88" r="62" fill={`url(#${uid}s)`} />
      {[-1, 1].map(sx => <ellipse key={sx} cx={100 + sx * 62} cy="94" rx="8" ry="11" fill={c.skin} />)}
      {lola ? (
        <path d="M38 86q-2-64 62-66 64 2 62 66-14-28-44-34-20 18-52 16-18 2-28 18z" fill={c.hair} />
      ) : (
        <path d="M40 80q0-58 60-60 60 2 60 60-8-20-30-26-8 10-30 10-30 0-38 0-16 4-22 16z" fill={c.hair} />
      )}
      {!lola && <path d="M104 22q22-8 30 6-14-2-24 6z" fill={c.hair} />}
      {/* face */}
      {[-1, 1].map(sx => (
        <g key={sx}>
          <ellipse cx={100 + sx * 22} cy="94" rx="8" ry="10" fill="#1F2937" />
          <circle cx={100 + sx * 22 + 3} cy="90" r="3" fill="#fff" />
          <path d={`M${100 + sx * 22 - 9} 76q9-5 18 0`} stroke={c.hair} strokeWidth="4" fill="none" strokeLinecap="round" />
          <ellipse cx={100 + sx * 38} cy="110" rx="9" ry="5" fill="#F3A0A0" opacity=".6" />
        </g>
      ))}
      <path d="M86 116q14 12 28 0" stroke="#B5534F" strokeWidth="4" fill="none" strokeLinecap="round" />
    </g>
  )
}

/* ── Toby with an outfit (the Toby's Day SVG) — plus the do'ppi it cannot draw ── */

export function Doppi() {
  return (
    <g>
      <path d="M58 52Q100 36 142 52L134 20Q100 6 66 20Z" fill="#16161D" />
      <path d="M58 52Q100 36 142 52" stroke="#2b2b36" strokeWidth="3" fill="none" />
      <path d="M100 12V44M66 20L74 48M134 20L126 48" stroke="#3a3a46" strokeWidth="1.6" />
      {[[82, 30, -14], [118, 30, 14], [100, 22, 0]].map(([x, y, r]) => (
        <path key={x} transform={`translate(${x} ${y}) rotate(${r})`} d="M0-7q6 4 0 13q-6-9 0-13z" fill="#F6EBD9" />
      ))}
    </g>
  )
}

export function TobyLook({ outfit = '', className = '', mood = 'happy', pose = 'rest' }) {
  const acc = outfit && outfit !== 'doppi' ? outfit : null
  return (
    <div className={`relative ${className}`}>
      <TobyAvatar className="h-full w-full" mood={mood} pose={pose} acc={acc} reduced pokes={false} />
      {outfit === 'doppi' && (
        <svg viewBox="-14 -16 228 262" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true"><Doppi /></svg>
      )}
    </div>
  )
}

/* the runner the learner picked, drawn */
export function RunnerLook({ runner = 'toby', outfit = '', className = '', cheer = false }) {
  if (runner === 'lola' || runner === 'bek') return <KidArt who={runner} className={className} cheer={cheer} />
  return <TobyLook outfit={outfit} className={className} pose={cheer ? 'cheer' : 'rest'} />
}
