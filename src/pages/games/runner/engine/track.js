/*
 * TOBY RUN — the track: a seeded stream of 40 m chunks (RUNNER_PLAN §B2).
 *
 *   const track = new Track({ seed, level, speedScale, calm, noObstacles, firstGate, gapScale, biome })
 *   track.ensure(dist, v, lead)         generate up to dist + VIEW; v = the running speed now (m/s),
 *                                       lead = metres from a gate's prompt to the gate at that pace
 *   track.recycle(dist)                 forget what is behind Toby (no allocation: pooled objects, ring of coins)
 *   track.addCoinLine(lane, s0, n, gap) a line of coins that follows the ground and skips what is in the way
 *
 * The same seed and the same pace always give the same track.
 *
 * Word gates (one arch across all three lanes, at GATE_AT m into its chunk; that chunk keeps 0–22 m clear):
 *   gate = { s, used, item, open: 0..1, state: 'wait' | 'open' | 'bump', listen, options, answer, lane, at, asked }
 *   (the engine and the director fill it in — see engine.js). The next arch is wanted gap · v m after the last
 *   one (gap = the level's running seconds × balloon_gap_scale), on the chunk whose arch lands nearest — never
 *   closer than lead + GATE.after · v. The run-up, the last lead + RUNUP_PAD m before an arch, is clear: nothing
 *   is in the way while the child speaks (chunks wholly inside it are CLEAR 'runup'; the one it starts in keeps
 *   only what ends before it). The first arch is wanted at firstGate m (null: no arches).
 * Difficulty follows distance: heat = min(1, s / L.D); the first EASY_M m use difficulty-1 chunks only.
 * An oncoming carriage is never placed where it would stick into a run-up or a mark's chunk.
 * No Bekat stations: the world never stops for speaking.
 *
 * Places (biomes) follow each other along the run:
 *   track.biomeMarks = [{ s, b, trans }]   sorted by s (m); b = index into BIOMES; from s on, the place is b.
 *   The first entry is the start place ({ s: −1e9, trans: false }). Then a mark every BIOME_EVERY m on the
 *   chunk boundary at or after BIOME_FIRST + k·BIOME_EVERY (200, 520, 800, 1120, …), b = previous + 1
 *   looping (metro → bozor → xiyobon → shahar → metro), trans: true — the 40 m chunk that starts at s is
 *   CLEAR (the renderer puts the transition prop in it; an arch due there moves on a chunk). recycle() keeps the last 6.
 */
import { seeded } from '../../../../games/three/random.js'
import { CHUNKS, CHUNK_LEN, CLEAR } from './chunks.js'
import { LANE_X, RAMP_LEN, SHAPES, groundAt, solidHit } from './physics.js'
import { CALM_DENSITY, EASY_M, GATE, levelOf } from './levels.js'

export const VIEW = 120
export const GATE_AT = 12
export const GATE_CLEAR = 22
export const BIOMES = ['metro', 'bozor', 'xiyobon', 'shahar']
export const BIOME_FIRST = 200   // m: the first stretch (the start place)
export const BIOME_EVERY = 300   // m: then a new place every 300 m (on the next chunk boundary)
export const BIOME_BLEND = 60    // m: light and fog blend over the last 60 m before a mark
const COIN_CAP = 256
const COIN_GAP = 3
const COINS_PER_CHUNK = 6
const POWERS = [['magnet', 1 / 14], ['x2', 1 / 18], ['gilam', 1 / 40]]
const RUNUP_PAD = 6              // m: the run-up starts this much before the lead (the speed creeps up meanwhile)
const MOVE_REACH = 50            // m: an oncoming carriage (at 30–36 m, 14 m long) reaches this far into its chunk
const EASY = CHUNKS.filter(c => c.d === 1 && !c.moving)
const REST = CHUNKS.find(c => c.id === 'rest') || CLEAR

export class Track {
  constructor({ seed = 1, level = 'A1', speedScale = 1, calm = false, noObstacles = false, firstGate = null, gapScale = 1, biome = 0 } = {}) {
    this.rng = seeded(seed)
    this.level = level
    this.L = levelOf(level)
    this.calm = calm
    this.noObstacles = noObstacles
    this.speedScale = speedScale
    this.frontier = 0
    this.chunks = []                 // [{ s, id, kind }] the last few, for the renderer / tests
    this.obstacles = []
    this.pool = []
    this.nextId = 1
    this.coins = {
      cap: COIN_CAP, s: new Float32Array(COIN_CAP), x: new Float32Array(COIN_CAP), y: new Float32Array(COIN_CAP),
      alive: new Uint8Array(COIN_CAP), air: new Uint8Array(COIN_CAP), head: 0,
    }
    this.pickups = []                // { type: magnet | x2 | gilam, lane, s, y, alive }
    this.gates = []                  // see the header
    this.biomeMarks = [{ s: -1e9, b: biome, trans: false }]
    this.nextMarkAt = BIOME_FIRST
    this.lastId = ''
    this.gateGap = this.L.gap * gapScale
    this.pace = { v: this.L.start * speedScale, lead: null }
    this.nextGateAt = firstGate == null ? Infinity : firstGate
    this.minGateAt = -Infinity       // the next arch never comes before this (lead + GATE.after · v after the last)
    this.gateChunk = null            // where the next arch's chunk starts, once decided
    this._lineBuf = []
    // the first stretch is clear (the countdown)
    this.place(CLEAR, 'clear')
    if (firstGate == null) this.place(CLEAR, 'clear')
  }

