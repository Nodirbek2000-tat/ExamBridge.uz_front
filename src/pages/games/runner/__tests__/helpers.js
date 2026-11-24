/* Shared bits for the runner's node tests: a deck from the sample bank and a whole simulated run. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { RunnerEngine } from '../engine/engine.js'
import { Deck } from '../engine/deck.js'
import { Autopilot, simHooks } from '../engine/autopilot.js'

const BANK = fileURLToPath(new URL('../../../../../../games_import_samples/runner_bank_a1a2.json', import.meta.url))

export function bankItems() {
  const bank = JSON.parse(readFileSync(BANK, 'utf8'))
  const items = []
  bank.words.forEach((w, i) => {
    const pt = ['hear', 'choice', 'picture', 'uz'][i % 4]
    items.push({ k: 'w', id: i + 1, kind: 'word', pt, text: w.word, uz: w.uz || '', picture: w.picture || '', say_also: w.say_also || [], voice: 'teacher', box: null })
  })
  bank.phrases.forEach((p, i) => {
    const it = { k: 'p', id: 1000 + i, kind: p.kind, text: p.text || '', uz: p.uz || '', voice: p.voice || 'narrator', box: null }
    if (p.kind === 'answer') Object.assign(it, { prompt: p.prompt, accept: p.accept, min_words: p.min_words || 0 })
    items.push(it)
  })
  return items
}

let cached = null
export const ITEMS = () => (cached || (cached = bankItems()))

/* a deck like the server's: 28 words + 10 phrases */
export function deckItems(offset = 0) {
  const all = ITEMS()
  const words = all.filter(i => i.kind === 'word')
  const phrases = all.filter(i => i.kind !== 'word')
  const w = []
  for (let i = 0; i < 28; i++) w.push(words[(offset + i * 5) % words.length])
  const p = []
  for (let i = 0; i < 10; i++) p.push(phrases[(offset + i * 3) % phrases.length])
  return [...w, ...p]
}

/*
 * Run a whole game for `seconds` of game time with the autopilot and a fake recogniser.
 * → { game, hooks, events }
 *   events.gates    every gate Toby reached: { t, run, s, state, asked, lane, text (its word), listen, answer }
 *   events.moments  every speaking moment: { type, start, end, gate (its s) } — end null while still on
 *   events.crashes  crashes offered a revive · events.toasts every toast the page got
 */
export async function simulate({ level = 'A1', seconds = 180, seed = 1, profile = {}, config = {}, listenMode = false, answer = false, dt = 1 / 60, onFrame, hooks: extra = {} } = {}) {
  const ref = { current: null }
  const events = { gates: [], moments: [], crashes: 0, toasts: [] }
  const userSet = extra.set
  const hooks = simHooks(ref, { seed, ...profile }, { ...extra, set: (p) => { if (p.toast) events.toasts.push(p.toast); userSet?.(p) } })
  const deck = new Deck(deckItems(seed), { level, seed, starter: ITEMS().slice(0, 60) })
  const game = new RunnerEngine({ level, deck, config, hooks, seed, sttMode: profile.server ? 'server' : 'browser', listenMode })
  ref.current = game
  game.auto = new Autopilot({ answer })
  const d = game.director
  const origPass = game.passGate.bind(game)
  game.passGate = (g) => {
    origPass(g)
    events.gates.push({ t: game.clock, run: game.runT, s: g.s, state: g.state, asked: g.asked, lane: g.lane, text: g.item?.text || '', listen: g.listen, answer: g.answer, gate: g })
  }
  const origCrash = d.onCrash.bind(d)
  d.onCrash = () => { events.crashes++; return origCrash() }
  let cur = null
  game.start()
  const frames = Math.round(seconds / dt)
  for (let i = 0; i < frames && game.status !== 'over'; i++) {
    game.step(dt)
    if (d.m !== cur) {
      if (cur) events.moments[events.moments.length - 1].end = game.clock
      cur = d.m
      if (cur) events.moments.push({ type: cur.type, start: game.clock, end: null, gate: cur.g ? cur.g.s : null })
    }
    if (onFrame) onFrame(game, i)
    // let promise continuations (say → open the mic) run between frames
    await null
    await null
    await null
  }
  return { game, hooks, events }
}
