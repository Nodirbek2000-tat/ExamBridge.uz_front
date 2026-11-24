/*
 * TOBY RUN — the speaking moments (RUNNER_PLAN §B3): the word gate (by voice, or Listen mode's three doors)
 * and the revive by voice. Runs on the engine's clock (pausing freezes every step). The world never stops for a
 * moment: Toby keeps running on the ground the whole time.
 *
 * Rules every moment keeps (§B3.1): the mic is open only inside a moment; model lines play before
 * the mic opens (awaited) and never while it is open; one continuous listen per window; an interim
 * match ends it at once; the alternatives the listen resolves with are always judged too.
 * One moment at a time: when a gate's prompt is due while the last gate's moment still runs (a slow server
 * verdict), that one is settled first (settle).
 *
 * The word gate (one every L.gap s of running; the track keeps its run-up clear):
 *   reserve(g)   ≈ 110 m ahead: its word (g.item) — the panel shows the picture; Listen: g.options, g.answer
 *   ask(g)       leadDist(g.item) m ahead (the read time, or the teacher's word for `hear` + the word window
 *                [+3 s server] + 0.3 s): the card (with endsAt and the ring), then the chime and the mic.
 *                Server speech: the world eases to ×0.7 while the window is open (slowWorld).
 *   ok / close   +8 / +4 coins, the doors open, a coin line behind them, the Shovqin blown away, a cheer line;
 *                Toby runs through with his arms up and a short boost. 3 first-try oks in a row → 8 s magnet.
 *                A verdict that comes after the gate (server) still pays.
 *   miss / skip  the doors stay shut: Toby bumps through (no crash, no coins); the teacher says the word right
 *                after the gate; the word comes back 40–80 s later (deck.result). No echo retry.
 *                B2–C1: the Shovqin gives chase. Two missed in a row freeze the speed steps until a pass;
 *                three silent in a row → the mic tip and the Listen-mode offer.
 *   Listen gate  three doors = three choices: the teacher says the word, the door Toby runs through is the answer
 *                (choiceContact); a tap on a choice steers him into its lane (tapChoice → engine.steerTo).
 * Every gate outcome is m: 'b' (the server scores b, s and t).
 *
 * hooks (the page adapts useSpeech / voiceTts / sfx to these):
 *   set(patch)                       React UI state (only on changes): card, revive, toast, hint, listenMode
 *                                    card = { id, mode, pt, text, uz, picture, prompt, choices, options, …,
 *                                             endsAt: engine clock (s) when Toby should reach the gate }
 *   listen(lid, ms, onInterim)       open the mic for ms; onInterim(alts) → true ends the listen
 *                                    the page calls director.listenEnded(lid, alts, error) when it ends
 *   stopListening({ discard })       finishListening() → false when nothing is listening
 *   isListening() · isBusy()         busy = a phrase is still at the server
 *   say(text, voice) → Promise       stopVoice()
 *   sfx(name) · prefetch(items) · finish(summary)
 */
import { judge, tipFor } from './judge.js'
import {
  COINS, GATE, JUDGE_MAX, MAGNET_TIME, READ_TIME, REVIVE_PHRASE, REVIVE_WORD, SERVER_EXTRA, SHOVQIN_ON_MISS, WRONG_HOLD,
  wordWindow,
} from './levels.js'
import { isPass, itemPoints } from './score.js'

export const FATAL = new Set(['not-allowed', 'audio-capture', 'unsupported'])
export const CHEERS = ['Yes!', 'Super!', 'Great!', 'Well done!', 'Wow!', 'Nice!', 'Awesome!', 'Perfect!', 'You did it!',
  'Brilliant!', 'Good job!', 'Amazing!']
const REVIVE_SERVER_EXTRA = 4

/* the Uzbek instruction on the prompt card */
export const INSTRUCTION = {
  hear: 'Eshiting va takrorlang',
  choice: 'Qaysi biri? Ayting!',
  picture: 'Inglizchasini ayting!',
  uz: 'Inglizchasi?',
  definition: 'Qaysi so‘z?',
  opposite: 'Teskarisi?',
  synonym: 'Ma’nodoshi?',
  fill: 'Bo‘sh joyni ayting',
  listen: 'Tinglang va to‘g‘ri eshikka yuguring',
}

/* what the voice says for an item (the clips are fetched ahead) */
const voiceLine = (it) => ({ text: it.kind === 'answer' ? it.prompt : it.text, voice: it.kind === 'word' ? 'teacher' : it.voice || 'narrator' })

