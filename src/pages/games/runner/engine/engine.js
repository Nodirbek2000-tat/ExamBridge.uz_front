/*
 * TOBY RUN — the engine (RUNNER_PLAN §B9.2): its own clock, Toby's state machine, physics, collisions,
 * coins, power-ups, Shovqin, the word gates, crash and revive. The world never stops except on a crash,
 * and Toby never leaves the ground (no balloon rides, no Bekat stops).
 * No React, no three.js, no network — pure JS (node --test runs whole games with it).
 *
 *   const game = new RunnerEngine({ level, deck, config, hooks, ui, seed, sttMode, reduced, calm, listenMode })
 *   game.start()             3-2-1, then run          game.step(dt)   every frame (renderer / CardMode / tests)
 *   game.input('left' | 'right' | 'jump' | 'roll')    game.steerTo(lane)  (a tap on a Listen choice)
 *   game.pause() / resume() / quit() / halt()
 *
 * The renderer reads: player { lane, x, y, z, state, t, shield, roll, air, cheerT }, obstacles, coins (typed arrays),
 * pickups, gates, shovqin { on, k, puff }, biome { key, next, blend }, speed, speedFrac, dist, status,
 * phase, paused, clock, powers, fx, and track.biomeMarks (see track.js).
 *   phase       run | resume (speeding up again after a revive) | crash | revive
 *   speed       m/s now: the level's ramp × slow-downs × the pass boost — never above speedTop (0 when stopped)
 *   speedFrac   0..1: speed between speedStart (the level's start speed, or slower) and speedTop (its cap);
 *               both m/s × speed_scale × calm × reduced motion, fixed for the run
 *   gates[i]    a word gate: an arch across all three lanes at track position s (m), with doors
 *     item        its word, picked ≈ 110 m ahead (the panel shows item.picture when item.pt is picture/choice/hear
 *                 and the gate is not a Listen one)
 *     state       'wait' → 'open'  the word was said: the doors swing open (before Toby, or as he runs through)
 *                        → 'bump'  no word (a miss, silence, or not yet): Toby bumps them open — no crash
 *     open        0..1, eases to 1 over GATE_SWING s once state leaves 'wait'      at: clock when it left 'wait'
 *     listen      a Listen gate: three doors = three choices, options[lane] = { text, picture, uz };
 *                 answer = the right door's lane; the door Toby runs through is his answer
 *     lane        the lane Toby went through (−1 before)    used: Toby is past it    won: the word was said
 *   fx          clock stamps for effects: coinT landT hitT puffT powerT, gateT (through open doors), bumpT
 *   biome       key: the place at dist; next/blend: the next mark's place, 0 → 1 over its last BIOME_BLEND m
 * Speech moments live in director.js; the page talks to both through `hooks` (see director.js).
 * Per-frame numbers (score, coins, distance, the revive bar, the gate card's ring) go straight into `ui` DOM refs.
 */
import { seeded } from '../../../../games/three/random.js'
import { Director } from './director.js'
import {
  LANE_X, SUBSTEP, act, groundAt, moveObstacles, newPlayer, solidHit, stepPlayer,
} from './physics.js'
import { BIOME_BLEND, BIOMES, Track, VIEW } from './track.js'
import {
  CALM_SPEED, CRASH_BACK, DEFAULT_CONFIG, GATE, LEVELS, RAMP_S, REDUCED_SPEED, REVIVE, SHOVQIN_TIME, STEP_EASE,
  STEP_EVERY, capSpeed, speedAt, stepAt,
} from './levels.js'
import { liveScore } from './score.js'

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const NEAR_BACK = 2
const NEAR_AHEAD = 18
const GATE_SWING = 0.25            // s: a word gate's doors swing open
const CHEER_T = 0.9                // s: arms up after running through open doors

