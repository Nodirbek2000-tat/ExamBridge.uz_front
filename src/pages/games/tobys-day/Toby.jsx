/*
 * Toby — a round, cream, kitten-ish friend drawn in SVG.
 *
 * <Toby> draws him in his own 200 × 240 box with his feet at (100, 236), so a
 * scene can place him with one translate/scale. <TobyAvatar> wraps him in an
 * <svg> for cards and screens.
 *
 * mood:  idle · listening · happy · proud · confused · sad · sleep · stir · yawn ·
 *        laugh · love · chew · lick · relax · cry · angry · surprised · sing · shy ·
 *        cool · dizzy · sleepy · wink · sick · blow · breath  (unknown → idle)
 * pose:  rest · up · wave · mouth · brush · face · shrug · read · belly · write · board ·
 *        throw · kick · ride · comb · lick · give · scrub · sit · dance · clap ·
 *        raise · point · hug · shh · cheer · highfive · stir · think · spin · lie
 *                                                              (unknown → rest)
 * acc:   cap · crown · glasses · bow · scarf · headphones · party · null
 *
 * He is alive on his own: breathes (a soft squash and stretch), sways his head a
 * little, blinks, twitches an ear, looks around, swishes his tail, yawns and
 * stretches after ~12 s of standing idle, hops now and then. He moves like a
 * cartoon: hops squash before take-off and on landing, walking is a real stride
 * (feet step, body rocks, arms swing), arms bend at the elbow, ears / tail / the
 * fur tuft lag behind and settle, and he nods while talking.
 * Shading matches warm sunlight from the upper left: lit fur on the left, a warm
 * shade and a thin rim of bounce light on the right, a thin warm-brown outline.
 * Poking him (a click / tap on him) cycles giggle → surprised → love, and many
 * fast pokes make him dizzy — only while he is idle / laughing / confused / sad
 * (pokes={false} turns this off when the parent wants to choose the reaction).
 * `reduced` turns all of that off.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { motion as Motion, useAnimationControls } from 'framer-motion'
import { ItemArt } from './items'

const C = {
  fur: '#FFF6EA',
  furFlat: '#FFF9F1',      // lids drawn over the eyes (close to the gradient there)
  line: '#C9A27E',         // thin warm-brown outline
  muzzle: '#FFFFFF',
  pink: '#FDA4AF',
  earIn: '#FFB1BA',
  pad: '#FFC6CE',          // soft pink pads (soles, a big paw)
  pawPad: '#FFFBF5',       // the lighter pad on a hanging paw
  nose: '#F472B6',
  noseDark: '#DE5A9E',
  ink: '#1F2937',
  mouth: '#9F1239',
  tongue: '#FB7185',
  whisker: '#D8BC9C',
  brow: '#C9A27C',
  tear: '#7DD3FC',
  rim: '#FFF3DC',          // warm bounce light along the shaded right edges
}
const OUTFITS = {
  tshirt: { main: '#FF6B6B', dark: '#E0424F', line: '#C2414A', rim: '#FFA79E', collar: '#FF8A85' },
  pyjamas: { main: '#8EC5FF', dark: '#5E9BF2', line: '#4A82D6', rim: '#D6EAFF', collar: '#B4D7FF' },
}
const SPRING = { type: 'spring', stiffness: 170, damping: 16 }
const HOLD_T = { duration: 0.3, ease: 'easeOut' }   // back to rest, no repeat
const LW = 2.2                                       // outline width of arms, ears, feet, tail
const ELBOW = 18                                     // shoulder → elbow along the arm

// walking: one cycle = two steps (left foot lands at 0, right at 0.5)
const STRIDE = 0.5
const STEP_EASE = ['easeOut', 'easeIn', 'easeOut', 'easeIn']
const WALK_T = { duration: STRIDE, repeat: Infinity, ease: STEP_EASE }
// body per step: low and squashed on contact, high and stretched while passing, rocking over the stance foot
const WALK_BODY = { y: [0, -4, 0, -4, 0], rotate: [0, -3, 0, 3, 0], scaleX: [1.02, 0.99, 1.02, 0.99, 1.02], scaleY: [0.97, 1.02, 0.97, 1.02, 0.97] }
// feet: front = a bit lower and bigger, back = higher and smaller, lifted while passing;
// the stance foot cancels the body bounce so it stays on the floor
const FOOT_L = { y: [1.5, 2.85, -1, -1.85, 1.5], x: [0, 0, 0, 2, 0], scale: [1.05, 1, 0.95, 1, 1.05] }
const FOOT_R = { y: [-1, -1.85, 1.5, 2.85, -1], x: [0, -2, 0, 0, 0], scale: [0.95, 1, 1.05, 1, 0.95] }
// free arms swing like pendulums against the rock; the forearm follows a little, slightly bent
const SWING = [0, -18, 0, 18, 0]
const SWING_ELBOW = [0, -6, 0, 6, 0]
const SWING_BEND = 10

// a hop: anticipation squash → stretch in the air → landing squash → settle with an overshoot
const HOP_T = { duration: 0.9, times: [0, 0.09, 0.22, 0.36, 0.5, 0.56, 0.62, 0.74, 0.86, 1],
  ease: ['easeOut', 'easeOut', 'easeOut', 'easeIn', 'linear', 'easeOut', 'easeInOut', 'easeInOut', 'easeInOut'] }
const HOP = {
  y: [0, 0, -22, -34, -9, 0, 0, 0, 0, 0],
  scaleX: [1, 1.12, 0.9, 0.97, 0.94, 1.04, 1.14, 0.96, 1.02, 1],
  scaleY: [1, 0.86, 1.12, 1.03, 1.08, 0.97, 0.85, 1.05, 0.98, 1],
  transition: HOP_T,
}
const SHADOW_HOP = { scale: [1, 1.05, 0.82, 0.68, 0.86, 1, 1.06, 0.98, 1, 1], opacity: [1, 1, 0.7, 0.55, 0.75, 1, 1, 1, 1, 1], transition: HOP_T }
// follow-through on a hop (ears: + is outward / down for the right ear; tail and tuft: + droops)
const EAR_HOP = [0, -4, 12, -2, -8, -6, 12, -5, 2, 0]
const LAG_HOP = {
  l: EAR_HOP.map(v => -v), r: EAR_HOP,
  tail: [0, -5, 16, 0, -12, -8, 14, -6, 2, 0],
  tuft: [0, -3, 9, -1, -6, -4, 8, -3, 1, 0],
}
// a damped wobble that reads like a soft spring settling
const WOBBLE_T = { duration: 0.9, times: [0, 0.14, 0.42, 0.7, 1], ease: 'easeInOut' }
const wobble = (k) => [0, k, -k * 0.45, k * 0.15, 0]
const SQUISH = { scaleX: [1, 1.07, 0.97, 1], scaleY: [1, 0.93, 1.03, 1], transition: { duration: 0.4, ease: 'easeOut' } }
const STOP_SETTLE = { scaleX: [1, 1.05, 0.98, 1], scaleY: [1, 0.95, 1.02, 1], transition: { duration: 0.45, ease: 'easeOut' } }

// one loop of a sine (phase in quarter turns) as 9 keyframes, for smooth circles with 'linear'
const sine = (amp, phase = 0) => Array.from({ length: 9 }, (_, i) => +(amp * Math.sin((i / 8 + phase / 4) * 2 * Math.PI)).toFixed(2))

// [base angle, wiggle] per arm. A positive angle swings a hanging arm toward
// the viewer's left. `once` poses play their wiggle a single time.
// le / re: elbow bend (the forearm's extra angle, default 0 = a straight arm) ·
// lew / rew: elbow wiggle (same shape as lw / rw) · ease: the wiggle's easing
// ll / rl: that forearm reaches further (raised paws clear the big head) · paw (right):
// 'big' (palm to the viewer) | 'finger' · body: how the whole body moves · tilt: extra head tilt
// Bent poses move the shoulder so the paw stays where the straight arm put it.
const POSES = {
  rest: { l: 12, r: -12 },
  up: { l: 128, r: -128, lw: 10, rw: 10, dur: 1.1 },
  wave: { l: 12, r: -112, re: -44, rl: 5, rw: 4, rew: 22, dur: 0.55 },     // the forearm waves from the elbow
  mouth: { l: 12, r: 126, re: 16, rw: 2.5, rew: 8, dur: 0.8 },             // eating / drinking: forearm lifts to the mouth
  brush: { l: 12, r: 108, re: 20, rl: 1, rw: 2, rew: 8, dur: 0.3 },        // the forearm scrubs back and forth
  face: { l: -156, r: 156, lw: 5, rw: 5, dur: 0.42 },
  shrug: { l: 64, r: -64 },
  read: { l: -36, r: 36 },
  belly: { l: -30, r: 30, lw: 8, rw: 8, dur: 0.6 },
  write: { l: -22, r: 22, re: 16, rw: 1.5, rew: 6, dur: 0.3 },             // small scribbles from the elbow
  board: { l: 14, r: -88, re: -24, rl: 1, rw: 1.5, rew: 6, dur: 0.28 },    // writing on a board to his right (AI lessons)
  throw: { l: 12, r: 12, rw: [0, -185, -70, 0], rew: [0, 28, 6, 0], dur: 0.9, once: true },
  kick: { l: 52, r: -52 },
  ride: { l: -28, r: 28 },
  comb: { l: 12, r: -152, rw: 7, dur: 0.5 },
  lick: { l: 12, r: 92, re: 24, rl: 1, rw: 2, rew: 6, dur: 0.9 },
  give: { l: 12, r: -72, rw: 6, dur: 0.7 },
  scrub: { l: -96, r: 100, lw: 8, rw: 12, dur: 0.4 },
  sit: { l: 36, r: -36, body: 'sit' },
  dance: { l: 100, r: -100, lw: 40, rw: 40, dur: 0.46, body: 'sway', ll: 6, rl: 6 },
  clap: { l: -58, r: 58, lw: 12, rw: -12, dur: 0.3 },
  raise: { l: 12, r: -142, rw: 6, dur: 0.9, rl: 20 },
  point: { l: 12, r: -94, rw: 3, dur: 1.2, rl: 8, paw: 'finger' },
  hug: { l: -80, r: 80, lw: 4, rw: -4, dur: 0.9, body: 'squeeze' },
  shh: { l: 12, r: 134, rl: 12 },
  cheer: { l: 146, r: -146, lw: 12, rw: -12, dur: 0.42, body: 'bounce', ll: 18, rl: 18 },
  highfive: { l: 12, r: -122, rw: 4, dur: 0.7, rl: 10, paw: 'big' },
  // stirring: shoulder and elbow a quarter turn apart, so the paw goes round in a circle
  stir: { l: 12, r: 32, re: 38, rl: 1, rw: sine(9), rew: sine(14, 1), dur: 0.6, ease: 'linear' },
  think: { l: -40, r: 124, rl: 3, tilt: -7 },
  spin: { l: 78, r: -78, body: 'spin' },
  lie: { l: 24, r: -24, body: 'lie' },
}
// items that follow the arm; every other item stays upright in the paw
const POINTING = new Set(['toothbrush', 'fork', 'pencil'])
// held items are drawn a bit bigger than their 30-unit icon box: [scale, dy, dx] from the paw
const HELD = { basket: [1.35, 6], bag: [1.3, 6], book: [1.45, -4, -14], glass: [1.2, -2], cup: [1.2, 0], icecream: [1.25, -4], coin: [1.2, 0], sponge: [1.2, 0] }

// face parts per mood
const MOODS = {
  idle: { eyes: 'open', mouth: 'smile', brows: 'calm' },
  listening: { eyes: 'wide', mouth: 'o', brows: 'up', tilt: -7, look: [3, -3] },
  happy: { eyes: 'happy', mouth: 'open', brows: 'up', fx: 'sparkle' },
  proud: { eyes: 'open', mouth: 'open', brows: 'up' },
  confused: { eyes: 'confused', mouth: 'wavy', brows: 'confused', tilt: 9, fx: 'question', look: [-3, 0] },
  sad: { eyes: 'open', mouth: 'frown', brows: 'sad', tilt: 5, look: [0, 3] },
  sleep: { eyes: 'closed', mouth: 'sleep', brows: 'calm', tilt: 6, fx: 'zzz' },
  stir: { eyes: 'closed', mouth: 'o', brows: 'up', tilt: -5, fx: 'zzz' },
  yawn: { eyes: 'squeeze', mouth: 'yawn', brows: 'up' },
  laugh: { eyes: 'squeeze', mouth: 'open', brows: 'up', fx: 'haha', cheeks: 'blush' },
  love: { eyes: 'hearts', mouth: 'open', brows: 'up', fx: 'hearts', cheeks: 'blush' },
  chew: { eyes: 'happy', mouth: 'chew', brows: 'up' },
  lick: { eyes: 'happy', mouth: 'tongue', brows: 'up', fx: 'hearts' },
  relax: { eyes: 'happy', mouth: 'smile', brows: 'calm', fx: 'notes' },
  cry: { eyes: 'cry', mouth: 'cry', brows: 'sad', tilt: 4, face: 'tears' },
  angry: { eyes: 'angry', mouth: 'grr', brows: 'angry', cheeks: 'red', fx: 'steam' },
  surprised: { eyes: 'big', mouth: 'gasp', brows: 'high', fx: 'bang' },
  sing: { eyes: 'happy', mouth: 'sing', brows: 'up', tilt: -6, fx: 'notes' },
  shy: { eyes: 'open', mouth: 'small', brows: 'sad', tilt: 8, look: [5, 4], small: true, cheeks: 'blush' },
  cool: { eyes: 'shades', mouth: 'smirk', brows: 'calm', fx: 'glint' },
  dizzy: { eyes: 'spiral', mouth: 'wavy', brows: 'confused', tilt: 6, fx: 'stars' },
  sleepy: { eyes: 'half', mouth: 'small', brows: 'calm', tilt: 5, fx: 'z' },
  wink: { eyes: 'wink', mouth: 'open', brows: 'up', fx: 'wink' },
  sick: { eyes: 'half', mouth: 'wavy', brows: 'sad', tilt: 5, cheeks: 'fever', fx: 'sweat', look: [0, 2] },
  blow: { eyes: 'closed', mouth: 'blow', brows: 'up', fx: 'puff' },
  breath: { eyes: 'closed', mouth: 'o', brows: 'up', tilt: -4, fx: 'puff' },
}

// moods a poke may interrupt (he is not busy doing something)
const POKEABLE = new Set(['idle', 'laugh', 'confused', 'sad'])
const POKE_CYCLE = ['laugh', 'surprised', 'love']
// what Toby does on his own while standing idle: [mood, pose, ms]
const FIDGETS = [['yawn', 'up', 2600], ['hop', null, 900], ['happy', 'wave', 1700], ['hop', null, 900]]

const pivot = (x, y) => ({ transformBox: 'view-box', originX: `${x}px`, originY: `${y}px` })

/* ── arms ─────────────────────────────────────────────────────────────── */
const toKeys = (w) => (!w ? 0 : Array.isArray(w) ? w : [-w, w, -w])
// two keyframe lists added up (same length), so a held item can undo both and stay upright
const addKeys = (a, b) => (!a ? b : !b ? a : a.length === b.length ? a.map((v, i) => v + b[i]) : a)
const negKeys = (k) => (Array.isArray(k) ? k.map(v => -v) : 0)

