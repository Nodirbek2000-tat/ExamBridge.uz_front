/*
 * TOBY RUN — the four places' looks and where one place turns into the next (plan §4 "Continuous places").
 *
 * The engine puts a mark every ~300 m (track.biomeMarks, see engine/track.js) on a 40 m CLEAR chunk. The
 * scenery switches SCENE_SHIFT m into that chunk, on a 6 m slot boundary — the cut (cutOf). World.js puts
 * the transition prop for the pair right on the cut, so the switch is hidden behind it:
 *   metro → bozor     the tunnel mouth opening into daylight
 *   bozor → xiyobon   a tiled garden gate in a tiled wall
 *   xiyobon → shahar  a park gate between two fountain pillars, in a hedge with railings
 *   shahar → metro    the metro entrance pavilion: a cutting between walls, then the portal
 * Light and air blend over BLEND_BEFORE m before the cut and BLEND_AFTER m after it (biomeBlend).
 *
 * The looks are this game's own environment presets (addEnvPreset): fog far = DRAW_FAR + 10 with the
 * horizon the same colour as the fog (far things melt into the sky, nothing pops in), the environment
 * map at 0.25–0.3 (the hemisphere light carries the ambient instead, so the light has a direction and a
 * colour), and a warm amber tunnel (never black).
 *
 * viewRange(stage, opts) is how far every view draws this frame and at which quality: opts.quality /
 * opts.drawDistance (numbers or functions) win, then stage.quality / stage.drawDist (the stage's opt-in
 * drawDist list: 90 m at quality 0 in RunnerScene, null above), then DRAW_FAR (DRAW_LOW at quality 0).
 * A change is eased in at EASE_MPS; World caps the fog at that distance + 10.
 */
import { addEnvPreset } from '../../../../games/three/environment'
import { BIOMES } from '../engine/track.js'
import { CHUNK_LEN } from '../engine/chunks.js'

export const SLOT = 6               // m: the scenery's and the track bed's slot
export const SCENE_SHIFT = 22       // m: the scenery switches this far past a mark (inside its clear chunk)
export const BLEND_BEFORE = 48      // m of light / fog blend before the cut …
export const BLEND_AFTER = 12       // … and after it
export const DRAW_FAR = 132         // m drawn ahead at quality ≥ 1
export const DRAW_LOW = 90          // m drawn ahead at quality 0
export const LINES_Q = 1            // speed lines from this quality
export const POOLS_Q = 2            // light pools on the ground
export const EXTRAS_Q = 3           // the second building row, shoppers (quality 3: "extras", if the stage has it)

const AMBER = '#8c6440'             // the tunnel's warm air
const DAY_AIR = '#d8eaf8'
const DUSK_AIR = '#ee9a7a'
const NIGHT_AIR = '#172650'

addEnvPreset('runner-metro', {
  top: '#1c1828', mid: '#3a2b27', horizon: AMBER,
  sun: '#ffe2b8', sunI: 1.8, elev: 72, azim: -12,
  hemiSky: '#ffd9a8', hemiGround: '#5c4330', hemiI: 1.15,
  fog: AMBER, fogNear: 16, fogFar: DRAW_FAR + 10,
  envI: 0.3, exposure: 1.0, disc: '#000000', discSize: 0, glow: 0,
  clouds: '#000000', cloudA: 0, cloudN: 0, night: 0.6, stars: 0, moon: 0,
}, 'studio')
addEnvPreset('runner-day', {
  horizon: DAY_AIR, fog: DAY_AIR, fogNear: 46, fogFar: DRAW_FAR + 10, envI: 0.3, hemiI: 1.6,
}, 'day')
addEnvPreset('runner-sunset', {
  horizon: DUSK_AIR, fog: DUSK_AIR, fogNear: 38, fogFar: DRAW_FAR + 10, envI: 0.25, hemiI: 1.3,
}, 'sunset')
addEnvPreset('runner-night', {
  horizon: NIGHT_AIR, fog: NIGHT_AIR, mid: '#0b1634', fogNear: 22, fogFar: DRAW_FAR + 10, envI: 0.15, hemiI: 0.36,
}, 'night')

/*
 * env: the light preset · dark: tunnel dimming (0: the metro preset is lit on its own) · bed / bedTint /
 * curb / verge / vergeTint: the track · skyline / skyA: the far band's tint and opacity · lift: a soft
 * fill at night · night 0..1: lit windows, light pools, glows
 */
