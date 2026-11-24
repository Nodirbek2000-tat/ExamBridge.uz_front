/*
 * TOBY RUN — Card mode (RUNNER_PLAN §B3.8, §B9.5): the run without WebGL (no WebGL, the context lost
 * twice, or ?rn2d=1). The same engine, deck, director, speech and outcomes; the world is a flat drawn
 * picture: the place's sky and skyline, rails running toward the horizon (sleepers stream past), the word
 * gate coming closer — an arch over all three lanes with its picture panel and its doors (two for a word
 * gate; three for a Listen gate, one choice each) that swing open when the word is said, or get bumped open
 * when it is not — and the SVG Toby running, happy or sad as the gates go. Obstacles are lifted
 * (engine.toCardMode), so the learner only speaks — the run is saved as mode "card": full `say` credit,
 * not ranked.
 *
 * It steps the engine from its own animation loop; per-frame changes go straight to SVG attributes
 * through refs (no React render per frame); React renders only when the place, the mood or the gate changes.
 * The drawing's height follows the screen's shape (a phone in portrait sees more sky and track).
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Toby from '../tobys-day/Toby'
import { ItemIcon } from '../tobys-day/items'
import { hasPicture } from './engine/deck.js'
import { BIOMES } from './engine/track.js'
import { KidFigure, ShovqinFigure } from './art'

const W = 400
const D = 7                       // the camera's depth: z metres ahead → scale D / (D + z)
const PICTURE_PT = new Set(['picture', 'choice', 'hear'])
const ease = (t) => t * t * (3 - 2 * t)

const LOOK = {
  metro: { sky: ['#17130f', '#3b3026'], ground: '#5f5a54', side: '#d8cdb8', line: '#c9c2b6', sleeper: '#3f352c' },
  bozor: { sky: ['#5ea5e8', '#dcecfa'], ground: '#a99782', side: '#e6d6bb', line: '#efe7da', sleeper: '#8d7b66' },
  xiyobon: { sky: ['#3b2a5e', '#ff9f6a'], ground: '#8c7c6a', side: '#6f9a4e', line: '#f1e2cc', sleeper: '#6f604f' },
  shahar: { sky: ['#03050d', '#1b2b5a'], ground: '#343947', side: '#2a2f3d', line: '#9aa3b2', sleeper: '#262a34' },
}

/* the gate in its own units (46 per metre at the front): posts at ±202, the doors 0 … −150 high */
const POST = 202
const LEAF = 189
const DOOR_H = 150
/* a word gate's two doors (hinged on the posts) or a Listen gate's three (hinged on their left edge) */
const DOORS = {
  2: [{ x0: -LEAF, w: LEAF, hinge: -LEAF }, { x0: 0, w: LEAF, hinge: LEAF }],
  3: [0, 1, 2].map(i => ({ x0: -LEAF + i * (2 * LEAF / 3), w: 2 * LEAF / 3, hinge: -LEAF + i * (2 * LEAF / 3) })),
}
const doorsFor = (n) => DOORS[n === 3 ? 3 : 2]

/* the view for a screen shape: height, horizon, pixels per metre, the runner's size */
function viewFor(aspect) {
  const H = Math.round(Math.max(260, Math.min(820, W / Math.max(0.3, aspect))))
  const portrait = H > 420
  return { H, HZ: Math.round(H * (portrait ? 0.4 : 0.37)), PX: portrait ? 40 : 46, S: portrait ? 0.52 : 0.42 }
}

const project = (v, x, y, z) => {
  const k = D / (D + Math.max(-D * 0.9, z))
  return { x: W / 2 + x * v.PX * k, y: v.HZ + (v.H - v.HZ) * k - y * v.PX * k, k }
}

