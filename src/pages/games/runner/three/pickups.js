/*
 * TOBY RUN — coins (one InstancedBatch), power-ups (magnit, x2, uchar gilam), the word gate (a Listen
 * gate's choices on its doors: the picture, or the word on a label), and the shield bubble around Toby.
 *
 * The word gate (engine gates[i], see engine.js): an arch over all three lanes, two carved doors and a
 * picture board hanging under the arch's crossbar (the item's picture when the prompt shows one, else a
 * speech-bubble emblem). The doors follow the engine:
 *   state 'open'  they swing wide (g.open 0 → 1, eased by the engine) and the arch flashes gold
 *   state 'bump'  Toby pushes them open — less wide, with a springy wobble (from g.at)
 *   'wait'        shut; if Toby gets there first they give way as he runs into them (soft doors)
 * A Listen gate (g.listen, g.options[lane] = { text, picture }) has three narrow doors, one per lane, the
 * choice's picture or word on each; the door in g.lane (the lane Toby went through) is the one that opens.
 * Once Toby is through, the board swings up out of the camera's way. Drawn as far ahead as
 * biomes.viewRange says; the models bake ambient occlusion once per page.
 */
import {
  AdditiveBlending, CanvasTexture, Color, CylinderGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  SRGBColorSpace, SphereGeometry,
} from 'three'
import { InstancedBatch } from '../../../../games/three/instancing'
import { ModelBuilder } from '../../../../games/three/primitives'
import { cachedGeometry } from '../../../../games/three/geometry'
import { glowMaterial, vertexMaterial } from '../../../../games/three/materials'
import { makeCanvas } from '../../../../games/three/textures'
import { LANE_X } from '../engine/physics.js'
import { DRAW_FAR, viewRange } from './biomes'

const BACK = 6
const PICTURE_PT = new Set(['picture', 'choice', 'hear'])
const GLOW_SCALE = [4.9, 4.9, 0.3]
const AO = { strength: 0.35 }
const built = (m, crease, ao = AO) => m.parts.build({ crease, ao })
const model = (key, make) => cachedGeometry(`runner:gate:${key}`, make)
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const easeOut = (t) => 1 - (1 - t) * (1 - t)
const smooth = (t) => t * t * (3 - 2 * t)
const GLOW_WAIT = new Color('#2BB3C0')
const GLOW_OPEN = new Color('#ffd36b')
const _c = new Color()
const LISTEN_HINGES = [-3.86, -1.25, 1.36]          // a Listen gate's three narrow doors (hinge x, leaf along +x)

function magnetGeometry() {
  const m = new ModelBuilder()
  m.torus(0.3, 0.1, { radial: 8, tubular: 16, arc: Math.PI, rot: [0, 0, Math.PI], color: '#D94A5A' })
  for (const x of [-0.3, 0.3]) {
    m.cyl(0.1, 0.1, 0.22, { seg: 10, at: [x, 0.11, 0], color: '#D94A5A' })
    m.cyl(0.101, 0.101, 0.12, { seg: 10, at: [x, 0.28, 0], color: '#e8edf3' })
  }
  return m.build({ crease: 50 })
}

function x2Geometry() {
  const m = new ModelBuilder()
  m.cyl(0.36, 0.36, 0.1, { seg: 18, rot: [Math.PI / 2, 0, 0], color: '#2BB3C0' })
  m.torus(0.36, 0.04, { radial: 5, tubular: 20, color: '#F6EBD9' })
  // an "×2" in relief: two crossed bars and a 2-ish hook
  m.box(0.28, 0.06, 0.06, { at: [-0.1, 0, 0.06], rot: [0, 0, 0.78], color: '#ffffff' })
  m.box(0.28, 0.06, 0.06, { at: [-0.1, 0, 0.06], rot: [0, 0, -0.78], color: '#ffffff' })
  m.torus(0.08, 0.03, { radial: 4, tubular: 10, arc: Math.PI * 1.2, at: [0.15, 0.06, 0.06], rot: [0, 0, -0.3], color: '#ffffff' })
  m.box(0.17, 0.05, 0.06, { at: [0.15, -0.11, 0.06], color: '#ffffff' })
  return m.build({ crease: 50 })
}

