/*
 * TOBY RUN — the world around the track (plan §4): a loop of four Tashkent-inspired places in a "toy
 * diorama" style, the transition props between them and the far skyline. Everything is
 * instanced and refilled each frame from the engine's distance in 6 m slots (no allocation while
 * running); a slot's place is biomes.biomeKeyAt(track, s), and it changes only at a cut (biomes.cutOf).
 *
 *   metro     a ganch-carved vault with ribs, majolica dado, marble walkways, columns, chandeliers, light
 *             strips along the walls and the platform edges (the rhythm that makes speed)
 *   bozor     striped stalls with melon / pomegranate piles, a tiled arcade, lanterns, ikat / suzani shade
 *             cloths high over the street with paper lanterns swaying under them
 *   xiyobon   chinar trees swaying, hedges, benches, fountains, falling leaves, a pigeon flock that scatters
 *   shahar    facades with lit windows, festoon lights chasing along the pavements, street lamps, planters
 *   cuts      metro → bozor: the tunnel mouth, daylight glowing in it · bozor → xiyobon: a tiled garden
 *             gate in a tiled wall · xiyobon → shahar: a park gate between fountain pillars, in a hedge
 *             with railings · shahar → metro: a cutting between rising walls, then the portal under a
 *             colonnade with a canopy (the entrance pavilion)
 *   skyline   one band far away: TV tower, a market dome, portals, blocks (domes / portals only here)
 *
 * Quality (biomes.viewRange): the draw distance (90 m at quality 0) and the fog capped to it + 10 m;
 * light pools under the lamps from quality 2; a second, taller building row from quality 3. Models bake
 * ambient occlusion into their vertex colours once per page (geometry.cachedGeometry); stalls, trees,
 * arcades and buildings vary their colour per instance. update() must run after Environment.blend()
 * (it caps the fog the blend just set).
 *
 * Respect rules: no bread underfoot, no religious buildings as props (domes / portals far away only),
 * no flags, emblems or real brands; the signs are generic Latin text.
 */
import {
  BackSide, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, Shape, ShapeGeometry, SphereGeometry,
} from 'three'
import { InstancedBatch, colorOf, variedColors } from '../../../../games/three/instancing'
import { ModelBuilder } from '../../../../games/three/primitives'
import { cachedGeometry } from '../../../../games/three/geometry'
import { facadeMaterial, facadeTextures, unitBoxOnGround } from '../../../../games/three/facade'
import { glowMaterial, vertexMaterial } from '../../../../games/three/materials'
import { canvasTexture, radialTexture } from '../../../../games/three/textures'
import { hash, seeded } from '../../../../games/three/random'
import { cellUv, ornamentTile } from '../../../../games/three/ornaments'
import { AtlasBuilder } from './kit'
import {
  BIOME_LOOK, DRAW_FAR, EXTRAS_Q, POOLS_Q, SLOT, biomeKeyAt, cutsBetween, viewRange, warmTextures,
} from './biomes'

const BACK = 16
const VAULT_R = 6.35
const VAULT_Y = 2.6
const WALL_X = 6.3
const TRENCH = 36                        // m: the cutting before the metro portal
const TRENCH_H = 4.2                     // m: its walls' height at the portal
const LEAVES = 36
const zOf = (s, dist) => -(s - dist)
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v)

/* models: built once per page with ambient occlusion baked in (a second scene reuses them) */
const AO = {}
const AO_SOFT = { receive: 0, sky: 0.24, groundK: 0.2 }          // foliage: only the top light and the ground
const built = (b, crease, ao = AO) => b.parts.build({ crease, ao })
const model = (key, make) => cachedGeometry(`runner:${key}`, make)

/* the same triangles seen from inside (a soffit under an arch) */
function insideOut(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo
  const p = g.attributes.position
  const n = g.attributes.normal
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i += 3) {
    for (const a of [p, n, uv]) {
      if (!a) continue
      for (let c = 0; c < a.itemSize; c++) {
        const t = a.array[(i + 1) * a.itemSize + c]
        a.array[(i + 1) * a.itemSize + c] = a.array[(i + 2) * a.itemSize + c]
        a.array[(i + 2) * a.itemSize + c] = t
      }
    }
  }
  for (let i = 0; i < n.array.length; i++) n.array[i] = -n.array[i]
  if (g !== geo) geo.dispose()
  return g
}

/* ── geometry: the metro ────────────────────────────────────────────────── */

function ribGeometry() {
  const m = new ModelBuilder()
  m.torus(5.98, 0.2, { radial: 6, tubular: 24, arc: Math.PI, at: [0, VAULT_Y, 0], color: '#efe6d6' })
  m.torus(5.8, 0.06, { radial: 4, tubular: 24, arc: Math.PI, at: [0, VAULT_Y, 0.02], color: '#2BB3C0' })
  for (const x of [-6.02, 6.02]) {
    m.box(0.46, VAULT_Y, 0.46, { at: [x, VAULT_Y / 2, 0], color: '#e7dccb' })
    m.box(0.56, 0.16, 0.56, { at: [x, VAULT_Y - 0.05, 0], color: '#D9982E' })
  }
  return built(m, 40)
}

function columnGeometry() {
  const m = new ModelBuilder()
  m.box(0.82, 0.32, 0.82, { at: [0, 0.16, 0], color: '#d9cdb8' })
  m.cyl(0.36, 0.4, 0.22, { seg: 8, at: [0, 0.42, 0], color: '#efe6d6' })
  m.cyl(0.26, 0.29, 4.6, { seg: 8, at: [0, 2.83, 0], color: '#f4ede1' })
  for (const y of [1.25, 4.4]) m.torus(0.28, 0.045, { radial: 4, tubular: 12, at: [0, y, 0], rot: [Math.PI / 2, 0, 0], color: '#D9982E' })
  m.cyl(0.52, 0.28, 0.62, { seg: 8, at: [0, 5.44, 0], color: '#efe6d6' })
  m.box(1.08, 0.2, 1.08, { at: [0, 5.84, 0], color: '#D9982E' })
  return built(m, 30)
}

// it hangs high, close under the vault (the camera, even over a jump, passes under it)
const CH = 0.95
function chandelierGeometry() {
  const m = new ModelBuilder()
  m.cyl(0.025, 0.025, 0.6, { seg: 4, at: [0, 8.65, 0], color: '#8a6a2a' })
  m.cyl(0.18, 0.06, 0.2, { seg: 10, at: [0, 7.5 + CH, 0], color: '#D9982E' })
  m.torus(0.78, 0.05, { radial: 5, tubular: 24, at: [0, 7.15 + CH, 0], rot: [Math.PI / 2, 0, 0], color: '#D9982E' })
  m.torus(0.46, 0.04, { radial: 5, tubular: 18, at: [0, 7.4 + CH, 0], rot: [Math.PI / 2, 0, 0], color: '#D9982E' })
  m.sphere(0.2, { seg: 10, at: [0, 7.05 + CH, 0], scale: [1, 1.3, 1], color: '#e9d39a' })
  m.sphere(0.07, { seg: 6, at: [0, 6.72 + CH, 0], color: '#D9982E' })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const x = Math.cos(a) * 0.78
    const z = Math.sin(a) * 0.78
    m.cyl(0.035, 0.035, 0.16, { seg: 5, at: [x, 7.25 + CH, z], color: '#fff6e0' })
    m.sphere(0.05, { seg: 5, at: [x * 1.02, 6.95 + CH, z * 1.02], scale: [1, 1.6, 1], color: '#cfe8ff' })
  }
  return built(m, 50, { ...AO, ground: 0 })
}

/* ── geometry: the bozor ────────────────────────────────────────────────── */

