/*
 * The speaking moments (RUNNER_PLAN §B3, §B11 director.test): the word gate on the ground — windows, the mic
 * never open while a model line plays, latency profiles (300 ms / 1.5 s / 3.5 s), server mode (the world at ×0.7,
 * the hold ≤ 6 s, a verdict after the gate still pays), a pass (doors, coins, boost), a miss (a soft bump, the
 * teacher says the word, no retry), skips → the mic tip, in-run requeue, the Listen gate's three doors, revive.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { simulate, deckItems } from './helpers.js'
import { Deck } from '../engine/deck.js'
import { RunnerEngine } from '../engine/engine.js'
import { COINS, GATE, JUDGE_MAX, SERVER_EXTRA, wordWindow } from '../engine/levels.js'

const r1 = (x) => Math.round(x * 10) / 10

test('window formula values (§B3.2 table)', () => {
  assert.equal(r1(wordWindow(1, 'A1')), 4.5)
  assert.equal(r1(wordWindow(1, 'A1') + SERVER_EXTRA), 7.5)
  assert.equal(r1(wordWindow(1, 'B1')), 3.9)
  assert.equal(r1(wordWindow(1, 'B1') + SERVER_EXTRA), 6.9)
  assert.equal(r1(wordWindow(1, 'C1')), 3.5)
  assert.equal(r1(wordWindow(1, 'C1') + SERVER_EXTRA), 6.5)
  assert.equal(wordWindow(1, 'C1', 0.8), 3.5)               // never below 3.5 s
})

for (const [name, latency] of [['300 ms', 0.3], ['1.5 s', 1.5], ['3.5 s', 3.5]]) {
  test(`a fake recogniser answering after ${name}: every gate passes on the first try, before Toby reaches it`, async () => {
    for (const level of ['A1', 'C1']) {
      const lat = level === 'C1' && latency > 3 ? 3.3 : latency     // C1 single-word windows are 3.5 s
      const { game, hooks, events } = await simulate({ level, seconds: 120, seed: 5, profile: { latency: lat, accuracy: 1 } })
      const gates = game.director.outcomes
      assert.ok(gates.length >= 7, `${level}: ${gates.length} gates`)
      for (const o of gates) {
        assert.equal(o.m, 'b')
        assert.equal(o.v, 'ok', `${level} ${o.text}`)
        assert.equal(o.tries, 1)
        assert.ok(o.ms >= lat * 1000 - 40 && o.ms <= lat * 1000 + 60, `ms ${o.ms}`)
      }
      assert.ok(events.gates.every(g => g.state === 'open'), 'the doors were open when Toby got there')
      assert.equal(hooks.log.openDuringSay, 0)
      assert.equal(game.stats.crashes, 0)
    }
  })
}

test('the prompt comes lead seconds before the gate: a `hear` word is said first, the mic closes before the gate', async () => {
  const rows = new Map()
  const { game } = await simulate({ level: 'A1', seconds: 120, seed: 3, profile: { latency: 99, accuracy: 1 }, onFrame: (g) => {
    const m = g.director.m
    if (!m || m.type !== 'gate') return
    let r = rows.get(m.id)
    if (!r) rows.set(m.id, r = { pt: m.item.pt, start: g.clock, ahead: m.g.s - g.dist, v: g.speed, card: g.director.cardState })
    if (m.phase === 'open' && r.open == null) { r.open = g.clock; r.deadline = m.deadline }
    if (m.g.used && r.at == null) r.at = g.clock
  } })
  assert.ok(rows.size >= 7)
  for (const r of [...rows.values()].filter(x => x.at != null)) {
    assert.ok(r.ahead >= 40 && r.ahead <= 110, `the prompt ${r.ahead.toFixed(0)} m ahead`)
    assert.ok(r.card?.endsAt > r.start && Math.abs(r.card.endsAt - r.at) < 0.8, `endsAt ${r.card?.endsAt?.toFixed(2)} vs the gate at ${r.at.toFixed(2)}`)
    if (r.pt === 'hear') assert.ok(r.open - r.start > 0.3, 'the teacher says a hear word before the mic opens')
    assert.ok(r.deadline <= r.at + 0.05, `the window closes by the gate (${(r.at - r.deadline).toFixed(2)} s before)`)
  }
  assert.ok(game.director.outcomes.every(o => o.v === 'skip'))
})

test('a pass: the doors open before Toby, +8 coins and a coin line behind them, Shovqin gone, a boost never above the top speed', async () => {
  let checked = 0
  let boosted = 0
  let over = 0
  const seen = new Set()
  const { game } = await simulate({ level: 'A2', seconds: 80, seed: 2, profile: { latency: 0.6, accuracy: 1 }, onFrame: (g) => {
    for (const gate of g.gates) {
      if (!gate.used || seen.has(gate)) continue
      seen.add(gate)
      assert.equal(gate.state, 'open')
      assert.equal(gate.open, 1, 'fully open by the time Toby is there')
      assert.ok(gate.won && gate.at < g.clock - 0.25)
      checked++
    }
    if (g.speed > g.baseSpeed() * 1.08) boosted++
    if (g.speed > g.speedTop + 1e-9) over++
  } })
  assert.ok(checked >= 4)
  assert.ok(boosted > 0, 'the pass boost shows')
  assert.equal(over, 0)
  const passes = game.director.outcomes.filter(o => o.v === 'ok').length
  assert.ok(game.coinsGot >= passes * (COINS.gate + 4), `${game.coinsGot} coins for ${passes} passes`)
  // through the doors: arms up
  assert.ok(game.fx.gateT > 0 && game.player.cheerT > 0)
})

test('a miss: Toby bumps through (no crash, no coins), the teacher says the word right after the gate, no retry', async () => {
  const { game, hooks, events } = await simulate({ level: 'A1', seconds: 90, seed: 8, profile: { latency: 0.9, wrongFirst: true } })
  const b = game.director.outcomes
  assert.ok(b.length >= 6)
  assert.ok(b.every(o => o.v === 'miss' && o.tries === 1 && o.m === 'b'), 'one try per gate')
  assert.equal(game.stats.crashes, 0)
  assert.equal(game.stats.stumbles, 0)
  assert.equal(game.status, 'running')
  for (const g of events.gates) {
    assert.equal(g.state, 'bump')
    const line = hooks.log.lines.find(l => l.text === g.text && l.voice === 'teacher' && l.t >= g.t - 1e-6)
    assert.ok(line && line.t - g.t < 0.2, `the teacher says "${g.text}" right after the gate`)
  }
  // the coins: only the track's own lines (no gate reward)
  assert.equal(game.director.points, 0)
  // each missed word comes back 40–80 s later
  const later = game.director.deck.later
  assert.ok(later.length >= 1)
  assert.equal(hooks.log.openDuringSay, 0)
})

test('B2–C1: a missed gate sets the Shovqin on (A1–B1: nothing)', async () => {
  for (const [level, want] of [['B2', true], ['B1', false]]) {
    let chased = false
    await simulate({ level, seconds: 45, seed: 4, profile: { latency: 0.9, wrongFirst: true }, onFrame: (g) => { if (g.shovqin.on) chased = true } })
    assert.equal(chased, want, level)
  }
})

test('two missed gates in a row hold the speed steps until the next pass', () => {
  const g = new RunnerEngine({ level: 'A1', seed: 1, deck: new Deck(deckItems(0), { level: 'A1', seed: 1 }) })
  g.rampT = 200
  g.rampFrozen = true
  for (let i = 0; i < 60 * 30; i++) g.rampTick(1 / 60)
  assert.ok(g.rampT < 210 && g.rampT >= 200, `held at ${g.rampT.toFixed(1)} (the next step is at 210)`)
  g.rampFrozen = false
  for (let i = 0; i < 60 * 12; i++) g.rampTick(1 / 60)
  assert.ok(g.rampT > 210)
})

test('server mode (Whisper stub at 2.5 s): the world at ×0.7 during the window, longer windows, the flat speed bonus', async () => {
  let minSpeedK = 1
  const { game, hooks } = await simulate({ level: 'A2', seconds: 150, seed: 6, profile: { server: true, serverLatency: 2.5, accuracy: 1 }, onFrame: (g) => {
    if (g.director.m?.phase === 'open') minSpeedK = Math.min(minSpeedK, g.speedK)
  } })
  const d = game.director
  assert.equal(game.summary().stt, 'server')
  assert.ok(minSpeedK < GATE.slowServer + 0.02, `window speed ×${minSpeedK.toFixed(2)}`)
  const b = d.outcomes
  assert.ok(b.length >= 8)
  for (const o of b) assert.equal(o.v, 'ok')
  assert.ok(d.clips >= b.length)
  assert.equal(hooks.log.openDuringSay, 0)
  // flat 25 per first-try pass: points = 125 each
  assert.equal(d.points, b.length * 125)
  assert.equal(d.settled, 0, 'moments never overlap')
})

test('server: a verdict that arrives after the gate still pays (the doors were already bumped)', async () => {
  let late = 0
  const { game } = await simulate({ level: 'A1', seconds: 120, seed: 3, profile: { server: true, serverLatency: 8, accuracy: 1 }, onFrame: (g) => {
    const m = g.director.m
    if (m?.type === 'gate' && m.phase === 'judged' && !m.counted) { m.counted = true; if (m.g.used && m.g.state === 'bump') late++ }
  } })
  assert.ok(late >= 2, `${late} late verdicts`)
  assert.ok(game.director.outcomes.every(o => o.v === 'ok'))
  assert.ok(game.coinsGot >= game.director.outcomes.length * COINS.gate)
})

test('server hold: a late transcript is waited for at most 6 s, then the gate gives a skip', async () => {
  const holds = []
  let holdAt = null
  const { game, events } = await simulate({ level: 'A1', seconds: 100, seed: 7, profile: { server: true, serverLatency: 14, accuracy: 1 }, onFrame: (g) => {
    const m = g.director.m
    if (m?.phase === 'hold' && holdAt == null) holdAt = g.clock
    if (holdAt != null && m?.phase !== 'hold') { holds.push(g.clock - holdAt); holdAt = null }
  } })
  assert.ok(holds.length >= 2)
  for (const h of holds) assert.ok(h <= JUDGE_MAX + 0.1, `held ${h.toFixed(2)} s`)
  assert.ok(game.director.outcomes.some(o => o.v === 'skip'))
  for (let i = 1; i < events.moments.length; i++) assert.ok(events.moments[i - 1].end <= events.moments[i].start, 'one moment at a time')
})

test('silence: skips change nothing, and three in a row bring the mic tip + Listen mode offer', async () => {
  const { game, events } = await simulate({ level: 'A1', seconds: 80, seed: 9, profile: { silence: 1 } })
  const b = game.director.outcomes
  assert.ok(b.length >= 3)
  assert.ok(b.every(o => o.v === 'skip' && o.m === 'b'))
  const tip = events.toasts.find(t => t.kind === 'mic-tip')
  assert.ok(tip && tip.offerListen)
  assert.equal(game.director.points, 0)
  assert.equal(game.stats.crashes, 0)
})

test('in-run requeue: a miss comes back once 40–80 s later, a heard word 60–90 s later as recall', () => {
  const items = deckItems(0)
  const deck = new Deck(items, { level: 'A1', seed: 3 })
  const a = deck.nextBalloon(0)
  a.pt = 'picture'
  deck.result(a, 'miss', 100)
  assert.equal(deck.later.length, 1)
  assert.ok(deck.later[0].at >= 140 && deck.later[0].at <= 180)
  deck.result(a, 'miss', 110)                      // once only
  assert.equal(deck.later.length, 1)
  const h = deck.nextBalloon(0)
  h.pt = 'hear'
  deck.result(h, 'ok', 100)
  const back = deck.later.find(l => l.inst.text === h.text)
  assert.ok(back.at >= 160 && back.at <= 190)
  assert.notEqual(back.inst.pt, 'hear')            // the second time is real recall
  // due requeued items come before the rest
  const first = deck.later.sort((x, y) => x.at - y.at)[0]
  assert.equal(deck.nextBalloon(1000).text, first.inst.text)
})

test('prompt downgrade and choices; a Listen gate only gets words', () => {
  const deck = new Deck([
    { k: 'w', id: 1, kind: 'word', pt: 'picture', text: 'zebra', uz: 'zebra', picture: 'not-a-picture' },
    { k: 'w', id: 2, kind: 'word', pt: 'uz', text: 'bus', uz: '', picture: 'bus' },
    { k: 'w', id: 3, kind: 'word', pt: 'choice', text: 'apple', uz: 'olma', picture: 'apple' },
    { k: 'w', id: 4, kind: 'word', pt: 'picture', text: 'dog', uz: 'it', picture: 'dog' },
  ], { level: 'A1', seed: 1 })
  assert.equal(deck.nextBalloon(0).pt, 'uz')       // unknown picture → uz
  assert.equal(deck.nextBalloon(0).pt, 'picture')  // no uz → picture
  const c = deck.nextBalloon(0)
  assert.equal(c.pt, 'choice')
  assert.equal(c.choices.length, 3)
  assert.ok(c.choices.includes('apple'))
  const mixed = new Deck([
    { k: 'w', id: 1, kind: 'fill', text: 'I go to school', answer: 'go to', prompt: 'I ___ school' },
    { k: 'w', id: 2, kind: 'word', pt: 'picture', text: 'dog', uz: 'it', picture: 'dog' },
  ], { level: 'A1', seed: 1 })
  assert.equal(mixed.nextBalloon(0, { words: true }).text, 'dog')
})

test('Listen gate: three doors = three choices, Toby runs through the right one, outcomes are for meaning', async () => {
  const { game, events } = await simulate({ level: 'A1', seconds: 120, seed: 10, listenMode: true, answer: true })
  const d = game.director
  const b = d.outcomes
  assert.ok(b.length >= 7)
  for (const o of b) { assert.equal(o.pt, 'listen'); assert.equal(o.v, 'ok'); assert.equal(o.m, 'b') }
  for (const g of events.gates) {
    assert.ok(g.listen)
    assert.equal(g.gate.options.length, 3)
    assert.equal(g.gate.options[g.answer].text, g.text)
    assert.equal(g.lane, g.answer, 'through the right door')
    assert.equal(g.state, 'open')
  }
  assert.equal(game.summary().mode, 'listen')
  assert.equal(game.stats.crashes, 0)
  assert.ok(game.coinsGot >= b.length * COINS.gate)
})

test('Listen gate: the wrong door is a soft bump and the teacher says the word; a tap on a choice steers', async () => {
  let tapped = false
  const { game, hooks, events } = await simulate({ level: 'A1', seconds: 90, seed: 10, listenMode: true, answer: false, onFrame: (g) => {
    const m = g.director.m
    // a tap on the left choice once the first Listen gate's card is up
    if (!tapped && m?.type === 'gate' && m.listen && !m.done) {
      tapped = true
      g.director.tapChoice(0)
      assert.equal(g.player.lane, 0, 'the tap moved Toby into the left door\'s lane')
    }
  } })
  assert.ok(tapped)
  const wrong = events.gates.filter(g => g.lane !== g.answer)
  assert.ok(wrong.length >= 1)
  for (const g of wrong) {
    assert.equal(g.state, 'bump')
    assert.ok(hooks.log.lines.some(l => l.text === g.text && l.t >= g.t - 1e-6), 'the teacher says the word')
  }
  assert.ok(game.director.outcomes.some(o => o.v === 'miss'))
  assert.equal(game.stats.crashes, 0)
})

test('a fatal mic error switches to Listen mode with a toast — the gate becomes a three-door one', async () => {
  const ref = {}
  const { game, events } = await simulate({ level: 'A1', seconds: 40, seed: 12, answer: true, hooks: {
    // the browser refuses the microphone
    listen: (lid) => ref.g.after(0.2, () => ref.g.director.listenEnded(lid, [], 'not-allowed')),
  }, onFrame: (g) => { ref.g = g } })
  assert.ok(game.director.listenMode)
  assert.ok(events.toasts.some(t => t.kind === 'listen' && t.reason === 'mic'))
  assert.ok(events.gates.length >= 2)
  assert.ok(events.gates.every(g => g.listen && g.state === 'open'))
})

test('revive by voice: a crash offers a missed word; a pass puts Toby back with a shield, the ramp set back 30 s', async () => {
  let crashed = false
  let revived = false
  let rampBefore = 0
  const { game } = await simulate({ level: 'A1', seconds: 60, seed: 13, profile: { latency: 0.8 }, onFrame: (g) => {
    if (!crashed && g.phase === 'run' && g.clock > 40) { crashed = true; rampBefore = g.rampT; g.hitFront(); assert.ok(Math.abs(g.rampT - (rampBefore - 30)) < 1e-9) }
    if (crashed && !revived && g.revives === 1) { revived = true; assert.ok(g.player.shield > 1.5) }
  } })
  assert.ok(revived)
  assert.equal(game.status, 'running')
  const r = game.director.outcomes.filter(o => o.m === 'r')
  assert.equal(r.length, 1)
  assert.equal(r[0].tries, 2)
})

test('no Bekats, no rides, no twisters, no varrak: only gates and the revive', async () => {
  const { game } = await simulate({ level: 'B1', seconds: 200, seed: 14, profile: { latency: 0.8, accuracy: 1 } })
  assert.equal(game.stations, undefined)
  assert.equal(game.track.stations, undefined)
  assert.equal(game.summary().stations, 0)                  // (the finish body keeps the field)
  for (const fn of ['startRide', 'endRide', 'startKite', 'checkStations', 'arriveStation']) assert.equal(typeof game[fn], 'undefined', fn)
  for (const fn of ['onStation', 'onToken', 'twisterResult']) assert.equal(typeof game.director[fn], 'undefined', fn)
  assert.ok(game.director.outcomes.every(o => o.m === 'b'))
  assert.ok(game.pickups.every(u => u.type !== 'token'))
  assert.equal(game.ride, undefined)
})

test('the recogniser breaks mid-run while the admin switched Whisper off: Listen mode, no server listen', async () => {
  const ref = {}
  let listens = 0
  const { game, events } = await simulate({ level: 'A1', seconds: 40, seed: 15, config: { server_stt: false }, hooks: {
    listen: (lid) => { listens++; ref.g.after(0.3, () => ref.g.director.listenEnded(lid, [], 'retry')) },
  }, onFrame: (g) => { ref.g = g } })
  assert.ok(game.director.listenMode)
  assert.equal(game.director.serverMode, true)
  assert.equal(listens, 1, 'the window is not reopened for the server')
  assert.equal(game.director.clips, 0)
  assert.ok(events.toasts.some(t => t.kind === 'listen' && t.reason === 'server'))
})