export class RunnerEngine {
  constructor({
    level = 'A1', deck = null, config = {}, hooks = {}, ui = {}, seed = 1, sttMode = 'browser', reduced = false,
    calm = false, listenMode = false, upgrades = {}, outfit = '', hearAlways = false, noWorld = false, attract = false,
    carpet = 'carpet-klassik', runner = 'toby', startBiome = 0,
  } = {}) {
    this.level = LEVELS[level] ? level : 'A1'
    this.cfg = { ...DEFAULT_CONFIG, ...(config || {}) }
    this.hooks = hooks
    this.ui = ui
    this.seed = seed
    this.reduced = reduced
    this.calm = calm
    this.outfit = outfit
    this.carpet = carpet || ''
    this.runner = runner || 'toby'
    this.upgrades = upgrades || {}
    this.noWorld = noWorld
    this.attract = attract
    this.rng = seeded((seed * 7 + 13) >>> 0)

    this.clock = 0
    this.worldT = 0
    this.runT = 0                  // seconds of running
    this.rampT = 0                 // the speed ramp's clock: running time, − CRASH_BACK per crash, held while frozen
    this.rampFrozen = false        // two missed gates in a row: no new stage-2 step until the next pass
    this.lastStep = 0
    this.playStart = 0
    this.status = 'ready'          // ready | countdown | running | over
    this.phase = 'run'             // run | resume | crash | revive
    this.paused = false
    this.halted = false
    this.timers = []

    this.dist = 0
    this.speed = 0
    this.speedK = 1                // server-window / bump / crash / resume multiplier, eased
    this.boostK = 1                // the pass boost, eased
    this.boostUntil = -9
    // the run's speed range (m/s) for speedFrac: the top speed is the level's cap (the server's vmax)
    const speedScale = this.cfg.speed_scale || 1
    this.speedStart = speedAt(this.level, 0, { speedScale, calm, reduced })
    this.speedTop = capSpeed(this.level, speedScale) * (calm ? CALM_SPEED : 1) * (reduced ? REDUCED_SPEED : 1)
    this.track = new Track({
      seed, level: this.level, speedScale, calm, noObstacles: noWorld, firstGate: attract ? null : GATE.firstAt,
      gapScale: this.cfg.balloon_gap_scale || 1, biome: attract ? 1 : startBiome,
    })
    this.obstacles = this.track.obstacles
    this.coins = this.track.coins
    this.pickups = this.track.pickups
    this.gates = this.track.gates
    this.near = []
    this.nNear = 0

    const p = newPlayer(1)
    Object.assign(p, { z: 0, state: 'idle', t: 0, shield: 0, stumbleT: 0, cheerT: -9 })
    this.player = p
    this.shovqin = { on: false, k: 0, until: 0, puff: -9 }
    this.biome = { key: BIOMES[0], next: BIOMES[0], blend: 0 }
    this.updateBiome()             // (the start place: bozor in attract mode)
    this.powers = { magnet: 0, x2: 0, gilam: 0 }
    this.coinsGot = 0
    this.revives = 0
    this.crashT = 0
    this.over = null
    this.fx = { coinT: -9, landT: -9, hitT: -9, puffT: -9, powerT: -9, gateT: -9, bumpT: -9 }
    this.hud = { score: -1, coins: -1, dist: -1, bar: -1, ring: -1, ringEl: null }
    this.last = { phase: '', powers: -1 }
    this.auto = null
    this.sttMode = sttMode
    this.director = noWorld && attract ? null : new Director(this, {
      deck, level: this.level, config: this.cfg, hooks, listenMode, sttMode, hearAlways,
      cheerVoice: runner === 'lola' ? 'girl' : runner === 'bek' ? 'boy' : 'toby',
    })
    this.track.ensure(0, this.speedStart, this.leadMetres(this.speedStart))
  }

  /* ── public API ─────────────────────────────────────────────────── */

  get listenMode() { return !!this.director?.listenMode }

  /* 0 at the start speed (or slower, or stopped) … 1 at the top speed — for the FOV kick and speed lines */
  get speedFrac() {
    const span = this.speedTop - this.speedStart
    return span > 0 ? clamp((this.speed - this.speedStart) / span) : 0
  }

  start() {
    if (this.status !== 'ready' || this.halted) return
    this.status = 'countdown'
    this.countT = 3
    this.set({ phase: 'countdown', count: 3 })
    this.sfx('count')
  }

  input(a) {
    if (this.halted || this.paused || this.status !== 'running') return false
    if (this.phase !== 'run' && this.phase !== 'resume') return false
    const did = act(this.player, a)
    if (did) this.sfx(a === 'jump' ? 'jump' : a === 'roll' ? 'roll' : 'swoosh')
    return did
  }