function carpetGeometry() {
  const m = new ModelBuilder()
  m.box(0.95, 0.06, 0.6, { color: '#D94A5A' })
  m.box(0.75, 0.065, 0.42, { color: '#2E5AAC' })
  m.box(0.4, 0.07, 0.2, { color: '#F5B14C' })
  for (const x of [-0.5, 0.5]) for (let i = 0; i < 4; i++) m.box(0.06, 0.03, 0.03, { at: [x * 1.05, 0, -0.22 + i * 0.15], color: '#F6EBD9' })
  return m.build({ crease: 50 })
}

/* the word gate over all three lanes: pillars, a girih ring, the speech-bubble crest, and a crossbar the
   picture board hangs from (y = BOARD_Y) */
const BOARD_Y = 5.55
function archGeometry() {
  const m = new ModelBuilder()
  for (const x of [-4.4, 4.4]) {
    m.box(0.6, 3.0, 0.6, { at: [x, 1.5, 0], color: '#2E5AAC' })
    m.box(0.72, 0.3, 0.72, { at: [x, 0.15, 0], color: '#F6EBD9' })
    m.box(0.7, 0.18, 0.7, { at: [x, 2.95, 0], color: '#F5B14C' })
    // the doors' hinge posts
    m.box(0.16, 2.85, 0.2, { at: [x - Math.sign(x) * 0.36, 1.42, 0], color: '#D9982E' })
  }
  m.torus(4.4, 0.3, { radial: 8, tubular: 28, arc: Math.PI, at: [0, 3.0, 0], color: '#2E5AAC' })
  m.torus(4.4, 0.1, { radial: 5, tubular: 28, arc: Math.PI, at: [0, 3.0, 0.27], color: '#2BB3C0' })
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI
    m.sphere(0.13, { seg: 6, at: [Math.cos(a) * 4.4, 3.0 + Math.sin(a) * 4.4, 0.32], color: i % 2 ? '#F5B14C' : '#F6EBD9' })
  }
  // the crossbar inside the ring (the board hangs under it)
  m.cyl(0.07, 0.07, 6.3, { seg: 6, at: [0, BOARD_Y + 0.1, 0], rot: [0, 0, Math.PI / 2], color: '#D9982E' })
  // the speech bubble on top
  m.sphere(0.95, { seg: 14, at: [0, 7.9, 0], scale: [1.25, 0.9, 0.5], color: '#F6EBD9' })
  m.cone(0.28, 0.6, { seg: 6, at: [-0.35, 7.1, 0], rot: [0, 0, 0.5], color: '#F6EBD9' })
  for (const x of [-0.42, 0, 0.42]) m.sphere(0.11, { seg: 6, at: [x, 7.9, 0.46], color: '#2E5AAC' })
  return built(m, 40)
}

/* a carved wooden door leaf W m wide: its hinge at the origin, the leaf along +x; carved panels with
   turquoise / saffron inlays, gold studs and a ring on both faces. plate: a cream plate high up (a Listen
   door's picture or word goes on it) */
const DOOR_W = 4.05
const DOOR_H = 2.75
const DOOR_T = 0.12
const LISTEN_W = 2.5
const PLATE_Y = 1.95
function doorGeometry(W, plate = false) {
  const m = new ModelBuilder()
  const T = DOOR_T
  m.box(W, DOOR_H, T, { at: [W / 2, DOOR_H / 2, 0], color: '#a8743f' })
  const cols = W > 3 ? 2 : 1
  for (const fz of [-1, 1]) {
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < (plate ? 1 : 3); j++) {
        const x = cols === 2 ? W * (0.27 + i * 0.46) : W / 2
        const y = 0.45 + j * 0.85
        m.box(W * (cols === 2 ? 0.38 : 0.72), 0.66, 0.04, { at: [x, y + 0.05, fz * (T / 2 + 0.02)], color: '#8a5d31' })
        m.box(W * (cols === 2 ? 0.2 : 0.36), 0.3, 0.05, { at: [x, y + 0.05, fz * (T / 2 + 0.03)], color: j === 1 ? '#2BB3C0' : '#F5B14C' })
      }
    }
    for (let j = 0; j < 4; j++) m.sphere(0.045, { seg: 5, at: [0.14, 0.3 + j * 0.72, fz * (T / 2 + 0.02)], color: '#D9982E' })
    m.torus(0.1, 0.022, { radial: 4, tubular: 10, at: [W - 0.3, plate ? 1.05 : 1.25, fz * (T / 2 + 0.04)], color: '#D9982E' })
    if (plate) {
      m.box(1.95, 1.2, 0.05, { at: [W / 2, PLATE_Y, fz * (T / 2 + 0.03)], color: '#FFF8EC' })
      m.box(2.05, 0.08, 0.06, { at: [W / 2, PLATE_Y + 0.62, fz * (T / 2 + 0.03)], color: '#2E5AAC' })
      m.box(2.05, 0.08, 0.06, { at: [W / 2, PLATE_Y - 0.62, fz * (T / 2 + 0.03)], color: '#2E5AAC' })
    }
  }
  m.box(W, 0.1, T + 0.04, { at: [W / 2, DOOR_H - 0.05, 0], color: '#6e4a28' })
  m.box(0.1, DOOR_H, T + 0.04, { at: [0.05, DOOR_H / 2, 0], color: '#6e4a28' })
  return built(m, 30)
}

