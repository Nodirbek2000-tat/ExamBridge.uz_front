/*
 * TOBY RUN — a 3-lane runner where thumbs steer and the voice opens the way (RUNNER_PLAN).
 * Route root /games/runner: Start (one tap) → Play (3D world or Card mode) → Result (one tap: again).
 * No shop, map, missions or board on screen: missions and the coin ledger still run silently
 * (progress.js), so saved data stays valid.
 *
 * One tap to play: after loadProgress the deck for the saved level is fetched in the background
 * ({ level, asked, at, promise, dd }), so the tap usually goes straight to 3-2-1. A level the admin
 * switched off (400) falls back to A1 once and is saved. Each prefetched deck is used once.
 * One useSpeech({ game: 'runner' }) lives here, so the tap primes the same mic the run uses (iOS).
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { useSpeech } from '../../../games/voice/useSpeech'
import { useGameOpen } from '../../../games/useGameOpen'
import { finishBody, getDeck, newRef, postFinish } from './api'
import { creditRun, ensureMissions, loadProgress, readLocal, saveProgress } from './progress'
import { playSfx, setMusic, unlockSfx } from './sfx'
import { preloadRunnerScene } from './webgl'
import { LEVEL_ORDER } from './engine/levels.js'
import StartScreen from './StartScreen'
import PlayScreen from './PlayScreen'
import ResultScreen from './ResultScreen'

// a prefetched deck older than this is fetched again (the token itself lives 3 h on the server)
const FRESH_MS = 10 * 60 * 1000

/* the deck for a level, every topic mixed; a level the admin switched off (400) → A1, once */
function fetchDeck(level) {
  return getDeck(level).catch((e) => {
    if (e?.response?.status === 400 && level !== 'A1') return getDeck('A1')
    throw e
  })
}

function prefetchDeck(level) {
  const pf = { level, asked: level, at: Date.now(), dd: null, failed: false, promise: null }
  pf.promise = fetchDeck(level).then(
    (dd) => { pf.dd = dd; return dd },
    (e) => { pf.failed = true; throw e },
  )
  pf.promise.catch(() => {})
  return pf
}

