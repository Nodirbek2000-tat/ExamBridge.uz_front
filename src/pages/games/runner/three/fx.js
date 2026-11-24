/*
 * TOBY RUN — small effects (RUNNER_PLAN §B9.1 fx.js): confetti when Toby runs through a word gate's open
 * doors, sparkles when coins and power-ups are picked up, a glow ring where Toby lands, purple puffs when
 * Shovqin is blown away, dust puffs (his feet, a soft bump through shut doors), and speed lines. 5 draw
 * calls at most; nothing is created while running — every particle's path is a function of its burst's
 * start time and its index.
 *
 * The engine only stamps times (game.fx: gateT, bumpT, coinT, landT, powerT, puffT); this file turns a new
 * stamp into a burst. Anyone can start one: fx.burst(kind, t0 (game.clock), x, y, z) with kind 'confetti' |
 * 'coin' | 'power' | 'land' | 'puff' | 'dust' (soft, alpha-blended puffs of dust at a footstep or a landing).
 *
 * Speed lines: from 0.85 × the level's top speed (game.speedTop) up, stronger toward the top; never with
 * reduced motion, only while running, from quality LINES_Q.
 */
import { DoubleSide, MeshBasicMaterial, PlaneGeometry, RingGeometry } from 'three'
import { InstancedBatch } from '../../../../games/three/instancing'
import { glowMaterial } from '../../../../games/three/materials'
import { radialTexture } from '../../../../games/three/textures'
import { hash } from '../../../../games/three/random'
import { LINES_Q } from './biomes'

const PALETTE = ['#2E5AAC', '#2BB3C0', '#F5B14C', '#D94A5A', '#F6EBD9', '#A98BFF']
const MAX_BURSTS = 12               // (footstep dust comes ~6 times a second and lives 0.5 s)
const CONFETTI = 26
const LINES = 26
const LINES_FROM = 0.85            // × speedTop
const LINE_OPACITY = 0.35
const LIFE = { confetti: 1.3, land: 0.55, puff: 0.8, dust: 0.5, coin: 0.5, power: 0.5 }
const DUST_PER = 4
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)