/*
 * An arm in two parts: the upper arm turns at the shoulder, the forearm turns at
 * the elbow. Both ends of the joint are the same circle round the elbow, and the
 * forearm is open at the top, so the bent arm keeps one clean outline.
 */
function Arm({ side, angle, wiggle, elbow = 0, ewiggle, dur, ease = 'easeInOut', once, swing, poseKey, cloth, o, sleeveLong, item, itemProps, reduced, furFill, limbFill, len = 0, paw = null }) {
  const sx = side === 'l' ? 64 : 136
  const sy = 172
  const ey = sy + ELBOW
  const py = 208 + len
  let keys = 0
  let ekeys = 0
  let t = HOLD_T
  if (!reduced && (wiggle || ewiggle)) {
    keys = toKeys(wiggle)
    ekeys = toKeys(ewiggle)
    t = once ? { duration: dur, ease } : { duration: dur, repeat: Infinity, ease }
  } else if (swing) {
    keys = SWING
    ekeys = SWING_ELBOW
    t = WALK_T
  }
  // a swinging arm relaxes into a small bend toward the body
  const bend = elbow + (swing ? (side === 'l' ? -SWING_BEND : SWING_BEND) : 0)
  // the elbow and the held item sit inside the group that remounts with each pose (key),
  // so they start from the last pose's bend / angle and spring on from there (no snap,
  // and a held item stays upright while the shoulder swings to the new pose)
  const [was, setWas] = useState({ poseKey, angle, bend, from: [angle, bend] })
  if (was.poseKey !== poseKey || was.angle !== angle || was.bend !== bend) {
    setWas({ poseKey, angle, bend, from: was.poseKey !== poseKey ? [was.angle, was.bend] : was.from })
  }
  const [fromAngle, fromBend] = was.from
  const back = negKeys(addKeys(keys, ekeys))
  const tOf = (k) => (Array.isArray(k) ? t : HOLD_T)
  const big = paw === 'big'
  const fill = sleeveLong ? o.main : limbFill
  const edge = sleeveLong ? o.line : C.line
  const held = HELD[item] || []
  return (
    <Motion.g style={pivot(sx, sy)} initial={false} animate={{ rotate: angle }} transition={SPRING}>
      <Motion.g key={poseKey} style={pivot(sx, sy)} animate={{ rotate: keys }} transition={tOf(keys)}>
        {/* upper arm: its round lower end is the elbow joint */}
        <rect x={sx - 8.5} y={sy - 8.5} width="17" height={ELBOW + 17} rx="8.5" fill={fill} stroke={edge} strokeWidth={LW} />
        {!sleeveLong && (
          <>
            <path d={`M${sx - 9.5} ${sy}a9.5 9.5 0 0 1 19 0v10.5q-9.5 3.2-19 0z`} fill={cloth} />
            <path d={`M${sx - 8.4} ${sy + 8.3}q8.4 2.9 16.8 0`} stroke={o.dark} strokeWidth="1.5" strokeLinecap="round" fill="none" opacity="0.75" />
          </>
        )}
        <Motion.g style={pivot(sx, ey)} initial={{ rotate: fromBend }} animate={{ rotate: bend }} transition={SPRING}>
          <Motion.g key={poseKey} style={pivot(sx, ey)} animate={{ rotate: ekeys }} transition={tOf(ekeys)}>
            {/* forearm */}
            <rect x={sx - 8.5} y={ey} width="17" height={py - ey} fill={fill} />
            <path d={`M${sx - 8.5} ${ey}V${py}M${sx + 8.5} ${ey}V${py}`} stroke={edge} strokeWidth={LW} />
            {sleeveLong && <rect x={sx - 9} y={py - 13} width="18" height="5" rx="2.5" fill={o.dark} />}
            {item && POINTING.has(item) && <ItemArt name={item} transform={`translate(${sx} ${py + 2}) scale(1.3)`} {...itemProps} />}
            {item && !POINTING.has(item) && (
              <Motion.g style={pivot(sx, py)} initial={{ rotate: -(fromAngle + fromBend) }} animate={{ rotate: -(angle + bend) }} transition={SPRING}>
                <Motion.g key={poseKey} style={pivot(sx, py)} animate={{ rotate: back }} transition={tOf(back)}>
                  <ItemArt name={item} transform={`translate(${sx + (held[2] || 0)} ${py + (held[1] || 0)}) scale(${held[0] || 1.2})`} {...itemProps} />
                </Motion.g>
              </Motion.g>
            )}
            {paw === 'finger' && <rect x={sx - 3.5} y={py + 3} width="7" height="15" rx="3.5" fill={furFill} stroke={C.line} strokeWidth="2" />}
            <circle cx={sx} cy={py} r={big ? 16 : 10} fill={furFill} stroke={C.line} strokeWidth={LW} />
            {big ? (
              <g fill={C.pad}>
                <ellipse cx={sx} cy={py - 3} rx="6.5" ry="5" />
                <circle cx={sx - 8} cy={py + 5} r="2.6" />
                <circle cx={sx - 2.8} cy={py + 9} r="2.6" />
                <circle cx={sx + 2.8} cy={py + 9} r="2.6" />
                <circle cx={sx + 8} cy={py + 5} r="2.6" />
              </g>
            ) : (
              <>
                {/* a lighter pad and two little toe lines */}
                <ellipse cx={sx} cy={py + 3.4} rx="5.6" ry="3.8" fill={C.pawPad} />
                <path d={`M${sx - 3} ${py + 6.4}v2.6M${sx + 3} ${py + 6.4}v2.6`} stroke={C.line} strokeWidth="1.3" strokeLinecap="round" />
              </>
            )}
          </Motion.g>
        </Motion.g>
      </Motion.g>
    </Motion.g>
  )
}