export class Director {
  constructor(game, { deck, level, config, hooks, listenMode = false, sttMode = 'browser', hearAlways = false, cheerVoice = 'toby' }) {
    this.game = game
    this.deck = deck
    this.level = level
    this.cfg = config
    this.hooks = hooks
    this.listenMode = !!listenMode
    this.serverMode = sttMode === 'server'
    this.hearAlways = !!hearAlways
    this.cheerVoice = cheerVoice
    this.reserved = null           // the word most recently given to a gate (the scene draws its picture ahead)
    this.m = null
    this.seq = 0
    this.lseq = 0
    this.outcomes = []
    this.points = 0
    this.passes = 0
    this.skipsInRow = 0
    this.missesInRow = 0
    this.streak = 0
    this.clips = 0
    this.balloons = 0              // gate moments asked (the summary's stats.balloons / stats.gates)
    this.settled = 0               // gate moments cut short by the next gate's prompt
    this.revivesUsed = 0
    this.resumeQueue = []
    this.cardState = null
  }

  get ws() { return this.cfg.window_scale || 1 }

  /* ── wiring ─────────────────────────────────────────────────────── */

  /* (the first gate is already on the track, GATE.firstAt m in) */
  start() {}

  /* speech goes to the server from now on (no recogniser, or it broke) — unless the admin switched Whisper off */
  setServerMode(on) {
    this.serverMode = !!on
    if (on && this.cfg.server_stt === false && !this.listenMode) this.toListenMode('server')
  }

  alive(m) { return this.m === m && !this.game.halted && this.game.status === 'running' }

  /* run fn after sec of game time, only while this moment is still the current one */
  later(m, sec, fn) {
    this.game.after(sec, () => {
      if (!this.alive(m)) return
      if (this.game.paused) this.resumeQueue.push(() => this.alive(m) && fn())
      else fn()
    })
  }

  /* a model line, mic closed; resolves true if the moment is still on (and the game not paused) */
  say(m, text, voice) {
    this.hooks.stopListening?.({ discard: true })
    return Promise.resolve(this.hooks.say ? this.hooks.say(text, voice) : null).then(() => new Promise((res) => {
      if (!this.alive(m)) return res(false)
      if (this.game.paused) this.resumeQueue.push(() => res(this.alive(m)))
      else res(true)
    }))
  }

  set(patch) { this.hooks.set?.(patch) }

  sfx(name) { this.hooks.sfx?.(name) }

  prefetch() {
    const next = this.deck.peek(2)
    if (next.length) this.hooks.prefetch?.(next.map(voiceLine))
  }

  pause() {
    const m = this.m
    this.hooks.stopVoice?.()
    if (m && (m.phase === 'open' || m.phase === 'hold')) {
      this.hooks.stopListening?.({ discard: true })
      m.phase = 'paused-open'
    }
  }

  resume() {
    const q = this.resumeQueue
    this.resumeQueue = []
    const m = this.m
    if (m && m.phase === 'paused-open') {
      // the window starts again in full (a pause never costs the learner time)
      this.open(m, m.sec, m.onDone, m.extra)
    }
    for (const fn of q) fn()
  }

  abort() {
    if (this.m) this.hooks.stopListening?.({ discard: true })
    this.m = null
    this.resumeQueue = []
    if (this.cardState) {
      this.cardState = null
      this.set({ card: null })
    }
  }

  /* ── listening ──────────────────────────────────────────────────── */

  begin(type, item, extra = {}) {
    const m = { id: ++this.seq, type, item, tries: 1, phase: 'start', lid: 0, ...extra }
    this.m = m
    return m
  }

  /* open the mic for a window of `sec` seconds (+3 s in server mode) */
  open(m, sec, onDone, extra = SERVER_EXTRA) {
    if (this.serverMode && this.cfg.clips_per_run != null && this.clips >= this.cfg.clips_per_run) {
      this.toListenMode('cap')
      return
    }
    const g = this.game
    m.sec = sec
    m.extra = extra
    m.onDone = onDone
    m.win = sec + (this.serverMode ? extra : 0)
    m.phase = 'open'
    m.openAt = g.clock
    m.deadline = g.clock + m.win
    m.alts = null
    m.best = null
    m.wrongAt = null
    m.wrong = null
    m.wrongR = null
    m.heardAt = null
    m.flushed = false
    m.restarts = 0
    this.sfx('chime')
    this.listenNow(m)
  }