  /* a tap on a Listen choice: Toby runs into that door's lane (across two lanes at once if need be) */
  steerTo(lane) {
    const p = this.player
    if (this.halted || this.paused || this.status !== 'running' || (this.phase !== 'run' && this.phase !== 'resume')) return false
    if (lane === p.lane || lane < 0 || lane > 2) return false
    p.prevLane = p.lane
    p.lane = lane
    p.fromX = p.x
    p.laneT = 0
    this.sfx('swoosh')
    return true
  }

  /* no WebGL any more (CardMode): the run goes on without obstacles, the gates keep coming */
  toCardMode() {
    if (this.noWorld) return
    this.noWorld = true
    this.track.noObstacles = true
    for (const o of this.obstacles) this.track.pool.push(o)
    this.obstacles.length = 0
    this.nNear = 0
  }

  pause() {
    if (this.paused || this.halted || this.status === 'over' || this.status === 'ready') return
    this.paused = true
    this.director?.pause()
    this.set({ paused: true, pauseInfo: { biome: this.biome.key, meters: this.meters() } })
  }

  resume() {
    if (!this.paused || this.halted) return
    this.paused = false
    this.set({ paused: false })
    this.director?.resume()
  }

  quit() {
    if (this.status === 'over' || this.halted) return
    this.paused = false
    this.set({ paused: false })
    this.director?.abort()
    this.gameOver('quit')
  }

  halt() {
    this.halted = true
    this.director?.abort()
  }

  after(sec, fn) { this.timers.push({ at: this.clock + sec, fn }) }

  /* ── frame ──────────────────────────────────────────────────────── */

  step(dt) {
    if (this.halted) return false
    if (this.paused) return false
    dt = Math.min(Math.max(dt || 0, 0), 0.05)
    this.clock += dt
    if (this.status === 'ready') {
      this.player.t += dt
      this.player.state = 'idle'
      return true
    }
    if (this.status === 'countdown') {
      this.player.t += dt
      const before = Math.ceil(this.countT)
      this.countT -= dt
      if (this.countT <= 0) {
        this.status = 'running'
        this.phase = 'run'
        this.playStart = this.clock
        this.set({ phase: 'running', count: 'GO' })
        this.after(0.6, () => this.set({ count: null }))
        this.sfx('go')
        this.director?.start()
      } else if (Math.ceil(this.countT) !== before) {
        this.set({ count: Math.ceil(this.countT) })
        this.sfx('count')
      }
      this.runTimers()
      return true
    }
    if (this.status === 'running') {
      const n = Math.max(1, Math.ceil(dt / SUBSTEP - 1e-6))
      const h = dt / n
      for (let i = 0; i < n && this.status === 'running' && !this.halted; i++) {
        this.auto?.update(this, h)
        this.tick(h)
      }
    }
    this.runTimers()
    if (this.status === 'running') this.director?.update()
    this.writeHud()
    return true
  }

  runTimers() {
    if (!this.timers.length) return
    const due = []
    let w = 0
    for (let i = 0; i < this.timers.length; i++) {
      const tm = this.timers[i]
      if (tm.at <= this.clock) due.push(tm)
      else this.timers[w++] = tm
    }
    this.timers.length = w
    if (!due.length) return
    due.sort((a, b) => a.at - b.at)
    for (const tm of due) {
      if (this.halted) return
      tm.fn()
    }
  }

  baseSpeed() {
    return speedAt(this.level, this.rampT, { speedScale: this.cfg.speed_scale || 1, calm: this.calm, reduced: this.reduced })
  }

  /* metres from a gate's prompt to the gate at speed v (the track keeps that much clear before every gate) */
  leadMetres(v = this.baseSpeed()) {
    return this.director ? this.director.leadDist(null, v) : 0
  }

