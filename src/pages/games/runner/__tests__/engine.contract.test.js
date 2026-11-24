/*
 * The engine's contract for the renderer and the play UI (task B0): engine.biome follows track.biomeMarks,
 * engine.speedFrac (0..1 from the start speed to the top speed), word gates carry open / state; no ride or
 * Bekat stubs are left. Task B: what a gate carries for the doors (item, state, lane, listen, options,
 * answer), and the card's endsAt.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RunnerEngine } from '../engine/engine.js'
import { BIOME_BLEND, BIOME_FIRST } from '../engine/track.js'
import { CALM_SPEED, LEVELS, LEVEL_ORDER, REDUCED_SPEED } from '../engine/levels.js'
import { simulate } from './helpers.js'

const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps

test('engine.biome: the place at dist, and the next one blending in over the last 60 m before a mark', () => {
  const g = new RunnerEngine({ level: 'A1', seed: 3 })
  g.track.ensure(1600)
  const at = (d) => { g.dist = d; g.updateBiome(); return { ...g.biome } }
  assert.deepEqual(at(0), { key: 'metro', next: 'metro', blend: 0 })
  assert.deepEqual(at(BIOME_FIRST - BIOME_BLEND - 0.5), { key: 'metro', next: 'metro', blend: 0 })
  const half = at(BIOME_FIRST - BIOME_BLEND / 2)
  assert.equal(half.key, 'metro')
  assert.equal(half.next, 'bozor')
  assert.ok(near(half.blend, 0.5), `blend ${half.blend}`)
  assert.ok(at(BIOME_FIRST - 0.01).blend > 0.99)
  assert.deepEqual(at(BIOME_FIRST), { key: 'bozor', next: 'bozor', blend: 0 })
  // all the way round, and back to the metro
  const marks = g.track.biomeMarks.slice(1)
  assert.deepEqual(marks.slice(0, 5).map(m => at(m.s + 1).key), ['bozor', 'xiyobon', 'shahar', 'metro', 'bozor'])
  for (const m of marks) {
    const before = at(m.s - 10)
    assert.equal(before.next, at(m.s).key)
    assert.ok(near(before.blend, 1 - 10 / BIOME_BLEND))
  }
})

test('a run passes the marks: metro → bozor → xiyobon on the ground, never at a Bekat', async () => {
  const seen = []
  const { game } = await simulate({ level: 'A1', seconds: 140, seed: 6, onFrame: (g) => {
    if (seen[seen.length - 1] !== g.biome.key) seen.push(g.biome.key)
  } })
  assert.ok(game.dist > 2 * 300 + BIOME_FIRST, `${game.dist} m`)
  assert.deepEqual(seen.slice(0, 3), ['metro', 'bozor', 'xiyobon'])
  assert.equal(game.track.stations, undefined, 'no Bekats')
})

test('engine.speedFrac: 0 at the start speed (and when stopped), 1 at the top speed (the cap), clamped', () => {
  for (const level of LEVEL_ORDER) {
    for (const opts of [{}, { calm: true }, { reduced: true }, { config: { speed_scale: 1.2 } }]) {
      const g = new RunnerEngine({ level, seed: 1, ...opts })
      const k = (opts.calm ? CALM_SPEED : 1) * (opts.reduced ? REDUCED_SPEED : 1) * (opts.config?.speed_scale || 1)
      assert.ok(near(g.speedStart, LEVELS[level].start * k), `${level} start ${g.speedStart}`)
      assert.ok(near(g.speedTop, LEVELS[level].cap * k), `${level} top ${g.speedTop}`)
      assert.equal(g.speedFrac, 0, 'not running yet')
      g.speed = g.speedStart
      assert.equal(g.speedFrac, 0)
      g.speed = (g.speedStart + g.speedTop) / 2
      assert.ok(near(g.speedFrac, 0.5))
      g.speed = g.speedTop
      assert.equal(g.speedFrac, 1)
      g.speed = g.speedTop * 1.3
      assert.equal(g.speedFrac, 1)
      g.speed = g.speedStart * 0.7       // a ride, a crash
      assert.equal(g.speedFrac, 0)
    }
  }
})

test('speedFrac rises with the speed ramp during a run and stays within 0..1', async () => {
  let lo = Infinity
  let hi = -Infinity
  let bad = 0
  await simulate({ level: 'B1', seconds: 90, seed: 2, onFrame: (g) => {
    const f = g.speedFrac
    if (!(f >= 0 && f <= 1)) bad++
    const want = Math.min(1, Math.max(0, (g.speed - g.speedStart) / (g.speedTop - g.speedStart)))
    if (!near(f, want)) bad++
    if (g.status === 'running' && g.phase === 'run') { lo = Math.min(lo, f); hi = Math.max(hi, f) }
  } })
  assert.equal(bad, 0)
  assert.ok(lo < 0.05, `lowest ${lo}`)
  assert.ok(hi > 0.3, `highest ${hi}`)
})

test('word gates start closed and waiting; their doors swing open in 0.25 s once their state leaves "wait"', () => {
  const g = new RunnerEngine({ level: 'A1', seed: 4 })
  g.track.ensure(800)
  assert.ok(g.gates.length >= 3)
  for (const gate of g.gates) {
    assert.equal(gate.open, 0)
    assert.equal(gate.state, 'wait')
  }
  const [a, b] = g.gates
  a.state = 'open'
  b.state = 'bump'
  g.checkGates(0.1)
  assert.ok(near(a.open, 0.4) && near(b.open, 0.4), `${a.open} ${b.open}`)
  g.checkGates(0.1)
  g.checkGates(0.1)
  assert.equal(a.open, 1)
  assert.equal(b.open, 1)
  for (const gate of g.gates.slice(2)) assert.equal(gate.open, 0, 'a waiting gate stays shut')
})

test('no ride, no stations, no floating choices: the attract engine starts in the bozor', () => {
  const g = new RunnerEngine({ level: 'A2', seed: 1 })
  for (const k of ['ride', 'stations', 'choices', 'stationsDone']) assert.equal(g[k], undefined, k)
  assert.equal('popT' in g.fx, false, 'nothing pops any more')
  const card = new RunnerEngine({ level: 'A1', noWorld: true, attract: true })
  assert.equal(card.ride, undefined)
  assert.equal(card.speedFrac, 0)
  assert.equal(card.biome.key, 'bozor', 'attract mode starts in the bozor, from the first frame')
  assert.equal(g.biome.key, 'metro')
})

test('the word gate contract (task B): item, state, open, lane, listen / options / answer, endsAt', async () => {
  const cards = []
  let checkedListen = false
  const { events } = await simulate({ level: 'A1', seconds: 60, seed: 5, profile: { latency: 0.7, accuracy: 1 }, hooks: { set: (p) => { if (p.card) cards.push(p.card) } } })
  assert.ok(events.gates.length >= 3)
  for (const { gate } of events.gates) {
    assert.ok(gate.item && gate.item.text, 'every gate got its word')
    assert.equal(gate.state, 'open')
    assert.equal(gate.open, 1)
    assert.ok(gate.lane >= 0 && gate.lane <= 2)
    assert.ok(gate.at > 0)
    assert.equal(gate.listen, false)
    assert.equal(gate.options, null)
  }
  assert.ok(cards.length && cards.every(c => typeof c.endsAt === 'number'), 'every gate card carries endsAt')
  // Listen mode: three doors, options[lane] (the renderer draws them on the doors), answer = the right lane
  await simulate({ level: 'A1', seconds: 40, seed: 5, listenMode: true, onFrame: (g) => {
    const m = g.director.m
    if (checkedListen || !m?.listen || !m.options) return
    checkedListen = true
    const gate = m.g
    assert.equal(gate.listen, true)
    assert.equal(gate.options.length, 3)
    assert.equal(gate.options[gate.answer].text, gate.item.text)
    assert.ok(gate.options.every(o => o && typeof o.text === 'string' && o.text), 'every door has its choice')
  } })
  assert.ok(checkedListen)
})
