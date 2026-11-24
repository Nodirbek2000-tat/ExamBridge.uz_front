/* The track (RUNNER_PLAN §B11 track.test): determinism by seed, clear run-ups before the word gates, the gate
   spacing rule, difficulty by distance, no Bekats, and a new place every 300 m. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Track, BIOMES, BIOME_EVERY, BIOME_FIRST, GATE_AT, GATE_CLEAR } from '../engine/track.js'
import { CHUNKS, CHUNK_BY_ID, CHUNK_LEN, OBSTACLE_SPAN } from '../engine/chunks.js'
import { EASY_M, GATE, LEVEL_ORDER, LEVELS } from '../engine/levels.js'

const LEAD_S = 6.2                     // a one-word `hear` prompt at A1: 1.4 s + 4.5 s + 0.3 s

function build(seed, level = 'B1', upto = 4000) {
  const t = new Track({ seed, level, firstGate: GATE.firstAt })
  const log = []
  for (let d = 0; d < upto; d += 20) {
    const v = LEVELS[level].start + d / 400
    t.ensure(d, v, v * LEAD_S)
    for (const o of t.obstacles) if (!o.logged) { o.logged = true; log.push(`${o.type}:${o.lane}:${o.z}`) }
  }
  return { t, log }
}

/* every chunk and every obstacle as generated (track.chunks keeps only the last 12), at a fixed pace */
function walk(t, level, upto, v = LEVELS[level].cap, lead = v * LEAD_S) {
  const chunks = new Map()
  const all = []
  const gates = []
  for (let d = 0; d < upto; d += 20) {
    t.ensure(d, v, lead)
    for (const c of t.chunks) chunks.set(c.s, c)
    for (const o of t.obstacles) if (!o.seen) { o.seen = true; all.push({ ...o }) }
    for (const g of t.gates) if (!gates.includes(g)) gates.push(g)
  }
  return { chunks, all, gates }
}

test('the same seed builds the same track; another seed does not', () => {
  for (const level of LEVEL_ORDER) {
    const a = build(1234, level)
    const b = build(1234, level)
    assert.deepEqual(a.log, b.log, level)
    assert.deepEqual(a.t.gates.map(g => g.s), b.t.gates.map(g => g.s))
    const c = build(99, level)
    assert.notDeepEqual(a.log, c.log)
  }
})

test('chunks keep their obstacles inside 6–36 m', () => {
  for (const c of CHUNKS) {
    for (const [type, , at, ramp] of c.items) {
      const len = { low: 0.6, high: 0.5, wall: 1.6, train: 14, move: 14 }[type]
      assert.ok(at - (ramp ? 6 : 0) >= OBSTACLE_SPAN[0], `${c.id} starts too early`)
      if (type !== 'move') assert.ok(at + len <= OBSTACLE_SPAN[1] + 1e-9, `${c.id} ends too late`)
      else assert.ok(at >= 30, `${c.id}: an oncoming carriage sits at 30–36 m`)
    }
  }
  assert.ok(CHUNKS.length >= 40)
})

test('nothing is in the way while the child speaks: the lead before every gate and 10 m after it are clear', () => {
  for (const level of LEVEL_ORDER) {
    for (const seed of [3, 17, 2024]) {
      for (const [v, gapScale] of [[LEVELS[level].start, 1], [LEVELS[level].cap, 1], [LEVELS[level].cap, 0.7]]) {
        const lead = v * LEAD_S
        const t = new Track({ seed, level, firstGate: GATE.firstAt, gapScale })
        const { all, gates } = walk(t, level, 5000, v, lead)
        assert.ok(gates.length >= 10, `${level}: gates are placed`)
        for (const g of gates) {
          const from = g.s - lead
          for (const o of all) {
            const a = o.z0 - (o.ramp || 0)
            const b = o.z0 + o.len
            assert.ok(b <= from || a >= g.s + GATE_CLEAR - GATE_AT, `${level}/${seed}/${v}: ${o.type} at ${a}–${b} in the run-up ${from.toFixed(0)}–${g.s} (+10)`)
          }
        }
        assert.equal(GATE_CLEAR - GATE_AT, 10)
      }
    }
  }
})