  tick(h) {
    const p = this.player
    // speed: the level's ramp × what is happening now × the pass boost, never above the top speed
    let k = this.speedK
    if (this.phase === 'run') {
      const goal = this.director?.slowWorld() ? GATE.slowServer : 1
      k += (goal - k) * Math.min(1, (h / GATE.ease) * 2.2)
    } else if (this.phase === 'resume') {
      k = Math.min(1, k + h / REVIVE.resume)
      if (k >= 1) this.phase = 'run'
    } else if (this.phase === 'crash') {
      this.crashT += h
      k = Math.max(0, 0.25 * (1 - this.crashT / REVIVE.slowmo))
    } else k = 0                                   // revive: the world waits for the word
    this.speedK = k
    this.boostK += ((this.clock < this.boostUntil ? GATE.boost : 1) - this.boostK) * Math.min(1, h * 8)
    const base = this.baseSpeed()
    this.speed = Math.min(base * k * this.boostK, this.speedTop)
    const moving = this.speed > 0
    if (moving) this.worldT += h
    if (this.phase === 'run') {
      this.runT += h
      this.rampTick(h)
    }

    const sPrev = this.dist
    this.dist += this.speed * h
    const dist = this.dist
    this.track.ensure(dist, base, this.leadMetres(base))
    if (moving) moveObstacles(this.obstacles, this.obstacles.length, dist, h)
    this.nNear = this.track.near(dist - NEAR_BACK, dist + NEAR_AHEAD, this.near)

    p.t += h
    if (p.shield > 0) p.shield = Math.max(0, p.shield - h)
    if (p.stumbleT > 0) p.stumbleT = Math.max(0, p.stumbleT - h)

    if (this.phase === 'run' || this.phase === 'resume') {
      const shielded = p.shield > 0
      const hit = stepPlayer(p, h, this.near, this.nNear, sPrev, dist, shielded)
      if (shielded) this.ghostOverlaps()
      if (hit === 2) this.hitFront()
      else if (hit === 1) this.stumble()
      else this.countMoves(h)
    } else if (this.phase === 'crash') {
      if (this.crashT >= REVIVE.slowmo) this.afterCrash()
    }

    this.collect()
    this.checkGates(h)
    this.updateShovqin(h)
    this.updatePowers()
    this.updateBiome()
    this.updateState()
    if (this.coins.head % 16 === 0 || dist - (this._recycledAt || 0) > 20) {
      this._recycledAt = dist
      this.track.recycle(dist)
      this.pickups = this.track.pickups
    }
  }

  /* the ramp clock: stage 1 eases on; in stage 2 a step that has begun may finish easing, but while frozen
     (two missed gates in a row) no new one begins. Each new step: "Tezroq!" */
  rampTick(h) {
    let t = this.rampT + h
    if (this.rampFrozen && t > RAMP_S) {
      const n = stepAt(this.rampT)
      const hold = n ? RAMP_S + n * STEP_EVERY + STEP_EASE : RAMP_S + STEP_EVERY - 1e-6
      t = Math.min(t, Math.max(this.rampT, hold))
    }
    this.rampT = t
    const n = stepAt(t)
    if (n > this.lastStep) {
      this.lastStep = n
      this.toast({ kind: 'faster' })
      this.sfx('go')
    } else if (n < this.lastStep) this.lastStep = n
  }

  /* what the missions count: barriers rolled under, metres run on carriage roofs */
  countMoves(h) {
    const p = this.player
    if (!p.air && p.y > 3.0) this.stats.roofM += this.speed * h
    for (let i = 0; i < this.nNear; i++) {
      const o = this.near[i]
      if (o.type !== 'high' || o.passed || o.z + o.len > this.dist) continue
      o.passed = true
      if (p.rollT > 0 && Math.abs(LANE_X[o.lane] - p.x) < 1.2) this.stats.rolls++
    }
  }

  /* obstacles Toby passes through under a shield never hit him afterwards */
  ghostOverlaps() {
    const p = this.player
    for (let i = 0; i < this.nNear; i++) {
      const o = this.near[i]
      if (!o.ghost && solidHit(o, p.x, p.y, 1.0, this.dist)) o.ghost = true
    }
  }

  /* ── hits ───────────────────────────────────────────────────────── */

  stumble() {
    const p = this.player
    this.fx.hitT = this.clock
    if (this.shovqin.on && this.clock < this.shovqin.until) { this.hitFront(true); return }
    p.stumbleT = 0.3
    this.chase()
    this.sfx('bump')
    this.stats.stumbles++
  }

  /* the Shovqin gives chase for SHOVQIN_TIME s (a stumble; a missed gate at B2–C1): a stumble meanwhile is a crash */
  chase() {
    this.shovqin.on = true
    this.shovqin.until = this.clock + SHOVQIN_TIME
    this.set({ shovqin: true })
  }