/* a market stall facing +z: table with a suzani cloth, fruit piles, crates, a striped awning */
function stallGeometry(variant) {
  const b = new AtlasBuilder()
  b.box(2.6, 0.8, 1.4, { at: [0, 0.4, 0], color: '#9c7148' })
  b.box(2.72, 0.06, 1.52, { at: [0, 0.83, 0], cell: 'suzani' })
  for (const x of [-1.3, 1.3]) for (const z of [-0.7, 0.75]) b.cyl(0.05, 0.05, 2.7, { seg: 6, at: [x, 1.35, z], color: '#7b5a3a' })
  // the awning, sloping down toward the front, with a scalloped edge
  b.box(3.0, 0.06, 2.1, { at: [0, 2.55, 0.25], rot: [0.22, 0, 0], cell: 'awning' })
  for (let i = 0; i < 8; i++) b.cyl(0.19, 0.19, 0.04, { seg: 10, start: 0, arc: Math.PI, at: [-1.31 + i * 0.375, 2.28, 1.28], rot: [Math.PI / 2, 0, 0], color: i % 2 ? '#F6EBD9' : '#2BB3C0' })
  const rnd = seeded(variant ? 31 : 17)
  if (variant === 0) {
    // melons and watermelons
    for (let i = 0; i < 9; i++) {
      const x = -1.05 + (i % 5) * 0.52 + (i > 4 ? 0.26 : 0)
      const y = i > 4 ? 1.2 : 0.99
      const z = i > 4 ? -0.05 : (rnd() - 0.5) * 0.3
      if (i % 3 === 0) b.sphere(0.26, { seg: 10, at: [x, y, z], scale: [1, 0.9, 1], color: '#2f6b3a' })
      else b.sphere(0.21, { seg: 10, at: [x, y, z], scale: [1.35, 0.85, 0.9], color: '#E8C35A' })
    }
  } else {
    // pomegranates, apricots and grapes in shallow baskets
    for (let k = 0; k < 3; k++) {
      const cx = -0.85 + k * 0.85
      b.cyl(0.38, 0.3, 0.12, { seg: 12, at: [cx, 0.92, 0], color: '#c49a5c' })
      const col = k === 0 ? '#C8323F' : k === 1 ? '#F2A23A' : '#6A3F7A'
      const r = k === 0 ? 0.11 : k === 1 ? 0.075 : 0.06
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2
        const rr = i === 0 ? 0 : 0.2
        b.sphere(r, { seg: 7, at: [cx + Math.cos(a) * rr * (i ? 1 : 0), 1.04 + (i ? 0 : 0.08), Math.sin(a) * rr * (i ? 1 : 0)], color: col })
      }
      if (k === 0) b.cone(0.03, 0.06, { seg: 5, at: [cx, 1.2, 0], color: '#8c2430' })
    }
  }
  // crates in front
  for (const x of [-0.75, 0.75]) {
    b.box(0.7, 0.42, 0.5, { at: [x, 0.21, 1.05], color: '#b98b57' })
    b.box(0.72, 0.05, 0.52, { at: [x, 0.3, 1.05], color: '#8d6438' })
    for (let i = 0; i < 4; i++) b.sphere(0.1, { seg: 6, at: [x - 0.22 + i * 0.15, 0.46, 1.05], color: variant ? '#F2A23A' : '#9BC24A' })
  }
  return built(b, 40)
}

/* the bozor arcade: a long low building with arched niches and a majolica band, front at +z */
function arcadeGeometry() {
  const b = new AtlasBuilder()
  const L = 12
  b.box(L, 5.2, 4, { at: [0, 2.6, 0], color: '#E9D9BE' })
  b.box(L + 0.2, 0.45, 4.2, { at: [0, 5.35, 0], color: '#d9c4a2' })
  for (let i = 0; i < 17; i++) b.plane(0.7, 0.7, { at: [-L / 2 + 0.35 + i * 0.7058, 4.55, 2.012], cell: 'tile' })
  for (let i = 0; i < 3; i++) {
    const x = -4 + i * 4
    b.box(2.4, 2.6, 0.1, { at: [x, 1.3, 2.0], color: '#3d2f26' })
    b.cyl(1.2, 1.2, 0.1, { seg: 14, start: -Math.PI / 2, arc: Math.PI, at: [x, 2.6, 2.0], rot: [Math.PI / 2, 0, 0], color: '#3d2f26' })
    b.torus(1.32, 0.09, { radial: 4, tubular: 14, arc: Math.PI, at: [x, 2.6, 2.03], color: '#2BB3C0' })
    for (const sx of [-1.32, 1.32]) b.box(0.18, 2.6, 0.08, { at: [x + sx, 1.3, 2.03], color: '#2BB3C0' })
    // a warm shop light inside
    b.box(1.6, 0.9, 0.04, { at: [x, 1.3, 2.06], color: '#f1c27a' })
  }
  // small domes on the roof line (market roofs, plain)
  for (const x of [-4, 4]) b.sphere(1.0, { seg: 12, theta: Math.PI / 2, at: [x, 5.55, -0.4], color: '#d9c4a2' })
  return built(b, 40)
}

function lanternGeometry() {
  const m = new ModelBuilder()
  m.cyl(0.07, 0.1, 3.4, { seg: 7, at: [0, 1.7, 0], color: '#23262f' })
  m.box(0.34, 0.12, 0.34, { at: [0, 3.42, 0], color: '#23262f' })
  m.cyl(0.13, 0.17, 0.42, { seg: 6, at: [0, 3.68, 0], color: '#f7e2b2' })
  m.cone(0.24, 0.24, { seg: 6, at: [0, 4.0, 0], color: '#23262f' })
  m.sphere(0.05, { seg: 5, at: [0, 4.15, 0], color: '#D9982E' })
  return built(m, 40)
}

/* a shade cloth high over the bozor street: two poles, four ikat / suzani panels sagging between them */
function canopyGeometry() {
  const b = new AtlasBuilder()
  const X = 8.4
  for (const sx of [-1, 1]) {
    b.cyl(0.09, 0.12, 9.8, { seg: 7, at: [sx * X, 4.9, 0], color: '#7b5a3a' })
    b.sphere(0.16, { seg: 8, at: [sx * X, 9.85, 0], color: '#D9982E' })
  }
  // (x, y) along the rope: the poles' tops sag to the middle
  const pts = [[-X, 9.6], [-X / 2, 9.15], [0, 9.0], [X / 2, 9.15], [X, 9.6]]
  for (let i = 0; i < 4; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    const w = Math.hypot(x1 - x0, y1 - y0)
    const g = new PlaneGeometry(w, 2.6)
    cellUv(g, i % 2 ? 'suzani' : 'ikat')
    g.rotateX(Math.PI / 2)                                            // facing down: seen from the street
    b.parts.add(g, { at: [(x0 + x1) / 2, (y0 + y1) / 2, 0], rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)], color: '#ffffff' })
    // a fringe of turquoise / cream tassels along the near edge
    b.box(w, 0.12, 0.04, { at: [(x0 + x1) / 2, (y0 + y1) / 2 - 0.08, 1.3], rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)], color: i % 2 ? '#2BB3C0' : '#F5B14C' })
  }
  return built(b, 30, { ...AO, ground: 0 })
}

/* ── geometry: the xiyobon ──────────────────────────────────────────────── */

function chinarGeometry(seed) {
  const m = new ModelBuilder()
  const rnd = seeded(seed)
  m.cyl(0.26, 0.4, 3.6, { seg: 8, at: [0, 1.8, 0], color: '#cdbb9b' })
  m.beam([0, 3.2, 0], [0.9, 4.6, 0.2], 0.16, { color: '#c4b190' })
  m.beam([0, 3.4, 0], [-0.8, 4.9, -0.3], 0.15, { color: '#c4b190' })
  const greens = ['#5E8F45', '#6FA04F', '#4F7F3C', '#7BAE58']
  for (let i = 0; i < 6; i++) {
    const a = rnd() * Math.PI * 2
    const r = 0.9 + rnd() * 1.1
    m.blob(1.05 + rnd() * 0.7, { at: [Math.cos(a) * r, 4.7 + rnd() * 1.8, Math.sin(a) * r], color: greens[i % greens.length], seed: seed + i * 3 })
  }
  m.blob(1.5, { at: [0, 6.3, 0], color: greens[1], seed: seed + 40 })
  return built(m, 80, AO_SOFT)
}

function hedgeGeometry() {
  const m = new ModelBuilder()
  for (let i = 0; i < 6; i++) m.blob(0.56, { at: [0, 0.42, -2.5 + i], scale: [0.85, 0.8, 1.1], color: i % 2 ? '#4f8a43' : '#5b9a4b', seed: 50 + i, detail: 1 })
  return built(m, 80, AO_SOFT)
}

function parkBenchGeometry() {
  const m = new ModelBuilder()
  for (const z of [-0.85, 0.85]) {
    m.box(0.08, 0.45, 0.5, { at: [0, 0.22, z], color: '#2b2f3a' })
    m.box(0.08, 0.5, 0.08, { at: [-0.22, 0.7, z], color: '#2b2f3a' })
  }
  for (let i = 0; i < 3; i++) m.box(0.12, 0.05, 2.0, { at: [0.12 - i * 0.14, 0.48, 0], color: '#b07a4a' })
  for (let i = 0; i < 2; i++) m.box(0.05, 0.12, 2.0, { at: [-0.24, 0.72 + i * 0.17, 0], color: '#b07a4a' })
  return built(m, 30)
}