/* the picture board: hinged along its top edge at the origin, hanging down; a speech-bubble emblem in the
   middle (the item's picture sticker covers it when there is one) */
const BOARD_H = 2.4
function boardGeometry() {
  const m = new ModelBuilder()
  const W = 3.2
  const T = 0.1
  m.box(W, BOARD_H, T, { at: [0, -BOARD_H / 2, 0], color: '#F6EBD9' })
  for (const y of [-0.07, -BOARD_H + 0.07]) m.box(W + 0.16, 0.14, T + 0.04, { at: [0, y, 0], color: '#2E5AAC' })
  for (const x of [-W / 2, W / 2]) m.box(0.14, BOARD_H, T + 0.04, { at: [x, -BOARD_H / 2, 0], color: '#2E5AAC' })
  for (const x of [-W / 2, W / 2]) for (const y of [-0.07, -BOARD_H + 0.07]) m.sphere(0.11, { seg: 6, at: [x, y, 0], color: '#D9982E' })
  m.cyl(0.06, 0.06, W, { seg: 6, rot: [0, 0, Math.PI / 2], color: '#D9982E' })
  // the emblem: a speech bubble with three dots (a prompt without a picture)
  m.sphere(0.5, { seg: 14, at: [0, -1.15, T / 2], scale: [1.05, 0.72, 0.12], color: '#ffffff' })
  m.cone(0.13, 0.3, { seg: 5, at: [-0.28, -1.6, T / 2], rot: [0, 0, 0.6], scale: [1, 1, 0.3], color: '#ffffff' })
  for (const x of [-0.25, 0, 0.25]) m.sphere(0.07, { seg: 6, at: [x, -1.15, T / 2 + 0.06], scale: [1, 1, 0.4], color: '#2E5AAC' })
  return built(m, 40, { ...AO, ground: 0 })
}

function labelTexture() {
  const c = makeCanvas(512, 256)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return { c, t }
}

function drawLabel(lab, text) {
  const g = lab.c.getContext('2d')
  g.clearRect(0, 0, 512, 256)
  g.fillStyle = '#F6EBD9'
  g.beginPath()
  g.roundRect ? g.roundRect(8, 40, 496, 176, 88) : g.rect(8, 40, 496, 176)
  g.fill()
  g.fillStyle = '#16161D'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  let size = 96
  g.font = `800 ${size}px Inter, "Segoe UI", Arial, sans-serif`
  const w = g.measureText(text).width
  if (w > 440) { size = Math.floor(size * 440 / w); g.font = `800 ${size}px Inter, "Segoe UI", Arial, sans-serif` }
  g.fillText(text, 256, 132)
  lab.t.needsUpdate = true
}