function Skyline({ biome, v }) {
  const hz = v.HZ
  if (biome === 'metro') {
    // the vault: arches shrinking toward the tunnel's mouth
    return (
      <g fill="none" stroke="#e9dcc4" strokeOpacity=".5">
        {[0, 1, 2, 3, 4, 5].map(i => {
          const z = i * 6
          const a = project(v, -6.3, 0, z)
          const b = project(v, 6.3, 2.6, z)
          const r = (b.x - a.x) / 2
          return <path key={i} d={`M${a.x} ${a.y} V${b.y} A${r} ${r} 0 0 1 ${b.x} ${b.y} V${a.y}`} strokeWidth={3 * a.k + 0.5} />
        })}
        <circle cx={W / 2} cy={hz - 4} r="14" fill="#0b0907" stroke="none" />
      </g>
    )
  }
  const tone = biome === 'bozor' ? '#a9bbd0' : biome === 'xiyobon' ? '#9b6b80' : '#22305e'
  return (
    <g fill={tone}>
      <rect x="0" y={hz - 14} width={W} height="16" />
      <path d={`M30 ${hz}v-22h26v22zM70 ${hz}v-30h18v30zM300 ${hz}v-26h22v26zM340 ${hz}v-38h20v38z`} />
      {biome === 'bozor' && <path d={`M150 ${hz - 12}a22 20 0 0 1 44 0zM132 ${hz - 8}a10 9 0 0 1 20 0zM196 ${hz - 8}a10 9 0 0 1 20 0z`} />}
      {biome !== 'bozor' && (
        <g>
          <path d={`M252 ${hz}l6-30h4l6 30z`} />
          <rect x="258" y={hz - 84} width="4" height="56" />
          <ellipse cx="260" cy={hz - 64} rx="9" ry="4" />
          <rect x="259" y={hz - 100} width="2" height="18" />
        </g>
      )}
      {biome === 'xiyobon' && [40, 90, 130, 290, 350].map(x => <circle key={x} cx={x} cy={hz - 16} r="13" />)}
      {biome === 'shahar' && [[30, 22], [70, 30], [300, 26], [340, 38]].map(([x, h]) => (
        [0, 1, 2].map(r => <rect key={`${x}${r}`} x={x + 5 + (r % 2) * 8} y={hz - h + 6 + r * 7} width="4" height="3" fill="#ffd27a" opacity=".85" />)
      ))}
    </g>
  )
}

/* a picture on a cream tile, centred on 0,0 (an option on a door, or the word's panel) */
function Tile({ pic, text, size }) {
  return (
    <g>
      <rect x={-size / 2} y={-size / 2} width={size} height={size} rx={size * 0.22} fill="#F6EBD9" />
      {pic
        ? <g transform={`translate(${-size * 0.4} ${-size * 0.4})`}><ItemIcon name={pic} size={size * 0.8} /></g>
        : text ? <text y={size * 0.12} textAnchor="middle" fontSize={Math.min(30, (size * 1.6) / Math.max(3, text.length))} fontWeight="900" fill="#16224A">{text}</text> : null}
    </g>
  )
}

/* one door leaf: carved wood with a turquoise frame; its tint shows a bump (rose) or a pass (green) */
function Leaf({ d, option, setLeaf, setTint }) {
  const cx = d.x0 + d.w / 2
  return (
    <g ref={setLeaf}>
      <rect x={d.x0 + 3} y={-DOOR_H} width={d.w - 6} height={DOOR_H} rx="8" fill="#9A5B2E" stroke="#2BB3C0" strokeWidth="5" />
      <rect x={d.x0 + 16} y={-DOOR_H + 14} width={d.w - 32} height={DOOR_H - 28} rx="6" fill="none" stroke="#F5B14C" strokeOpacity=".7" strokeWidth="3" />
      {option
        ? <g transform={`translate(${cx} ${-DOOR_H / 2})`}><Tile pic={option.pic} text={option.text} size={Math.min(84, d.w - 34)} /></g>
        : <path d={`M${cx} ${-DOOR_H / 2 - 16}l6 10 12 2-9 8 2 12-11-6-11 6 2-12-9-8 12-2z`} fill="#F5B14C" opacity=".8" />}
      <rect ref={setTint} x={d.x0 + 3} y={-DOOR_H} width={d.w - 6} height={DOOR_H} rx="8" fill="#F43F5E" style={{ opacity: 0 }} />
    </g>
  )
}