  hitFront() {
    const p = this.player
    this.fx.hitT = this.clock
    if (this.powers.gilam > this.clock) {
      // the flying carpet takes the crash
      this.powers.gilam = 0
      p.shield = REVIVE.shield
      this.ghostOverlaps()
      this.sfx('shield')
      this.toast({ kind: 'gilam' })
      return
    }
    this.phase = 'crash'
    this.crashT = 0
    this.stats.crashes++
    // fairness: a crash sets the speed ramp back (the revive starts slower)
    this.rampT = Math.max(0, this.rampT - CRASH_BACK)
    this.boostUntil = -9
    p.state = 'crash'
    p.t = 0
    this.sfx('crash')
    this.set({ phase: 'crash' })
  }

  afterCrash() {
    this.phase = 'revive'
    this.speed = 0
    const offered = this.director?.onCrash()
    if (!offered) this.gameOver('crash')
  }

  /* back on his feet: whatever he hit is passed through, 2 s shield, Shovqin gone */
  revive() {
    const p = this.player
    this.revives++
    this.ghostOverlaps()
    for (let i = 0; i < this.nNear; i++) {
      const o = this.near[i]
      if (Math.abs(LANE_X[o.lane] - p.x) < 1.5 && o.z - (o.ramp || 0) < this.dist + 4) o.ghost = true
    }
    p.shield = REVIVE.shield
    p.air = false
    p.vy = 0
    p.y = groundAt(this.near, this.nNear, p.x, this.dist)
    p.state = 'stand'
    p.t = 0
    this.shovqin.on = false
    this.shovqin.puff = this.clock
    this.phase = 'resume'
    this.speedK = 0
    this.set({ phase: 'running', shovqin: false })
  }

  /* ── word gates ─────────────────────────────────────────────────── */

  /* a gate coming into view gets its word; its prompt starts `lead` ahead; Toby reaching it goes through.
     Its doors swing open (g.open 0 → 1) once its state leaves 'wait'. */
  checkGates(h = 0) {
    const d = this.director
    const live = this.phase === 'run' || this.phase === 'resume'
    for (const g of this.gates) {
      if (g.state !== 'wait' && g.open < 1) g.open = Math.min(1, g.open + h / GATE_SWING)
      if (g.used) continue
      const ahead = g.s - this.dist
      if (d) {
        if (!g.item && !(g.retryAt > this.clock) && ahead < d.reserveDist() && !d.reserve(g)) g.retryAt = this.clock + 1   // (an empty deck)
        if (live && g.item && !g.asked && ahead <= d.leadDist(g.item)) d.ask(g)
      }
      if (ahead <= 0) this.passGate(g)
    }
  }

  passGate(g) {
    g.used = true
    g.lane = this.player.lane
    if (this.phase !== 'run' && this.phase !== 'resume') {
      if (g.state === 'wait') this.setGate(g, 'bump')
      return
    }
    this.director?.onGate(g)                   // a Listen gate: the door Toby runs through is his answer
    if (g.state === 'wait') {
      if (g.item) this.bumpGate(g)
      else this.setGate(g, 'open')               // a gate without a word (no deck) just opens
    } else if (g.won) this.throughGate(g)
  }

  setGate(g, state) {
    g.state = state
    g.at = this.clock
  }

  /* the word was said: the doors open ahead of Toby and a coin line waits behind them in his lane —
     or, said after the gate (a late server verdict, a Listen door), the reward comes at once */
  gatePassed(g) {
    const p = this.player
    g.won = true
    if (g.state === 'wait') this.setGate(g, 'open')
    if (!g.used) {
      this.track.addCoinLine(p.lane, g.s + 1.5)
      this.sfx('door')
    } else {
      this.track.addCoinLine(p.lane, this.dist + 3)
      this.throughGate(g)
    }
  }

  /* through open doors: arms up, a short boost (never above the top speed) */
  throughGate(g) {
    if (g.thru) return
    g.thru = true
    this.player.cheerT = this.clock
    this.boostUntil = this.clock + GATE.boostT
    this.fx.gateT = this.clock
    this.sfx('swoosh')
  }