function fountainGeometry() {
  const b = new AtlasBuilder()
  b.cyl(1.9, 2.0, 0.55, { seg: 24, at: [0, 0.27, 0], cell: 'tile' })
  b.cyl(2.0, 2.0, 0.08, { seg: 24, at: [0, 0.57, 0], color: '#efe6d6' })
  b.cyl(1.75, 1.75, 0.04, { seg: 24, at: [0, 0.5, 0], color: '#7fcfe0' })
  b.cyl(0.18, 0.26, 1.1, { seg: 10, at: [0, 0.9, 0], color: '#efe6d6' })
  b.cyl(0.75, 0.25, 0.25, { seg: 16, at: [0, 1.5, 0], color: '#efe6d6' })
  b.cyl(0.66, 0.66, 0.03, { seg: 16, at: [0, 1.61, 0], color: '#8fd8e6' })
  return built(b, 40)
}

function jetGeometry() {
  const m = new ModelBuilder()
  m.cone(0.12, 1.4, { seg: 8, at: [0, 2.3, 0], color: '#ffffff' })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    m.beam([0, 1.65, 0], [Math.cos(a) * 1.4, 0.6, Math.sin(a) * 1.4], 0.035, { color: '#ffffff', seg: 4 })
  }
  return m.build({ crease: 30 })
}

function pigeonGeometry(pose) {
  const m = new ModelBuilder()
  m.sphere(0.12, { seg: 7, at: [0, 0.14, 0], scale: [0.8, 0.85, 1.3], color: '#8a90a0' })
  m.sphere(0.07, { seg: 6, at: [0, 0.25, -0.13], color: '#9aa1b2' })
  m.cone(0.025, 0.06, { seg: 4, at: [0, 0.25, -0.21], rot: [-Math.PI / 2, 0, 0], color: '#e0a640' })
  m.box(0.14, 0.03, 0.12, { at: [0, 0.14, 0.2], color: '#6d7384' })
  if (pose === 'sit') {
    for (const sx of [-1, 1]) m.box(0.04, 0.09, 0.22, { at: [sx * 0.085, 0.16, 0.02], color: '#757b8c' })
  } else {
    const up = pose === 'up' ? 0.5 : -0.35
    for (const sx of [-1, 1]) m.box(0.3, 0.025, 0.16, { at: [sx * 0.2, 0.16 + up * 0.15, 0.02], rot: [0, 0, sx * up], color: '#757b8c' })
  }
  return m.build({ crease: 40 })
}

/* ── geometry: the shahar ───────────────────────────────────────────────── */

function streetLampGeometry() {
  const m = new ModelBuilder()
  m.cyl(0.06, 0.09, 4.6, { seg: 6, at: [0, 2.3, 0], color: '#2d3240' })
  m.box(1.0, 0.08, 0.08, { at: [-0.46, 4.55, 0], color: '#2d3240' })
  m.box(0.46, 0.1, 0.26, { at: [-0.86, 4.5, 0], color: '#2d3240' })
  return built(m, 40)
}

function planterGeometry() {
  const m = new ModelBuilder()
  m.box(1.0, 0.6, 1.0, { at: [0, 0.3, 0], color: '#3d4252' })
  m.box(1.06, 0.06, 1.06, { at: [0, 0.6, 0], color: '#C9A15A' })
  m.cyl(0.07, 0.09, 1.3, { seg: 6, at: [0, 1.2, 0], color: '#6b5843' })
  m.blob(0.75, { at: [0, 2.2, 0], color: '#3f6f4a', seed: 77 })
  return built(m, 80)
}

/* ── geometry: the transitions ──────────────────────────────────────────── */

/* the tunnel mouth: a cream facade with an arch the size of the vault, a girih band and a METRO sign */
function portalGeometry() {
  const b = new AtlasBuilder()
  const D = 1.4
  const top = VAULT_Y + VAULT_R
  b.box(9, 13, D, { at: [-(VAULT_R + 4.5), 6.5, 0], color: '#EFE4D2' })
  b.box(9, 13, D, { at: [VAULT_R + 4.5, 6.5, 0], color: '#EFE4D2' })
  b.box(VAULT_R * 2, 13 - top, D, { at: [0, top + (13 - top) / 2, 0], color: '#EFE4D2' })
  // the spandrels between the arch and its frame
  const sp = new Shape()
  sp.moveTo(-VAULT_R, VAULT_Y)
  sp.lineTo(-VAULT_R, top)
  sp.lineTo(VAULT_R, top)
  sp.lineTo(VAULT_R, VAULT_Y)
  sp.absarc(0, VAULT_Y, VAULT_R, 0, Math.PI, false)
  const spGeo = new ShapeGeometry(sp, 24)
  b.add(spGeo, { at: [0, 0, D / 2], color: '#EFE4D2' })
  const spBack = new ShapeGeometry(sp, 24)
  b.add(spBack, { at: [0, 0, -D / 2], rot: [0, Math.PI, 0], scale: [-1, 1, 1], color: '#EFE4D2' })
  // frame, bands and signs on the front (+z)
  b.torus(VAULT_R + 0.35, 0.32, { radial: 6, tubular: 28, arc: Math.PI, at: [0, VAULT_Y, D / 2 + 0.05], color: '#2E5AAC' })
  b.torus(VAULT_R + 0.82, 0.12, { radial: 4, tubular: 28, arc: Math.PI, at: [0, VAULT_Y, D / 2 + 0.05], color: '#F5B14C' })
  for (const sx of [-1, 1]) {
    b.box(0.64, VAULT_Y, 0.4, { at: [sx * (VAULT_R + 0.35), VAULT_Y / 2, D / 2 + 0.05], color: '#2E5AAC' })
    for (let i = 0; i < 4; i++) b.plane(2.4, 2.4, { at: [sx * (VAULT_R + 2.6), 1.4 + i * 2.4, D / 2 + 0.02], cell: 'tile' })
  }
  for (let i = 0; i < 13; i++) b.plane(1.4, 1.4, { at: [-8.4 + i * 1.4, 10.1, D / 2 + 0.02], cell: 'girih' })
  b.box(30, 0.5, D + 0.3, { at: [0, 13.1, 0], color: '#d9c4a2' })
  const sign = new PlaneGeometry(6.4, 2.9)
  const uv = sign.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setY(i, 0.25 + uv.getY(i) * 0.5)
  b.add(sign, { at: [0, 11.6, D / 2 + 0.04], cell: 'metro' })
  return built(b, 30)
}

/* the metro entrance pavilion in front of the portal (+z): four tall lapis columns under a canopy slab */
function pavilionGeometry() {
  const b = new AtlasBuilder()
  const Z = 5.6
  for (const x of [-11.2, -7.6, 7.6, 11.2]) {
    b.box(0.95, 0.45, 0.95, { at: [x, 0.22, Z], color: '#d9c4a2' })
    b.cyl(0.36, 0.42, 13.2, { seg: 10, at: [x, 6.9, Z], color: '#2E5AAC' })
    for (const y of [1.2, 12.4]) b.torus(0.42, 0.06, { radial: 4, tubular: 12, at: [x, y, Z], rot: [Math.PI / 2, 0, 0], color: '#D9982E' })
    b.box(1.15, 0.45, 1.15, { at: [x, 13.6, Z], color: '#D9982E' })
  }
  b.box(25, 0.6, 6.8, { at: [0, 14.1, 2.9], color: '#EFE4D2' })
  b.box(25.2, 0.14, 7.0, { at: [0, 13.74, 2.9], color: '#2BB3C0' })
  for (let i = 0; i < 18; i++) b.plane(1.38, 0.55, { at: [-11.73 + i * 1.38, 14.1, 6.31], cell: 'girih' })
  return built(b, 30)
}

/* one 6 m slot of the cutting's wall, its top at y = 0 (the slot's height and slope come from the
   instance matrix): tiles along the top on both faces, a coping, a railing */
function trenchWallGeometry() {
  const b = new AtlasBuilder()
  b.box(0.6, 6, SLOT + 0.02, { at: [0, -3, 0], color: '#d8ccb6' })
  b.box(0.8, 0.14, SLOT + 0.04, { at: [0, 0.07, 0], color: '#F6EBD9' })
  for (const fx of [-1, 1]) {
    for (let i = 0; i < 6; i++) b.plane(0.98, 0.6, { at: [fx * 0.302, -0.75, -2.5 + i], rot: [0, fx * Math.PI / 2, 0], cell: 'tile' })
    b.box(0.02, 0.1, SLOT, { at: [fx * 0.305, -1.12, 0], color: '#2BB3C0' })
  }
  for (let i = 0; i < 6; i++) b.box(0.05, 0.9, 0.05, { at: [0, 0.59, -2.5 + i], color: '#2d3240' })
  b.box(0.06, 0.06, SLOT + 0.02, { at: [0, 1.05, 0], color: '#2d3240' })
  return built(b, 30, { ...AO, ground: 0 })
}

/* bozor → xiyobon: a tiled garden gate — two tiled piers with small turquoise kiosks on top, a round arch
   with tiled spandrels, a girih band under the cornice. Front at +z, the arch 11 m wide */
