/* CEFR multilevel Speaking tests in the CEFR hub. */
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Clock3, Layers, Loader2, Mic } from 'lucide-react'
import api from '../../api/client'
import { useAuthStore } from '../../store/authStore'
import { LockMark, PlanBadge, PremiumButton } from '../../components/exam/PremiumMark'
import { freeFirst, isLocked, premiumRefused } from '../../utils/premium'
import { cefrLevelLabel, cefrTheme } from '../../components/feedback/feedbackUtils'
import { speakingLimit } from '../../utils/speakingLimit'
import { SpeakingLimitDialog } from '../../components/exam/SpeakingLimitNotice'
import KindChips from '../../components/exam/KindChips'
import { partChips, matchesPart, partCounts, partLabel } from '../../utils/examKinds'

const PART_LABEL = { '1.1': 'Part 1.1 · about you', '1.2': 'Part 1.2 · two pictures', '2': 'Part 2 · long turn', '3': 'Part 3 · for & against' }
const PART_KEYS = ['1.1', '1.2', '2', '3']
const CHIPS = partChips(PART_KEYS)
const isFull = (t) => PART_KEYS.every(k => t.parts.includes(k))
const partsOf = (t) => t.parts || []

export default function CEFRSpeakingTests({ accentBtn = 'bg-rose-500 hover:bg-rose-600' } = {}) {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const [starting, setStarting] = useState(null)
  const [message, setMessage] = useState('')
  const [limitMsg, setLimitMsg] = useState(null)
  const [kind, setKind] = useState('ALL')

  const { data = [], isLoading } = useQuery({
    queryKey: ['cefr-speaking-tests'],
    queryFn: () => api.get('/cefr/speaking/').then(r => r.data),
  })
  // Free tests first, Premium after them
  const all = useMemo(() => freeFirst([...data].sort((a, b) => b.parts.length - a.parts.length)), [data])
  const counts = useMemo(() => partCounts(all, PART_KEYS, partsOf, isFull), [all])
  const tests = all.filter(t => matchesPart(t, kind, partsOf, isFull))
  const full = tests.filter(isFull).length

  const start = async (test) => {
    setStarting(test.id)
    setMessage('')
    try {
      const r = await api.post(`/cefr/speaking/${test.id}/start/`)
      navigate(`/exam/cefr/speaking/test/${r.data.response_id}`)
    } catch (e) {
      const limit = speakingLimit(e)
      if (limit) setLimitMsg(limit.message)          // daily speaking limit (shared with IELTS)
      else if (premiumRefused(e)) navigate('/app/subscription')
      else setMessage('The test could not be started. Try again.')
    } finally {
      setStarting(null)
    }
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white">
      <div className="border-b border-gray-100 px-5 py-4">
        <h3 className="text-2xl font-black leading-none text-gray-900">Choose a test</h3>
        <p className="mt-2 text-sm text-gray-500">
          <span className="font-semibold text-gray-900">CEFR Speaking</span>
          <span className="ml-2">{isLoading ? '…' : `${full} full test${full === 1 ? '' : 's'}, ${tests.length - full} part${tests.length - full === 1 ? '' : 's'}`}</span>
          <span className="ml-2 text-gray-400">· real exam timing, scored out of 75</span>
        </p>
      </div>
      <div className="px-4 pt-4">
        <KindChips kinds={CHIPS} value={kind} onChange={setKind} counts={counts} loading={isLoading} tone="rose" />
      </div>
      {message && <p className="mx-4 mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">{message}</p>}

      <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2">
        {isLoading && [...Array(2)].map((_, i) => <div key={i} className="h-28 animate-pulse rounded-xl border border-gray-100 bg-gray-50" />)}
        {!isLoading && tests.map(t => {
          const last = t.last
          const done = last?.status === 'READY'
          const th = done ? cefrTheme(last.level) : null
          const locked = isLocked(t, user)
          return (
            <div key={t.id} className="flex flex-col gap-4 rounded-xl border border-gray-200 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {locked && <LockMark />}
                  <h4 className={`font-bold ${locked ? 'text-gray-500' : 'text-gray-900'}`}>{t.title}</h4>
                  <PlanBadge premium={t.is_premium} />
                  {isFull(t)
                    ? <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700"><Layers size={10} /> Full test</span>
                    : <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">{partLabel(partsOf(t))}</span>}
                </div>
                <p className="mt-1.5 text-sm text-gray-500">{t.parts.map(k => PART_LABEL[k]).join(' · ')}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-gray-500">
                  <span className="inline-flex items-center gap-1"><Clock3 size={14} /> ~{t.minutes} min</span>
                  {done && (
                    <button type="button" onClick={() => navigate(`/exam/cefr/speaking/test/${last.response_id}/result`)}
                      className="rounded-lg px-2 py-0.5 text-sm font-bold hover:underline" style={{ background: th.soft, color: th.hex }}>
                      {cefrLevelLabel(last.level)} · {last.score}/75
                    </button>
                  )}
                  {last?.status === 'SCORING' && (
                    <button type="button" onClick={() => navigate(`/exam/cefr/speaking/test/${last.response_id}/result`)}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-sky-700 hover:underline">
                      <Loader2 size={13} className="animate-spin" /> Being checked
                    </button>
                  )}
                </div>
              </div>
              {locked ? <PremiumButton /> : (
                <button type="button" onClick={() => start(t)} disabled={starting === t.id}
                  className={`btn-glass h-10 shrink-0 rounded-lg px-5 text-sm font-bold text-white transition disabled:opacity-60 ${accentBtn}`}>
                  {starting === t.id ? <Loader2 size={15} className="mx-auto animate-spin" /> : done ? 'Re-do test' : 'Start test'}
                </button>
              )}
            </div>
          )
        })}
        {!isLoading && !tests.length && (
          <div className="py-14 text-center text-gray-400 md:col-span-2">
            <Mic size={34} className="mx-auto mb-2 text-gray-300" />
            {all.length ? 'No tests for this part yet' : 'No speaking tests yet'}
          </div>
        )}
      </div>
      {limitMsg && <SpeakingLimitDialog message={limitMsg} onClose={() => setLimitMsg(null)} />}
    </div>
  )
}