  /* no word: the doors are soft — Toby bumps through them, no crash, no coins */
  bumpGate(g) {
    const p = this.player
    this.setGate(g, 'bump')
    p.stumbleT = Math.max(p.stumbleT, 0.2)
    this.speedK = Math.min(this.speedK, GATE.bumpK)
    this.fx.bumpT = this.clock
    this.sfx('bump')
  }

  /* ── coins, pickups, powers, Shovqin ────────────────────────────── */

  addCoins(n) {
    this.coinsGot += n * (this.powers.x2 > this.clock ? 2 : 1)
  }

  collect() {
    const p = this.player
    const c = this.coins
    const magnet = this.powers.magnet > this.clock
    const cy = p.y + 0.5
    let got = 0
    for (let i = 0; i < c.cap; i++) {
      if (!c.alive[i]) continue
      const ds = c.s[i] - this.dist
      if (ds > 6 || ds < -1) continue
      const close = Math.abs(ds) < 0.9 && Math.abs(c.x[i] - p.x) < 1.0 && Math.abs(c.y[i] - cy) < 1.15
      if (close || (magnet && ds < 5.5 && Math.abs(c.y[i] - cy) < 3)) {
        c.alive[i] = 0
        got++
      }
    }
    if (got) {
      this.addCoins(got)
      if (this.clock - this.fx.coinT > 0.07) this.sfx('coin')
      this.fx.coinT = this.clock
    }
    for (const u of this.pickups) {
      if (!u.alive || Math.abs(u.s - this.dist) > 0.9 || Math.abs(LANE_X[u.lane] - p.x) > 1.0 || p.y > 2.6) continue
      u.alive = false
      this.pickup(u.type)
    }
  }

  pickup(type) {
    const up = this.upgrades || {}
    this.fx.powerT = this.clock
    // shop upgrades, 5 levels each (§B7): Magnit 6 → 12 s · x2 8 → 16 s · Gilam 8 → 14 s
    if (type === 'magnet') this.power('magnet', 6 + Math.min(5, up.magnet || 0) * 1.2)
    else if (type === 'x2') this.power('x2', 8 + Math.min(5, up.x2 || 0) * 1.6)
    else if (type === 'gilam') this.power('gilam', 8 + Math.min(5, up.gilam || 0) * 1.2)
    this.sfx('power')
  }

  power(name, sec) {
    if (name === 'magnet') this.stats.magnets++
    this.powers[name] = Math.max(this.powers[name], this.clock) + sec
    this.updatePowers(true)
  }

  updatePowers(force = false) {
    const t = this.clock
    const key = (this.powers.magnet > t ? 4 : 0) | (this.powers.x2 > t ? 2 : 0) | (this.powers.gilam > t ? 1 : 0)   // no string per step
    if (key === this.last.powers && !force) return
    this.last.powers = key
    this.set({ powers: { magnet: this.powers.magnet > t ? this.powers.magnet : 0, x2: this.powers.x2 > t ? this.powers.x2 : 0, gilam: this.powers.gilam > t ? this.powers.gilam : 0, at: t } })
  }

  blowShovqin() {
    if (!this.shovqin.on) return
    this.shovqin.on = false
    this.shovqin.puff = this.clock
    this.fx.puffT = this.clock
    this.stats.puffs++
    this.set({ shovqin: false })
    this.sfx('puff')
  }

  updateShovqin(h) {
    const s = this.shovqin
    if (s.on && this.clock >= s.until) { s.on = false; this.set({ shovqin: false }) }
    const goal = s.on ? 1 : 0
    s.k += (goal - s.k) * Math.min(1, h * (s.on ? 2.5 : 4))
  }

  /* the place under Toby and, over the last BIOME_BLEND m before the next mark, the one coming */
  updateBiome() {
    const b = this.biome
    const marks = this.track.biomeMarks
    let i = -1
    while (i + 1 < marks.length && marks[i + 1].s <= this.dist) i++
    b.key = BIOMES[i >= 0 ? marks[i].b : 0]
    b.next = b.key
    b.blend = 0
    const m = marks[i + 1]
    const ahead = m ? m.s - this.dist : Infinity
    if (ahead < BIOME_BLEND) {
      b.next = BIOMES[m.b]
      b.blend = clamp(1 - ahead / BIOME_BLEND)
    }
  }

