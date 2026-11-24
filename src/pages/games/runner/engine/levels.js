/*
 * TOBY RUN — every per-level number in one place (RUNNER_PLAN §B2, §B3.2, §B7).
 * Pure JS (node --test reads it). The server mirrors LEVELS (start / cap: its vmax = cap × speed_scale),
 * LEVEL_K and the word windows in sat/games/runner_logic.py — the top speed never goes above the cap.
 */

export const LEVEL_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1']

/*
 * start → cap: m/s (see speedAt) · gap: seconds of running between word gates
 * D: metres until the chunks reach the level's hardest (≈ 150 s at the average ramp speed)
 * diff: chunk difficulty range · moving: share of chunks with an oncoming carriage
 * L: mic-window factor · K: score factor · passAt: echo "good" threshold
 */
export const LEVELS = {
  A1: { start: 8, cap: 13, gap: 12, D: 1575, diff: [1, 2], moving: 0, L: 1.15, K: 1.0, passAt: 0.7 },
  A2: { start: 9, cap: 14.5, gap: 11, D: 1760, diff: [1, 3], moving: 0.08, L: 1.08, K: 1.1, passAt: 0.7 },
  B1: { start: 10, cap: 16, gap: 10, D: 1950, diff: [2, 4], moving: 0.14, L: 1.0, K: 1.2, passAt: 0.8 },
  B2: { start: 11, cap: 17, gap: 9.5, D: 2100, diff: [3, 5], moving: 0.18, L: 0.95, K: 1.35, passAt: 0.8 },
  C1: { start: 12, cap: 18, gap: 9, D: 2250, diff: [3, 5], moving: 0.22, L: 0.9, K: 1.5, passAt: 0.8 },
}

/*
 * The speed curve (seconds of running on the ramp clock, which a crash sets back by CRASH_BACK):
 *   stage 1, 0–RAMP_S s:  start → cap − STAGE_GAP, easing out: v = start + Δ·(1 − (1 − t/RAMP_S)²)
 *   stage 2: + STEP_V every STEP_EVERY s (each step eased over STEP_EASE s, a "Tezroq!" toast) up to the cap
 *            → the cap at RAMP_S + STEPS·STEP_EVERY = 330 s, never above it
 */
export const RAMP_S = 150
export const STAGE_GAP = 1.5
export const STEP_V = 0.25
export const STEP_EVERY = 30
export const STEP_EASE = 2
export const STEPS = Math.round(STAGE_GAP / STEP_V)
export const CRASH_BACK = 30            // a crash (or the revive after it) takes 30 s off the ramp clock
export const EASY_M = 300               // the first 300 m: difficulty-1 chunks, no oncoming carriages
export const CALM_SPEED = 0.75          // calm mode: −25% speed …
export const CALM_DENSITY = 0.7         // … and −30% obstacles
export const REDUCED_SPEED = 0.85       // prefers-reduced-motion: −15% speed
export const SERVER_EXTRA = 3           // seconds added to every window when speech goes to the server

export const DEFAULT_CONFIG = {
  speed_scale: 1, window_scale: 1, balloon_gap_scale: 1, clips_per_run: 30,
  revive_voice: true, server_stt: true, leaderboard: true, levels: LEVEL_ORDER,
}

export const levelOf = (id) => LEVELS[id] || LEVELS.A1

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (t) => t * t * (3 - 2 * t)

/* stage-2 steps begun after t seconds on the ramp clock (0 … STEPS) */
export const stepAt = (t) => (t < RAMP_S + STEP_EVERY ? 0 : Math.min(STEPS, Math.floor((t - RAMP_S) / STEP_EVERY)))

/* the ramp alone, m/s (no speed_scale / calm / reduced motion) */
export function rampSpeed(level, t) {
  const L = levelOf(level)
  const top1 = Math.max(L.start, L.cap - STAGE_GAP)
  if (t <= RAMP_S) {
    const u = clamp01(t / RAMP_S)
    return L.start + (top1 - L.start) * (1 - (1 - u) * (1 - u))
  }
  const n = stepAt(t)
  if (!n) return top1
  const f = smooth(clamp01((t - RAMP_S - n * STEP_EVERY) / STEP_EASE))
  return Math.min(L.cap, top1 + STEP_V * (n - 1 + f))
}

/* running speed after `t` seconds on the ramp clock */
export function speedAt(level, t, { speedScale = 1, calm = false, reduced = false } = {}) {
  return rampSpeed(level, t) * speedScale * (calm ? CALM_SPEED : 1) * (reduced ? REDUCED_SPEED : 1)
}

export const capSpeed = (level, speedScale = 1) => levelOf(level).cap * speedScale

export const wordCount = (text) => String(text || '').trim().split(/\s+/).filter(Boolean).length

/* §B3.2 — seconds of mic time (browser; add SERVER_EXTRA in server mode) */
export const wordWindow = (n, level, ws = 1) => Math.max(3.5, (3.4 + 0.5 * n) * levelOf(level).L * ws)
export const REVIVE_WORD = 6
export const REVIVE_PHRASE = 8
export const JUDGE_MAX = 6               // server hold: the longest a verdict is waited for after the window
export const WRONG_HOLD = 0.45           // a live guess naming another option must last this long

/* prompt read time before the mic opens (hear = the model line + 0.2 s) */
export const READ_TIME = { picture: 0.3, uz: 0.5, choice: 0.6, definition: 1.2, opposite: 1.2, synonym: 1.2, fill: 1.2, hear: 0.2 }

/*
 * The word gate: an arch across the three lanes, a picture panel, doors. The prompt (and the chime) comes
 * `lead` seconds before Toby reaches it: read time (or the teacher's word, tts) + the window + pad.
 */
export const GATE = {
  firstAt: 120,         // m: the first gate (the child swipes a little first)
  reserve: 110,         // m: at least this far ahead a gate gets its word (the panel shows the picture)
  tts: 1.2,             // s: the teacher says a `hear` word before the mic opens
  pad: 0.3,             // s: the window closes this long before the gate
  listenLead: 4.5,      // s: Listen gate — the teacher's word, then time to run into its door
  after: 2,             // s: at least this long from a gate to the next gate's prompt
  slowServer: 0.7,      // server speech: the world eases to ×0.7 while the window is open
  ease: 0.4,            // s: … over this
  boost: 1.15,          // a pass: ×1.15 for boostT s (never above the top speed)
  boostT: 1,
  coinLine: 6,          // coins behind the gate in Toby's lane on a pass
  coinGap: 1.6,
  bumpK: 0.85,          // a miss: Toby bumps through the doors (no crash), the world dips to ×0.85
}

export const REVIVE = { slowmo: 0.6, shield: 2, max: 2, resume: 1.5 }
export const SHOVQIN_TIME = 6
export const SHOVQIN_ON_MISS = ['B2', 'C1']   // a missed gate sets the Shovqin on (6 s) at these levels
export const MAGNET_TIME = 8

/* coins for a word gate: the word said (ok), or close (the score's points live in score.js, parity with the server) */
export const COINS = { gate: 8, close: 4 }