export default function RunnerGame() {
  useGameOpen('runner')
  const navigate = useNavigate()
  const speech = useSpeech({ game: 'runner' })
  const [progress, setProgress] = useState(readLocal)
  const [loaded, setLoaded] = useState(false)             // loadProgress answered (server ∪ device)
  const [stage, setStage] = useState('start')             // start | play | result
  const [loading, setLoading] = useState(false)           // a deck is on its way; the current screen stays (no extra WebGL)
  const [deckData, setDeckData] = useState(null)
  const [config, setConfig] = useState(null)
  const [result, setResult] = useState(null)              // { summary, ref, deck, server, pending, error }
  const [round, setRound] = useState(0)
  const [runLevel, setRunLevel] = useState(progress.level)
  const runRef = useRef(null)
  const prefetchRef = useRef(null)
  const startingRef = useRef(false)
  const server = speech.mode === 'server'

  useEffect(() => {
    let alive = true
    const done = () => { if (alive) setLoaded(true) }
    loadProgress().then(() => { if (alive) setProgress(ensureMissions(server)) }).then(done, done)
    preloadRunnerScene()
    return () => { alive = false; setMusic(false) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { window.scrollTo?.(0, 0) }, [stage])

  // the next deck in the background: on the start screen, and on the results once the server has the
  // run (so the new deck already counts its reviews); refreshed when it gets old
  const resultReady = stage === 'result' && !!result && !result.pending
  useEffect(() => {
    if (!loaded || loading || !(stage === 'start' || resultReady)) return undefined
    const level = progress.level
    let timer = 0
    const ensure = () => {
      let pf = prefetchRef.current
      if (!pf || pf.failed || (pf.level !== level && pf.asked !== level) || Date.now() - pf.at > FRESH_MS) {
        pf = prefetchDeck(level)
        prefetchRef.current = pf
        pf.promise.then((dd) => {
          if (prefetchRef.current !== pf) return            // replaced, or already playing
          if (dd?.config) setConfig(dd.config)
          // the level is not allowed: the server gave A1 — the chip shows it, and it is saved
          if (LEVEL_ORDER.includes(dd?.level) && dd.level !== level && readLocal().level === level) {
            pf.level = dd.level
            setProgress(saveProgress({ level: dd.level }))
          }
        }, () => {})
      }
      timer = setTimeout(ensure, Math.max(1000, FRESH_MS - (Date.now() - pf.at)))
    }
    ensure()
    return () => clearTimeout(timer)
  }, [loaded, loading, stage, resultReady, progress.level])

  // a browser that can neither recognise nor record speech plays in Listen mode
  const settings = speech.supported ? progress.settings : { ...progress.settings, listen: true }
  const update = (patch) => setProgress(saveProgress(patch))
  const sfx = (name) => { if (settings.sound !== false) { unlockSfx(); playSfx(name) } }

  const start = async () => {
    if (startingRef.current) return                      // a double tap starts one run
    startingRef.current = true
    try {
      // inside the tap: the mic (iOS) and the sound
      unlockSfx()
      speech.prime()
      const want = progress.level
      const pf = prefetchRef.current
      prefetchRef.current = null                           // each deck plays once
      const fresh = !!pf && !pf.failed && (pf.level === want || pf.asked === want) && Date.now() - pf.at < FRESH_MS
      let dd = fresh ? pf.dd : null
      if (!dd) {
        setLoading(true)
        try { dd = await (fresh ? pf.promise : fetchDeck(want)) } catch { dd = null }    // offline → the starter deck
        setLoading(false)
      }
      const lv = LEVEL_ORDER.includes(dd?.level) ? dd.level : want
      if (dd?.config) setConfig(dd.config)
      if (lv !== readLocal().level) setProgress(saveProgress({ level: lv }))
      runRef.current = { ref: newRef(), deck: dd?.deck || '', level: lv }
      setRunLevel(lv)
      setDeckData(dd)
      setRound(r => r + 1)
      setStage('play')
    } finally {
      startingRef.current = false
    }
  }

  const over = (summary) => {
    const run = runRef.current || { ref: newRef(), deck: '' }
    // coins, the local best and the missions are still credited (no UI for them any more)
    const credit = creditRun({ ref: run.ref, level: summary.level, coins: summary.coins, score: summary.score_client, summary, server: summary.stt === 'server' })
    setProgress(credit.progress)
    setResult({ summary, ref: run.ref, deck: run.deck, server: null, pending: !!run.deck })
    setStage('result')
    if (!run.deck) return
    const body = finishBody(summary, run.deck, run.ref)
    if (window.__rnDebug) window.__rnFinish = { body, server: null }
    // a dropped connection is retried with the same ref (the server answers a repeat with the stored run)
    const send = (left) => postFinish(body)
      .then((res) => {
        if (window.__rnDebug) window.__rnFinish = { body, server: res }
        setResult(r => (r && r.ref === run.ref ? { ...r, server: res, pending: false } : r))
        if (res?.score > (readLocal().best[summary.level] || 0)) setProgress(saveProgress({ best: { ...readLocal().best, [summary.level]: res.score } }))
      })
      .catch((e) => {
        const status = e?.response?.status
        if (left > 0 && (!status || status >= 500)) { setTimeout(() => send(left - 1), 3000); return }
        setResult(r => (r && r.ref === run.ref ? { ...r, pending: false, error: true } : r))
      })
    send(2)
  }

  const back = () => setStage('start')
  const hub = () => navigate('/games')

  if (stage === 'play') {
    return (
      <>
        <PlayScreen key={round} level={runLevel} deckData={deckData} settings={settings}
          outfit={progress.equip.outfit} carpet={progress.equip.carpet} runner={progress.equip.runner} upgrades={progress.up} speech={speech}
          sound={settings.sound !== false} onSound={(on) => update({ settings: { ...settings, sound: on } })}
          onOver={over} onExit={back} onRestart={start} />
        {/* "Qaytadan" from the pause menu while the new deck comes */}
        {loading && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B0B10]/75 text-white">
            <span className="flex items-center gap-2.5 rounded-full border border-white/[0.08] bg-[#111118] px-5 py-3 text-[15px] font-bold">
              <Loader2 size={18} className="animate-spin text-[#A98BFF]" /> Bir lahza…
            </span>
          </div>
        )}
      </>
    )
  }
  if (stage === 'result' && result) {
    return <ResultScreen result={result} progress={progress} loading={loading} onAgain={start} onHub={hub} onSfx={sfx} />
  }
  return (
    <StartScreen progress={progress} config={config} loading={loading}
      onChange={update} onStart={start} onBack={hub} onSfx={sfx} />
  )
}