/* ── face ─────────────────────────────────────────────────────────────── */
/* a glossy eye: a deep iris gradient, a warm glow of sunlight below, a big
   catch-light with a tiny second sparkle beside it, and a small lower one */
function Eye({ cx, look = [0, 0], scale = 1, iris = C.ink }) {
  return (
    <g transform={`translate(${cx + look[0]} ${94 + look[1]}) scale(${scale})`}>
      <ellipse rx="13" ry="16" fill={iris} />
      <ellipse cx="0" cy="6.5" rx="8.5" ry="6.5" fill="#C9925E" opacity="0.42" />
      <circle cx="-4.5" cy="-6" r="5.2" fill="#fff" />
      <circle cx="2.2" cy="-9.6" r="1.6" fill="#fff" opacity="0.95" />
      <circle cx="4.5" cy="5.5" r="2.2" fill="#fff" opacity="0.85" />
      <ellipse cx="0" cy="-13.2" rx="7" ry="1.6" fill="#fff" opacity="0.12" />
    </g>
  )
}

const BLINK = { duration: 4.2, repeat: Infinity, times: [0, 0.92, 0.96, 1] }
const LOOK_X = [0, 0, 3.5, 3.5, 0, -3.5, -3.5, 0, 0]
const LOOK_T = { duration: 9, repeat: Infinity, times: [0, 0.3, 0.34, 0.48, 0.52, 0.7, 0.74, 0.86, 1], ease: 'easeInOut' }
// an Archimedes-ish spiral from half circles (dizzy eyes)
const SPIRAL = 'M0 0a2 2 0 0 1 4 0a4 4 0 0 1-8 0a6 6 0 0 1 12 0a8 8 0 0 1-16 0a10 10 0 0 1 20 0'
const HEART = 'M0 6C-12-2-9-12-3-11-1-10.6 0-9 0-8c0-1 1-2.6 3-3 6-1 9 9-3 17z'

function Eyes({ kind, look, small, reduced, roam, iris }) {
  const arc = (d) => <path d={d} stroke={C.ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  if (kind === 'happy') return <>{arc('M60 98Q72 82 84 98')}{arc('M116 98Q128 82 140 98')}</>
  if (kind === 'closed') return <>{arc('M60 94Q72 105 84 94')}{arc('M116 94Q128 105 140 94')}</>
  if (kind === 'squeeze') return <>{arc('M61 86 82 95 61 103')}{arc('M139 86 118 95 139 103')}</>
  if (kind === 'cry') return <>{arc('M60 98Q72 90 84 98')}{arc('M116 98Q128 90 140 98')}</>
  if (kind === 'hearts') {
    return (
      <>
        {[72, 128].map(x => (
          <g key={x} transform={`translate(${x} 92) scale(1.25)`}>
            <Motion.path d={HEART} fill="#F43F5E"
              animate={reduced ? undefined : { scale: [1, 1.15, 1] }} style={{ originX: 0.5, originY: 0.5 }}
              transition={{ duration: 0.6, repeat: Infinity }} />
          </g>
        ))}
      </>
    )
  }
  if (kind === 'spiral') {
    return (
      <>
        {[72, 128].map((x, i) => (
          <g key={x} transform={`translate(${x} 94)`}>
            <circle r="15" fill="#fff" stroke={C.ink} strokeWidth="2.5" />
            <Motion.path d={SPIRAL} stroke={C.ink} strokeWidth="2.6" strokeLinecap="round" fill="none"
              style={pivot(0, 0)} animate={reduced ? undefined : { rotate: i ? -360 : 360 }}
              transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }} />
          </g>
        ))}
      </>
    )
  }
  if (kind === 'shades') {
    return (
      <g>
        <path d="M44 82h112" stroke="#0F172A" strokeWidth="4" strokeLinecap="round" />
        <path d="M47 81h47v9q0 19-21 19h-5q-21 0-21-19z" fill="#0F172A" />
        <path d="M106 81h47v9q0 19-21 19h-5q-21 0-21-19z" fill="#0F172A" />
        <path d="M94 86h12" stroke="#0F172A" strokeWidth="4" />
        <path d="M56 86l10 0M60 92l18-8M115 86h10M119 92l18-8" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity="0.45" />
      </g>
    )
  }
  if (kind === 'wink') {
    return (
      <>
        <Motion.g animate={reduced ? undefined : { scaleY: [1, 1, 0.08, 1] }} style={{ originX: 0.5, originY: 0.5 }} transition={BLINK}>
          <Eye cx={72} iris={iris} />
        </Motion.g>
        {arc('M116 97Q128 85 140 97')}
      </>
    )
  }
  const lidL = kind === 'half' ? 'M54 74h36v20Q72 100 54 94z' : kind === 'angry' ? 'M54 74h36v18L54 80z' : null
  const lidR = kind === 'half' ? 'M110 74h36v20Q128 100 110 94z' : kind === 'angry' ? 'M146 74h-36v18L146 80z' : null
  const scale = kind === 'big' ? 1.14 : small || kind === 'angry' ? 0.86 : 1
  return (
    <Motion.g animate={roam && !reduced ? { x: LOOK_X } : { x: 0 }} transition={roam ? LOOK_T : { duration: 0.3 }}>
      <Motion.g style={{ originX: 0.5, originY: 0.5 }}
        animate={reduced ? undefined : { scaleY: [1, 1, 0.08, 1] }}
        transition={kind === 'half' ? { ...BLINK, duration: 2.6 } : BLINK}>
        <Eye cx={72} look={look} scale={scale} iris={iris} />
        <Eye cx={128} look={look} scale={kind === 'confused' ? 0.78 : scale} iris={iris} />
        {(kind === 'wide' || kind === 'big') && <><circle cx="80" cy="84" r="1.8" fill="#fff" /><circle cx="136" cy="84" r="1.8" fill="#fff" /></>}
      </Motion.g>
      {lidL && (
        <g>
          <path d={lidL} fill={C.furFlat} />
          <path d={lidR} fill={C.furFlat} />
          {kind === 'half' && <path d="M57 94Q72 99 87 94M113 94Q128 99 143 94" stroke={C.ink} strokeWidth="3.2" strokeLinecap="round" fill="none" />}
        </g>
      )}
    </Motion.g>
  )
}

const BROWS = {
  calm: ['M61 70Q72 64 83 70', 'M117 70Q128 64 139 70'],
  up: ['M61 66Q72 58 83 65', 'M117 65Q128 58 139 66'],
  confused: ['M61 71Q72 67 83 72', 'M117 62Q128 52 139 60'],
  // worried: the inner ends (near the nose) are the high ones — the other way round reads as angry
  sad: ['M61 72Q73 70 83 63', 'M117 63Q127 70 139 72'],
  angry: ['M58 70 86 82', 'M114 82 142 70'],
  high: ['M61 59Q72 48 83 56', 'M117 56Q128 48 139 59'],
}

