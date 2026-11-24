/*
 * TOBY RUN in 3D (RUNNER_PLAN §B9.2): one Stage, the light presets blended per biome, the chase camera,
 * the runner (Toby, or Lola / Bek) on the equipped carpet, the track, the world (four places, the
 * transition props between them, the skyline), obstacles, coins and pickups, the word gates, Shovqin,
 * effects and the item pictures. Each frame it advances the engine (the game's own clock) and mirrors the
 * engine's world into the scene — the engine stays the single source of truth. Toby never leaves the
 * ground for speaking and the world never stops except on a crash, so there is one camera: behind him
 * (and a slow orbit in front of him on the start screen's attract scene).
 *
 *   const scene = createRunnerScene(canvas, { gameRef, reduced, autoQuality, onFallback, attract })   // null without WebGL
 *   scene.dispose()
 * window.__rnStats = { fps, calls, triangles, quality, mode, cpu, step, dpr, aa, draw (m drawn ahead) } (tests).
 * window.__rnTone = 'aces' before the scene is made: the old tone mapping, to compare.
 *
 * Quality (stage.js opt-ins, runner only): phones / touch screens start at 1 (no real shadows; Toby's blob
 * stays), desktops at 2; two slow seconds (< 45 fps) → one step down; 10 s at ≥ 58 fps → one step back up,
 * once per run and never back to shadows (that would recompile every material mid-run); paused, hidden or
 * Telegram-in-the-background frames are not measured. MSAA is off at a pixel ratio ≥ 1.5 (fixed at creation).
 * At quality 0 the world is 90 m deep: stage.drawDist (null above 0) is what the views read (biomes.viewRange
 * eases a change in), and World caps the fog 10 m past it so the cut never shows.
 *
 * Track position s ↔ world z: Toby stays at z = 0, the world streams toward +z (z = −(s − dist)).
 */