  /* Toby's animation state for the renderer */
  updateState() {
    const p = this.player
    let s
    if (this.phase === 'crash' || this.phase === 'revive') s = 'crash'
    else if (p.stumbleT > 0) s = 'stumble'
    else if (p.rollT > 0) s = 'roll'
    else if (p.air) s = p.vy > 0 ? 'jump' : 'fall'
    else if (p.landed > 0) s = 'land'
    else if (this.clock - p.cheerT < CHEER_T) s = 'cheer'
    else if (this.phase === 'resume' && p.state === 'stand' && p.t < 0.5) s = 'stand'
    else s = 'run'
    if (s !== p.state) { p.state = s; p.t = 0 }
  }

  /* ── end ────────────────────────────────────────────────────────── */

  gameOver(reason = 'crash') {
    if (this.status === 'over') return
    this.status = 'over'
    this.over = reason
    this.speed = 0
    this.director?.abort()
    this.sfx('over')
    this.set({ phase: 'over', paused: false })
    const summary = this.summary()
    this.after(reason === 'quit' ? 0.2 : 1.4, () => this.hooks.finish?.(summary))
  }

  meters() { return Math.max(0, Math.floor(this.dist)) }

  summary() {
    const d = this.director
    return {
      level: this.level,
      mode: d?.listenMode ? 'listen' : this.noWorld ? 'card' : 'voice',
      stt: d?.serverMode ? 'server' : 'browser',
      distance_m: this.meters(),
      duration_s: Math.max(1, Math.round(this.clock - this.playStart)),
      coins: this.coinsGot,
      revives: this.revives,
      stations: 0,                 // (the finish body still has the field: no Bekats any more)
      clips: d?.clips || 0,
      outcomes: d ? d.outcomes.slice() : [],
      points: d?.points || 0,
      passes: d?.passes || 0,
      score_client: this.score(),
      reason: this.over,
      stats: { ...this.stats, balloons: d?.balloons || 0, gates: d?.balloons || 0 },
    }
  }

  score() {
    const d = this.director
    return liveScore(d?.points || 0, d?.passes || 0, this.meters(), this.level)
  }

  stats = { crashes: 0, stumbles: 0, puffs: 0, rolls: 0, roofM: 0, magnets: 0, perfect: 0 }

  /* ── page plumbing ──────────────────────────────────────────────── */

  set(patch) { this.hooks.set?.(patch) }

  sfx(name) { if (!this.attract) this.hooks.sfx?.(name) }

  toast(t) { this.set({ toast: { ...t, id: Math.round(this.clock * 1000) } }) }

  /* per-frame numbers straight into the DOM (no React render per frame) */
  writeHud() {
    const ui = this.ui
    if (!ui) return
    const hud = this.hud
    const score = this.score()
    if (score !== hud.score && ui.score?.current) { hud.score = score; ui.score.current.textContent = score.toLocaleString('en-US') }
    if (this.coinsGot !== hud.coins && ui.coins?.current) { hud.coins = this.coinsGot; ui.coins.current.textContent = String(this.coinsGot) }
    const m = this.meters()
    if (m !== hud.dist && ui.dist?.current) { hud.dist = m; ui.dist.current.textContent = `${m} m` }
    const bar = this.director ? this.director.barFrac() : -1
    const q = bar < 0 ? -1 : Math.round(bar * 200) / 200
    if (q !== hud.bar && ui.bar?.current) {
      hud.bar = q
      ui.bar.current.style.transform = `scaleX(${Math.max(0, q)})`
      ui.bar.current.dataset.low = q >= 0 && q < 0.3 ? '1' : '0'
    }
    // the gate card's ring: how much of the way to the gate is left (a circle's dash, data-c = its length)
    const ring = this.director ? this.director.ringFrac() : -1
    const el = ui.ring?.current
    if (ring >= 0 && el) {
      const r = Math.round(ring * 200) / 200
      if (r !== hud.ring || el !== hud.ringEl) {
        hud.ring = r
        hud.ringEl = el
        el.setAttribute('stroke-dashoffset', ((Number(el.dataset.c) || 0) * (1 - r)).toFixed(1))
        el.dataset.low = r < 0.3 ? '1' : '0'
      }
    }
  }
}

export { VIEW }