function Mouth({ kind, talking, reduced }) {
  if (talking && kind !== 'sleep') {
    return (
      <Motion.ellipse cx="100" cy="137" rx="9" fill={C.mouth} initial={{ ry: 4 }}
        animate={reduced ? { ry: 6 } : { ry: [3, 9, 4.5, 8, 3] }} transition={{ duration: 0.7, repeat: Infinity }} />
    )
  }
  const line = (d) => <path d={d} stroke={C.mouth} strokeWidth="3.7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  switch (kind) {
    case 'open':
      // a soft D: a gently smiling top lip, round cheeks, the tongue resting at the bottom
      return (
        <>
          <path d="M84.5 131Q100 135 115.5 131Q114 146 100 146.5Q86 146 84.5 131Z" fill={C.mouth} />
          <path d="M91 142Q100 136.5 109 142Q106 146.4 100 146.5Q94 146.4 91 142Z" fill={C.tongue} />
        </>
      )
    case 'o': return <ellipse cx="100" cy="138" rx="6" ry="7" fill={C.mouth} />
    case 'blow':
      return (
        <g>
          <ellipse cx="88" cy="132" rx="9" ry="7" fill="#FFE4E6" opacity="0.7" />
          <ellipse cx="112" cy="132" rx="9" ry="7" fill="#FFE4E6" opacity="0.7" />
          <ellipse cx="104" cy="138" rx="4.6" ry="5" fill={C.mouth} />
        </g>
      )
    case 'wavy': return line('M87 139Q93 133 100 139T113 139')
    case 'frown': return line('M88 142Q100 131 112 142')
    case 'yawn':
      return (
        <>
          <ellipse cx="100" cy="141" rx="13" ry="16" fill={C.mouth} />
          <ellipse cx="100" cy="150" rx="8" ry="5" fill={C.tongue} />
        </>
      )
    case 'sleep': return line('M93 137Q100 141 107 137')
    case 'small': return line('M94 137Q100 141 106 137')
    case 'smirk': return line('M88 137Q102 144 114 131')
    case 'chew':
      return (
        <Motion.ellipse cx="100" cy="137" rx="8" fill={C.mouth} initial={{ ry: 2 }}
          animate={reduced ? { ry: 3 } : { ry: [1.5, 5, 1.5] }} transition={{ duration: 0.4, repeat: Infinity }} />
      )
    case 'sing':
      return (
        <Motion.ellipse cx="100" cy="139" rx="8" fill={C.mouth} initial={{ ry: 6 }}
          animate={reduced ? { ry: 8 } : { ry: [5, 10, 6, 10, 5] }} transition={{ duration: 1.2, repeat: Infinity }} />
      )
    case 'gasp':
      return (
        <>
          <ellipse cx="100" cy="141" rx="8.5" ry="11" fill={C.mouth} />
          <ellipse cx="100" cy="147" rx="5" ry="3.5" fill={C.tongue} />
        </>
      )
    case 'cry':
      return (
        <Motion.g style={pivot(100, 140)} animate={reduced ? undefined : { scaleY: [1, 0.85, 1] }} transition={{ duration: 0.35, repeat: Infinity }}>
          <path d="M84 148Q100 126 116 148Q100 141 84 148Z" fill={C.mouth} />
          <path d="M93 146Q100 141 107 146Q100 147 93 146Z" fill={C.tongue} />
        </Motion.g>
      )
    case 'grr':
      return (
        <g>
          <rect x="85" y="131" width="30" height="13" rx="5" fill="#fff" stroke={C.mouth} strokeWidth="3" />
          <path d="M85 137.5h30M93 131v13M100 131v13M107 131v13" stroke={C.mouth} strokeWidth="1.6" />
        </g>
      )
    case 'tongue':
      return (
        <>
          <path d="M87 131Q100 152 113 131Z" fill={C.mouth} />
          <Motion.ellipse cx="100" cy="147" rx="7" ry="8" fill={C.tongue}
            animate={reduced ? undefined : { y: [-2, 3, -2] }} transition={{ duration: 0.5, repeat: Infinity }} />
        </>
      )
    default: return line('M86 133Q100 146 114 133')
  }
}

function Cheeks({ kind, reduced, soft }) {
  if (kind === 'red') {
    return (
      <Motion.g style={pivot(100, 121)} animate={reduced ? undefined : { scale: [1, 1.08, 1] }} transition={{ duration: 0.5, repeat: Infinity }}>
        <ellipse cx="48" cy="120" rx="15" ry="10" fill="#F87171" opacity="0.85" />
        <ellipse cx="152" cy="120" rx="15" ry="10" fill="#F87171" opacity="0.85" />
      </Motion.g>
    )
  }
  if (kind === 'fever') {
    return (
      <g>
        <ellipse cx="49" cy="120" rx="14" ry="9" fill="#F87171" opacity="0.6" />
        <ellipse cx="151" cy="120" rx="14" ry="9" fill="#F87171" opacity="0.6" />
      </g>
    )
  }
  if (kind === 'blush') {
    return (
      <g>
        <ellipse cx="49" cy="120" rx="18" ry="12" fill={soft} />
        <ellipse cx="151" cy="120" rx="18" ry="12" fill={soft} />
        <ellipse cx="49" cy="120" rx="12" ry="7.5" fill="#FB7185" opacity="0.35" />
        <ellipse cx="151" cy="120" rx="12" ry="7.5" fill="#FB7185" opacity="0.35" />
        <path d="M42 124l4-7M49 125l4-7M56 124l4-7M140 124l4-7M147 125l4-7M154 124l4-7" stroke="#F43F5E" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
      </g>
    )
  }
  // a soft blush that fades out at the edges
  return (
    <>
      <ellipse cx="50" cy="121" rx="15" ry="10" fill={soft} />
      <ellipse cx="150" cy="121" rx="15" ry="10" fill={soft} />
    </>
  )
}

/* tears run down from the eyes (inside the head, so they tilt with it) */
function Tears({ reduced }) {
  if (reduced) {
    return <path d="M62 102q-4 14 0 24M138 102q4 14 0 24" stroke={C.tear} strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.8" />
  }
  return [[60, -1], [140, 1]].flatMap(([x, d]) => [0, 1, 2].map(i => (
    <Motion.path key={`${x}${i}`} d="M0-5q4 5 0 8-4-3 0-8z" fill={C.tear} transform={`translate(${x} 104) scale(1.4)`}
      initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0], y: [0, 10, 24, 32], x: [0, d * 2, d * 5, d * 7] }}
      transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.36, ease: 'easeIn' }} />
  )))
}