export class PickupView {
  /* opts: { quality, drawDistance } (see biomes.viewRange) */
  constructor(stage, opts = {}) {
    const scene = stage.scene
    this.stage = stage
    this.opts = opts
    this.view = { q: 1, ahead: DRAW_FAR }
    // coins stay bright gold in a dark tunnel too (a little self-light)
    const gold = new MeshStandardMaterial({ color: '#FFC24D', metalness: 0.35, roughness: 0.3, emissive: '#c98a12', emissiveIntensity: 0.55 })
    this.coinsB = new InstancedBatch(new CylinderGeometry(0.3, 0.3, 0.07, 18), gold, 256, { castShadow: false })
    const mat = vertexMaterial({ roughness: 0.45, metalness: 0.1 })
    this.magnet = new InstancedBatch(magnetGeometry(), mat, 6, { castShadow: true })
    this.x2 = new InstancedBatch(x2Geometry(), mat, 6, { castShadow: true })
    this.gilam = new InstancedBatch(carpetGeometry(), mat, 6, { castShadow: true })
    // the word gate: arch, doors (two wide, or a Listen gate's three narrow ones with plates), the board
    const gateMat = vertexMaterial({ roughness: 0.55 })
    const doorMat = vertexMaterial({ roughness: 0.7 })
    this.arch = new InstancedBatch(model('arch', archGeometry), gateMat, 3, { castShadow: true, receiveShadow: true })
    this.doors = new InstancedBatch(model('door', () => doorGeometry(DOOR_W)), doorMat, 6, { castShadow: true })
    this.listenDoors = new InstancedBatch(model('listenDoor', () => doorGeometry(LISTEN_W, true)), doorMat, 9, { castShadow: true })
    this.boards = new InstancedBatch(model('board', boardGeometry), gateMat, 3)
    this.archGlow = new InstancedBatch(new SphereGeometry(1, 16, 10), glowMaterial('#ffffff', null, 0.18), 3, { colors: true })
    this.archGlow.renderOrder = 4
    for (const b of [this.coinsB, this.magnet, this.x2, this.gilam, this.arch, this.doors, this.listenDoors, this.boards, this.archGlow]) scene.add(b)

    // a Listen gate's word labels, one per door (a choice without a picture shows its word)
    this.labels = []
    const labelGeo = new PlaneGeometry(1.9, 0.95)
    for (let i = 0; i < 3; i++) {
      const lab = labelTexture()
      const plane = new Mesh(labelGeo, new MeshBasicMaterial({ map: lab.t, transparent: true, toneMapped: false, depthWrite: false }))
      plane.visible = false
      plane.userData = { lab, text: '' }
      scene.add(plane)
      this.labels.push(plane)
    }

    // the shield: a soft bubble around Toby
    this.shield = new Mesh(new SphereGeometry(0.95, 20, 14), new MeshBasicMaterial({
      color: '#7fe3ff', transparent: true, opacity: 0.16, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    }))
    this.shield.visible = false
    this.shield.renderOrder = 6
    scene.add(this.shield)
    this.t = 0
    this.glowScale = [GLOW_SCALE[0], GLOW_SCALE[1], GLOW_SCALE[2]]
  }

  /* pics: the shared picture batch (begun by the scene) · atlas: PictureAtlas */
  update(game, dt, pics, atlas) {
    this.t += dt
    const t = this.t
    const dist = game.dist
    const AHEAD = viewRange(this.stage, this.opts, this.view).ahead - 4
    // coins
    const c = game.coins
    const b = this.coinsB
    b.begin()
    for (let i = 0; i < c.cap; i++) {
      if (!c.alive[i]) continue
      const z = -(c.s[i] - dist)
      if (z > 0.6 || z < -AHEAD) continue                // a coin Toby passed never fills the camera
      b.addRot(c.x[i], c.y[i], z, Math.PI / 2, 0, t * 3 + c.s[i] * 0.4, 1)
    }
    b.end()
    // power-ups
    this.magnet.begin(); this.x2.begin(); this.gilam.begin()
    for (const u of game.pickups) {
      if (!u.alive) continue
      const z = -(u.s - dist)
      if (z > BACK || z < -AHEAD) continue
      const y = 0.9 + Math.sin(t * 3 + u.s) * 0.12
      const batch = u.type === 'magnet' ? this.magnet : u.type === 'x2' ? this.x2 : this.gilam
      batch.addRot(LANE_X[u.lane], y, z, u.type === 'gilam' ? 0.25 : 0, t * 2.2, 0, 1.15)
    }
    this.magnet.end(); this.x2.end(); this.gilam.end()
    // word gates
    this.arch.begin(); this.archGlow.begin(); this.doors.begin(); this.listenDoors.begin(); this.boards.begin()
    let labelsFor = null
    for (const g of game.gates) {
      const z = -(g.s - dist)
      if (z > 20 || z < -AHEAD - 10) continue
      this.arch.add(0, 0, z)
      this.gateGlow(g, z, game.clock, t)
      if (g.listen && g.options) {
        if (!labelsFor) labelsFor = g
        this.listenGate(g, z, game, pics, atlas, labelsFor === g)
        continue
      }
      const ang = this.doorAngle(g, z, game.clock)
      this.doors.add(-4.06, 0, z, ang)
      this.doors.add(4.06, 0, z, Math.PI - ang)
      // the board swings up out of the camera's way once Toby is through
      const th = 1.45 * smooth(clamp((z + 0.5) / 3.5))
      this.boards.addRot(0, BOARD_Y, z, th, 0, 0, 1)
      const it = g.item
      if (it && it.picture && z < 6 && !game.listenMode && PICTURE_PT.has(it.pt)) {
        atlas.wantOne(it.picture)
        const cell = atlas.cell(it.picture)
        const ct = Math.cos(th)
        const sn = Math.sin(th)
        if (cell) pics.addRot(0, BOARD_Y - 1.15 * ct - 0.12 * sn, z - 1.15 * sn + 0.12 * ct, th, 0, 0, 1.9, null, cell)
      }
    }
    this.arch.end(); this.archGlow.end(); this.doors.end(); this.listenDoors.end(); this.boards.end()
    if (!labelsFor) for (const l of this.labels) l.visible = false     // (the nearest Listen gate wears them)
  }