  listenNow(m) {
    m.lid = ++this.lseq
    if (this.serverMode) this.clips++
    this.hooks.stopVoice?.()
    const tail = this.serverMode ? JUDGE_MAX : 0.25
    const ms = Math.max(400, Math.round((m.deadline - this.game.clock + tail) * 1000))
    const lid = m.lid
    this.hooks.listen?.(lid, ms, (alts) => this.heard(lid, alts))
  }

  judgeM(m, alts, final) {
    const it = m.item
    if (m.type === 'revive') return judge(it, alts, { level: this.level, final, as: it.kind === 'word' ? 'word' : 'echo' })
    return judge(it, alts, { level: this.level, final })
  }

  /* interim (browser) or a finished phrase (server) — true ends this listen */
  heard(lid, alts) {
    const m = this.m
    const g = this.game
    if (!m || m.lid !== lid || (m.phase !== 'open' && m.phase !== 'hold') || g.paused || g.halted) return false
    if (!alts || !alts.length) return false
    m.alts = alts
    const final = this.serverMode || m.phase === 'hold'
    const r = this.judgeM(m, alts, final)
    if (r.v === 'ok' || (r.v === 'close' && final)) {
      m.heardAt = m.heardAt ?? g.clock
      if (r.v === 'ok') m.heardAt = g.clock
      this.decide(m, r)
      return true
    }
    if (r.v === 'close') {
      // a live guess that may still improve — keep it, and decide at the end
      if (!m.best || m.best.v !== 'close') m.heardAt = g.clock
      m.best = r
      m.wrongAt = null
      return false
    }
    if (r.v === 'hold') {
      if (m.wrong !== r.wrong) { m.wrongAt = g.clock; m.wrong = r.wrong }
      m.wrongR = r
      return false
    }
    m.wrongAt = null
    m.wrong = null
    if (r.v === 'miss' && (!m.best || m.best.v === 'miss')) m.best = r
    return false
  }

  listenEnded(lid, alts, error) {
    const m = this.m
    const g = this.game
    if (!m || m.lid !== lid || g.paused || g.halted) return
    if (m.phase !== 'open' && m.phase !== 'hold') return
    if (error && FATAL.has(error)) { this.toListenMode('mic', error); return }
    if (error === 'limit') { this.toListenMode('limit'); return }
    if (error === 'retry') {
      // the browser's recogniser broke and the server takes over: this window starts again, no penalty
      this.setServerMode(true)
      if (this.listenMode) return
      this.set({ hint: 'Qaytadan ayting' })
      this.open(m, m.sec, m.onDone, m.extra)
      return
    }
    if (alts && alts.length) {
      m.alts = alts
      const r = this.judgeM(m, alts, true)
      if (r.v === 'ok' || r.v === 'close') {
        if (r.v === 'ok' || !m.heardAt) m.heardAt = g.clock
        this.decide(m, r)
        return
      }
      if (m.best?.v === 'close') { this.decide(m, m.best); return }
      if (r.v === 'miss' && m.wrongAt != null) { this.decide(m, r); return }
      if (r.v === 'miss') m.best = r
    }
    if (m.phase === 'hold') { this.decideEnd(m); return }
    if (m.deadline - g.clock > 0.7 && m.restarts < 12) {
      m.restarts++
      this.later(m, 0.12, () => {
        if (m.phase === 'open' && !this.hooks.isListening?.()) this.listenNow(m)
      })
    }
    // otherwise time is up: update() decides at the deadline
  }

  /* every frame */
  update() {
    const m = this.m
    if (!m) return
    const t = this.game.clock
    if (m.phase === 'open') {
      if (m.wrongAt != null && t - m.wrongAt >= WRONG_HOLD) {
        // a live guess naming another option that stayed: it was said
        this.decide(m, { ...m.wrongR, v: 'miss' })
      } else if (t >= m.deadline) {
        if (this.serverMode || this.hooks.isBusy?.()) this.hold(m)
        else this.decideEnd(m)
      }
    } else if (m.phase === 'hold') {
      if (!m.flushed && !this.hooks.isBusy?.()) {
        m.flushed = true
        if (!this.hooks.finishListening?.()) this.decideEnd(m)
      } else if (t - m.holdAt >= JUDGE_MAX) {
        this.hooks.stopListening?.({ discard: true })
        this.decide(m, m.best?.v === 'close' ? m.best : { v: 'skip', heard: '', timeout: true })
      }
    }
  }