/* ── little effects around Toby ──────────────────────────────────────── */
const SPARKLE = 'M0-9C1-3 3-1 9 0 3 1 1 3 0 9-1 3-3 1-9 0-3-1-1-3 0-9z'
const NOTE = 'M-4.5 0a4.5 3.5-20 1 0 9 0a4.5 3.5-20 1 0-9 0zM3.6-1.5V-19q6 1 8 8'
function Fx({ kind, reduced }) {
  if (!kind) return null
  if (kind === 'sparkle' || kind === 'wink') {
    const spots = kind === 'wink' ? [[160, 70, '#FDE047'], [176, 92, '#fff']] : [[16, 70, '#FDE047'], [186, 84, '#F9A8D4'], [24, 168, '#A5F3FC'], [180, 170, '#FDE047'], [104, -6, '#fff']]
    return spots.map(([x, y, c], i) => (
      <g key={i} transform={`translate(${x} ${y})`}>
        <Motion.path d={SPARKLE} fill={c} style={{ originX: 0.5, originY: 0.5 }}
          initial={{ scale: 0 }} animate={reduced ? { scale: 1 } : { scale: [0, 1.3, 0.8, 1.2, 0], rotate: [0, 45, 90] }}
          transition={{ duration: 1.5, repeat: reduced ? 0 : Infinity, delay: i * 0.18 }} />
      </g>
    ))
  }
  if (kind === 'question') {
    return (
      <Motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1, y: reduced ? 0 : [0, -5, 0] }} style={{ originX: 0.5, originY: 0.5 }}
        transition={{ scale: { type: 'spring', stiffness: 300, damping: 14 }, y: { duration: 1.4, repeat: Infinity } }}>
        <circle cx="184" cy="30" r="19" fill="#fff" stroke="#E9D5FF" strokeWidth="3" />
        <circle cx="164" cy="56" r="5" fill="#fff" />
        <text x="184" y="40" textAnchor="middle" fontSize="28" fontWeight="900" fill="#7C3AED" fontFamily="system-ui, sans-serif">?</text>
      </Motion.g>
    )
  }
  if (kind === 'bang') {
    return (
      <Motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={pivot(182, 28)}
        transition={{ type: 'spring', stiffness: 420, damping: 12 }}>
        <path d="M182 4l6 12 13-3-7 11 10 9-13 2 1 13-10-8-10 8 1-13-13-2 10-9-7-11 13 3z" fill="#FDE047" stroke="#F59E0B" strokeWidth="2" strokeLinejoin="round" />
        <rect x="179" y="13" width="6" height="15" rx="3" fill="#B91C1C" />
        <circle cx="182" cy="33.5" r="3.2" fill="#B91C1C" />
      </Motion.g>
    )
  }
  if (kind === 'zzz' || kind === 'z') {
    const n = kind === 'z' ? 1 : 3
    return Array.from({ length: n }, (_, i) => (
      <Motion.text key={i} x={150 + i * 12} y={40 - i * 4} fontSize={18 + i * 5} fontWeight="900" fill="#C7D2FE" fontFamily="system-ui, sans-serif"
        initial={{ opacity: 0, y: 0 }} animate={reduced ? { opacity: 0.9 } : { opacity: [0, 1, 0], y: [8, -26], x: [0, 10] }}
        transition={{ duration: kind === 'z' ? 3.2 : 2.4, repeat: Infinity, delay: i * 0.8, ease: 'easeOut' }}>z</Motion.text>
    ))
  }
  if (kind === 'hearts' || kind === 'notes') {
    const spots = [[30, 60, '#FB7185'], [172, 52, '#F472B6'], [186, 110, '#FDA4AF']]
    return spots.map(([x, y, c], i) => (
      <g key={i} transform={`translate(${x} ${y})`}>
        <Motion.g initial={{ opacity: 0 }} animate={reduced ? { opacity: 1 } : { opacity: [0, 1, 0], y: [6, -22], rotate: [-10, 10] }}
          transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.5 }}>
          {kind === 'hearts'
            ? <path d={HEART} fill={c} transform="scale(0.95)" />
            : <path d={NOTE} fill="#A78BFA" stroke="#8B5CF6" strokeWidth="2.4" strokeLinecap="round" />}
        </Motion.g>
      </g>
    ))
  }
  if (kind === 'haha') {
    return (
      <Motion.text x="176" y="44" fontSize="20" fontWeight="900" fill="#FDE047" textAnchor="middle" fontFamily="system-ui, sans-serif"
        stroke="#B45309" strokeWidth="0.8" initial={{ opacity: 0 }}
        animate={reduced ? { opacity: 1 } : { opacity: [0, 1, 1, 0], rotate: [-8, 8, -8] }} style={{ originX: 0.5, originY: 0.5 }}
        transition={{ duration: 1.2, repeat: Infinity }}>ha ha</Motion.text>
    )
  }
  if (kind === 'steam') {
    return [[34, 34, -1], [166, 34, 1]].flatMap(([x, y, d]) => [0, 1].map(i => (
      <g key={`${x}${i}`} transform={`translate(${x} ${y})`}>
        <Motion.path d="M-7 0a7 7 0 0 1 7-7a8 8 0 0 1 12 4a6 6 0 0 1-2 11h-14a6 6 0 0 1-3-8z" fill="#fff" stroke="#E2E8F0" strokeWidth="1.5"
          initial={{ opacity: 0, scale: 0.4 }}
          animate={reduced ? { opacity: 0.9, scale: 1 } : { opacity: [0, 1, 0], scale: [0.4, 1, 1.3], x: [0, d * 10, d * 16], y: [0, -14, -26] }}
          transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.55, ease: 'easeOut' }} />
      </g>
    )))
  }
  if (kind === 'stars') {
    // three stars orbiting above his head (a squashed circle)
    return (
      <g transform="translate(100 26) scale(1 0.34)">
        <Motion.g style={pivot(0, 0)} animate={reduced ? undefined : { rotate: 360 }} transition={{ duration: 1.6, repeat: Infinity, ease: 'linear' }}>
          {[0, 120, 240].map(a => (
            <g key={a} transform={`rotate(${a}) translate(62 0) scale(1 2.9)`}>
              <path d={SPARKLE} fill="#FDE047" stroke="#F59E0B" strokeWidth="1" transform="scale(1.1)" />
            </g>
          ))}
        </Motion.g>
      </g>
    )
  }
  if (kind === 'sweat') {
    return (
      <Motion.path d="M0-6q5 6 0 9.5-5-3.5 0-9.5z" fill={C.tear} transform="translate(150 52) scale(1.5)"
        initial={{ opacity: 0 }} animate={reduced ? { opacity: 0.9 } : { opacity: [0, 1, 1, 0], y: [0, 4, 12, 18] }}
        transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 0.6, ease: 'easeIn' }} />
    )
  }
  if (kind === 'puff') {
    // little clouds of air leaving the mouth (blowing out candles, a deep breath)
    return [0, 1, 2].map(i => (
      <Motion.circle key={i} cx="118" cy="138" r={4 + i * 1.5} fill="#fff" stroke="#E0F2FE" strokeWidth="1.5"
        initial={{ opacity: 0 }} animate={reduced ? { opacity: 0.8, x: 14 + i * 12 } : { opacity: [0, 0.95, 0], x: [0, 26 + i * 10, 52 + i * 12], y: [0, -2, -6] }}
        transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.22, ease: 'easeOut' }} />
    ))
  }
  if (kind === 'glint') {
    return (
      <g transform="translate(150 80)">
        <Motion.path d={SPARKLE} fill="#fff" style={pivot(0, 0)} initial={{ scale: 0 }}
          animate={reduced ? { scale: 0.8 } : { scale: [0, 1, 0, 0], rotate: [0, 90, 90, 90] }}
          transition={{ duration: 2.4, repeat: Infinity, times: [0, 0.15, 0.3, 1] }} />
      </g>
    )
  }
  return null
}

/* ── accessories ──────────────────────────────────────────────────────── */
const HATS = new Set(['cap', 'crown', 'party'])