function tileGateGeometry() {
  const b = new AtlasBuilder()
  const W = 2.4
  const H = 10
  const X = 6.7
  const R = X - W / 2                       // the arch's inner radius (5.5)
  const Y = 4.0                             // where it springs
  for (const sx of [-1, 1]) {
    const x = sx * X
    b.box(W, H, W, { at: [x, H / 2, 0], color: '#EFE4D2' })
    b.box(W + 0.3, 0.45, W + 0.3, { at: [x, 0.22, 0], color: '#d9c4a2' })
    for (const fz of [-1, 1]) {
      const z = fz * (W / 2 + 0.012)
      const ry = fz < 0 ? Math.PI : 0
      for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) b.plane(1.0, 1.0, { at: [x - 0.52 + i * 1.04, 1.5 + j * 1.6, z], rot: [0, ry, 0], cell: 'tile' })
      b.plane(2.2, 0.62, { at: [x, 8.3, z], rot: [0, ry, 0], cell: 'girih' })
    }
    b.plane(1.5, 3.0, { at: [x - sx * (W / 2 + 0.012), 2.1, 0], rot: [0, -sx * Math.PI / 2, 0], cell: 'tile' })
    // a small kiosk on top: four posts and a pyramid roof
    for (const px of [-0.75, 0.75]) for (const pz of [-0.75, 0.75]) b.cyl(0.07, 0.07, 1.3, { seg: 6, at: [x + px, H + 1.25 + 0.65, pz], color: '#F6EBD9' })
    b.box(1.9, 0.12, 1.9, { at: [x, H + 1.3, 0], color: '#F6EBD9' })
    b.cone(1.45, 1.1, { seg: 4, at: [x, H + 3.1, 0], rot: [0, Math.PI / 4, 0], color: '#2BB3C0' })
    b.sphere(0.16, { seg: 8, at: [x, H + 3.75, 0], color: '#D9982E' })
  }
  // the band over the arch and its cornice
  b.box(2 * X + W, 1.25, W, { at: [0, H - 0.62, 0], color: '#EFE4D2' })
  for (const fz of [-1, 1]) {
    for (let i = 0; i < 8; i++) b.plane(1.2, 0.9, { at: [-4.2 + i * 1.2, H - 0.62, fz * (W / 2 + 0.012)], rot: [0, fz < 0 ? Math.PI : 0, 0], cell: 'girih' })
  }
  b.box(2 * X + W + 0.5, 0.3, W + 0.4, { at: [0, H + 0.15, 0], color: '#2BB3C0' })
  b.box(2 * X + W + 0.2, 0.9, W + 0.1, { at: [0, H + 0.75, 0], color: '#E3D3B6' })
  // the arch: a ring on both faces, the soffit, the spandrels
  for (const fz of [-1, 1]) {
    b.torus(R + 0.22, 0.24, { radial: 6, tubular: 28, arc: Math.PI, at: [0, Y, fz * (W / 2 + 0.06)], color: '#2E5AAC' })
    b.torus(R + 0.6, 0.08, { radial: 4, tubular: 28, arc: Math.PI, at: [0, Y, fz * (W / 2 + 0.04)], color: '#F5B14C' })
  }
  b.add(insideOut(new CylinderGeometry(R, R, W, 24, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2)), { at: [0, Y, 0], color: '#2BB3C0' })
  const top = H - 1.25
  const sp = new Shape()
  sp.moveTo(-R, Y)
  sp.lineTo(-R, top)
  sp.lineTo(R, top)
  sp.lineTo(R, Y)
  sp.absarc(0, Y, R, 0, Math.PI, false)
  b.add(new ShapeGeometry(sp, 20), { at: [0, 0, W / 2], color: '#EFE4D2' })
  b.add(new ShapeGeometry(sp, 20), { at: [0, 0, -W / 2], rot: [0, Math.PI, 0], scale: [-1, 1, 1], color: '#EFE4D2' })
  for (const sx of [-1, 1]) for (const fz of [-1, 1]) {
    b.plane(1.3, 1.3, { at: [sx * 4.15, 8.1, fz * (W / 2 + 0.014)], rot: [0, fz < 0 ? Math.PI : 0, 0], cell: 'girih' })
  }
  return built(b, 30)
}

/* one 6 m piece of the tiled garden wall (along x), centred */
function tileWallGeometry() {
  const b = new AtlasBuilder()
  b.box(SLOT, 3.6, 0.9, { at: [0, 1.8, 0], color: '#EFE4D2' })
  b.box(SLOT + 0.02, 0.5, 1.0, { at: [0, 0.25, 0], color: '#d9c4a2' })
  b.box(SLOT + 0.04, 0.22, 1.1, { at: [0, 3.7, 0], color: '#2BB3C0' })
  for (const fz of [-1, 1]) {
    for (let i = 0; i < 6; i++) b.plane(0.98, 0.98, { at: [-2.5 + i, 2.75, fz * 0.462], rot: [0, fz < 0 ? Math.PI : 0, 0], cell: 'tile' })
    b.box(SLOT, 0.08, 0.02, { at: [0, 2.2, fz * 0.46], color: '#2E5AAC' })
  }
  b.box(0.7, 4.3, 1.2, { at: [-SLOT / 2, 2.15, 0], color: '#E3D3B6' })
  b.sphere(0.22, { seg: 8, at: [-SLOT / 2, 4.5, 0], color: '#2BB3C0' })
  return built(b, 30)
}

/* xiyobon → shahar: the park gate — two fountain pillars (basin, shaft, two bowls the jets spill from)
   and a wrought-iron arch with a sun medallion over the track. Front at +z */
function parkGateGeometry() {
  const m = new ModelBuilder()
  const X = 5.9
  for (const sx of [-1, 1]) {
    const x = sx * X
    m.cyl(1.05, 1.15, 0.7, { seg: 16, at: [x, 0.35, 0], color: '#d9cdb8' })
    m.cyl(0.97, 0.97, 0.04, { seg: 16, at: [x, 0.66, 0], color: '#7fcfe0' })
    m.cyl(0.42, 0.5, 3.6, { seg: 12, at: [x, 2.5, 0], color: '#f4ede1' })
    for (const y of [1.2, 3.9]) m.torus(0.46, 0.06, { radial: 4, tubular: 14, at: [x, y, 0], rot: [Math.PI / 2, 0, 0], color: '#D9982E' })
    m.cyl(1.1, 0.45, 0.45, { seg: 16, at: [x, 4.5, 0], color: '#efe6d6' })
    m.cyl(1.0, 1.0, 0.04, { seg: 16, at: [x, 4.72, 0], color: '#8fd8e6' })
    m.cyl(0.14, 0.2, 0.9, { seg: 8, at: [x, 5.15, 0], color: '#efe6d6' })
    m.cyl(0.6, 0.25, 0.25, { seg: 12, at: [x, 5.7, 0], color: '#efe6d6' })
    m.cyl(0.52, 0.52, 0.03, { seg: 12, at: [x, 5.81, 0], color: '#8fd8e6' })
  }
  const Y = 5.2
  m.torus(5.6, 0.08, { radial: 5, tubular: 30, arc: Math.PI, at: [0, Y, 0], color: '#2b2f3a' })
  m.torus(5.0, 0.06, { radial: 5, tubular: 28, arc: Math.PI, at: [0, Y, 0], color: '#2b2f3a' })
  for (let i = 1; i < 12; i++) {
    const a = (i / 12) * Math.PI
    m.beam([Math.cos(a) * 5.0, Y + Math.sin(a) * 5.0, 0], [Math.cos(a) * 5.6, Y + Math.sin(a) * 5.6, 0], 0.035, { color: '#2b2f3a', seg: 4 })
    if (i % 2) m.torus(0.2, 0.03, { radial: 3, tubular: 10, at: [Math.cos(a) * 5.3, Y + Math.sin(a) * 5.3, 0], color: '#D9982E' })
  }
  m.cyl(0.6, 0.6, 0.08, { seg: 16, at: [0, Y + 6.1, 0], rot: [Math.PI / 2, 0, 0], color: '#D9982E' })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    m.beam([Math.cos(a) * 0.6, Y + 6.1 + Math.sin(a) * 0.6, 0], [Math.cos(a) * 0.95, Y + 6.1 + Math.sin(a) * 0.95, 0], 0.05, { color: '#F5B14C', seg: 4 })
  }
  return built(m, 40)
}