test('gate spacing: the level gap × v, never less than lead + 2 s; the first gate ≈ 120 m in', () => {
  // arches sit at 12 m into a 40 m chunk: the gap is the wanted one rounded to the nearest chunk, and the
  // floor (lead + 2 s) rounded up; a mark falling on an arch's chunk moves it on by one chunk
  const grid = (x) => CHUNK_LEN * Math.ceil(x / CHUNK_LEN - 1e-9)
  for (const level of LEVEL_ORDER) {
    for (const gapScale of [1, 0.7]) {
      for (const v of [LEVELS[level].start, LEVELS[level].cap]) {
        const lead = v * (LEAD_S + 3)                      // (server-mode leads are the longest)
        const t = new Track({ seed: 4, level, firstGate: GATE.firstAt, gapScale })
        const { gates } = walk(t, level, 6000, v, lead)
        assert.ok(Math.abs(gates[0].s - GATE.firstAt) <= CHUNK_LEN / 2, `${level}: the first gate at ${gates[0].s}`)
        const floor = lead + GATE.after * v
        const want = Math.max(grid(LEVELS[level].gap * gapScale * v - CHUNK_LEN / 2), grid(floor))
        const gaps = gates.slice(1).map((g, i) => g.s - gates[i].s)
        for (const gap of gaps) {
          assert.ok(gap >= floor - 1e-9, `${level} ×${gapScale} @${v}: ${gap} m < lead + 2 s`)
          assert.ok(gap === want || gap === want + CHUNK_LEN, `${level} ×${gapScale} @${v}: ${gap} m, wanted ${want}`)
        }
        assert.ok(gaps.filter(g => g === want).length > gaps.length * 0.6)
      }
    }
  }
})

test('difficulty follows distance: the first 300 m are difficulty 1 with nothing oncoming, the hardest come by D', () => {
  for (const level of LEVEL_ORDER) {
    const [lo, hi] = LEVELS[level].diff
    const early = []
    const mid = []
    const late = []
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const t = new Track({ seed, level, firstGate: GATE.firstAt })
      const { chunks } = walk(t, level, LEVELS[level].D + 2000, LEVELS[level].start)
      for (const c of chunks.values()) {
        const chunk = CHUNK_BY_ID[c.id]
        if (!chunk || (c.kind !== 'run' && c.kind !== 'gate')) continue
        if (c.s < EASY_M) early.push(chunk)
        else if (c.s < EASY_M + 400) mid.push(chunk)
        else if (c.s >= LEVELS[level].D) late.push(chunk)
      }
    }
    assert.ok(early.length >= 6, `${level}: ${early.length} early chunks`)
    assert.ok(early.every(c => c.d === 1 && !c.moving), `${level}: the first 300 m are easy`)
    const avg = (a) => a.reduce((s, c) => s + c.d, 0) / a.length
    assert.ok(mid.every(c => c.d >= lo))
    assert.ok(late.some(c => c.d === hi), `${level}: the hardest chunks (${hi}) come once heat is 1`)
    assert.ok(avg(late) > avg(mid), `${level}: harder further on (${avg(mid).toFixed(2)} → ${avg(late).toFixed(2)})`)
  }
})

test('no Bekat stations are generated', () => {
  for (const level of LEVEL_ORDER) {
    const t = new Track({ seed: 5, level, firstGate: GATE.firstAt })
    const { chunks } = walk(t, level, 6000)
    assert.equal(t.stations, undefined)
    assert.ok([...chunks.values()].every(c => c.kind !== 'station'))
  }
})

