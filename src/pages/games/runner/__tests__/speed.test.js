/*
 * The speed curve (RUNNER_PLAN §3 + the critique): stage 1 eases from the start speed to cap − 1.5 by 150 s,
 * stage 2 adds 0.25 m/s every 30 s ("Tezroq!") up to the cap at 330 s — never above it (the server's vmax).
 * A crash takes 30 s off the ramp; two missed gates in a row hold the stage-2 steps; the pass boost never
 * goes above the top speed.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { simulate } from './helpers.js'
import { RunnerEngine } from '../engine/engine.js'
import { CALM_SPEED, CRASH_BACK, GATE, LEVELS, LEVEL_ORDER, REDUCED_SPEED, RAMP_S, STAGE_GAP, STEPS, STEP_EVERY, STEP_V, rampSpeed, speedAt, stepAt } from '../engine/levels.js'

const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps

test('speed at 0, 75, 150, 330 and 600 s for every level — never above the cap', () => {
  for (const level of LEVEL_ORDER) {
    const { start, cap } = LEVELS[level]
    const top1 = cap - STAGE_GAP
    assert.ok(near(rampSpeed(level, 0), start), `${level} at 0 s`)
    assert.ok(near(rampSpeed(level, 75), start + (top1 - start) * 0.75), `${level} at 75 s: ${rampSpeed(level, 75)}`)
    assert.ok(near(rampSpeed(level, 150), top1), `${level} at 150 s`)
    assert.ok(near(rampSpeed(level, 179.9), top1), 'no step before 180 s')
    assert.ok(near(rampSpeed(level, 182), top1 + STEP_V), 'the first step, eased over 2 s')
    assert.ok(near(rampSpeed(level, 330), cap - STEP_V), `${level} at 330 s: the last step begins`)
    assert.ok(near(rampSpeed(level, 332), cap), `${level}: the cap at 330 s (+2 s easing)`)
    assert.ok(near(rampSpeed(level, 600), cap), `${level} at 600 s`)
    let prev = 0
    for (let t = 0; t <= 1200; t += 0.25) {
      const v = rampSpeed(level, t)
      assert.ok(v <= cap + 1e-9, `${level} at ${t} s: ${v} > cap`)
      assert.ok(v >= prev - 1e-9, `${level}: the speed never drops on its own (${t} s)`)
      prev = v
    }
  }
  // the server's vmax is cap × speed_scale: calm and reduced motion only ever slow it down
  for (const opts of [{ speedScale: 1.2 }, { calm: true }, { reduced: true }]) {
    const k = (opts.speedScale || 1) * (opts.calm ? CALM_SPEED : 1) * (opts.reduced ? REDUCED_SPEED : 1)
    assert.ok(near(speedAt('B1', 600, opts), LEVELS.B1.cap * k))
  }
})

test('stage 2: one step every 30 s from 180 s, six of them', () => {
  assert.equal(STEPS, 6)
  assert.equal(stepAt(RAMP_S), 0)
  assert.equal(stepAt(RAMP_S + STEP_EVERY - 0.01), 0)
  assert.equal(stepAt(RAMP_S + STEP_EVERY), 1)
  assert.equal(stepAt(RAMP_S + 6 * STEP_EVERY), 6)
  assert.equal(stepAt(5000), 6)
})

test('"Tezroq!" comes through the toast hook when a step begins', async () => {
  const { game, events } = await simulate({ level: 'A1', seconds: 245, seed: 3, profile: { latency: 0.6, accuracy: 1 } })
  const faster = events.toasts.filter(t => t.kind === 'faster')
  assert.equal(faster.length, stepAt(game.rampT), `${faster.length} toasts at ramp ${game.rampT.toFixed(0)} s`)
  assert.ok(faster.length >= 1)
})

test('silence (missed gate after missed gate) holds the speed at the stage-1 top: no "Tezroq!"', async () => {
  const { game, events } = await simulate({ level: 'A1', seconds: 260, seed: 3, profile: { silence: 1 } })
  assert.ok(game.runT > 240)
  assert.ok(game.rampFrozen)
  assert.equal(events.toasts.filter(t => t.kind === 'faster').length, 0)
  assert.ok(game.baseSpeed() <= rampSpeed('A1', RAMP_S + STEP_EVERY - 0.01) + 1e-9)
})

test('a crash takes 30 s off the ramp (the flying carpet saves it)', () => {
  const g = new RunnerEngine({ level: 'B1', seed: 1 })
  g.status = 'running'
  g.rampT = 100
  g.powers.gilam = g.clock + 5
  g.hitFront()
  assert.equal(g.rampT, 100, 'the carpet took the crash')
  g.hitFront()
  assert.equal(g.phase, 'crash')
  assert.equal(g.rampT, 100 - CRASH_BACK)
  g.rampT = 10
  g.phase = 'run'
  g.hitFront()
  assert.equal(g.rampT, 0)
})

test('the pass boost (×1.15 for 1 s) never goes above the top speed', () => {
  for (const rampT of [0, 120, 600]) {
    const g = new RunnerEngine({ level: 'C1', seed: 2 })
    g.status = 'running'
    g.rampT = rampT
    g.boostUntil = 1e9
    let top = 0
    for (let i = 0; i < 120; i++) { g.tick(1 / 60); top = Math.max(top, g.speed) }
    assert.ok(top <= g.speedTop + 1e-9, `${top} > ${g.speedTop}`)
    if (rampT === 0) assert.ok(top > g.baseSpeed() * (GATE.boost - 0.02), 'the boost shows early in the run')
  }
})