  labelOf(plane, label) {
    if (plane.userData.text !== label) { plane.userData.text = label; drawLabel(plane.userData.lab, label) }
  }

  /*
   * How far a door is open (radians, 0 = shut): Toby pushing it as he gets there (a soft door), and the
   * engine's state on top — 'open' swings wide, 'bump' less wide with a springy wobble (from g.at).
   */
  doorAngle(g, z, clock, mine = true) {
    if (!mine) return 0
    const push = 1.2 * smooth(clamp((z + 1.2) / 2.5))
    const open = g.open || 0
    if (g.state === 'open') return Math.max(push, 1.75 * easeOut(open))
    if (g.state === 'bump') {
      const tau = g.at != null ? Math.max(0, clock - g.at) : 0
      return Math.max(push, 1.2 * easeOut(open) * (1 + 0.3 * Math.exp(-4 * tau) * Math.sin(17 * tau)))
    }
    return push
  }

  /* the arch's glow: turquoise and breathing while it waits, a gold flash when the word opens it */
  gateGlow(g, z, clock, t) {
    const tau = g.at != null ? Math.max(0, clock - g.at) : 0
    if (g.state === 'open') {
      const k = 1 - tau / 0.8
      if (k <= 0) return
      const s = 1 + (1 - k) * 0.25
      this.glowScale[0] = GLOW_SCALE[0] * s
      this.glowScale[1] = GLOW_SCALE[1] * s
      this.archGlow.addRot(0, 3.4, z, 0, 0, 0, this.glowScale, _c.copy(GLOW_OPEN).multiplyScalar(1.6 * k))
    } else if (g.state === 'bump') {
      const k = 1 - tau / 0.35
      if (k > 0) this.archGlow.addRot(0, 3.4, z, 0, 0, 0, GLOW_SCALE, _c.copy(GLOW_WAIT).multiplyScalar(0.6 * k))
    } else if (!g.used) {
      this.archGlow.addRot(0, 3.4, z, 0, 0, 0, GLOW_SCALE, _c.copy(GLOW_WAIT).multiplyScalar(0.85 + 0.15 * Math.sin(t * 3 + g.s)))
    }
  }

  /* a Listen gate: three narrow doors, the choice on each; only the door Toby runs through opens */
  listenGate(g, z, game, pics, atlas, labels) {
    const lane = g.lane >= 0 ? g.lane : z > -1.5 ? game.player.lane : -1
    for (let i = 0; i < 3; i++) {
      const ang = this.doorAngle(g, z, game.clock, i === lane)
      const hx = LISTEN_HINGES[i]
      this.listenDoors.add(hx, 0, z, ang)
      // the plate's middle, turned with the door
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      const lx = LISTEN_W / 2
      const lz = DOOR_T / 2 + 0.07
      const px = hx + lx * ca + lz * sa
      const pz = z - lx * sa + lz * ca
      const o = g.options[i]
      let cell = null
      if (o?.picture) { atlas.wantOne(o.picture); cell = atlas.cell(o.picture) }
      if (cell) pics.addRot(px, PLATE_Y, pz, 0, ang, 0, 1.1, null, cell)
      if (!labels) continue
      const lab = this.labels[i]
      this.labelOf(lab, cell ? '' : o?.text || '')
      lab.visible = !cell && !!o?.text
      lab.position.set(px, PLATE_Y, pz + 0.005)
      lab.rotation.set(0, ang, 0)
      lab.scale.setScalar(0.98)
    }
  }

  shieldAt(p, clock, on) {
    const s = this.shield
    s.visible = on
    if (!on) return
    s.position.set(p.x, p.y + 0.55, 0)
    const pulse = 1 + Math.sin(clock * 9) * 0.04
    s.scale.set(pulse, pulse * 1.05, pulse)
    s.material.opacity = 0.1 + Math.min(1, p.shield) * 0.1
  }
}