  /* server mode, time is up: the last words may still be at Whisper — wait for them (≤ 6 s) */
  hold(m) {
    m.phase = 'hold'
    m.holdAt = this.game.clock
    m.flushed = false
    this.view(m, 'hold')
  }

  decideEnd(m) {
    let r = m.best?.v === 'close' ? m.best : null
    if (!r && m.alts && m.alts.length) r = this.judgeM(m, m.alts, true)
    if (!r || r.v === 'none' || r.v === 'hold') r = m.best || null
    this.decide(m, r && r.v !== 'none' && r.v !== 'hold' ? r : { v: 'skip', heard: '' })
  }

  decide(m, r) {
    if (m.phase !== 'open' && m.phase !== 'hold') return
    m.phase = 'judged'
    this.hooks.stopListening?.({ discard: true })
    const v = r.v === 'ok' || r.v === 'close' ? r.v : r.v === 'skip' ? 'skip' : 'miss'
    m.onDone?.({ ...r, v })
  }

  /* the revive card's bar: how much of the mic window is left */
  barFrac() {
    const m = this.m
    if (!m) return -1
    if (m.phase === 'open') return Math.max(0, (m.deadline - this.game.clock) / m.win)
    if (m.phase === 'hold') return 0
    return -1
  }

  /* the gate card's ring: how much of the way to the gate is left (1 → 0), or −1 */
  ringFrac() {
    const m = this.m
    if (!m || m.type !== 'gate' || m.g.used) return -1
    const f = (m.g.s - this.game.dist) / m.span
    return f < 0 ? 0 : f > 1 ? 1 : f
  }

  /* one outcome for the server (and the results screen) */
  record(m, v, r, { mm = 'b', tries = m.tries, ms = null } = {}) {
    const it = m.item
    const o = {
      k: it.k, id: it.id, kind: it.kind, pt: m.listen ? 'listen' : it.pt || it.kind, v, tries, ms,
      heard: String(r?.heard || '').slice(0, 80), m: mm, n: it.n || 1, text: it.text, uz: it.uz || '',
      picture: it.picture || '', voice: it.kind === 'word' ? 'teacher' : it.voice || 'narrator',
      prompt: it.prompt || '', as: it.as || '', score: r?.score ?? null, uid: it.uid,
    }
    this.outcomes.push(o)
    // a starter-deck item is never posted, so it scores only when the whole run is offline (keeps HUD = server)
    if (it.k === 'local' && !this.deck?.offline) return o
    this.points += itemPoints(o, { level: this.level, stt: this.serverMode ? 'server' : 'browser', mode: this.listenMode ? 'listen' : 'voice', windowScale: this.ws })
    if (isPass(o)) this.passes++
    return o
  }

  msOf(m) {
    return m.heardAt != null && m.openAt != null ? Math.max(0, Math.round((m.heardAt - m.openAt) * 1000)) : null
  }

  /* ── the word gate ──────────────────────────────────────────────── */

  /* the world's pace while a voice gate's window is open: ×0.7 with server speech */
  paceK() { return this.serverMode && !this.listenMode ? GATE.slowServer : 1 }

  /* server speech: the world eases to ×0.7 while a gate's mic window is open (until Toby reaches the gate) */
  slowWorld() {
    const m = this.m
    return !!m && this.serverMode && m.type === 'gate' && !m.listen && !m.g.used && (m.phase === 'open' || m.phase === 'hold')
  }

  /* from a gate's prompt to the gate, metres at speed v: the read time at full speed (a `hear` word: the
     teacher says it first), then the word window (+3 s server) + pad at the window's pace (×0.7 server);
     a Listen gate: the teacher's word and the time to run into its door.
     No item yet: a one-word `hear` (the track keeps this much clear before every gate) */
  leadDist(item = null, v = this.game.baseSpeed()) {
    const [read, talk] = this.leadParts(item)
    return v * (read + talk * this.paceK())
  }

  /* … the same in seconds: [read, talk] */
  leadParts(item = null) {
    if (this.listenMode) return [GATE.listenLead, 0]
    const hear = !item || item.pt === 'hear' || this.hearAlways
    const read = hear ? GATE.tts + READ_TIME.hear : READ_TIME[item.pt] ?? 0.5
    return [read, wordWindow(item?.n || 1, this.level, this.ws) + (this.serverMode ? SERVER_EXTRA : 0) + GATE.pad]
  }

