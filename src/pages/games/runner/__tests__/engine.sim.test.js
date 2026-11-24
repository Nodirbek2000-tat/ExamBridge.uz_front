/*
 * Whole simulated games (RUNNER_PLAN §B10 P1, §B11 engine.sim.test): the autopilot plays 10 minutes at every
 * level with a fake recogniser — no unavoidable deaths, a word gate every L.gap s, every gate gets its prompt,
 * the world never stops, Toby never leaves the ground (no rides, no Bekats), the speed never goes above the cap.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { simulate } from './helpers.js'
import { LEVELS, LEVEL_ORDER } from '../engine/levels.js'

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0 }

for (const level of LEVEL_ORDER) {
  test(`autopilot plays 10 minutes at ${level}`, async () => {
    const bad = { over: 0, stopped: 0, phase: 0, ride: 0 }
    const { game, hooks, events } = await simulate({ level, seconds: 600, seed: 11 + LEVEL_ORDER.indexOf(level), profile: { latency: 1.0, accuracy: 0.85 }, onFrame: (g) => {
      if (g.speed > g.speedTop + 1e-9) bad.over++
      if (g.status === 'running' && g.runT > 0 && !(g.speed > 0)) bad.stopped++
      if (g.phase !== 'run') bad.phase++
      if (g.ride) bad.ride++
    } })
    assert.equal(game.status, 'running', 'the run is still going')
    assert.equal(events.crashes, 0, 'no crashes')
    assert.equal(game.stats.crashes, 0)
    assert.equal(game.stats.stumbles, 0, 'no stumbles either (a missed gate is a soft bump, not a stumble)')
    assert.deepEqual(bad, { over: 0, stopped: 0, phase: 0, ride: 0 }, 'never above the top speed, never stopped, always running on the ground')
    assert.equal(typeof game.startRide, 'undefined', 'no balloon ride any more')
    assert.equal(game.stations, undefined, 'no Bekats')
    assert.equal(game.summary().stations, 0)
    // a gate every L.gap seconds
    const gaps = []
    for (let i = 1; i < events.gates.length; i++) gaps.push(events.gates[i].t - events.gates[i - 1].t)
    const med = median(gaps)
    const want = LEVELS[level].gap
    assert.ok(med >= want - 0.6 && med <= want + 1.5, `${level}: median gate gap ${med.toFixed(1)} s (wanted ${want})`)
    // every gate got its prompt, and went either open (said) or bump (not)
    assert.ok(events.gates.length >= Math.floor(560 / (want + 1.5)), `${level}: ${events.gates.length} gates`)
    assert.ok(events.gates.every(g => g.asked), 'every gate was asked')
    assert.ok(events.gates.every(g => g.state === 'open' || g.state === 'bump'))
    // one outcome per gate, all m: 'b', one try each
    const outs = game.director.outcomes
    assert.ok(outs.length >= events.gates.length - 1 && outs.length <= events.gates.length + 1, `${outs.length} outcomes for ${events.gates.length} gates`)
    assert.ok(outs.every(o => o.m === 'b' && o.tries === 1), 'gate outcomes are m: "b", first try')
    // the doors were open exactly where the word was said (the last verdict may be for a gate still ahead)
    const open = events.gates.filter(g => g.state === 'open').length
    const said = outs.filter(o => o.v === 'ok' || o.v === 'close').length
    assert.ok(events.gates.every(g => (g.state === 'open') === !!g.gate.won))
    assert.ok(said === open || said === open + 1, `${open} open gates, ${said} passes`)
    // moments never overlap, and none had to be cut short
    for (let i = 1; i < events.moments.length; i++) assert.ok(events.moments[i - 1].end <= events.moments[i].start)
    assert.equal(game.director.settled, 0)
    // spoken moments: one per gate
    const perRun = (hooks.log.listens / game.runT) * 180
    assert.ok(perRun >= (180 / want) * 0.85, `${level}: ${perRun.toFixed(1)} spoken moments per 3 min of running`)
    // the mic never opened while a model line was playing
    assert.equal(hooks.log.openDuringSay, 0)
    assert.equal(hooks.log.maxOpenWhileSaying, 0)
    console.log(`  ${level}: ${game.meters()} m, ${events.gates.length} gates (median gap ${med.toFixed(1)} s), ${perRun.toFixed(1)} spoken per 3 min, score ${game.score()}, coins ${game.coinsGot}, autopilot fails ${game.auto.fails}`)
  })
}

test('a 15-minute run never goes faster than the server allows: distance ≤ duration · cap · 1.05 + 30', async () => {
  for (const [level, config] of [['A1', {}], ['C1', { speed_scale: 1.1 }]]) {
    const { game } = await simulate({ level, seconds: 900, seed: 5, profile: { latency: 0.6, accuracy: 1 }, config })
    const s = game.summary()
    const cap = LEVELS[level].cap * (config.speed_scale || 1)
    assert.equal(game.status, 'running')
    assert.equal(game.stats.crashes, 0)
    assert.ok(s.distance_m <= s.duration_s * cap * 1.05 + 30, `${level}: ${s.distance_m} m in ${s.duration_s} s (cap ${cap})`)
    assert.ok(s.distance_m >= s.duration_s * cap * 0.8, `${level}: it does get fast (${s.distance_m} m)`)
    assert.ok(Math.abs(game.speed - game.speedTop) < 1e-9, 'at the top speed after 15 minutes')
  }
})

test('same seed, same inputs → the same game', async () => {
  const a = await simulate({ level: 'A2', seconds: 150, seed: 21 })
  const b = await simulate({ level: 'A2', seconds: 150, seed: 21 })
  assert.equal(a.game.dist, b.game.dist)
  assert.deepEqual(a.game.summary().outcomes.map(o => o.v), b.game.summary().outcomes.map(o => o.v))
  assert.equal(a.game.coinsGot, b.game.coinsGot)
})