/* one 6 m piece of the park's edge (along x): a clipped hedge with an iron railing, gold tips */
function parkFenceGeometry() {
  const m = new ModelBuilder()
  m.box(SLOT, 1.5, 1.1, { at: [0, 0.75, 0], color: '#4f8a43' })
  m.box(SLOT + 0.02, 0.14, 1.14, { at: [0, 1.5, 0], color: '#5b9a4b' })
  for (let i = 0; i < 10; i++) {
    const x = -SLOT / 2 + 0.3 + i * 0.6
    m.box(0.05, 1.5, 0.05, { at: [x, 2.3, 0], color: '#2b2f3a' })
    m.cone(0.05, 0.14, { seg: 4, at: [x, 3.12, 0], color: '#D9982E' })
  }
  m.box(SLOT, 0.06, 0.06, { at: [0, 2.95, 0], color: '#2b2f3a' })
  m.box(SLOT, 0.05, 0.05, { at: [0, 1.75, 0], color: '#2b2f3a' })
  m.box(0.55, 3.4, 1.25, { at: [-SLOT / 2, 1.7, 0], color: '#e7dccb' })
  m.box(0.7, 0.16, 1.4, { at: [-SLOT / 2, 3.45, 0], color: '#D9982E' })
  return built(m, 30)
}

/* the far skyline: white silhouettes (tinted by the material) — TV tower, market domes, portals, blocks */
function skylineTexture() {
  return canvasTexture(2048, 256, (g, w, h) => {
    const rnd = seeded(41)
    g.clearRect(0, 0, w, h)
    const base = h - 18
    // far layer: soft hills and tree clumps
    g.fillStyle = 'rgba(255,255,255,0.45)'
    g.beginPath()
    g.moveTo(0, h)
    for (let x = 0; x <= w; x += 16) g.lineTo(x, base - 22 - Math.sin(x * 0.006) * 10 - rnd() * 8)
    g.lineTo(w, h)
    g.fill()
    g.fillStyle = 'rgba(255,255,255,0.62)'
    for (let i = 0; i < 46; i++) {
      const x = rnd() * w
      const bw = 26 + rnd() * 50
      const bh = 26 + rnd() * 52
      g.fillRect(x, base - bh, bw, bh + 20)
    }
    // near layer: crisp silhouettes
    g.fillStyle = '#ffffff'
    const block = (x, bw, bh) => g.fillRect(x, base - bh, bw, bh + 20)
    for (let i = 0; i < 30; i++) block(rnd() * w, 30 + rnd() * 46, 20 + rnd() * 36)
    // a market dome on a drum, with small domes beside it
    const dome = (cx, r, drum) => {
      g.fillRect(cx - r * 1.05, base - drum, r * 2.1, drum + 20)
      g.beginPath(); g.ellipse(cx, base - drum, r, r * 0.86, 0, Math.PI, 0); g.fill()
    }
    dome(520, 62, 26)
    dome(430, 26, 18); dome(612, 26, 18); dome(380, 18, 14)
    // portals (pishtaq): a tall frame with the arch cut out
    const portal = (cx, pw, ph) => {
      g.fillRect(cx - pw / 2, base - ph, pw, ph + 20)
      g.globalCompositeOperation = 'destination-out'
      g.beginPath()
      g.moveTo(cx - pw * 0.28, base)
      g.lineTo(cx - pw * 0.28, base - ph * 0.55)
      g.quadraticCurveTo(cx - pw * 0.28, base - ph * 0.82, cx, base - ph * 0.86)
      g.quadraticCurveTo(cx + pw * 0.28, base - ph * 0.82, cx + pw * 0.28, base - ph * 0.55)
      g.lineTo(cx + pw * 0.28, base)
      g.fill()
      g.globalCompositeOperation = 'source-over'
    }
    portal(760, 84, 98)
    portal(250, 64, 74)
    // the TV tower: tripod legs, a long shaft, a pod and a needle
    const tx = 1180
    g.beginPath()
    g.moveTo(tx - 34, base + 2); g.lineTo(tx - 6, base - 70); g.lineTo(tx + 6, base - 70); g.lineTo(tx + 34, base + 2); g.lineTo(tx + 22, base + 2); g.lineTo(tx, base - 40); g.lineTo(tx - 22, base + 2)
    g.closePath(); g.fill()
    g.fillRect(tx - 5, base - 196, 10, 130)
    g.beginPath(); g.ellipse(tx, base - 150, 22, 9, 0, 0, Math.PI * 2); g.fill()
    g.beginPath(); g.ellipse(tx, base - 112, 14, 6, 0, 0, Math.PI * 2); g.fill()
    g.fillRect(tx - 2, base - 236, 4, 44)
    // modern towers on the right
    for (const [x, bw, bh] of [[1460, 46, 120], [1520, 38, 92], [1600, 54, 140], [1690, 40, 104], [1760, 60, 82], [1860, 44, 126], [1930, 70, 70]]) {
      block(x, bw, bh)
      g.fillRect(x + bw / 2 - 2, base - bh - 16, 4, 16)
    }
    // chinar clumps on the left
    for (let i = 0; i < 16; i++) {
      const x = 20 + i * 12 + rnd() * 20
      g.beginPath(); g.arc(x, base - 30 - rnd() * 18, 18 + rnd() * 12, 0, Math.PI * 2); g.fill()
    }
  }, { mipmaps: true })
}