  /* metres ahead a gate gets its word (so the panel can show its picture early) */
  reserveDist() {
    const v = this.game.baseSpeed()
    return Math.max(GATE.reserve, this.leadDist(null, v) + v)
  }

  /* a gate came into view: its word now (the panel shows the picture; a Listen gate gets its three doors) */
  reserve(g) {
    if (!this.deck || g.item) return g.item || null
    const it = this.deck.nextBalloon(this.game.clock, { words: this.listenMode })
    if (!it) return null
    g.item = it
    this.reserved = it
    if (this.listenMode) this.doors(g)
    this.hooks.prefetch?.([voiceLine(it)])
    return it
  }

  /* a Listen gate: three doors, one choice each (the word and two others from this deck) */
  doors(g) {
    const opts = this.deck.optionsFor(g.item).slice(0, 3)
    while (opts.length < 3) opts.push({ ...opts[0] })      // a tiny bank: the word on more than one door
    g.listen = true
    g.options = opts
    g.answer = opts.findIndex(o => o.text === g.item.text)
  }

  /* the prompt is due: the card, then (hear) the teacher's word, then the chime and the mic */
  ask(g) {
    g.asked = true
    if (this.m) this.settle(this.m)
    if (this.m || !g.item) return
    const game = this.game
    const m = this.begin('gate', g.item, { g, listen: this.listenMode })
    m.span = Math.max(1, g.s - game.dist)
    // when Toby should be there: the planned lead, stretched or shrunk to how far the gate really is
    const [read, talk] = this.leadParts(g.item)
    m.endsAt = game.clock + (read + talk) * Math.min(2, m.span / Math.max(1, this.leadDist(g.item)))
    this.balloons++
    this.prefetch()
    if (m.listen) this.listenGate(m)
    else this.introGate(m)
  }

  /* the next gate's prompt is due while this gate's moment still runs: it ends now (never two at once) */
  settle(m) {
    if (m.type !== 'gate') return
    this.settled++
    m.settling = true
    if (m.phase === 'open' || m.phase === 'hold') this.decide(m, m.best?.v === 'close' ? m.best : { v: 'skip', heard: '', timeout: true })
    this.finishGate(m)
  }

  card(m, mode, extra = {}) {
    const it = m.item
    const c = {
      id: `${m.id}`, mid: m.id, type: m.type, mode, pt: it.pt, text: it.text, uz: it.uz || '', picture: it.picture || '',
      prompt: it.prompt || '', answer: it.answer || '', choices: it.choices || null, tries: m.tries,
      instruction: INSTRUCTION[m.listen ? 'listen' : it.pt] || INSTRUCTION.picture,
      hint: this.level === 'A1' && (it.pt === 'picture' || it.pt === 'choice') ? it.uz || '' : '',
      reveal: it.pt === 'hear' || it.pt === 'choice' || mode === 'ok' || mode === 'close' || mode === 'miss' || mode === 'skip',
      win: m.win || 0,
      endsAt: m.endsAt ?? null,
      ...extra,
    }
    this.cardState = c
    this.set({ card: c })
  }

  view(m, mode, extra) {
    if (m.type === 'revive') this.reviveUi(m, mode, extra)
    else this.card(m, mode, extra)
  }

  introGate(m) {
    const it = m.item
    const hear = it.pt === 'hear' || this.hearAlways
    this.card(m, 'intro')
    if (hear) {
      this.say(m, it.text, 'teacher').then(ok => { if (ok) this.later(m, READ_TIME.hear, () => this.openGate(m)) })
    } else {
      this.later(m, READ_TIME[it.pt] ?? 0.5, () => this.openGate(m))
    }
  }

  openGate(m) {
    if (this.m !== m || m.listen) return            // (it became a Listen gate meanwhile)
    const it = m.item
    this.open(m, wordWindow(it.n || 1, this.level, this.ws), (r) => this.gateResult(m, r))
    if (this.m === m && m.phase === 'open') this.card(m, 'open')
  }