test('a new place every 300 m: the first at 200 m, each mark on a clear chunk, metro → bozor → xiyobon → shahar → metro', () => {
  let first = null
  for (const level of LEVEL_ORDER) {
    for (const seed of [2, 31]) {
      const t = new Track({ seed, level, firstGate: GATE.firstAt })
      const { chunks, all } = walk(t, level, 6000)
      const [start, ...marks] = t.biomeMarks
      assert.equal(start.b, 0)
      assert.equal(start.trans, false)
      assert.ok(start.s < 0)
      assert.ok(marks.length >= 19, `${level}/${seed}: ${marks.length} marks`)
      assert.equal(marks[0].s, BIOME_FIRST)
      assert.deepEqual(marks.slice(0, 5).map(m => BIOMES[m.b]), ['bozor', 'xiyobon', 'shahar', 'metro', 'bozor'])
      marks.forEach((m, k) => {
        const want = BIOME_FIRST + k * BIOME_EVERY
        assert.ok(m.s >= want && m.s < want + CHUNK_LEN, `${level}/${seed}: mark ${k} at ${m.s}, wanted ≈ ${want}`)
        assert.equal(m.s % CHUNK_LEN, 0, 'on a chunk boundary')
        assert.equal(m.trans, true)
        assert.equal(m.b, (k + 1) % BIOMES.length)
        assert.equal(chunks.get(m.s)?.id, 'clear', `${level}/${seed}: the chunk at ${m.s} is ${chunks.get(m.s)?.id}`)
        for (const o of all) {
          assert.ok(o.z0 + o.len <= m.s || o.z0 - (o.ramp || 0) >= m.s + CHUNK_LEN, `${level}/${seed}: ${o.type} at ${o.z0} inside the mark chunk at ${m.s}`)
        }
        assert.equal(t.biomeAt(m.s), m.b)
        assert.equal(t.biomeAt(m.s - 0.01), k ? marks[k - 1].b : start.b)
      })
      // where the marks fall does not depend on the seed or the level
      const at = marks.map(m => m.s)
      if (!first) first = at
      else assert.deepEqual(at.slice(0, 19), first.slice(0, 19))
    }
  }
})

test('the marks continue from the start place; arches never change the place', () => {
  const t = new Track({ seed: 5, level: 'A1', firstGate: GATE.firstAt, biome: 1 })
  const { gates } = walk(t, 'A1', 4000)
  assert.deepEqual(t.biomeMarks.slice(1, 5).map(m => BIOMES[m.b]), ['xiyobon', 'shahar', 'metro', 'bozor'])
  assert.equal(t.stations, undefined)
  assert.ok(t.biomeMarks.slice(1).every(m => m.trans), 'every change of place is a transition mark')
  assert.ok(gates.length >= 10)
  for (const g of gates) {
    assert.equal(g.open, 0)
    assert.equal(g.state, 'wait')
    assert.equal(g.lane, -1)
    assert.equal(g.listen, false)
    assert.ok(!t.biomeMarks.some(m => m.s === g.s - GATE_AT), 'no arch on a mark chunk')
  }
  // with no obstacles (CardMode) the places change at the same marks
  const card = new Track({ seed: 5, level: 'A1', firstGate: GATE.firstAt, noObstacles: true })
  walk(card, 'A1', 4000)
  assert.deepEqual(card.biomeMarks.slice(1, 12).map(m => m.s), t.biomeMarks.slice(1, 12).map(m => m.s))
  assert.ok(card.biomeMarks.length >= 12)
})

test('a coin line behind a gate follows the ground and never sits in an obstacle', () => {
  const t = new Track({ seed: 9, level: 'B1', firstGate: GATE.firstAt })
  walk(t, 'B1', 3000)
  const c = t.coins
  for (const g of t.gates) {
    for (const lane of [0, 1, 2]) {
      const head = c.head
      assert.equal(t.addCoinLine(lane, g.s + 1.5), GATE.coinLine, 'the 10 m after a gate are clear')
      for (let k = 0; k < GATE.coinLine; k++) {
        const i = (head + k) % c.cap
        assert.equal(c.alive[i], 1)
        // on the ground (the last ones may arc over a barrier or dip under a sign just past the clear 10 m)
        if (c.s[i] < g.s + 6.5) assert.ok(Math.abs(c.y[i] - 0.6) < 1e-6, 'on the ground')
        assert.ok(c.y[i] >= 0.3)
        assert.ok(c.s[i] >= g.s && c.s[i] <= g.s + GATE_CLEAR - GATE_AT)
      }
    }
  }
  // over a train's roof the line follows it, and it never goes into a wall
  const roof = t.obstacles.find(o => o.type === 'train' && !o.ramp)
  if (roof) {
    const head = c.head
    const n = t.addCoinLine(roof.lane, roof.z - 3, 8, 1.6)
    let onRoof = 0
    for (let k = 0; k < n; k++) if (c.y[(head + k) % c.cap] > 3) onRoof++
    assert.ok(n < 8 || onRoof > 0)
  }
})