import { Color, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three'
import { createStage } from '../../../../games/three/stage'
import { Environment } from '../../../../games/three/environment'
import { ChaseCamera } from '../../../../games/three/camera'
import { InstancedBatch, atlasCellMaterial } from '../../../../games/three/instancing'
import { radialTexture } from '../../../../games/three/textures'
import { buildToby } from '../../../../games/three/toby3d'
import { CARPETS } from '../../../../games/three/ornaments'
import { TrackView } from './track3d'
import { World } from './world'
import { ObstacleView } from './obstacles'
import { PickupView } from './pickups'
import { Shovqin } from './shovqin'
import { Fx } from './fx'
import { PictureAtlas } from './pictureAtlas'
import { AtlasBuilder, SceneKit } from './kit'
import { BIOME_LOOK, biomeBlend } from './biomes'

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const smooth = (t) => t * t * (3 - 2 * t)
const TUNNEL = new Color('#8a6d4a')
const GILAM_GLOW = new Color('#F5B14C')
const NO_GLOW = new Color('#000000')
// the chase camera: close enough that Toby is big on a phone, high enough to see over him
const FRAME_P = { back: 4.4, up: 2.45, ahead: 9, lookUp: 0.8, fov: 62 }
const FRAME_L = { back: 4.8, up: 2.3, ahead: 9, lookUp: 0.95, fov: 55 }
const FOV_KICK = 6               // degrees more at the top speed (game.speedFrac = 1); + 2 under a magnet
const CAM_BOB = 0.05             // m peak to peak, in step with Toby's footfalls
const BANK = 0.2                 // rad: Toby leans into a lane change
// Khronos PBR Neutral keeps the saturated colours ACES washes out, but is darker in the mid-tones at the
// same exposure: the draw gets a lift (one knob, here)
const TONE = 'neutral'
const NEUTRAL_LIFT = 1.2
const DRAW_DIST = [90]           // m of world at quality 0 (stage.drawDist); the other levels keep the views' own
const LAND_DUST = [-0.22, 0.22]  // m: a landing kicks up a puff by each foot
const _side = new Vector3()
const _look = new Vector3()

/* the carpet under the runner's feet: a soft rug with tassels, its top an ornament cell */
function carpetGeometry(key) {
  const b = new AtlasBuilder()
  b.box(0.84, 0.03, 1.16, { color: '#5b3a2a' })
  b.plane(0.84, 1.16, { at: [0, 0.017, 0], rot: [-Math.PI / 2, 0, 0], cell: key })
  for (const z of [-0.6, 0.6]) for (let i = 0; i < 6; i++) b.box(0.035, 0.012, 0.09, { at: [-0.34 + i * 0.136, 0.0, z * 1.04], color: '#F6EBD9' })
  return b.build({ crease: 20 })
}

export function createRunnerScene(canvas, opts) {
  const s = new RunnerScene(canvas, opts)
  return s.ok ? s : null
}

class RunnerScene {
  constructor(canvas, { gameRef, reduced = false, onFallback = null, autoQuality = true, attract = false }) {
    this.gameRef = gameRef
    this.reduced = reduced
    this.attract = attract
    const phone = Math.min(window.innerWidth, window.innerHeight) < 600
    const touch = !!window.matchMedia?.('(pointer: coarse)')?.matches
    const tone = window.__rnTone === 'aces' ? 'aces' : TONE
    const stage = createStage(canvas, {
      shadows: true, dprCap: phone ? 1.5 : 1.75, minFps: 45, autoQuality, exposure: 1,
      quality: phone || touch ? 1 : 2,
      antialias: 'auto', toneMapping: tone, exposureScale: tone === 'neutral' ? NEUTRAL_LIFT : 1,
      stepUp: { fps: 58, after: 10, times: 1 }, idleReset: true, drawDist: DRAW_DIST,
      onFrame: (dt) => this.frame(dt),
      onFallback: (why) => onFallback?.(why),
    })
    this.ok = !!stage
    if (!stage) return
    this.stage = stage
    stage.useRoomEnvironment(0.55)
    this.env = new Environment(stage, { shadows: true, shadowSize: 1024, shadowBox: 12 })
    this.rig = new ChaseCamera({ portrait: FRAME_P, landscape: FRAME_L, near: 0.2, far: 420, stiffness: 7 })
    stage.setCamera(this.rig.camera)
    stage.handlers.onResize = (w, h) => this.rig.resize(w, h)
    this.rig.resize(stage.size.w, stage.size.h)

    const game0 = gameRef.current
    this.kit = new SceneKit()
    stage.track(this.kit)
    this.track = new TrackView(stage, this.kit)
    // (quality and draw distance: the views read stage.quality / stage.drawDist themselves, see biomes.viewRange)
    this.world = new World(stage, this.kit, { reduced })
    this.obstacles = new ObstacleView(stage)
    this.pickups = new PickupView(stage)
    this.shovqin = new Shovqin(stage)
    this.fx = new Fx(stage, { reduced })
    // the item pictures (a gate's board, a Listen gate's three doors): one batch over the picture atlas
    this.atlas = new PictureAtlas(stage.renderer)
    stage.track(this.atlas)
    this.pics = new InstancedBatch(new PlaneGeometry(1, 1), atlasCellMaterial(new MeshBasicMaterial({
      map: this.atlas.texture, transparent: true, depthWrite: false, toneMapped: false,
    })), 12, { cells: true })
    this.pics.renderOrder = 4
    stage.scene.add(this.pics)

    this.toby = buildToby({ outfit: game0?.outfit || '', who: game0?.runner || 'toby' })
    stage.scene.add(this.toby.root)
    stage.track({ dispose: () => this.toby.dispose() })
    this.carpetMat = this.kit.atlasMaterial({ roughness: 0.85, emissive: '#000000' })
    this.carpet = new Mesh(carpetGeometry('carpet-klassik'), this.carpetMat)
    this.carpet.castShadow = true
    this.carpetKey = ''
    stage.scene.add(this.carpet)
    // a soft contact shadow under Toby (always on, cheap; real shadows only at quality 2)
    this.blob = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({
      map: radialTexture([[0, 'rgba(0,0,0,0.45)'], [0.6, 'rgba(0,0,0,0.18)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false,
    }))
    this.blob.rotation.x = -Math.PI / 2
    this.blob.renderOrder = 1
    stage.scene.add(this.blob)

    this.view = { blend: { dark: 0, dt: 0, tint: TUNNEL }, target: { x: 0, y: 0, z: 0, lean: 0 }, cam: { shake: 0, fovKick: 0, follow: 0.55 } }
    this.mix = { a: 'metro', b: 'metro', k: 0 }
    this.prev = { x: 0, orbit: 0 }
    this.statT = 0
    this.wantT = 0
    this.cpu = 0
    this.stepMs = 0
    this.outfit = null
    this.tobyArgs = { state: 'idle', t: 0, speed: 0, vy: 0, cheer: 0, bank: 0 }       // reused every frame
    // dust: what Toby's motion counters were last frame (a new footfall / landing → an fx 'dust' burst)
    this.dustSeen = { steps: this.toby.motion.steps, lands: this.toby.motion.lands }
    this.game = null
    if (window.__rnQuality != null) stage.setQuality(window.__rnQuality)
    if (window.__rnDebug) window.__rnScene = this
    // every program now (in parallel where the GPU allows), so the first gate, confetti, picture or crash
    // never stalls a frame on the shader compiler
    stage.precompile(3000)
    stage.start()
  }

  frame(dt) {
    const game = this.gameRef.current
    if (!game) return false
    if (game !== this.game) { this.game = game; this.stage.resetStepUp() }      // a new run: one step up again
    const t0 = performance.now()
    game.step(dt)
    const t1 = performance.now()
    if (game.paused || game.halted) return this.idle ? false : (this.idle = true)
    this.idle = false
    this.sync(game, Math.min(dt, 0.05))
    this.cpu += (performance.now() - t1 - this.cpu) * 0.1
    this.stepMs += (t1 - t0 - this.stepMs) * 0.1
    this.statT += dt
    if (this.statT > 0.5) {
      this.statT = 0
      const st = this.stage
      const s = st.stats
      window.__rnStats = {
        fps: s.fps, calls: s.calls, triangles: s.triangles, quality: s.quality, mode: '3d',
        cpu: Math.round(this.cpu * 100) / 100, step: Math.round(this.stepMs * 100) / 100,
        dpr: st.dpr, aa: st.antialias, draw: Math.round(this.world.view.ahead),     // m drawn ahead now (eased)
      }
    }
    return true
  }

  /* pictures the next moments will need, drawn ahead (≥ 2 s before) */
  prefetchPictures(game) {
    const d = game.director
    if (!d?.deck) return
    const names = []
    if (d.reserved?.picture) names.push(d.reserved.picture)
    for (const it of d.deck.peek(4)) if (it.picture) names.push(it.picture)
    // a Listen gate's three doors carry their choices' pictures
    for (const g of game.gates) {
      if (g.used || !g.options) continue
      for (const o of g.options) if (o?.picture) names.push(o.picture)
    }
    this.atlas.want(names)
  }

  sync(game, dt) {
    const p = game.player
    const V = this.view
    const P = this.prev

    // light and air: the place under Toby, the next one blending in around the cut (biomes.biomeBlend)
    const mix = biomeBlend(game, this.mix)
    const A = BIOME_LOOK[mix.a]
    const B = BIOME_LOOK[mix.b]
    V.blend.dt = dt
    V.blend.dark = A.dark + (B.dark - A.dark) * mix.k
    this.env.blend(A.env, B.env, smooth(mix.k), V.blend)
    // night: a soft cool fill so Toby and the obstacles stay readable (the preset's moonlight is dim)
    const fill = A.lift + (B.lift - A.lift) * smooth(mix.k)
    if (fill > 0) this.env.hemi.intensity = Math.max(this.env.hemi.intensity, fill)
    // (world.update caps the fog this blend just set to what is drawn: quality 0 draws 90 m, eased in)

    // the runner and the carpet
    if (this.outfit !== (game.outfit || '')) { this.outfit = game.outfit || ''; this.toby.setOutfit(this.outfit) }
    const vx = dt > 0 ? (p.x - P.x) / dt : 0
    P.x = p.x
    this.toby.root.rotation.y = clamp(-vx * 0.03, -0.35, 0.35)
    const ground = this.track.groundUnder(game, p)
    const onCarpet = this.syncCarpet(game, p, ground)
    this.toby.root.position.set(p.x, p.y + onCarpet, 0)
    const ta = this.tobyArgs
    const atStart = game.status === 'ready'
    ta.state = atStart ? 'idle' : p.state
    ta.cheer = atStart ? 0 : this.cheering(game)
    // the world never stops for a cheer: on the run he cheers running
    if (ta.state === 'cheer' && (game.phase === 'run' || game.phase === 'resume')) { ta.state = 'run'; ta.cheer = 1 }
    ta.t = p.t
    ta.speed = game.speed
    ta.vy = p.vy || 0
    // leaning into a lane change (into the side he moves to), on top of the yaw above
    ta.bank = clamp(-vx * 0.01, -BANK, BANK) * (this.reduced ? 0.5 : 1)
    this.toby.update(dt, ta)
    const shield = p.shield > 0
    this.blob.position.set(p.x, ground + 0.02, 0.05)
    const lift = clamp(p.y - ground, 0, 6)
    const bs = 0.95 * (1 - lift / 8)
    this.blob.scale.set(bs, bs * 0.75, 1)
    this.blob.material.opacity = 1 - lift / 7

    // camera: behind Toby (the rig's framing for the aspect ratio); an orbit in front of him before the start
    const T = V.target
    T.x = p.x
    T.y = p.y
    T.lean = this.reduced ? 0 : clamp(-vx * 0.004, -0.04, 0.04)
    const hitAgo = game.clock - game.fx.hitT
    V.cam.shake = !this.reduced && hitAgo >= 0 && hitAgo < 0.35 ? 1 - hitAgo / 0.35 : 0
    // the field of view opens with the speed (0 at the start speed, FOV_KICK at the top; back in a crash)
    V.cam.fovKick = this.reduced ? 0 : (game.speedFrac || 0) * FOV_KICK + (game.powers.magnet > game.clock ? 2 : 0)
    this.rig.update(dt, T, V.cam)
    const cam = this.rig.camera
    // a small bob in step with his footfalls (the rig places the camera afresh every frame)
    const gait = this.toby.motion
    if (!this.reduced && game.status === 'running' && gait.run > 0.01 && (game.phase === 'run' || game.phase === 'resume')) {
      cam.position.y += (gait.bob / 0.06 - 0.5) * CAM_BOB * gait.run
    }
    if (game.status === 'ready') {
      // attract mode: a slow swing in front of Toby (a three-quarter view of his face)
      P.orbit += dt * (this.reduced ? 0.05 : 0.16)
      const a = 0.95 + Math.sin(P.orbit) * 0.5
      _side.set(p.x + Math.sin(a) * 4.7, 1.8, -Math.cos(a) * 4.7)
      _look.set(p.x - 0.55, 0.85, -0.9)
      cam.position.copy(_side)
      cam.lookAt(_look)
    }
    T.x = p.x * 0.5
    T.y = 0
    T.z = -6
    this.env.follow(cam.position, T)
    T.z = 0

    // the world
    this.wantT -= dt
    if (this.wantT <= 0) { this.wantT = 0.5; this.prefetchPictures(game) }
    this.atlas.tick(game.clock)
    this.pics.begin()
    this.track.update(game, dt)
    this.world.update(game, dt, cam, mix)
    this.obstacles.update(game, dt)
    this.pickups.update(game, dt, this.pics, this.atlas)
    this.pics.end()
    this.shovqin.update(game, dt, cam)
    this.dust(game, ground)
    this.fx.update(game, dt)
    this.pickups.shieldAt(p, game.clock, shield)
  }

  /* paws up: a word gate just passed with its doors open, or a cheer the director stamped (cheerT) */
  cheering(game) {
    const p = game.player
    if (game.clock - (p.cheerT ?? -9) < 0.9) return 1
    const gates = game.gates
    if (!gates) return 0
    const d = game.dist
    const after = Math.max(4, game.speed * 0.9)          // ≈ 0.9 s past the gate
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i]
      if (g.state === 'open' && d > g.s - 2 && d - g.s < after) return 1
    }
    return 0
  }

  /*
   * Dust from Toby's feet through the effects' 'dust' bursts (fx.js: soft, alpha-blended, riding back with
   * the world; none with reduced motion): a small puff at the planted foot on each footfall, a wider pair on
   * each landing.
   */
  dust(game, ground) {
    const m = this.toby.motion
    const D = this.dustSeen
    const p = game.player
    const t = game.clock
    const running = game.status === 'running'
    if (m.steps !== D.steps) {
      D.steps = m.steps
      if (running && this.tobyArgs.state === 'run' && !p.air) this.fx.burst('dust', t, p.x + m.foot * 0.12, ground, -0.2)
    }
    if (m.lands !== D.lands) {
      D.lands = m.lands
      if (running) for (const sx of LAND_DUST) this.fx.burst('dust', t, p.x + sx, ground, 0)
    }
  }

  /* → how far the runner stands above his track height (the carpet's thickness and hover) */
  syncCarpet(game, p, ground) {
    const key = CARPETS.some(c => c.key === game.carpet) ? game.carpet : ''
    if (key !== this.carpetKey) {
      this.carpetKey = key
      if (key) {
        this.carpet.geometry.dispose()
        this.carpet.geometry = carpetGeometry(key)
      }
    }
    const state = game.status === 'ready' ? 'idle' : p.state
    const hide = !key || state === 'crash' || state === 'stand' || state === 'roll'
    this.carpet.visible = !hide
    if (hide) return 0
    const t = game.clock
    const gilam = game.powers.gilam > t
    const air = Math.max(0, p.y - ground)
    const hover = 0.05 + (this.reduced ? 0 : Math.sin(t * 5.2) * 0.012) + (gilam ? 0.08 : 0)
    this.carpet.position.set(p.x, p.y - (air > 0.05 ? 0.02 : 0) + hover, 0.06)
    this.carpet.rotation.set(this.reduced ? 0 : Math.sin(t * 7.5) * 0.035, this.toby.root.rotation.y, this.reduced ? 0 : Math.sin(t * 3.1) * 0.02)
    const sc = gilam ? 1.22 : 1
    this.carpet.scale.set(sc, 1, sc)
    this.carpetMat.emissive.copy(gilam ? GILAM_GLOW : NO_GLOW)
    this.carpetMat.emissiveIntensity = gilam ? 0.25 + Math.sin(t * 8) * 0.1 : 0
    return hover + 0.03
  }

  dispose() {
    if (!this.stage) return
    this.stage.dispose()
    this.stage = null
    if (window.__rnStats?.mode === '3d') window.__rnStats = null
    if (window.__rnScene === this) window.__rnScene = null
  }
}