  gateResult(m, r) {
    const it = m.item
    const v = r.v
    if (v === 'ok' || v === 'close') {
      const o = this.record(m, v, r, { ms: this.msOf(m) })
      this.passed(m, v)
      this.card(m, v, {
        words: r.words, heard: r.heard, coins: v === 'ok' ? COINS.gate : COINS.close,
        points: itemPoints(o, { level: this.level, stt: this.serverMode ? 'server' : 'browser', windowScale: this.ws }),
      })
      this.hooks.say?.(CHEERS[(this.balloons * 7 + this.outcomes.length) % CHEERS.length], this.cheerVoice)
      this.later(m, 1.1, () => this.finishGate(m))
      return
    }
    const skip = v === 'skip'
    this.record(m, skip ? 'skip' : 'miss', r)
    this.missed(m, skip)
    this.card(m, skip ? 'skip' : 'miss', {
      words: r.words, heard: r.heard, tip: skip ? '' : tipFor(it.kind === 'fill' ? it.answer : it.text, r.heard)?.text || '',
    })
    // the teacher says the word right after the gate (at once when Toby is already through)
    if (m.settling) return
    if (m.g.used) this.sayWord(m)
    else m.sayAfter = true
  }

  /* a pass (by voice or through the right door): coins, the doors, Shovqin gone, the magnet streak */
  passed(m, v) {
    const g = this.game
    g.addCoins(v === 'ok' ? COINS.gate : COINS.close)
    g.gatePassed(m.g)
    g.blowShovqin()
    this.sfx(v === 'ok' ? 'ok' : 'close')
    this.skipsInRow = 0
    this.missesInRow = 0
    g.rampFrozen = false
    if (v === 'ok') {
      this.streak++
      if (this.streak >= 3) { this.streak = 0; g.power('magnet', MAGNET_TIME); this.set({ toast: { kind: 'magnet', id: g.clock } }) }
    } else this.streak = 0
    this.deck.result(m.item, v, g.clock)
  }

  /* a miss or silence: nothing lost at A1–B1 (B2–C1: the Shovqin gives chase); two in a row hold the speed
     steps; three silent in a row bring the mic tip with the Listen-mode offer */
  missed(m, skip) {
    const g = this.game
    this.sfx('miss')
    this.streak = 0
    this.deck.result(m.item, skip ? 'skip' : 'miss', g.clock)
    if (++this.missesInRow >= 2) g.rampFrozen = true
    if (SHOVQIN_ON_MISS.includes(this.level)) g.chase()
    if (!skip) { this.skipsInRow = 0; return }
    if (++this.skipsInRow >= 3) {
      this.skipsInRow = 0
      this.set({ toast: { kind: 'mic-tip', id: g.clock, offerListen: !this.listenMode } })
    }
  }

  /* the teacher says the word (once), then the moment ends */
  sayWord(m) {
    if (m.said) return
    m.said = true
    this.say(m, m.item.text, 'teacher').then(ok => { if (ok) this.later(m, 0.4, () => this.finishGate(m)) })
  }

  /* Toby reaches a gate */
  onGate(g) {
    const m = this.m
    if (!m || m.type !== 'gate' || m.g !== g) return
    if (m.listen) { this.choiceContact(g.lane); return }
    if (m.sayAfter) this.sayWord(m)
  }

  finishGate(m) {
    if (this.m !== m) return
    this.m = null
    this.cardState = null
    this.set({ card: null })
  }

  /* Listen gate: the teacher says the word, Toby runs into the door with its picture */
  listenGate(m) {
    const gate = m.g
    if (!gate.options) this.doors(gate)
    m.listen = true
    m.options = gate.options
    this.card(m, 'listen', { options: m.options, reveal: false })
    this.say(m, m.item.text, 'teacher')
  }

  /* Toby ran through a Listen gate's door in `lane` */
  choiceContact(lane) {
    const m = this.m
    if (!m || !m.options || m.done) return
    m.done = true
    m.phase = 'judged'
    const pick = m.options[lane]
    const v = pick && pick.text === m.item.text ? 'ok' : 'miss'
    this.record(m, v, { heard: pick?.text || '' })
    if (v === 'ok') this.passed(m, 'ok')
    else this.missed(m, false)
    this.card(m, v, { options: m.options, picked: lane, reveal: true, coins: v === 'ok' ? COINS.gate : 0 })
    if (v === 'miss') this.sayWord(m)
    else this.later(m, 0.9, () => this.finishGate(m))
  }

  /* a tap on a choice: at a Listen gate Toby runs into that door's lane; on the revive card it is the answer */
  tapChoice(i) {
    const m = this.m
    if (!m || !m.options) return
    if (m.type === 'gate') { if (!m.done) this.game.steerTo(i) } else if (m.type === 'revive') this.pickOption(m, i)
  }