export class Fx {
  constructor(stage, { reduced = false } = {}) {
    this.stage = stage
    this.reduced = reduced
    const scene = stage.scene
    this.confetti = new InstancedBatch(new PlaneGeometry(0.13, 0.22), new MeshBasicMaterial({ color: '#ffffff', side: DoubleSide, toneMapped: false }), MAX_BURSTS * CONFETTI, { colors: true })
    const tex = radialTexture([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']], 64)
    stage.track(tex)
    this.glows = new InstancedBatch(new PlaneGeometry(1, 1), glowMaterial('#ffffff', tex, 0.9, { fogFade: true }), 90, { colors: true })
    this.glows.renderOrder = 5
    const ring = new RingGeometry(0.6, 0.78, 32)
    ring.rotateX(-Math.PI / 2)
    this.rings = new InstancedBatch(ring, glowMaterial('#ffffff', null, 0.55, { fogFade: true }), 4, { colors: true })
    this.rings.renderOrder = 5
    // dust: soft and alpha-blended (an additive puff would glow)
    const dustTex = radialTexture([[0, 'rgba(255,255,255,0.8)'], [0.5, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']], 64)
    stage.track(dustTex)
    this.dust = new InstancedBatch(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: dustTex, transparent: true, depthWrite: false, opacity: 0.55 }), MAX_BURSTS * DUST_PER, { colors: true })
    this.dust.renderOrder = 5
    const line = new PlaneGeometry(0.035, 3.2)
    line.rotateX(-Math.PI / 2)
    this.lines = new InstancedBatch(line, glowMaterial('#ffffff', null, LINE_OPACITY, { fogFade: true }), LINES)
    for (const b of [this.confetti, this.glows, this.rings, this.dust, this.lines]) scene.add(b)
    this.bursts = []                  // { kind, t0, x, y, z, seed }
    this.seen = { gateT: -9, bumpT: -9, coinT: -9, landT: -9, powerT: -9, puffT: -9 }
    this.game = null
    this.seq = 0
    this.lineK = 0
    this.lineScale = [1, 1, 1]
  }

  burst(kind, t0, x, y, z) {
    if (this.bursts.length >= MAX_BURSTS) this.bursts.shift()
    this.bursts.push({ kind, t0, x, y, z, seed: ++this.seq * 97 })
  }

  update(game, dt) {
    const t = game.clock
    const p = game.player
    const fx = game.fx
    const S = this.seen
    if (game !== this.game) {
      // a new run on the same scene: its stamps are not news
      this.game = game
      for (const k of Object.keys(S)) S[k] = fx[k] ?? -9
      this.bursts.length = 0
    }
    if (fx.gateT !== S.gateT) { S.gateT = fx.gateT; this.burst('confetti', t, p.x, p.y + 2.3, -1.2) }
    if (fx.bumpT !== S.bumpT) {
      S.bumpT = fx.bumpT
      for (const sx of [-0.55, 0.55]) this.burst('dust', t, p.x + sx, p.y, -0.6)
    }
    if (fx.coinT !== S.coinT) { S.coinT = fx.coinT; this.burst('coin', t, p.x, p.y + 0.6, -0.2) }
    if (fx.landT !== S.landT) { S.landT = fx.landT; this.burst('land', t, p.x, p.y + 0.03, 0) }
    if (fx.powerT !== S.powerT) { S.powerT = fx.powerT; this.burst('power', t, p.x, p.y + 0.8, -0.3) }
    if (fx.puffT !== S.puffT) { S.puffT = fx.puffT; this.burst('puff', t, p.x * 0.85, 0.9, 2.4) }

    this.confetti.begin(); this.glows.begin(); this.rings.begin(); this.dust.begin()
    let w = 0
    for (let i = 0; i < this.bursts.length; i++) {
      const b = this.bursts[i]
      const age = t - b.t0
      const life = LIFE[b.kind] || 0.5
      if (age < 0 || age > life) continue
      this.bursts[w++] = b
      const k = age / life
      if (b.kind === 'confetti') {
        // confetti in the palette bursting over Toby and falling with a flutter (the arch flashes on its own)
        if (this.reduced) continue
        for (let j = 0; j < CONFETTI; j++) {
          const h1 = hash(b.seed + j)
          const h2 = hash(b.seed + j * 7 + 3)
          const a = h1 * Math.PI * 2
          const v = 2.2 + h2 * 2.6
          const x = b.x + Math.cos(a) * v * age * 0.9
          const y = b.y + Math.sin(a) * v * age * 0.7 + 1.2 * age - 3.2 * age * age
          const z = b.z + (h2 - 0.5) * 2.4 * age
          this.confetti.addRot(x, y, z, age * (6 + h1 * 8), age * 5 + h2 * 3, 0, 1 - k * 0.4, PALETTE[j % PALETTE.length])
        }
      } else if (b.kind === 'coin') {
        for (let j = 0; j < 3; j++) {
          const a = (j / 3) * Math.PI * 2 + b.seed
          this.glows.add(b.x + Math.cos(a) * 0.35 * (1 + k), b.y + k * 0.7 + Math.sin(a) * 0.2, b.z, 0, 0.55 * (1 - k), '#ffd36b')
        }
      } else if (b.kind === 'power') {
        this.glows.add(b.x, b.y, b.z, 0, 1.2 + k * 2.4, '#9fe9ff')
        if (!this.reduced) {
          for (let j = 0; j < 8; j++) {
            const a = (j / 8) * Math.PI * 2
            this.glows.add(b.x + Math.cos(a) * k * 1.6, b.y + Math.sin(a) * k * 1.6, b.z, 0, 0.35 * (1 - k), '#ffffff')
          }
        }
      } else if (b.kind === 'land') {
        this.rings.add(b.x, b.y, b.z, 0, 0.7 + k * 1.6, '#9fe9ff')
      } else if (b.kind === 'puff') {
        for (let j = 0; j < 7; j++) {
          const a = (j / 7) * Math.PI * 2
          this.glows.add(b.x + Math.cos(a) * k * 2.2, b.y + Math.sin(a) * k * 1.4 + k, b.z + k * 1.5, 0, 0.9 * (1 - k) + 0.3, '#a78bfa')
        }
      } else if (b.kind === 'dust') {
        // small puffs rolling out and up behind the foot, fading (they ride the world back)
        if (this.reduced) continue
        const back = (game.speed || 0) * age * 0.9
        for (let j = 0; j < DUST_PER; j++) {
          const h1 = hash(b.seed + j * 5)
          const a = (j / DUST_PER) * Math.PI * 2 + h1
          const r = 0.12 + k * 0.45
          const sc = (0.35 + k * 0.6) * (1 - k * 0.35)
          this.dust.add(b.x + Math.cos(a) * r, b.y + 0.08 + k * 0.35 + h1 * 0.1, b.z + back + Math.sin(a) * r * 0.5, 0, sc, j % 2 ? '#d8cbb4' : '#e8dcc6')
        }
      }
    }
    this.bursts.length = w
    this.confetti.end(); this.glows.end(); this.rings.end(); this.dust.end()

    // speed lines: from 0.85 × the top speed, stronger toward it; never with reduced motion, only while running
    const top = game.speedTop || 15.9
    const from = top * LINES_FROM
    const running = game.status === 'running' && (game.phase === 'run' || game.phase === 'resume')
    const want = !this.reduced && running && (this.stage?.quality ?? 1) >= LINES_Q && game.speed >= from
      ? 0.55 + 0.45 * clamp((game.speed - from) / Math.max(0.5, top - from))
      : 0
    this.lineK += (want - this.lineK) * Math.min(1, dt * 3)
    this.lines.begin()
    if (this.lineK > 0.05) {
      const span = 46
      const sc = this.lineScale
      sc[2] = 0.6 + this.lineK * 0.8
      for (let j = 0; j < LINES; j++) {
        const h1 = hash(j * 13 + 5)
        const h2 = hash(j * 29 + 11)
        const side = j % 2 ? 1 : -1
        const x = side * (2.2 + h1 * 4.5)
        const y = 0.4 + h2 * 4.2
        const z = -38 + ((game.dist * 1.6 + h1 * span) % span)
        this.lines.add(p.x * 0.5 + x, y, z, 0, sc)
      }
      this.lines.material.opacity = LINE_OPACITY * this.lineK
    }
    this.lines.end()
  }
}