/* on top of the head (drawn after the face so it sits over it) */
function HeadAcc({ acc }) {
  switch (acc) {
    case 'crown':
      return (
        <g transform="rotate(-5 100 30)">
          <path d="M70 42 66 11 84 26 100 1l16 25 18-15-4 31Q100 50 70 42z" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M70 42Q100 50 130 42l-1-8Q100 42 71 34z" fill="#F59E0B" />
          <circle cx="100" cy="37" r="4.2" fill="#F43F5E" />
          <circle cx="84" cy="36.5" r="3" fill="#38BDF8" />
          <circle cx="116" cy="36.5" r="3" fill="#22C55E" />
          {[[66, 11], [100, 1], [134, 11]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.6" fill="#FDE047" stroke="#CA8A04" strokeWidth="1.5" />)}
          <path d="M79 20l2 11" stroke="#FEF9C3" strokeWidth="2.6" strokeLinecap="round" opacity="0.85" />
        </g>
      )
    case 'cap':
      return (
        <g>
          <path d="M42 58C42 10 158 10 158 58Q100 44 42 58z" fill="#EF4444" stroke="#B91C1C" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M100 16v34M70 22q-8 14-6 32M130 22q8 14 6 32" stroke="#DC2626" strokeWidth="2" fill="none" />
          <circle cx="100" cy="15" r="4.5" fill="#B91C1C" />
          <path d="M100 26l2.4 4.8 5.3.8-3.8 3.7.9 5.3-4.8-2.5-4.8 2.5.9-5.3-3.8-3.7 5.3-.8z" fill="#fff" />
          <path d="M38 56Q100 40 162 56Q164 66 150 68Q100 54 50 68Q36 66 38 56z" fill="#B91C1C" />
          <path d="M52 60Q100 48 148 60" stroke="#F87171" strokeWidth="2" fill="none" opacity="0.7" />
        </g>
      )
    case 'party':
      return (
        <g transform="rotate(16 114 40)">
          <path d="M94 42 115 -6 136 42Q115 50 94 42z" fill="#A78BFA" stroke="#7C3AED" strokeWidth="2" strokeLinejoin="round" />
          <path d="M103 22 128 26M98 34 133 38M109 9 122 11" stroke="#FDE047" strokeWidth="4" strokeLinecap="round" />
          {[[112, 30, '#F472B6'], [122, 18, '#38BDF8'], [106, 40, '#34D399']].map(([x, y, c]) => <circle key={x} cx={x} cy={y} r="2.4" fill={c} />)}
          <circle cx="115" cy="-7" r="6.5" fill="#FDE047" stroke="#F59E0B" strokeWidth="1.5" />
        </g>
      )
    case 'bow':
      return (
        <g transform="rotate(18 132 34)">
          <path d="M132 34C114 14 104 44 132 34z" fill="#F472B6" stroke="#DB2777" strokeWidth="2" strokeLinejoin="round" />
          <path d="M132 34C150 14 160 44 132 34z" fill="#F472B6" stroke="#DB2777" strokeWidth="2" strokeLinejoin="round" />
          <path d="M118 30q4 2 8 3M146 30q-4 2-8 3" stroke="#FBCFE8" strokeWidth="2" strokeLinecap="round" />
          <circle cx="132" cy="34" r="5.5" fill="#EC4899" stroke="#DB2777" strokeWidth="1.5" />
        </g>
      )
    case 'headphones':
      return (
        <g>
          <path d="M30 96C24 2 176 2 170 96" stroke="#334155" strokeWidth="9" fill="none" strokeLinecap="round" />
          <path d="M34 80C34 18 166 18 166 80" stroke="#64748B" strokeWidth="2.5" fill="none" opacity="0.8" />
          <rect x="15" y="76" width="25" height="42" rx="11" fill="#F43F5E" stroke="#BE123C" strokeWidth="2.5" />
          <rect x="160" y="76" width="25" height="42" rx="11" fill="#F43F5E" stroke="#BE123C" strokeWidth="2.5" />
          <path d="M21 86v22M179 86v22" stroke="#FDA4AF" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )
    default:
      return null
  }
}

function Glasses() {
  return (
    <g>
      <circle cx="72" cy="94" r="19" fill="#fff" fillOpacity="0.14" stroke="#1E293B" strokeWidth="4" />
      <circle cx="128" cy="94" r="19" fill="#fff" fillOpacity="0.14" stroke="#1E293B" strokeWidth="4" />
      <path d="M91 90Q100 84 109 90M53 89 33 83M147 89l20-6" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M61 86q4-6 10-6M117 86q4-6 10-6" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity="0.8" />
    </g>
  )
}

function Scarf() {
  return (
    <g>
      <path d="M56 156Q100 178 144 156l2 14Q100 194 54 170z" fill="#22C55E" stroke="#15803D" strokeWidth="2" strokeLinejoin="round" />
      <path d="M72 165l3 14M92 170l1 14M112 170l-1 14M130 165l-3 14" stroke="#BBF7D0" strokeWidth="3" />
      <path d="M118 172l3 32q1 4 5 4l9-1q4-1 3-5l-6-31z" fill="#16A34A" stroke="#15803D" strokeWidth="2" strokeLinejoin="round" />
      <path d="M120 186l12-2M121 196l12-2" stroke="#BBF7D0" strokeWidth="2.5" />
      <path d="M123 208v6M128 208v6M133 207v6" stroke="#15803D" strokeWidth="2" strokeLinecap="round" />
    </g>
  )
}

/* ── bits of the body ─────────────────────────────────────────────────── */
function Hair({ kind, fill }) {
  if (kind === 'messy') {
    return <path d="M84 42C76 26 84 14 94 22C92 8 108 2 110 18C116 8 130 12 122 28C116 36 98 38 84 42Z" fill={fill} stroke={C.line} strokeWidth={LW} strokeLinejoin="round" />
  }
  // the fur tuft: his curl, a small wisp behind it and a sunlit edge
  return (
    <g>
      <path d="M93 39Q86 32 88.5 24Q92 31 98 34Z" fill={fill} stroke={C.line} strokeWidth="2" strokeLinejoin="round" />
      <path d="M90 40C88 26 98 16 112 18C124 20 126 30 119 35C113 28 102 28 99 39Z" fill={fill} stroke={C.line} strokeWidth={LW} strokeLinejoin="round" />
      <path d="M99.5 30Q104 22.5 112 22" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity="0.9" />
    </g>
  )
}

function NightCap() {
  return (
    <g>
      <path d="M112 30C140 14 172 26 180 62C168 50 152 42 134 44Z" fill="#6D7CFF" />
      <path d="M56 56C56 18 144 18 144 56C120 47 80 47 56 56Z" fill="#7C8BFF" />
      <path d="M78 26 74 50M100 22v26M122 26l4 24" stroke="#fff" strokeWidth="3" opacity="0.35" strokeLinecap="round" />
      <path d="M56 56C80 47 120 47 144 56" stroke="#fff" strokeWidth="8" strokeLinecap="round" fill="none" />
      <circle cx="181" cy="65" r="9" fill="#fff" stroke="#E2E8F0" strokeWidth="2" />
    </g>
  )
}

function Bike({ moving, reduced }) {
  const wheel = (cx) => (
    <Motion.g style={{ originX: 0.5, originY: 0.5 }} animate={moving && !reduced ? { rotate: 360 } : { rotate: 0 }}
      transition={moving ? { duration: 0.5, repeat: Infinity, ease: 'linear' } : { duration: 0.2 }}>
      <circle cx={cx} cy="216" r="22" fill="none" stroke="#1E293B" strokeWidth="6" />
      <circle cx={cx} cy="216" r="22" fill="none" stroke="#64748B" strokeWidth="2" />
      <path d={`M${cx - 20} 216h40M${cx} 196v40M${cx - 14} 202l28 28M${cx + 14} 202l-28 28`} stroke="#94A3B8" strokeWidth="1.5" />
      <circle cx={cx} cy="216" r="3.5" fill="#334155" />
    </Motion.g>
  )
  return (
    <g>
      {wheel(44)}
      {wheel(156)}
      <path d="M44 216 84 184h56l16 32M84 184l16 32 40-32M140 184l-6-22" stroke="#22C55E" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M120 162h24" stroke="#1E293B" strokeWidth="6" strokeLinecap="round" />
    </g>
  )
}

/* feet while sitting: soles to the viewer */
function SitFeet({ fur }) {
  return (
    <g>
      {[72, 128].map(x => (
        <g key={x}>
          <ellipse cx={x} cy="236" rx="15" ry="13" fill={fur} stroke={C.line} strokeWidth={LW} />
          <ellipse cx={x} cy="239" rx="6" ry="4.5" fill={C.pad} />
          <circle cx={x - 6} cy="231" r="2.3" fill={C.pad} />
          <circle cx={x} cy="229" r="2.3" fill={C.pad} />
          <circle cx={x + 6} cy="231" r="2.3" fill={C.pad} />
        </g>
      ))}
    </g>
  )
}

/* a standing foot with two little toe lines */
function Foot({ x, fur }) {
  return (
    <>
      <ellipse cx={x} cy="230" rx="16" ry="9" fill={fur} stroke={C.line} strokeWidth={LW} />
      <path d={`M${x - 4.5} 234.4v3M${x + 4.5} 234.4v3`} stroke={C.line} strokeWidth="1.4" strokeLinecap="round" />
    </>
  )
}

/* whole-body movement for a pose: sway (dance), squeeze (hug), lie (on his side) */
function bodyMotion(mode, reduced) {
  const lie = mode === 'lie'
  const still = { rotate: lie ? -80 : 0, x: lie ? 88 : 0, y: lie ? -35 : 0, scaleX: 1, scaleY: 1 }
  if (reduced || lie || !mode) return [still, SPRING]
  if (mode === 'sway') return [{ ...still, rotate: [-8, 8, -8] }, { duration: 0.92, repeat: Infinity, ease: 'easeInOut' }]
  if (mode === 'squeeze') return [{ ...still, scaleX: [1, 0.94, 1], scaleY: [1, 1.03, 1] }, { duration: 0.9, repeat: Infinity, ease: 'easeInOut' }]
  return [still, SPRING]
}

/* ── Toby ─────────────────────────────────────────────────────────────── */
const STILL = { y: 0, rotate: 0, scaleX: 1, scaleY: 1 }
const clamp = (v, k) => Math.max(-k, Math.min(k, v))

export default function Toby({
  mood = 'idle', pose = 'rest', left = null, right = null, leftProps, rightProps,
  outfit = 'tshirt', hair = 'neat', cap = false, talking = false, walking = false, vehicle = null,
  jump = 0, kick = 0, reduced = false, acc = null, pokes: canPoke = true,
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const fur = `url(#${uid}fur)`
  const [poke, setPoke] = useState(null)        // a reaction mood after a poke
  const [fidget, setFidget] = useState(null)    // [mood, pose] he does on his own while idle
  const [hop, setHop] = useState(0)
  const pokes = useRef({ n: 0, times: [], timer: 0 })
  const hopper = useAnimationControls()         // hop / squash, pivoted at his feet
  const shadow = useAnimationControls()         // the contact shadow shrinks while he is in the air
  const lag = useAnimationControls()            // follow-through of ears, tail and tuft (custom: l · r · tail · tuft)
  const spinner = useAnimationControls()

  const calm = mood === 'idle' && pose === 'rest' && !talking && !walking && !vehicle && !reduced
  const reacting = poke && canPoke && POKEABLE.has(mood) && !reduced ? poke : null
  const idleAct = calm && !reacting ? fidget : null
  const moodKey = reacting || idleAct?.[0] || mood
  const poseKey = idleAct?.[1] || pose
  const m = MOODS[moodKey] || MOODS.idle
  const p = POSES[poseKey] || POSES.rest
  const o = OUTFITS[outfit] || OUTFITS.tshirt
  const pj = outfit === 'pyjamas'
  const sit = p.body === 'sit'
  const lie = p.body === 'lie'
  const stride = walking && !vehicle && !reduced     // a real walk (on the bike he only pedals)
  const pedal = walking && !!vehicle && !reduced

  // whole-body rhythm, pivoted at the feet: walk steps, cheer bounce, dance bob, or slow breathing
  const sleepy = moodKey === 'sleep' || moodKey === 'sleepy'
  const breath = sleepy ? 3.6 : 2.8
  let bob = STILL
  let bobT = { duration: 0 }
  if (!reduced) {
    if (stride) { bob = WALK_BODY; bobT = WALK_T }
    else if (pedal) { bob = { ...STILL, y: [0, -3, 0] }; bobT = { duration: 0.36, repeat: Infinity, rotate: HOLD_T, scaleX: HOLD_T, scaleY: HOLD_T } }
    else if (p.body === 'bounce') {
      // squashed at the bottom, stretched at the top
      bob = { ...STILL, y: [0, -9, 0], scaleX: [1.04, 0.97, 1.04], scaleY: [0.95, 1.04, 0.95] }
      bobT = { duration: 0.42, repeat: Infinity, ease: ['easeOut', 'easeIn'], rotate: HOLD_T }
    } else if (p.body === 'sway') { bob = { ...STILL, y: [0, -5, 0] }; bobT = { duration: 0.46, repeat: Infinity, ease: 'easeInOut', rotate: HOLD_T, scaleX: HOLD_T, scaleY: HOLD_T } }
    else if (!vehicle) {
      // breathing: a gentle stretch up and in, feet stay on the floor (a little deeper when
      // sleepy, so the keyframes change and the slower breath really starts)
      bob = { ...STILL, scaleX: [1, 0.99, 1], scaleY: [1, sleepy ? 1.025 : 1.02, 1] }
      bobT = { duration: breath, repeat: Infinity, ease: 'easeInOut', y: HOLD_T, rotate: HOLD_T }
    } else bobT = HOLD_T
  }
  const [bodyAnim, bodyT] = bodyMotion(p.body, reduced)
  const lift = { y: sit ? 10 : 0 }
  const fast = moodKey === 'happy' || moodKey === 'love' || p.body === 'sway' || p.body === 'bounce'
  const sway = !reduced && (moodKey === 'idle' || moodKey === 'listening' || moodKey === 'sick') && !walking && !vehicle && p.body !== 'lie'
  const nod = talking && !reduced
  const tilt = (m.tilt || 0) + (p.tilt || 0)
  const hatsOff = cap                    // the night cap replaces any hat
  const shades = m.eyes === 'shades'
  // a free hanging arm (no wiggle, close to rest) swings while he walks
  const swingL = stride && !p.lw && !p.lew && Math.abs(p.l) <= 14
  const swingR = stride && !p.rw && !p.rew && Math.abs(p.r) <= 14

  // a hop: from outside (jump counter) or on his own (idle)
  useEffect(() => {
    if (reduced || (!jump && !hop)) return
    hopper.start(HOP)
    shadow.start(SHADOW_HOP)
    lag.start((part) => ({ rotate: LAG_HOP[part], transition: HOP_T }))
  }, [jump, hop, reduced, hopper, shadow, lag])

  // the head turns to a new tilt → ears and tuft lag behind, then settle
  const lastTilt = useRef(tilt)
  useEffect(() => {
    const d = tilt - lastTilt.current
    lastTilt.current = tilt
    if (reduced || !d) return
    const k = clamp(-d * 0.9, 9)
    lag.start((part) => (part === 'tail' ? {} : { rotate: wobble(k), transition: WOBBLE_T }))
  }, [tilt, reduced, lag])

  // he stops walking → a small settle squash, ears and tail flop forward and settle
  const wasWalking = useRef(walking)
  useEffect(() => {
    const was = wasWalking.current
    wasWalking.current = walking
    if (!was || walking || reduced) return
    hopper.start(STOP_SETTLE)
    lag.start((part) => ({ rotate: wobble({ l: -7, r: 7, tail: 10, tuft: 5 }[part] || 0), transition: WOBBLE_T }))
  }, [walking, reduced, hopper, lag])

  // spin: one whole-body flip each time the pose starts
  useEffect(() => {
    if (poseKey !== 'spin' || reduced) return
    spinner.set({ rotate: 0 })
    spinner.start({ rotate: 360, y: [0, -26, 0], transition: { duration: 0.9, ease: 'easeInOut' } })
  }, [poseKey, reduced, spinner])

  // idle life: after ~12 s of standing still he yawns and stretches, then hops / waves now and then
  useEffect(() => {
    if (!calm) return undefined
    let n = 0
    let t = 0
    const plan = () => {
      t = setTimeout(() => {
        const [fm, fp, ms] = FIDGETS[n % FIDGETS.length]
        n += 1
        if (fm === 'hop') setHop(h => h + 1)
        else setFidget([fm, fp])
        t = setTimeout(() => { setFidget(null); plan() }, ms)
      }, n === 0 ? 12000 : 6500 + (n % 3) * 1500)
    }
    plan()
    return () => { clearTimeout(t); setFidget(null) }
  }, [calm])

  useEffect(() => () => clearTimeout(pokes.current.timer), [])

  /* poke: giggle → surprised → love …; five quick pokes → dizzy */
  const onPoke = () => {
    if (reduced || !canPoke || !POKEABLE.has(mood)) return
    const s = pokes.current
    const now = Date.now()
    s.times = [...s.times.filter(x => now - x < 2500), now]
    let next
    let ms = 1300
    if (s.times.length >= 5) { next = 'dizzy'; ms = 2400; s.times = [] }
    else { next = POKE_CYCLE[s.n % POKE_CYCLE.length]; s.n += 1 }
    clearTimeout(s.timer)
    setPoke(next)
    s.timer = setTimeout(() => setPoke(null), ms)
    // a little squish where he was poked; ears perk and the tail flicks
    hopper.start(SQUISH)
    lag.start((part) => ({ rotate: wobble({ l: 8, r: -8, tail: -12, tuft: -5 }[part] || 0), transition: WOBBLE_T }))
  }

  // feet: a stride, pedalling on the bike, or standing still
  const footT = stride ? WALK_T : pedal ? { duration: 0.36, repeat: Infinity, x: HOLD_T, scale: HOLD_T } : { duration: 0.25 }
  const footL = stride ? FOOT_L : pedal ? { y: [0, -4, 0], x: 0, scale: 1 } : { y: 0, x: 0, scale: 1 }
  const footR = stride ? FOOT_R : pedal ? { y: [-4, 0, -4], x: 0, scale: 1 } : { y: 0, x: 0, scale: 1 }

  // ears: bounce a little with each step, perk up while listening, twitch now and then
  const earL = reduced ? { rotate: 0 } : stride ? { rotate: [-3, 3, -3, 3, -3] } : moodKey === 'listening' ? { rotate: [0, -10, 0] } : { rotate: [0, 0, -11, 3, 0] }
  const earR = reduced ? { rotate: 0 } : stride ? { rotate: [3, -3, 3, -3, 3] } : moodKey === 'listening' ? { rotate: [0, 10, 0] } : { rotate: [0, 0, 11, -3, 0] }
  const earWalkT = { duration: STRIDE, repeat: Infinity, ease: 'easeInOut', delay: 0.05 }
  const earLT = reduced ? HOLD_T : stride ? earWalkT : moodKey === 'listening' ? { duration: 0.8, repeat: Infinity } : { duration: 6.5, repeat: Infinity, times: [0, 0.86, 0.9, 0.95, 1] }
  const earRT = reduced ? HOLD_T : stride ? earWalkT : moodKey === 'listening' ? { duration: 0.8, repeat: Infinity, delay: 0.2 } : { duration: 8.3, repeat: Infinity, times: [0, 0.8, 0.84, 0.9, 1], delay: 1.5 }
  // tail: swishes behind the body's rock while walking (a beat late), else its happy / calm swish
  const tailA = reduced ? { rotate: 0 } : stride ? { rotate: [0, -8, 0, 8, 0] } : { rotate: fast ? [-10, 14, -10] : [-4, 5, -4] }
  const tailT = reduced ? HOLD_T : stride ? { ...WALK_T, delay: STRIDE * 0.15 } : { duration: fast ? 0.5 : 2.2, repeat: Infinity, ease: 'easeInOut' }
  // head: a small nod while talking, a slow sway while he just stands there
  const headA = nod ? { rotate: [0, 1.6, 0, -1.2, 0], y: [0, 2.2, 0, 1.2, 0] } : sway ? { rotate: [-1.8, 1.8, -1.8], y: 0 } : { rotate: 0, y: 0 }
  const headT = nod ? { duration: 1.3, repeat: Infinity, ease: 'easeInOut' }
    : sway ? { duration: 6.4, repeat: Infinity, ease: 'easeInOut', y: HOLD_T } : { duration: 0.5, ease: 'easeOut' }
  const breathing = !reduced && !walking
  const cloth = `url(#${uid}cloth)`
  const armProps = { dur: p.dur, ease: p.ease, once: p.once, poseKey, cloth, o, sleeveLong: pj, reduced, furFill: fur, limbFill: `url(#${uid}limb)` }

  return (
    <g onClick={onPoke}>
      <defs>
        {/* fur lit from the upper left, warming into shade on the far side */}
        <radialGradient id={`${uid}fur`} cx="0.36" cy="0.28" r="0.9">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.42" stopColor={C.fur} />
          <stop offset="0.82" stopColor="#F5DFC4" />
          <stop offset="1" stopColor="#EBCBA5" />
        </radialGradient>
        {/* warm shade on the lower right of the head: it reads as round, not flat */}
        <radialGradient id={`${uid}shade`} cx="0.32" cy="0.24" r="0.98">
          <stop offset="0.5" stopColor="#C98B55" stopOpacity="0" />
          <stop offset="0.82" stopColor="#C98B55" stopOpacity="0.12" />
          <stop offset="1" stopColor="#C07A42" stopOpacity="0.34" />
        </radialGradient>
        {/* arms: lit edge on the left, warm shade on the right */}
        <linearGradient id={`${uid}limb`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.45" stopColor={C.fur} />
          <stop offset="1" stopColor="#EED5B8" />
        </linearGradient>
        <radialGradient id={`${uid}blush`}>
          <stop offset="0" stopColor="#FF8FA1" stopOpacity="0.7" />
          <stop offset="0.6" stopColor="#FF9AAB" stopOpacity="0.32" />
          <stop offset="1" stopColor="#FFA4B3" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}iris`} cx="0.42" cy="0.36" r="0.75">
          <stop offset="0" stopColor="#3A3170" />
          <stop offset="0.6" stopColor="#1E1B3A" />
          <stop offset="1" stopColor="#111122" />
        </radialGradient>
        <radialGradient id={`${uid}ground`}>
          <stop offset="0" stopColor="#4A2C14" stopOpacity="0.32" />
          <stop offset="0.6" stopColor="#4A2C14" stopOpacity="0.15" />
          <stop offset="1" stopColor="#4A2C14" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}cloth`} x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0" stopColor={o.main} />
          <stop offset="1" stopColor={o.dark} />
        </linearGradient>
      </defs>

      {/* a soft contact shadow stays on the ground (it shrinks while he is in the air) */}
      <Motion.g style={pivot(100, 238)} initial={{ scale: 1, opacity: 1 }} animate={shadow}>
        <ellipse cx="100" cy="238" rx={vehicle ? 86 : lie ? 94 : sit ? 66 : 60} ry="10" fill={`url(#${uid}ground)`} />
      </Motion.g>

      <Motion.g style={pivot(100, 236)} initial={{ y: 0, scaleX: 1, scaleY: 1 }} animate={hopper}>
        {/* no initial={false} on the looping groups: it blocks a loop that is already set on
            mount (only StrictMode's double mount in dev hides that), so he would stand frozen */}
        <Motion.g style={pivot(100, 236)} animate={bob} transition={bobT}>
          {vehicle === 'bike' && <Bike moving={walking} reduced={reduced} />}

          <Motion.g style={pivot(100, 140)} initial={{ rotate: 0 }} animate={spinner}>
            <Motion.g style={pivot(100, 230)} initial={p.body === 'sway' || p.body === 'squeeze' ? undefined : false} animate={bodyAnim} transition={bodyT}>
              <Motion.g initial={false} animate={lift} transition={SPRING}>
                {/* tail (lags behind hops and steps) */}
                <Motion.g custom="tail" style={pivot(134, 214)} animate={lag}>
                  <Motion.g style={pivot(134, 214)} animate={tailA} transition={tailT}>
                    <path d="M134 214C162 214 178 196 170 172" stroke={C.line} strokeWidth="14.4" strokeLinecap="round" fill="none" />
                    <path d="M134 214C162 214 178 196 170 172" stroke={fur} strokeWidth="10" strokeLinecap="round" fill="none" />
                  </Motion.g>
                </Motion.g>

                {/* body / clothes */}
                <Motion.g style={pivot(100, 234)} animate={breathing ? { scaleY: [1, sleepy ? 1.02 : 1.015, 1] } : { scaleY: 1 }}
                  transition={breathing ? { duration: breath, repeat: Infinity, ease: 'easeInOut' } : HOLD_T}>
                  <ellipse cx="100" cy="196" rx="44" ry="38" fill={cloth} />
                  {/* the head's soft shadow under the chin, the shade side and a fold */}
                  <ellipse cx="100" cy="166" rx="24" ry="7" fill={o.dark} opacity="0.5" />
                  <path d="M122 163.1A44 38 0 0 1 107.6 233.4Q137 200 122 163.1Z" fill={o.dark} opacity="0.45" />
                  <path d="M127 180Q119 193 123 207" stroke={o.dark} strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.55" />
                  <ellipse cx="84" cy="178" rx="17" ry="9" fill="#fff" opacity="0.2" transform="rotate(-24 84 178)" />
                  <path d="M127 168.8A41.6 35.6 0 0 1 132 218.6" stroke={o.rim} strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.8" />
                  {pj ? (
                    <g fill="#fff" opacity="0.75">
                      {[[78, 182], [118, 178], [96, 206], [72, 210], [126, 212], [104, 222], [86, 224]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.2" />)}
                    </g>
                  ) : (
                    <path d="M100 186l3.8 7.7 8.5 1.2-6.2 6 1.5 8.4-7.6-4-7.6 4 1.5-8.4-6.2-6 8.5-1.2z" fill="#fff" opacity="0.95" />
                  )}
                  {/* a neat crew collar just under the chin */}
                  <path d="M80 163.4Q100 177 120 163.4" stroke={o.line} strokeWidth="5.4" strokeLinecap="round" fill="none" />
                  <path d="M80 163.4Q100 177 120 163.4" stroke={o.collar} strokeWidth="3" strokeLinecap="round" fill="none" />
                  <ellipse cx="100" cy="196" rx="44" ry="38" fill="none" stroke={o.line} strokeWidth={LW} />
                </Motion.g>
              </Motion.g>

              {/* feet */}
              {sit ? <SitFeet fur={fur} /> : (
                <>
                  {/* steps move the feet with transforms, not the cy attribute (attribute keyframes
                      can be written as cy="undefined" when a walk is interrupted) */}
                  <Motion.g style={pivot(78, 238)} animate={footL} transition={footT}>
                    <Foot x={78} fur={fur} />
                  </Motion.g>
                  <Motion.g key={`k${kick}`} style={pivot(122, 222)} initial={{ rotate: 0, x: 0 }}
                    animate={kick && !reduced ? { rotate: [0, -48, 0], x: [0, 6, 0] } : { rotate: 0 }} transition={{ duration: 0.6 }}>
                    <Motion.g style={pivot(122, 238)} animate={footR} transition={footT}>
                      <Foot x={122} fur={fur} />
                    </Motion.g>
                  </Motion.g>
                </>
              )}

              <Motion.g initial={false} animate={lift} transition={SPRING}>
                {/* head */}
                <Motion.g style={pivot(100, 160)} initial={false} animate={{ rotate: tilt }} transition={SPRING}>
                 {/* a small nod while talking, a slow gentle sway while he just stands there */}
                 <Motion.g style={pivot(100, 160)} animate={headA} transition={headT}>
                  {/* ears: lag behind hops and head turns, bounce with steps, perk up while listening */}
                  <Motion.g custom="l" style={pivot(60, 56)} animate={lag}>
                    <Motion.g style={pivot(60, 56)} animate={earL} transition={earLT}>
                      <path d="M34 72C28 42 32 16 46 9C60 12 76 26 88 42Z" fill={fur} stroke={C.line} strokeWidth="2.4" strokeLinejoin="round" />
                      <path d="M45 56C42 40 45 26 51 22C59 26 67 33 74 42Z" fill={C.earIn} />
                      <path d="M50 49q3.5-5 8.5-6.5M49 41.5q3-4.4 6.8-5.4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.85" />
                    </Motion.g>
                  </Motion.g>
                  <Motion.g custom="r" style={pivot(140, 56)} animate={lag}>
                    <Motion.g style={pivot(140, 56)} animate={earR} transition={earRT}>
                      <path d="M166 72C172 42 168 16 154 9C140 12 124 26 112 42Z" fill={fur} stroke={C.line} strokeWidth="2.4" strokeLinejoin="round" />
                      <path d="M155 56C158 40 155 26 149 22C141 26 133 33 126 42Z" fill={C.earIn} />
                      <path d="M150 49q-3.5-5-8.5-6.5M151 41.5q-3-4.4-6.8-5.4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.85" />
                      <path d="M163.6 64C167.6 42 164.6 21 155 13.4" stroke={C.rim} strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.85" />
                    </Motion.g>
                  </Motion.g>

                  <ellipse cx="100" cy="98" rx="72" ry="66" fill={fur} stroke={C.line} strokeWidth="2.6" />
                  <ellipse cx="100" cy="98" rx="70.7" ry="64.7" fill={`url(#${uid}shade)`} />
                  {/* a thin rim of warm bounce light along the shaded right edge */}
                  <path d="M155.7 62.4A68 62 0 0 1 148.1 141.8" stroke={C.rim} strokeWidth="2.6" strokeLinecap="round" fill="none" opacity="0.85" />
                  {cap ? <NightCap /> : (
                    <Motion.g custom="tuft" style={pivot(104, 40)} animate={lag}>
                      <Hair kind={hair} fill={fur} />
                    </Motion.g>
                  )}

                  {/* cheeks, muzzle, whiskers */}
                  <Cheeks kind={m.cheeks} reduced={reduced} soft={`url(#${uid}blush)`} />
                  <ellipse cx="100" cy="126" rx="30" ry="21" fill={C.muzzle} />
                  <g stroke={C.whisker} strokeWidth="1.8" strokeLinecap="round">
                    <path d="M66 120H44M66 127l-21 5M134 120h22M134 127l21 5" />
                  </g>
                  {/* a soft rounded nose, a little darker underneath, with a shine */}
                  <path d="M100 120.5C96.4 120.5 91.8 116.6 91.8 112.6C91.8 109.6 95.4 108 100 108S108.2 109.6 108.2 112.6C108.2 116.6 103.6 120.5 100 120.5Z" fill={C.nose} />
                  <path d="M94.2 115.6Q100 120 105.8 115.6Q103.4 120.3 100 120.5Q96.6 120.3 94.2 115.6Z" fill={C.noseDark} opacity="0.6" />
                  <ellipse cx="97" cy="111" rx="2.6" ry="1.4" fill="#fff" opacity="0.75" />

                  <Eyes kind={m.eyes} look={m.look} small={m.small} reduced={reduced} roam={moodKey === 'idle'} iris={`url(#${uid}iris)`} />
                  {BROWS[m.brows] && BROWS[m.brows].map((d, i) => (
                    <path key={i} d={d} stroke={C.brow} strokeWidth="4" strokeLinecap="round" fill="none" />
                  ))}
                  <Mouth kind={m.mouth} talking={talking} reduced={reduced} />
                  {m.face === 'tears' && <Tears reduced={reduced} />}

                  {acc === 'glasses' && !shades && <Glasses />}
                  {acc && !(hatsOff && HATS.has(acc)) && <HeadAcc acc={acc} />}

                  {/* comb glides over the hair */}
                  {poseKey === 'comb' && (
                    <Motion.g animate={reduced ? undefined : { x: [-22, 22, -22] }} transition={{ duration: 1, repeat: Infinity, ease: 'easeInOut' }}>
                      <ItemArt name="comb" transform="translate(102 30) rotate(-6)" />
                    </Motion.g>
                  )}
                 </Motion.g>
                </Motion.g>

                {acc === 'scarf' && <Scarf />}

                {/* arms (in front of the head so paws can reach the mouth) */}
                <Arm side="l" angle={p.l} wiggle={p.lw} elbow={p.le} ewiggle={p.lew} swing={swingL}
                  item={left} itemProps={leftProps} len={p.ll} {...armProps} />
                <Arm side="r" angle={p.r} wiggle={p.rw} elbow={p.re} ewiggle={p.rew} swing={swingR}
                  item={right} itemProps={rightProps} len={p.rl} paw={p.paw} {...armProps} />
              </Motion.g>
            </Motion.g>
          </Motion.g>
        </Motion.g>
      </Motion.g>

      <Fx key={moodKey} kind={m.fx} reduced={reduced} />
    </g>
  )
}

/* Toby on his own (map, end screen). */
export function TobyAvatar({ className = '', ...props }) {
  return (
    <svg viewBox="-14 -16 228 262" className={className} overflow="visible" aria-hidden>
      <Toby {...props} />
    </svg>
  )
}