  /* ── revive by voice (§B3.5) ────────────────────────────────────── */

  onCrash() {
    if (this.cfg.revive_voice === false || this.revivesUsed >= 2 || !this.deck) return false
    const item = this.deck.reviveItem(this.revivesUsed)
    if (!item) return false
    if (this.m) this.abort()
    const m = this.begin('revive', item, { nth: this.revivesUsed })
    this.reviveUi(m, 'intro')
    this.later(m, 0.4, () => {
      if (this.listenMode) {
        m.listen = true
        m.options = this.deck.optionsFor(item).map(o => ({ ...o, target: o.text === item.text }))
        this.reviveUi(m, 'listen', { options: m.options })
        this.say(m, item.text, 'teacher')
        return
      }
      this.say(m, item.text, item.kind === 'word' ? 'teacher' : item.voice || 'narrator').then(ok => {
        if (!ok) return
        this.later(m, 0.2, () => {
          const sec = item.kind === 'word' ? REVIVE_WORD : REVIVE_PHRASE
          this.open(m, sec, (r) => this.reviveResult(m, r), REVIVE_SERVER_EXTRA)
          if (this.m === m && m.phase === 'open') this.reviveUi(m, 'open')
        })
      })
    })
    return true
  }

  reviveUi(m, mode, extra = {}) {
    const it = m.item
    this.set({
      revive: {
        id: `${m.id}-${mode}`, mode, nth: m.nth, text: it.text, uz: it.uz || '', picture: it.picture || '',
        kind: it.kind, win: m.win || 0, ...extra,
      },
    })
  }

  /* Listen mode on the revive card: a tap is the answer */
  pickOption(m, i) {
    if (m.picked != null) return
    const pick = m.options[i]
    if (!pick) return
    m.picked = i
    const ok = pick.target === true || pick.text === m.item.text
    this.reviveResult(m, { v: ok ? 'ok' : 'miss', heard: pick.text })
  }

  reviveResult(m, r) {
    const g = this.game
    if (r.v === 'ok' || r.v === 'close') {
      this.record(m, r.v, r, { mm: 'r', tries: 2 })
      this.revivesUsed++
      this.sfx('revive')
      this.reviveUi(m, 'ok', { words: r.words, heard: r.heard })
      this.later(m, 0.8, () => {
        this.m = null
        this.set({ revive: null })
        g.revive()
      })
      return
    }
    if (r.v !== 'skip') this.record(m, 'miss', r, { mm: 'r', tries: 2 })
    this.reviveUi(m, 'fail', { words: r.words, heard: r.heard })
    this.sfx('miss')
    this.later(m, 1.6, () => this.endRun())
  }

  /* "Tugatish" on the revive card */
  skipRevive() {
    const m = this.m
    if (!m || m.type !== 'revive') return
    this.hooks.stopListening?.({ discard: true })
    this.endRun()
  }

  endRun() {
    this.m = null
    this.set({ revive: null })
    this.game.gameOver('crash')
  }

  /* ── Listen mode (§B3.8) ────────────────────────────────────────── */

  toListenMode(reason, error = '') {
    if (this.listenMode) return
    this.listenMode = true
    this.hooks.stopListening?.({ discard: true })
    this.set({ listenMode: true, toast: { kind: 'listen', reason, error, id: this.game.clock } })
    // the gates already given a word get their three doors
    for (const gt of this.game.gates) if (!gt.used && gt.item && !gt.options) this.doors(gt)
    const m = this.m
    if (!m) return
    if (m.type === 'gate') {
      if (m.phase === 'judged' || m.done) return          // the verdict is in: the moment ends as it is
      if (m.g.used) { m.phase = 'judged'; this.finishGate(m); return }
      // this gate becomes a Listen one
      m.phase = 'start'
      this.listenGate(m)
    } else if (m.type === 'revive') {
      m.phase = 'start'
      m.listen = true
      m.options = this.deck.optionsFor(m.item).map(o => ({ ...o, target: o.text === m.item.text }))
      this.reviveUi(m, 'listen', { options: m.options })
      this.say(m, m.item.text, 'teacher')
    }
  }

  /* the learner picked Listen mode themselves (after the mic tip, or in the pause sheet) */
  chooseListenMode() { this.toListenMode('choice') }
}