export default function CardMode({ gameRef }) {
  const boxRef = useRef(null)
  const [v, setV] = useState(() => viewFor(typeof window !== 'undefined' ? window.innerWidth / Math.max(1, window.innerHeight) : 0.5))
  const vRef = useRef(v)
  const [look, setLook] = useState({ biome: 'metro', mood: 'idle', pose: 'rest', walking: false, shovqin: false, runner: 'toby', outfit: '', gate: null })
  const sleepersRef = useRef([])
  const archRef = useRef(null)
  const doorRefs = useRef({ leaf: [], tint: [] })
  const runnerRef = useRef(null)
  const lastKey = useRef('')

  // the drawing follows the box's shape
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el || typeof ResizeObserver === 'undefined') return undefined
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) return
      const next = viewFor(r.width / r.height)
      if (next.H !== vRef.current.H) { vRef.current = next; setV(next) }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    let raf = 0
    let last = 0
    window.__rnStats = { fps: 0, calls: 0, triangles: 0, quality: 0, mode: 'card' }
    const loop = (now) => {
      raf = requestAnimationFrame(loop)
      const dt = last ? (now - last) / 1000 : 0
      last = now
      const g = gameRef.current
      if (!g) return
      if (!g.noWorld && g.status === 'running') g.toCardMode?.()
      g.step(dt)
      const V = vRef.current
      const p = g.player
      // sleepers stream toward the viewer
      const off = g.dist % 2
      sleepersRef.current.forEach((el, i) => {
        if (!el) return
        const z = i * 2 - off
        const a = project(V, -3.9, 0, z)
        const b = project(V, 3.9, 0, z)
        el.setAttribute('x1', a.x.toFixed(1)); el.setAttribute('x2', b.x.toFixed(1))
        el.setAttribute('y1', a.y.toFixed(1)); el.setAttribute('y2', a.y.toFixed(1))
        el.setAttribute('stroke-width', Math.max(0.6, 6 * a.k).toFixed(2))
      })
      // the next gate (and the one Toby is going through, until he is past it)
      const gate = g.gates.find(q => q.s - g.dist > -1.5 && q.s - g.dist < 90)
      if (archRef.current) {
        if (gate) {
          const z = gate.s - g.dist
          const c = project(V, 0, 0, z)
          archRef.current.setAttribute('transform', `translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) scale(${(c.k * V.PX / 46).toFixed(3)})`)
          archRef.current.style.opacity = String(Math.min(1, (90 - z) / 20, (z + 1.5) / 1))
          // the doors: open (said) before Toby, or bumped open as he runs through; a Listen gate opens his door
          const R = doorRefs.current
          const doors = doorsFor(gate.listen ? 3 : 2)
          for (let i = 0; i < doors.length; i++) {
            const d = doors[i]
            const leaf = R.leaf[i]
            if (!leaf) continue
            const mine = !gate.listen || gate.lane === i
            const k = gate.state !== 'wait' && mine ? ease(gate.open) : 0
            leaf.setAttribute('transform', `translate(${d.hinge} 0) scale(${(1 - 0.86 * k).toFixed(3)} 1) translate(${-d.hinge} 0)`)
            const tint = R.tint[i]
            if (tint) tint.style.opacity = gate.state === 'bump' && mine ? (0.45 * (1 - k * 0.5)).toFixed(2) : '0'
          }
        } else archRef.current.style.opacity = '0'
      }
      // the runner: his lane, a hop when he jumps
      if (runnerRef.current) {
        const base = project(V, p.x, 0, 1.5)
        const lift = Math.min(30, p.y * 22)
        const s = V.S
        runnerRef.current.setAttribute('transform', `translate(${(base.x - 100 * s).toFixed(1)} ${(base.y - 236 * s - lift).toFixed(1)}) scale(${s})`)
      }
      // React only when the picture changes
      const biome = BIOMES[g.track.biomeAt(g.dist)] || 'metro'
      const card = g.director?.cardState
      const sad = g.phase === 'crash' || g.phase === 'revive' || card?.mode === 'miss' || p.stumbleT > 0
      const happy = g.clock - p.cheerT < 1.2 || card?.mode === 'ok' || card?.mode === 'close'
      const running = g.status === 'running' && (g.phase === 'run' || g.phase === 'resume')
      const mood = sad ? 'sad' : happy ? 'happy' : card?.mode === 'open' || card?.mode === 'listen' ? 'listening' : 'idle'
      const pose = happy ? 'cheer' : 'rest'
      let gk = ''
      let gl = null
      if (gate) {
        const it = gate.item
        const panel = it && !gate.listen && hasPicture(it) && PICTURE_PT.has(it.pt) ? it.picture : ''
        const opts = gate.listen && gate.options ? gate.options.map(o => ({ pic: o.picture && hasPicture(o) ? o.picture : '', text: o.text })) : null
        gk = `${gate.s}|${panel}|${opts ? opts.map(o => o.pic || o.text).join(',') : ''}`
        gl = { key: gk, panel, options: opts }
      }
      const key = `${biome}|${mood}|${pose}|${running}|${g.shovqin.on}|${gk}`
      if (key !== lastKey.current) {
        lastKey.current = key
        setLook({ biome, mood, pose, walking: running, shovqin: g.shovqin.on, runner: g.runner || 'toby', outfit: g.outfit || '', gate: gl })
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [gameRef])

  const L = LOOK[look.biome] || LOOK.metro
  const acc = look.outfit && look.outfit !== 'doppi' ? look.outfit : null
  const rails = [-2.5, 0, 2.5].flatMap(x => [x - 0.72, x + 0.72])
  const ground = (x, z) => project(v, x, 0, z)
  const gl = look.gate
  const doors = doorsFor(gl?.options ? 3 : 2)
  return (
    <div ref={boxRef} className="absolute inset-0 overflow-hidden" aria-hidden="true" style={{ background: L.sky[1] }}>
      <svg viewBox={`0 0 ${W} ${v.H}`} preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="rn-card-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={L.sky[0]} />
            <stop offset="1" stopColor={L.sky[1]} />
          </linearGradient>
          <linearGradient id="rn-card-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={L.sky[1]} stopOpacity=".9" />
            <stop offset="1" stopColor={L.sky[1]} stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width={W} height={v.HZ} fill="url(#rn-card-sky)" />
        <Skyline biome={look.biome} v={v} />
        {/* ground: verges, the bed, rails */}
        <path d={`M0 ${v.HZ} H${W} V${v.H} H0Z`} fill={L.side} />
        <path d={`M${ground(-4.2, 200).x} ${v.HZ} L${ground(4.2, 200).x} ${v.HZ} L${ground(4.2, -1).x} ${v.H} L${ground(-4.2, -1).x} ${v.H}Z`} fill={L.ground} />
        <g stroke={L.sleeper} strokeLinecap="round">
          {Array.from({ length: 28 }, (_, i) => <line key={i} ref={(el) => { sleepersRef.current[i] = el }} />)}
        </g>
        <g stroke={L.line} strokeWidth="2.2">
          {rails.map(x => { const a = ground(x, -1); const b = ground(x, 200); return <line key={x} x1={a.x} y1={a.y} x2={b.x} y2={b.y} /> })}
        </g>
        <rect x="0" y={v.HZ} width={W} height="24" fill="url(#rn-card-fade)" />

        {/* the word gate: the arch over the three lanes, its picture panel, its doors */}
        <g ref={archRef} style={{ opacity: 0 }}>
          <g key={gl?.key || 'none'}>
            {doors.map((d, i) => (
              <Leaf key={i} d={d} option={gl?.options?.[i] || null}
                setLeaf={(el) => { doorRefs.current.leaf[i] = el }} setTint={(el) => { doorRefs.current.tint[i] = el }} />
            ))}
          </g>
          <path d={`M${-POST} 0V-138A${POST} ${POST} 0 0 1 ${POST} -138V0`} fill="none" stroke="#2E5AAC" strokeWidth="26" />
          <path d={`M${-POST} 0V-138A${POST} ${POST} 0 0 1 ${POST} -138V0`} fill="none" stroke="#2BB3C0" strokeWidth="6" />
          {gl?.panel && (
            <g transform="translate(0 -250)">
              <rect x="-62" y="-62" width="124" height="124" rx="26" fill="#16224A" />
              <g transform="translate(0 0)"><Tile pic={gl.panel} size={104} /></g>
            </g>
          )}
        </g>

        {/* Shovqin behind the runner */}
        {look.shovqin && <g transform={`translate(${W / 2 - 70} ${v.H - 40}) scale(1.5)`}><ShovqinFigure /></g>}

        {/* the runner */}
        <g ref={runnerRef}>
          {look.runner === 'lola' || look.runner === 'bek'
            ? <KidFigure who={look.runner} cheer={look.pose === 'cheer'} />
            : <Toby mood={look.mood} pose={look.pose} walking={look.walking} acc={acc} pokes={false} />}
        </g>
      </svg>
    </div>
  )
}