  /* ── generation ─────────────────────────────────────────────────── */

  ensure(dist, v = null, lead = null) {
    if (v != null) this.pace.v = Math.max(4, v)
    if (lead != null) this.pace.lead = Math.max(0, lead)
    while (this.frontier < dist + VIEW) this.generate()
  }

  /* metres from a prompt to its gate at this pace (the engine says; else a typical 6 s) */
  lead() { return this.pace.lead != null ? this.pace.lead : this.pace.v * 6 }

  /* the base of the next arch's chunk: nearest to where it is wanted, never too close to the last one */
  gateBase(after = this.frontier) {
    if (!Number.isFinite(this.nextGateAt)) return Infinity
    if (this.gateChunk == null) {
      const want = Math.ceil((this.nextGateAt - GATE_AT - CHUNK_LEN / 2) / CHUNK_LEN) * CHUNK_LEN
      const floor = Number.isFinite(this.minGateAt) ? Math.ceil((this.minGateAt - GATE_AT) / CHUNK_LEN) * CHUNK_LEN : -Infinity
      this.gateChunk = Math.max(want, floor, after)
    }
    return this.gateChunk
  }

  generate() {
    const base = this.frontier
    const gb = this.gateBase()
    // a new place: the chunk at the mark is clear (an arch due here moves on a chunk)
    if (this.markAt(base)) {
      if (gb === base) this.gateChunk = base + CHUNK_LEN
      this.place(CLEAR, 'trans')
      return
    }
    if (base >= gb) {
      const s = base + GATE_AT
      const v = this.pace.v
      this.gates.push({ s, used: false, item: null, open: 0, state: 'wait', listen: false, options: null, answer: -1, lane: -1, at: -9, asked: false })
      // the next arch first: its run-up may already start in this chunk
      this.minGateAt = s + this.lead() + GATE.after * v
      this.nextGateAt = Math.max(s + this.gateGap * v, this.minGateAt)
      this.gateChunk = null
      const from = this.gateBase(base + CHUNK_LEN) + GATE_AT - this.lead() - RUNUP_PAD
      const c = this.noObstacles ? CLEAR : this.pick(base, true)
      this.place(c, 'gate', GATE_CLEAR, from - base)
      return
    }
    // the run-up: from here on to the arch the child speaks, nothing is in the way
    const from = gb + GATE_AT - this.lead() - RUNUP_PAD
    if (base >= from) {
      this.place(CLEAR, 'runup')
      return
    }
    // (no oncoming carriage where it would stick into a run-up or a mark's chunk)
    const still = base + CHUNK_LEN >= this.nextMarkAt || base + MOVE_REACH > from
    this.place(this.noObstacles ? CLEAR : this.pick(base, still), 'run', 0, from - base)
  }

  /* the chunk starting at s gets the next biome mark when one is due → true (the caller places CLEAR there) */
  markAt(s) {
    if (s < this.nextMarkAt) return false
    const last = this.biomeMarks[this.biomeMarks.length - 1]
    this.biomeMarks.push({ s, b: (last.b + 1) % BIOMES.length, trans: true })
    this.nextMarkAt += BIOME_EVERY
    return true
  }

  /* a chunk for the level at track position `base`: harder further on, never the same twice in a row.
     still: no oncoming carriage (it would roll back into a gate's clear zone or stick into what follows) */
  pick(base, still = false) {
    const r = this.rng
    if (this.calm && r() > CALM_DENSITY) return REST
    let pool
    if (base < EASY_M) pool = EASY
    else {
      const [lo, hi] = this.L.diff
      const heat = Math.min(1, base / this.L.D)
      const top = Math.min(hi, lo + Math.floor(heat * (hi - lo + 1) + r() * 1.2))
      const moving = !still && this.L.moving > 0 && r() < this.L.moving
      pool = CHUNKS.filter(c => c.d >= lo && c.d <= top && !!c.moving === moving)
      if (!pool.length) pool = CHUNKS.filter(c => c.d >= lo && c.d <= top && !c.moving)
    }
    let c = pool[Math.floor(r() * pool.length)]
    if (c.id === this.lastId && pool.length > 1) c = pool[(pool.indexOf(c) + 1) % pool.length]
    return c
  }

  takeObstacle() {
    const o = this.pool.pop() || {}
    o.id = this.nextId++
    o.on = false
    o.ghost = false
    o.hit = false
    o.passed = false
    return o
  }