export const BIOME_LOOK = {
  metro: { env: 'runner-metro', dark: 0, bed: 'ballast', bedTint: '#d8d2c8', curb: '#E9DFCC', verge: null, skyline: AMBER, skyA: 0, lift: 0, night: 0.8 },
  bozor: { env: 'runner-day', dark: 0, bed: 'cobble', bedTint: '#efe2cf', curb: '#F1E4C9', verge: 'paving', vergeTint: '#f4e6cf', skyline: '#a9bbd0', skyA: 1, lift: 0, night: 0 },
  xiyobon: { env: 'runner-sunset', dark: 0, bed: 'cobble', bedTint: '#e9d9c6', curb: '#EADCC3', verge: 'grass', vergeTint: '#d9e6b8', skyline: '#b77d86', skyA: 1, lift: 0, night: 0.45 },
  shahar: { env: 'runner-night', dark: 0, bed: 'cobble', bedTint: '#9a9eae', curb: '#8a91a3', verge: 'paving', vergeTint: '#7a7f91', skyline: '#1f2c58', skyA: 1, lift: 0.5, night: 1 },
}

/* the place the scenery shows at track position s */
export const biomeIndexAt = (track, s) => track.biomeAt(s - SCENE_SHIFT)
export const biomeKeyAt = (track, s) => BIOMES[biomeIndexAt(track, s)]

/* where the scenery of a mark at s switches: the first slot whose middle is SCENE_SHIFT m past the mark */
export const cutOf = (s) => Math.ceil((s + SCENE_SHIFT - SLOT / 2) / SLOT) * SLOT

/*
 * The cuts between `from` and `to` (track m) → n; out[0..n-1] = { s, a, b } (place a → place b, keys),
 * objects reused. The next mark the track has not generated yet is guessed (the chunk boundary at or after
 * track.nextMarkAt), so a prop that starts before its cut (the metro cutting) never pops in far ahead.
 */
export function cutsBetween(track, from, to, out) {
  const marks = track.biomeMarks
  let n = 0
  let prev = marks[0].b
  let last = marks[0].s
  const put = (c, a, b) => {
    if (c < from || c > to) return
    const o = out[n] || (out[n] = { s: 0, a: '', b: '' })
    o.s = c
    o.a = BIOMES[a]
    o.b = BIOMES[b]
    n++
  }
  for (let i = 1; i < marks.length; i++) {
    put(cutOf(marks[i].s), prev, marks[i].b)
    prev = marks[i].b
    last = marks[i].s
  }
  const next = track.nextMarkAt
  if (Number.isFinite(next) && next > last) {
    const s = Math.max(Math.ceil(next / CHUNK_LEN), Math.ceil((track.frontier || 0) / CHUNK_LEN)) * CHUNK_LEN
    put(cutOf(s), prev, (prev + 1) % BIOMES.length)
  }
  return n
}

/*
 * The light and air for the frame → { a, b, k }: the place under Toby and, from BLEND_BEFORE m before a
 * cut to BLEND_AFTER m after it, the next one blending in (k 0 → 1). Continuous: a switches when k reaches 1.
 */
export function biomeBlend(game, out) {
  const marks = game.track.biomeMarks
  const dist = game.dist
  let a = marks[0].b
  let b = -1
  let k = 0
  for (let i = 1; i < marks.length; i++) {
    const c = cutOf(marks[i].s)
    if (dist >= c + BLEND_AFTER) { a = marks[i].b; continue }
    if (dist > c - BLEND_BEFORE) {
      b = marks[i].b
      k = (dist - (c - BLEND_BEFORE)) / (BLEND_BEFORE + BLEND_AFTER)
    }
    break
  }
  out.a = BIOMES[a]
  out.b = b < 0 ? out.a : BIOMES[b]
  out.k = b < 0 ? 0 : Math.min(1, Math.max(0, k))
  return out
}

const val = (v) => (typeof v === 'function' ? v() : v)
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
const EASE_MPS = 40                 // m/s: a new draw distance is eased in (the fog follows it: nothing pops)

/* → out { q, ahead }: the quality level and how far ahead (m) to draw this frame (out keeps the easing) */
export function viewRange(stage, opts, out) {
  const q = val(opts?.quality) ?? stage?.quality ?? 1
  const want = val(opts?.drawDistance) ?? stage?.drawDist ?? (q <= 0 ? DRAW_LOW : DRAW_FAR)
  const t = now()
  const dt = out.at ? Math.min(0.25, (t - out.at) / 1000) : 1e9
  out.at = t
  out.q = q
  const d = want - (out.ahead ?? want)
  out.ahead = Math.abs(d) <= EASE_MPS * dt ? want : out.ahead + Math.sign(d) * EASE_MPS * dt
  return out
}

/* upload a few materials' textures now (while loading) instead of on the first frame that shows them */
export function warmTextures(stage, mats) {
  const r = stage?.renderer
  if (!r?.initTexture) return
  for (const m of mats) {
    for (const t of [m?.map, m?.emissiveMap]) {
      if (!t) continue
      try { r.initTexture(t) } catch { /* a lost context: they upload on first use instead */ }
    }
  }
}