/* falling water: soft vertical streaks (the curtain's map scrolls down) */
function streakTexture() {
  return canvasTexture(64, 128, (g, w, h) => {
    const rnd = seeded(23)
    g.clearRect(0, 0, w, h)
    for (let i = 0; i < 22; i++) {
      const x = rnd() * w
      const a = 0.25 + rnd() * 0.6
      g.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`
      g.fillRect(x, 0, 1 + rnd() * 2.5, h)
    }
    for (let i = 0; i < 14; i++) {
      g.fillStyle = 'rgba(255,255,255,0.8)'
      g.fillRect(rnd() * w, rnd() * h, 2, 6 + rnd() * 10)
    }
  }, { repeat: true })
}

/* ── the world ──────────────────────────────────────────────────────────── */

const LEAF_COLORS = ['#c8812f', '#d99a3a', '#b8682a', '#9d9a3c', '#e0a94a', '#a85a2a']
const FESTOON = ['#ffd27a', '#7fe3ef', '#ff8f9a']
const MOUTH_SCALE = [13.5, 10.5, 1]
const _c = new Color()
const _m = new Matrix4()

export class World {
  /* opts: { quality, drawDistance } — numbers or () => number (see biomes.viewRange) · reduced: no swaying,
     no falling leaves, no chasing lights */
  constructor(stage, kit, opts = {}) {
    const scene = stage.scene
    this.stage = stage
    this.opts = opts
    this.reduced = !!opts.reduced
    const atlasMat = kit.atlasMaterial({ roughness: 0.78 })
    const vmat = (o) => vertexMaterial(o)
    const add = (b) => { scene.add(b); this.batches.push(b); return b }
    this.batches = []
    const halo = radialTexture([[0, 'rgba(255,255,255,0.95)'], [0.25, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']], 64)
    stage.track(halo)
    // per-instance colour variation (made once)
    this.tintWarm = variedColors('#fbf7f0', 8, { h: 0.05, s: 0.25, l: 0.05 }, 3)
    this.tintGreen = variedColors('#f4fbea', 8, { h: 0.08, s: 0.35, l: 0.07 }, 5)
    this.walls8 = ['#e9dfcc', '#dccfb5', '#ecd3c0', '#d6d6d2', '#cdd8de', '#d2e0d3', '#efece6', '#e6d2b8'].map(colorOf)

    // metro
    const vaultTex = new CanvasTexture(ornamentTile('ganch'))
    vaultTex.colorSpace = SRGBColorSpace
    vaultTex.wrapS = RepeatWrapping
    vaultTex.wrapT = RepeatWrapping
    vaultTex.repeat.set(7, 2.4)
    vaultTex.anisotropy = 8
    stage.track(vaultTex)
    const vault = new CylinderGeometry(VAULT_R, VAULT_R, SLOT + 0.02, 26, 1, true, -Math.PI / 2, Math.PI)
    vault.rotateX(-Math.PI / 2)
    vault.translate(0, VAULT_Y, 0)
    this.vaultMat = new MeshStandardMaterial({ map: vaultTex, color: '#f3ead9', roughness: 0.92, side: BackSide })
    this.vault = add(new InstancedBatch(vault, this.vaultMat, 30))
    this.ribs = add(new InstancedBatch(model('rib', ribGeometry), vmat({ roughness: 0.6 }), 30))
    this.wallMat = kit.tileMaterial('tile', 1.3, 'xy', { roughness: 0.35 })
    this.walls = add(new InstancedBatch(new PlaneGeometry(SLOT, VAULT_Y), this.wallMat, 60))
    this.walkMat = kit.tileMaterial('marble', 2.4, 'xz', { roughness: 0.3 })
    this.walks = add(new InstancedBatch(new PlaneGeometry(1.94, SLOT).rotateX(-Math.PI / 2), this.walkMat, 60, { receiveShadow: true }))
    this.columns = add(new InstancedBatch(model('column', columnGeometry), vmat({ roughness: 0.35 }), 30, { castShadow: true }))
    this.chandeliers = add(new InstancedBatch(model('chandelier', chandelierGeometry), vmat({ roughness: 0.3, metalness: 0.55 }), 14))
    // light strips: along the top of the dado and the walkways' edges, one per slot (the rhythm of speed)
    this.strips = add(new InstancedBatch(new BoxGeometry(0.07, 0.06, SLOT - 0.7), new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 120, { colors: true }))

    // transitions
    this.portals = add(new InstancedBatch(model('portal', portalGeometry), kit.atlasMaterial({ roughness: 0.8 }), 3, { receiveShadow: true }))
    this.pavilions = add(new InstancedBatch(model('pavilion', pavilionGeometry), atlasMat, 2, { castShadow: true }))
    this.trench = add(new InstancedBatch(model('trench', trenchWallGeometry), atlasMat, 28))
    this.decks = add(new InstancedBatch(new BoxGeometry(10, 6, SLOT + 0.02).translate(0, -3, 0), kit.tileMaterial('paving', 3, 'xz'), 28, { colors: true, receiveShadow: true }))
    this.tileGates = add(new InstancedBatch(model('tileGate', tileGateGeometry), atlasMat, 2, { castShadow: true, receiveShadow: true }))
    this.tileWalls = add(new InstancedBatch(model('tileWall', tileWallGeometry), atlasMat, 20, { receiveShadow: true }))
    this.parkGates = add(new InstancedBatch(model('parkGate', parkGateGeometry), vmat({ roughness: 0.55 }), 2, { castShadow: true }))
    const streaks = streakTexture()
    streaks.repeat.set(3, 1.4)
    stage.track(streaks)
    this.curtainMat = new MeshBasicMaterial({ color: '#dff6ff', map: streaks, transparent: true, opacity: 0.5, depthWrite: false, side: DoubleSide })
    this.curtains = add(new InstancedBatch(new CylinderGeometry(1.08, 1.0, 4.04, 18, 1, true).translate(0, 2.69, 0), this.curtainMat, 4))
    this.fences = add(new InstancedBatch(model('fence', parkFenceGeometry), vmat({ roughness: 0.8 }), 20, { receiveShadow: true }))
    const hazeTex = radialTexture([[0, 'rgba(255,255,255,0.9)'], [0.45, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']], 128)
    stage.track(hazeTex)
    this.mouth = add(new InstancedBatch(new PlaneGeometry(1, 1), glowMaterial('#ffffff', hazeTex, 0.85), 2, { colors: true }))
    this.mouth.renderOrder = 3

    // bozor (a stall per slot, either kind by hash: up to 23 of one kind in the ≤ 26 slots drawn — a full
    // batch would drop the farthest, popping in)
    this.stalls = [0, 1].map(v => add(new InstancedBatch(model(`stall${v}`, () => stallGeometry(v)), atlasMat, 26, { colors: true, castShadow: true, receiveShadow: true })))
    this.arcades = add(new InstancedBatch(model('arcade', arcadeGeometry), atlasMat, 28, { colors: true, receiveShadow: true }))
    this.lanterns = add(new InstancedBatch(model('lantern', lanternGeometry), vmat({ roughness: 0.5 }), 30))
    this.canopies = add(new InstancedBatch(model('canopy', canopyGeometry), kit.atlasMaterial({ roughness: 0.9, side: DoubleSide }), 10))

    // xiyobon
    // (up to 32 of one kind in the slots drawn: one per slot by hash + a far pair every third slot)
    this.chinars = [3, 8].map(seed => add(new InstancedBatch(model(`chinar${seed}`, () => chinarGeometry(seed)), vmat({ roughness: 0.9 }), 34, { colors: true, castShadow: true })))
    this.hedges = add(new InstancedBatch(model('hedge', hedgeGeometry), vmat({ roughness: 0.95 }), 52, { receiveShadow: true }))
    this.benches = add(new InstancedBatch(model('bench', parkBenchGeometry), vmat({ roughness: 0.7 }), 16))
    this.fountains = add(new InstancedBatch(model('fountain', fountainGeometry), atlasMat, 4, { receiveShadow: true }))
    this.jets = add(new InstancedBatch(model('jet', jetGeometry), new MeshStandardMaterial({ color: '#dff6ff', transparent: true, opacity: 0.55, roughness: 0.1, depthWrite: false }), 8))
    this.pigeons = ['sit', 'up', 'down'].map(p => add(new InstancedBatch(model(`pigeon-${p}`, () => pigeonGeometry(p)), vmat({ roughness: 0.8 }), 40)))
    this.leaves = add(new InstancedBatch(new PlaneGeometry(0.16, 0.1), new MeshBasicMaterial({ color: '#ffffff', side: DoubleSide }), LEAVES, { colors: true }))

    // shahar
    const { map, lit } = facadeTextures(11)
    this.facadeMat = facadeMaterial(map, lit)
    this.buildings = add(new InstancedBatch(unitBoxOnGround(), this.facadeMat, 80, { colors: true, cells: true, receiveShadow: true }))
    this.lamps = add(new InstancedBatch(model('streetLamp', streetLampGeometry), vmat({ roughness: 0.5 }), 30))
    this.planters = add(new InstancedBatch(model('planter', planterGeometry), vmat({ roughness: 0.85 }), 24))
    this.wires = add(new InstancedBatch(new CylinderGeometry(0.012, 0.012, SLOT, 3).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: '#1a1d26' }), 60))

    // lights: small bright bulbs and soft additive halos (colour per instance), light pools on the ground
    this.bulbs = add(new InstancedBatch(new SphereGeometry(0.11, 8, 6), new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 340, { colors: true }))
    this.halos = add(new InstancedBatch(new PlaneGeometry(1, 1), glowMaterial('#ffffff', halo, 0.7, { fogFade: true }), 200, { colors: true }))
    this.halos.renderOrder = 3
    const poolTex = radialTexture([[0, 'rgba(255,255,255,0.75)'], [0.5, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,255,255,0)']], 64)
    stage.track(poolTex)
    this.pools = add(new InstancedBatch(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowMaterial('#ffffff', poolTex, 0.55, { fogFade: true }), 60, { colors: true }))
    this.pools.renderOrder = 2

    // the far skyline band (rides with the camera)
    const skyTex = skylineTexture()
    skyTex.wrapS = RepeatWrapping
    skyTex.repeat.x = -1
    stage.track(skyTex)
    this.skyMat = new MeshBasicMaterial({ map: skyTex, transparent: true, depthWrite: false, fog: false, side: BackSide, color: '#9fb3c9' })
    const band = new CylinderGeometry(300, 300, 84, 48, 1, true, Math.PI / 2, Math.PI)
    band.translate(0, 30, 0)
    this.skyline = new Mesh(band, this.skyMat)
    this.skyline.renderOrder = -8
    this.skyline.frustumCulled = false
    scene.add(this.skyline)


    // every place's textures up now (the first switch to the bozor at 200 m must not upload them)
    warmTextures(stage, [atlasMat, this.vaultMat, this.wallMat, this.walkMat, this.facadeMat, this.skyMat, this.decks.material, this.halos.material, this.pools.material, this.mouth.material, this.curtainMat])

    this.t = 0
    this.view = { q: 1, ahead: DRAW_FAR }
    this.cuts = []
    this.ctx = { toCut: Infinity, fromCut: Infinity, edge: Infinity, next: '', night: 0 }
  }

  update(game, dt, cam, blend) {
    this.t += dt
    const t = this.t
    const dist = game.dist
    const track = game.track
    const V = viewRange(this.stage, this.opts, this.view)
    const ahead = V.ahead
    const A = BIOME_LOOK[blend.a]
    const B = BIOME_LOOK[blend.b]
    const night = A.night + (B.night - A.night) * blend.k
    this.facadeMat.emissiveIntensity = 0.08 + 1.17 * clamp((night - 0.5) * 2)
    // the fog never reaches past what is drawn (+10 m): nothing pops in at the far end
    const fog = this.stage.scene.fog
    if (fog && fog.far > ahead + 10) {
      fog.near *= (ahead + 10) / fog.far
      fog.far = ahead + 10
    }

    for (const b of this.batches) b.begin()
    const cuts = this.cuts
    const nc = cutsBetween(track, dist - BACK - 60, dist + ahead + TRENCH + 12, cuts)
    const C = this.ctx
    const from = Math.floor((dist - BACK) / SLOT)
    let ci = 0
    for (let k = from; k * SLOT < dist + ahead; k++) {
      const s = k * SLOT
      while (ci < nc && cuts[ci].s <= s) ci++
      const prev = ci > 0 ? cuts[ci - 1] : null
      const next = ci < nc ? cuts[ci] : null
      C.fromCut = prev ? s - prev.s : Infinity
      C.toCut = next ? next.s - (s + SLOT) : Infinity
      C.edge = Math.min(C.fromCut, C.toCut)
      C.next = next ? next.b : ''
      const key = biomeKeyAt(track, s + SLOT / 2)
      C.night = BIOME_LOOK[key].night
      const z = zOf(s, dist)
      const zc = z - SLOT / 2                     // the slot's middle
      const h = hash(k)
      if (key === 'metro') this.metroSlot(k, zc, z)
      else if (key === 'bozor') this.bozorSlot(k, zc, z, h, t)
      else if (key === 'xiyobon') this.parkSlot(k, s, zc, z, h, dist, t)
      else this.citySlot(k, s, zc, z, h, dist, t, V.q)
    }
    // the props on the cuts (a little past the draw distance: they stand deep in the fog there)
    for (let i = 0; i < nc; i++) {
      const c = cuts[i]
      if (c.s < dist - BACK - 10 || c.s > dist + ahead + 6) continue
      this.cutProp(c, zOf(c.s, dist), c.s - dist, t)
    }
    if (V.q >= 1 && !this.reduced) this.fallingLeaves(track, dist, t)
    for (const b of this.batches) b.end()

    // the skyline: the place's haze colour; gone in the tunnel
    this.skyMat.color.copy(colorOf(A.skyline)).lerp(colorOf(B.skyline), blend.k)        // parsed once, not every frame
    this.skyMat.opacity = A.skyA + (B.skyA - A.skyA) * blend.k
    this.skyline.visible = this.skyMat.opacity > 0.01
    this.skyline.position.set(cam.position.x, 0, cam.position.z)
  }

  /* a light pool on the ground (quality ≥ POOLS_Q; how strong: the place's night) */
  pool(x, y, z, r, col) {
    const k = this.ctx.night
    if (k <= 0.05 || this.view.q < POOLS_Q) return
    this.pools.add(x, y, z, 0, r, _c.copy(colorOf(col)).multiplyScalar(k))
  }

  metroSlot(k, zc, z) {
    this.vault.add(0, 0, zc)
    this.ribs.add(0, 0, z)
    for (let side = -1; side <= 1; side += 2) {
      this.walls.add(side * WALL_X, VAULT_Y / 2, zc, side < 0 ? Math.PI / 2 : -Math.PI / 2)
      this.walks.add(side * 5.33, 0.2, zc)
      this.strips.add(side * 4.42, 0.215, zc, 0, 1, '#fff1d0')
      this.strips.add(side * 6.24, VAULT_Y + 0.02, zc, 0, 1, '#ffc66e')
    }
    if (k % 2 === 0) {
      for (let side = -1; side <= 1; side += 2) {
        this.columns.add(side * 5.35, 0.2, z)
        // a sconce glow on the wall between the columns
        this.bulbs.add(side * 6.15, 2.25, zc, 0, 1, '#ffd9a0')
        this.halos.add(side * 6.0, 2.25, zc, 0, 1.6, '#ffb86a')
        this.pool(side * 5.3, 0.23, zc, 3.2, '#ffb86a')
      }
    } else {
      this.chandeliers.add(0, 0, z)
      for (let i = 0; i < 8; i += 2) {
        const a = (i / 8) * Math.PI * 2
        this.bulbs.add(Math.cos(a) * 0.78, 7.36 + CH, z + Math.sin(a) * 0.78, 0, 0.7, '#fff1c8')
      }
      this.halos.add(0, 7.2 + CH, z + 0.2, 0, 4.2, '#ffc27a')
      this.pool(0, 0.03, z, 6.5, '#ffc27a')
    }
  }

  bozorSlot(k, zc, z, h, t) {
    const C = this.ctx
    if (C.edge < 3) return                        // the prop stands here
    const tint = this.tintWarm[Math.floor(hash(k * 7 + 1) * 8)]
    if (k % 2 === 0) this.stalls[h < 0.5 ? 0 : 1].add(-6.9, 0, zc, Math.PI / 2, 1, tint)
    else this.stalls[h < 0.5 ? 1 : 0].add(6.9, 0, zc, -Math.PI / 2, 1, tint)
    if (k % 2 === 0 && C.toCut >= 7.5) {
      this.arcades.add(-14.5, 0, z - SLOT, Math.PI / 2, 1, this.tintWarm[Math.floor(hash(k * 3) * 8)])
      this.arcades.add(14.5, 0, z - SLOT, -Math.PI / 2, 1, this.tintWarm[Math.floor(hash(k * 5) * 8)])
    }
    if (k % 4 === 1) {
      for (let side = -1; side <= 1; side += 2) {
        this.lanterns.add(side * 4.75, 0, zc)
        this.bulbs.add(side * 4.75, 3.68, zc, 0, 1.15, '#ffe2a8')
        this.halos.add(side * 4.75, 3.68, zc + 0.15, 0, 1.5, '#ffbf70')
      }
    }
    // a shade cloth high over the street, three paper lanterns swaying under it
    if (k % 3 === 0 && C.edge >= 6) {
      this.canopies.add(0, 0, zc)
      for (let i = -1; i <= 1; i++) {
        const sway = this.reduced ? 0 : Math.sin(t * 1.7 + k * 1.3 + i * 2.1) * 0.18
        const x = i * 4.2 + sway
        const y = i ? 8.3 : 8.15
        this.bulbs.add(x, y, zc + 1.2, 0, [3.0, 3.6, 3.0], i ? '#ff9a6a' : '#ffd36b')
        this.halos.add(x, y, zc + 1.45, 0, 1.6, '#ffb070')
      }
    }
  }

  parkSlot(k, s, zc, z, h, dist, t) {
    const C = this.ctx
    if (C.edge < 3) return
    // the chinars sway a little (a slow tilt about the base)
    const g0 = this.tintGreen[Math.floor(hash(k * 11) * 8)]
    const g1 = this.tintGreen[Math.floor(hash(k * 13 + 2) * 8)]
    const sway = this.reduced ? 0 : 1
    const sw = Math.sin(t * 0.9 + k * 0.7) * 0.025 * sway
    const sw2 = Math.cos(t * 0.7 + k * 1.1) * 0.02 * sway
    if (k % 2 === 0) this.chinars[h < 0.5 ? 0 : 1].addRot(-7.4 - h * 2.2, 0, zc, sw2, h * 6, sw, 0.92 + h * 0.3, g0)
    else this.chinars[h < 0.5 ? 1 : 0].addRot(7.4 + h * 2.2, 0, zc, sw2, h * 5, -sw, 0.9 + h * 0.32, g0)
    if (k % 3 === 1) {
      this.chinars[0].addRot(-14 - h * 4, 0, zc, sw, h * 3, sw2, 1.1, g1)
      this.chinars[1].addRot(14 + h * 4, 0, zc, -sw2, h * 4, sw, 1.05, g1)
    }
    this.hedges.add(-4.85, 0, zc)
    this.hedges.add(4.85, 0, zc)
    if (k % 4 === 1) this.benches.add(-5.75, 0, zc, 0)
    if (k % 4 === 3) this.benches.add(5.75, 0, zc, Math.PI)
    if (k % 4 === 0) {
      for (let side = -1; side <= 1; side += 2) {
        this.lanterns.add(side * 5.85, 0, zc + 1.5)
        this.bulbs.add(side * 5.85, 3.68, zc + 1.5, 0, 1.15, '#ffe2a8')
        this.halos.add(side * 5.85, 3.68, zc + 1.65, 0, 1.6, '#ffbf70')
        this.pool(side * 5.6, 0.03, zc + 1.5, 3.6, '#ffbf70')
      }
    }
    if (k % 8 === 4 && C.edge >= 6) {
      const side = Math.floor(k / 8) % 2 ? 1 : -1
      this.fountains.add(side * 10.5, 0, zc)
      const pulse = 1 + Math.sin(t * 3.1 + k) * 0.06
      this.jets.add(side * 10.5, 0, zc, t * 0.3, [1, pulse, 1])
    }
    // a pigeon flock pecking on the path; it bursts up and away as Toby comes near
    if (k % 14 === 7) {
      const side = h < 0.5 ? -1 : 1
      const fs = s + 3
      const near = fs - dist
      const u = Math.max(0, Math.min(1, (14 - near) / 12))
      for (let i = 0; i < 9; i++) {
        const r1 = hash(k * 31 + i)
        const r2 = hash(k * 57 + i)
        const px = side * (5.0 + r1 * 1.4)
        const pz = zOf(fs + (r2 - 0.5) * 4, dist)
        if (u <= 0) {
          this.pigeons[0].add(px, 0.02, pz, r1 * 6.28, 1.1)
        } else {
          const up = u * u * 7 + u * 1.5
          const out = side * u * (3 + r1 * 3)
          const flap = Math.sin(t * 26 + i * 1.7) > 0 ? 1 : 2
          this.pigeons[flap].add(px + out, 0.1 + up * (0.8 + r2 * 0.4), pz - u * (4 + r2 * 4), -side * 1.2, 1.1)
        }
      }
    }
  }

  citySlot(k, s, zc, z, h, dist, t, q) {
    const C = this.ctx
    // the cutting down to the metro portal: rising walls with a deck of street on their far side
    const trench = C.next === 'metro' && C.toCut < TRENCH
    if (trench) this.trenchSlot(k, s, zc, C.toCut)
    if (C.edge < 3 && !trench) return
    if (k % 2 === 0 && C.toCut >= (C.next === 'metro' ? 14 : 7.5)) {
      const hh = 10 + h * 18
      const w0 = this.walls8[Math.floor(hash(k * 3 + 1) * 8)]
      const w1 = this.walls8[Math.floor(hash(k * 5 + 2) * 8)]
      this.buildings.add(-12 - h * 3.5, 0, z - SLOT, 0, [7.5, hh, 11.4], w0, [h, 0, 0, 0])
      this.buildings.add(12 + (1 - h) * 3.5, 0, z - SLOT, 0, [7.5, 10 + (1 - h) * 16, 11.4], w1, [1 - h, 0, 0, 0])
      if (q >= EXTRAS_Q) {
        // a second, taller row behind (the city gets deep)
        const h2 = hash(k * 17 + 4)
        this.buildings.add(-27 - h2 * 6, 0, z - SLOT, 0, [10, 20 + h2 * 26, 11.6], this.walls8[Math.floor(h2 * 8)], [h2, 0, 0, 0])
        this.buildings.add(27 + h * 6, 0, z - SLOT, 0, [10, 18 + h * 30, 11.6], this.walls8[Math.floor(h * 8)], [1 - h2, 0, 0, 0])
      }
    }
    if (trench) return
    if (k % 3 === 0) {
      for (let side = -1; side <= 1; side += 2) {
        this.lamps.add(side * 4.85, 0, zc, side < 0 ? Math.PI : 0)
        this.bulbs.add(side * 4.0, 4.42, zc, 0, 1.3, '#fff0d0')
        this.halos.add(side * 4.0, 4.3, zc + 0.1, 0, 2.2, '#ffd59a')
        this.pool(side * 3.6, 0.03, zc, 4.4, '#ffd59a')
      }
    }
    // festoon lights along the pavements (never across the track: the word gates' boards hang there); the
    // colours step along the strings twice a second
    const step = this.reduced ? 0 : Math.floor(t * 2)
    for (let side = -1; side <= 1; side += 2) {
      this.wires.add(side * 6.1, 4.12, zc, 0, 1)
      for (let i = 0; i < 4; i++) {
        const sag = Math.sin(((i + 0.5) / 4) * Math.PI) * 0.45
        const c = FESTOON[(k + i + step) % 3]
        this.bulbs.add(side * 6.1, 4.1 - sag, z - 0.75 - i * 1.5, 0, 0.75, c)
        if (i % 2 === 0) this.halos.add(side * 6.1, 4.1 - sag, z - 0.6 - i * 1.5, 0, 0.9, c)
      }
    }
    if (k % 4 === 2) {
      this.planters.add(-5.6, 0, zc)
      this.planters.add(5.6, 0, zc)
    }
  }

  /* one slot of the cutting: toCut m from the slot's far end to the portal */
  trenchSlot(k, s, zc, toCut) {
    const g = TRENCH_H / TRENCH                       // the walls' slope (m per m)
    const hm = Math.max(0.25, TRENCH_H - (toCut + SLOT / 2) * g + 0.3)
    for (let side = -1; side <= 1; side += 2) {
      // y' = y − g·z (local z toward Toby: lower), then lifted to the slot's middle height
      _m.set(1, 0, 0, side * 4.8, 0, 1, -g, hm, 0, 0, 1, zc, 0, 0, 0, 1)
      this.trench.addMatrix(_m)
      _m.set(1, 0, 0, side * 10.1, 0, 1, -g, hm - 0.02, 0, 0, 1, zc, 0, 0, 0, 1)
      this.decks.addMatrix(_m, BIOME_LOOK.shahar.vergeTint)
      if (k % 2 === 0 && hm > 1.2) {
        this.bulbs.add(side * 4.45, hm - 0.7, zc, 0, 0.9, '#ffe0a8')
        this.halos.add(side * 4.4, hm - 0.7, zc, 0, 1.4, '#ffc27a')
      }
    }
  }

  /* the transition prop on cut c (a → b) at z, d m ahead of Toby */
  cutProp(c, z, d, t) {
    if (c.b === 'metro') {
      // the entrance: the portal facing Toby, the colonnade and its canopy in front
      this.portals.add(0, 0, z, 0)
      this.pavilions.add(0, 0, z)
      for (const x of [-11.2, -7.6, 7.6, 11.2]) {
        this.bulbs.add(x, 13.15, z + 5.6 + 0.5, 0, 1.4, '#fff0d0')
        this.halos.add(x, 13.0, z + 5.6 + 0.7, 0, 2.4, '#ffd59a')
      }
    } else if (c.a === 'metro') {
      // the way out: the portal's back, the daylight glowing in the mouth (fading as Toby gets there)
      this.portals.add(0, 0, z, Math.PI)
      const k = clamp((d - 3) / 26)
      if (k > 0) this.mouth.add(0, 4.6, z - 0.9, 0, MOUTH_SCALE, _c.setRGB(1, 0.95, 0.86).multiplyScalar(k))
    } else if (c.b === 'shahar') {
      // the park gate: fountain pillars (jets spilling from both bowls, lit at night), hedge with railings
      this.parkGates.add(0, 0, z)
      const pulse = 1 + Math.sin(t * 3.3) * 0.05
      this.curtainMat.map.offset.y = (t * 0.9) % 1             // the water runs down
      for (const sx of [-1, 1]) {
        this.jets.add(sx * 5.9, 4.15, z, t * 0.3, [0.42, pulse * 0.75, 0.42])
        this.curtains.add(sx * 5.9, 0, z, 0)
        this.bulbs.add(sx * 5.9, 5.95, z + 0.2, 0, 1.2, '#bff4ff')
        this.halos.add(sx * 5.9, 5.6, z + 0.5, 0, 2.6, '#7fe3ef')
        this.halos.add(sx * 5.9, 4.8, z + 1.2, 0, 1.8, '#ffd27a')
        for (let i = 0; i < 4; i++) this.fences.add(sx * (9.9 + i * SLOT), 0, z, sx < 0 ? 0 : Math.PI)
      }
      this.bulbs.add(0, 11.3, z + 0.1, 0, 1.6, '#ffe2a8')
      this.halos.add(0, 11.3, z + 0.4, 0, 3.0, '#ffd59a')
    } else {
      // the tiled garden gate in its tiled wall (bozor → xiyobon, and any other pair)
      this.tileGates.add(0, 0, z)
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 4; i++) this.tileWalls.add(sx * (10.9 + i * SLOT), 0, z, sx < 0 ? 0 : Math.PI)
        this.bulbs.add(sx * 6.7, 11.95, z, 0, 1.6, '#ffe2a8')
        this.halos.add(sx * 6.7, 11.95, z + 0.4, 0, 2.2, '#ffcf8a')
      }
    }
  }

  /* chinar leaves drifting down ahead of Toby in the park (each keeps its place in the world; one that
     reaches Toby comes back L m further on) */
  fallingLeaves(track, dist, t) {
    const L = 48
    for (let i = 0; i < LEAVES; i++) {
      const h1 = hash(i * 7 + 3)
      const h2 = hash(i * 13 + 5)
      const h3 = hash(i * 19 + 7)
      const a = h3 * L
      const s = a + L * Math.ceil((dist + 1 - a) / L)
      if (biomeKeyAt(track, s) !== 'xiyobon') continue
      const fall = 0.55 + h2 * 0.5
      const y = 7.5 - ((t * fall + h1 * 7.5) % 7.5)
      const ends = clamp(Math.min(y / 0.8, (7.5 - y) / 0.8, (s - dist - 1) / 4))
      if (ends <= 0.02) continue
      const side = i % 2 ? 1 : -1
      const x = side * (1.2 + h1 * 7.5) + Math.sin(t * 1.3 + i) * 0.6
      this.leaves.addRot(x, y, zOf(s, dist) + Math.cos(t * 1.1 + i) * 0.4, t * (2 + h2 * 3) + i, t * 1.7 + h1 * 6, Math.sin(t * 2 + i) * 0.8, ends * 1.2, LEAF_COLORS[i % LEAF_COLORS.length])
    }
  }
}