  /* clearTo / clearFrom: m from the chunk start — only obstacles inside [clearTo, clearFrom] are placed */
  place(chunk, kind, clearTo = 0, clearFrom = Infinity) {
    const base = this.frontier
    const first = this.obstacles.length
    if (!this.noObstacles) {
      for (const [type, lane, at, ramp] of chunk.items) {
        const sh = SHAPES[type]
        if (at - (ramp ? RAMP_LEN : 0) < clearTo || at + sh.len > clearFrom) continue
        const o = this.takeObstacle()
        o.type = type
        o.lane = lane
        o.z = base + at
        o.z0 = o.z
        o.len = sh.len
        o.y0 = sh.y0
        o.top = sh.top
        o.ramp = ramp ? RAMP_LEN : 0
        o.vz = type === 'move' ? -6 : 0
        o.chunk = chunk.id
        this.obstacles.push(o)
      }
    }
    const mine = this.obstacles.slice(first)
    // coins: one line per chunk (≈ 1.2 a second of running), following roofs, arcing over barriers
    const line = chunk.coins && chunk.coins.length ? chunk.coins[Math.floor(this.rng() * chunk.coins.length)] : null
    if (line && (kind !== 'run' || this.rng() < 0.8)) {
      const [lane, from, to] = line
      const n = Math.min(COINS_PER_CHUNK, Math.floor((Math.max(from, clearTo) <= to ? to - Math.max(from, clearTo) : -1) / COIN_GAP) + 1)
      const mid = (Math.max(from, clearTo) + to) / 2
      for (let i = 0; i < n; i++) {
        const s = base + mid + (i - (n - 1) / 2) * COIN_GAP
        const y = this.coinY(mine, lane, s)
        if (y >= 0) this.addCoin(LANE_X[lane], y, s, false)
      }
    }
    // power-ups: on a lane with nothing near
    if (kind === 'run') {
      for (const [type, p] of POWERS) {
        if (this.rng() < p) this.placePickup(type, mine, base)
      }
    }
    this.chunks.push({ s: base, id: chunk.id, kind })
    if (this.chunks.length > 12) this.chunks.shift()
    this.lastId = chunk.id
    this.frontier = base + CHUNK_LEN
  }

  coinY(mine, lane, s) {
    const x = LANE_X[lane]
    let y = 0.6 + groundAt(mine, mine.length, x, s)
    for (const o of mine) {
      if (o.lane !== lane) continue
      if (o.type === 'low' && Math.abs(s - (o.z + o.len / 2)) < 2.8) y += 1.15 * (1 - ((s - (o.z + o.len / 2)) / 2.8) ** 2)
      if (o.type === 'high' && Math.abs(s - o.z) < 1.4) y = 0.32
      if (solidHit(o, x, y - 0.3, 0.6, s)) return -1
    }
    return y
  }

  placePickup(type, mine, base) {
    const r = this.rng
    for (let k = 0; k < 6; k++) {
      const lane = Math.floor(r() * 3)
      const s = base + 10 + Math.floor(r() * 7) * 3
      if (mine.some(o => o.lane === lane && s > o.z - (o.ramp || 0) - 4 && s < o.z + o.len + 4)) continue
      this.pickups.push({ type, lane, s, y: 0.9, alive: true })
      return true
    }
    return false
  }

  addCoin(x, y, s, air) {
    const c = this.coins
    const i = c.head
    c.head = (c.head + 1) % c.cap
    c.s[i] = s
    c.x[i] = x
    c.y[i] = y
    c.alive[i] = 1
    c.air[i] = air ? 1 : 0
    return i
  }

  /* n coins in `lane` from s0, `gap` m apart (a pass: the line behind the gate) — over roofs, never in a wall */
  addCoinLine(lane, s0, n = GATE.coinLine, gap = GATE.coinGap) {
    const buf = this._lineBuf
    buf.length = this.near(s0 - 2, s0 + n * gap + 2, buf)
    let k = 0
    for (let i = 0; i < n; i++) {
      const s = s0 + i * gap
      const y = this.coinY(buf, lane, s)
      if (y >= 0) { this.addCoin(LANE_X[lane], y, s, false); k++ }
    }
    return k
  }

  /* ── upkeep ─────────────────────────────────────────────────────── */

  recycle(dist) {
    const obs = this.obstacles
    let w = 0
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i]
      if (o.z + o.len < dist - 14) this.pool.push(o)
      else obs[w++] = o
    }
    obs.length = w
    const c = this.coins
    for (let i = 0; i < c.cap; i++) if (c.alive[i] && c.s[i] < dist - 6) c.alive[i] = 0
    if (this.pickups.length && this.pickups[0].s < dist - 10) this.pickups = this.pickups.filter(p => p.s >= dist - 10)
    if (this.gates.length > 4) this.gates.shift()
    if (this.biomeMarks.length > 6) this.biomeMarks.shift()
  }

  /* obstacles overlapping [a, b] → out (reused array); n */
  near(a, b, out) {
    let n = 0
    const obs = this.obstacles
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i]
      if (o.z + o.len >= a && o.z - (o.ramp || 0) <= b) out[n++] = o
    }
    return n
  }

  biomeAt(s) {
    const m = this.biomeMarks
    for (let i = m.length - 1; i >= 0; i--) if (s >= m[i].s) return m[i].b
    return 0
  }
}
