/*
 * TOBY'S DAY — painted room pictures ("plates") drawn behind the SVG scene.
 *
 * A plate is a 1536 × 1024 picture (scripts/art_import.py makes the -1536 / -1024 WebP files
 * in ./rooms). A room can have variants of the same picture (curtains closed, night...); they
 * cross-fade when the story changes the room. A plate is placed in the scene's 360 × 300 units
 * at `box`; the area outside it (the bleed a wide or tall stage shows) is painted with each
 * variant's edge colours. `spot` says where Toby stands, `at` where the room's things are, and
 * `sprites` are painted cut-outs placed on it (the bed with its quilt in three states).
 *
 * Files are imported from src/, so they are hashed and cached for a year (public/ is not).
 * Until every picture of a room has loaded and decoded, the room keeps its SVG drawing.
 */
import { useEffect, useState } from 'react'

const FILES = import.meta.glob(['./rooms/*.webp', './sprites/*.webp'], { eager: true, import: 'default' })

const PER = 300 / 1024                         // scene units per picture pixel
const ux = (px) => -20 + px * PER              // the bedroom picture starts at x -20
const uy = (py) => py * PER

// a sprite placed by two points of its own that match two points of the picture (the bed's
// headboard knobs): { x, y, w, h } in scene units, `src` its size in its file
function placed(src, [a, b], [pa, pb]) {
  const k = (pb[0] - pa[0]) / (b[0] - a[0])
  return { x: ux(pa[0] - a[0] * k), y: uy(pa[1] - a[1] * k), w: src[0] * k * PER, h: src[1] * k * PER, src }
}
const KNOBS = [[146, 486], [424, 489]]          // the bed's headboard knobs in the picture

export const PLATES = {
  bedroom: {
    box: { x: ux(0), y: uy(0), w: 1536 * PER, h: 1024 * PER },
    variants: {
      open: { file: 'bedroom-day', edges: { ceiling: '#A16440', ceilingTop: '#6E3F24', left: '#C49068', leftFloor: '#8D4D29', right: '#6F3312', rightFloor: '#72391F', floorY: 202 } },
      closed: { file: 'bedroom-closed', edges: { ceiling: '#3B354E', ceilingTop: '#24202F', left: '#363D60', leftFloor: '#271C21', right: '#241819', rightFloor: '#281B1F', floorY: 202 } },
      night: { file: 'bedroom-night', edges: { ceiling: '#261E28', ceilingTop: '#17121A', left: '#2E2B3E', leftFloor: '#1A1216', right: '#180D0D', rightFloor: '#1A1116', floorY: 202 } },
    },
    // the painted bed with its quilt: lit like the sunny room, so darker variants tint it
    sprites: {
      'bed-messy': placed([635, 515], [[345, 11], [616.5, 13]], KNOBS),
      'bed-made': placed([635, 516], [[349, 12], [617, 13]], KNOBS),
      'bed-in': placed([637, 515], [[349, 12], [617, 13]], KNOBS),
    },
    // the quilt of bed-in (in its own pixels): drawn again in front of Toby, so he lies under it
    quiltFront: 'M340 165L380 147L420 136L470 138L510 163L545 205L575 245L592 300L575 345L520 410L490 430L420 440L300 418L180 402L60 392L10 400L5 370L60 300L150 235L250 190Z',
    tint: { open: null, closed: ['#10163A', 0.5], night: ['#0E0B24', 0.5] },
    at: {
      clock: [ux(475), uy(557)],
      lamp: [ux(465), uy(500)],                            // the night picture's bedside lamp
      bedCenter: [ux(130), uy(760)],
      star: [[ux(900), uy(300)], [ux(690), uy(400)]],      // a shooting star across the window
      bird: [ux(620), uy(330), ux(920), uy(300)],           // a bird across the window when it opens
    },
    // Toby is drawn, not painted: in the darker pictures he takes the room's light too
    light: (w, night) => {
      if (night) return w.asleep ? 'brightness(.62) saturate(.8)' : w.lampOff ? 'brightness(.68) saturate(.82)' : 'brightness(.84) saturate(.9)'
      return w.curtains === 'open' ? 'none' : 'brightness(.72) saturate(.8)'
    },
    spot: (w) => (w.inBed ? { x: 59.5, y: 227, s: 0.42 } : { x: 196, y: 262, s: 0.47 }),
  },
}
PLATES.night = PLATES.bedroom

const wideScreen = () => (typeof window === 'undefined' ? 1536
  : (window.devicePixelRatio || 1) * Math.min(window.innerWidth || 0, 1400))

/** The file of a room picture or a sprite, in the size this screen needs. */
export function artUrl(name, kind = 'rooms') {
  const big = wideScreen() >= 1100
  const size = kind === 'rooms' ? (big ? 1536 : 1024) : (big ? 768 : 384)
  return FILES[`./${kind}/${name}-${size}.webp`]
}

function urlsOf(plate) {
  return [
    ...Object.values(plate.variants).map(v => artUrl(v.file)),
    ...Object.keys(plate.sprites || {}).map(n => artUrl(n, 'sprites')),
  ].filter(Boolean)
}

const loaded = new Map()   // url → Promise, then true once the picture is decoded

function load(url) {
  if (!loaded.has(url)) {
    loaded.set(url, new Promise((resolve, reject) => {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(resolve)
      img.onerror = reject
      img.src = url
    }).then(() => { loaded.set(url, true) }))
  }
  return loaded.get(url)
}
const allLoaded = (urls) => urls.every(u => loaded.get(u) === true)

/** Load the plates of these places ahead of time (a zone's rooms when it starts). */
export function preloadPlates(places) {
  for (const place of places) {
    const plate = PLATES[place]
    if (plate) urlsOf(plate).forEach(u => load(u).catch(() => {}))
  }
}

/** The plate of this place once all its pictures are ready to draw, else null. */
export function usePlate(place) {
  const plate = PLATES[place]
  const urls = plate ? urlsOf(plate) : []
  const key = urls.join('|')
  const [readyKey, setReadyKey] = useState(null)
  useEffect(() => {
    if (!key || allLoaded(key.split('|'))) return undefined
    let live = true
    Promise.all(key.split('|').map(load)).then(() => { if (live) setReadyKey(key) }, () => {})
    return () => { live = false }
  }, [key])
  if (!plate) return null
  return readyKey === key || allLoaded(urls) ? plate : null
}
