import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search, HelpCircle, Loader2, Headphones, ChevronUp, ChevronDown, Layers } from 'lucide-react'
import api from '../../api/client'
import { useAuthStore } from '../../store/authStore'
import KindChips from '../../components/exam/KindChips'
import { LockMark, PlanBadge, PremiumButton } from '../../components/exam/PremiumMark'
import { kindChips, countKinds, cefrKind } from '../../utils/examKinds'
import { freeFirst, isLocked, premiumRefused } from '../../utils/premium'

const LEVELS = ['ALL', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2']
const KINDS = kindChips(6)
// 'FULL' for a full mock, otherwise the part number
const kindOf = (item) => cefrKind(item, 'section_number')

function LevelBadge({ level }) {
  const tone =
    level === 'A1' || level === 'A2'
      ? 'text-emerald-600'
      : level === 'B1' || level === 'B2'
        ? 'text-slate-600'
        : 'text-red-600'
  const wrap =
    level === 'A1' || level === 'A2'
      ? 'bg-emerald-50 border-emerald-200'
      : level === 'B1' || level === 'B2'
        ? 'bg-slate-50 border-slate-200'
        : 'bg-red-50 border-red-200'

  return (
    <span className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border ${wrap}`}>
      <span className="inline-flex items-end gap-0.5 h-3">
        <span className={`w-[2px] h-[6px] rounded-full ${tone} bg-current`} />
        <span className={`w-[2px] h-[9px] rounded-full ${tone} bg-current`} />
        <span className={`w-[2px] h-[12px] rounded-full ${tone} bg-current`} />
      </span>
      <span className={`text-[11px] font-bold tracking-wide ${tone}`}>{level}</span>
    </span>
  )
}

export default function CEFRListeningList({ accentBtn = 'bg-sky-500 hover:bg-sky-600' } = {}) {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const [search, setSearch] = useState('')
  const [level, setLevel] = useState('ALL')
  const [kind, setKind] = useState('ALL')
  const [expanded, setExpanded] = useState(true)
  const [starting, setStarting] = useState(null)

  const { data = [], isLoading } = useQuery({
    queryKey: ['cefr-listening-list'],
    queryFn: () => api.get('/cefr/listening/').then((r) => r.data),
  })

  const kindCounts = useMemo(() => countKinds(data || [], kindOf), [data])
  const items = useMemo(() => {
    const filtered = (data || []).filter((s) => {
      const matchSearch = (s.title || '').toLowerCase().includes(search.toLowerCase())
      const matchLevel = level === 'ALL' || s.level === level
      const matchKind = kind === 'ALL' || kindOf(s) === kind
      return matchSearch && matchLevel && matchKind
    })
    // Free tests first (full mocks, then single parts), Premium after them
    return freeFirst([...filtered.filter(s => s.item_type === 'full_mock'), ...filtered.filter(s => s.item_type !== 'full_mock')])
  }, [data, search, level, kind])
  const mockCount = items.filter(s => kindOf(s) === 'FULL').length

  const handleStart = async (section) => {
    const isFullMock = section.item_type === 'full_mock'
    setStarting(isFullMock ? `mock-${section.id}` : section.id)
    try {
      if (isFullMock) {
        const res = await api.post(`/cefr/listening/full-mock/${section.id}/start/`)
        navigate(`/exam/cefr/listening/${res.data.attempt_id}?parts=${res.data.section_ids.join(',')}&title=${encodeURIComponent(section.title)}`)
        return
      }
      const res = await api.post(`/cefr/listening/${section.id}/start/`)
      navigate(`/exam/cefr/listening/${res.data.attempt_id}?section=${section.id}&title=${encodeURIComponent(section.title)}`)
    } catch (e) {
      if (premiumRefused(e)) navigate('/app/subscription')
      else alert('Could not start: ' + (e.response?.data?.detail || e.message))
    } finally {
      setStarting(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-gray-200 bg-white">
        <button
          type="button"
          onClick={() => setExpanded((p) => !p)}
          className="w-full flex items-center justify-between px-5 py-4 border-b border-gray-100"
        >
          <div className="text-left">
            <h3 className="text-2xl font-black text-gray-900 leading-none">Choose a test</h3>
            <p className="text-sm text-gray-500 mt-2">
              <span className="font-semibold text-gray-900">CEFR Listening</span>
              <span className="ml-2">{isLoading ? '...' : `${mockCount} full mock${mockCount !== 1 ? 's' : ''}, ${items.length - mockCount} part${items.length - mockCount !== 1 ? 's' : ''}`}</span>
            </p>
          </div>
          {expanded ? <ChevronUp size={18} className="text-gray-500" /> : <ChevronDown size={18} className="text-gray-500" />}
        </button>

        {expanded && (
          <>
          <div className="px-4 pt-4">
            <KindChips kinds={KINDS} value={kind} onChange={setKind} counts={kindCounts} loading={isLoading} tone="violet" />
          </div>
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            {isLoading &&
              [...Array(6)].map((_, i) => <div key={i} className="h-24 rounded-xl border border-gray-100 bg-gray-50 animate-pulse" />)}

            {!isLoading &&
              items.map((section) => {
                const isFullMock = section.item_type === 'full_mock'
                const isStarting = starting === (isFullMock ? `mock-${section.id}` : section.id)
                const attemptsCount =
                  section.attempts_count ??
                  section.attempt_count ??
                  section.total_attempts ??
                  section.last_attempt?.count ??
                  0
                const locked = isLocked(section, user)
                const isCompleted = !locked && Boolean(
                  Number(attemptsCount) > 0 ||
                  section.last_attempt ||
                  section.is_completed ||
                  section.status === 'completed' ||
                  section.completed_at ||
                  section.last_attempt?.is_completed ||
                  section.last_attempt?.status === 'completed' ||
                  section.last_attempt?.completed_at
                )
                return (
                  <div
                    key={isFullMock ? `mock-${section.id}` : `s-${section.id}`}
                    className="relative rounded-xl border border-gray-200 px-4 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                  >
                    {isCompleted && (
                      <span className="absolute -top-2 left-3 text-[11px] px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700 font-bold border border-blue-200">
                        Completed
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {locked && <LockMark />}
                        <h4 className={`font-bold ${locked ? 'text-gray-500' : 'text-gray-900'}`}>{section.title}</h4>
                        <PlanBadge premium={section.is_premium} />
                        {section.is_mock && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 font-semibold">Mock</span>
                        )}
                        {kindOf(section) === 'FULL' ? (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold flex items-center gap-1">
                            <Layers size={10} /> Full Mock
                          </span>
                        ) : (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 font-semibold">Part {kindOf(section)}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-4 text-sm text-gray-500 mt-2 flex-wrap">
                        <LevelBadge level={section.level || 'B1'} />
                        <span className="text-gray-500">{kindOf(section) === 'FULL' ? `${section.part_count} parts` : '1 part'}</span>
                        {/* no minutes: a listening lasts as long as its audio */}
                        <span className="inline-flex items-center gap-1">
                          <HelpCircle size={14} /> {section.question_count ?? '—'} questions
                        </span>
                        {!locked && <span className="text-gray-400">{attemptsCount} attempts</span>}
                      </div>
                    </div>

                    {locked ? <PremiumButton /> : (
                      <button
                        type="button"
                        onClick={() => handleStart(section)}
                        disabled={isStarting}
                        className={`px-5 h-10 rounded-lg text-white text-sm font-bold transition disabled:opacity-60 shrink-0 btn-glass ${accentBtn}`}
                      >
                        {isStarting ? <Loader2 size={15} className="animate-spin mx-auto" /> : isCompleted ? 'Re-do test' : 'Start test'}
                      </button>
                    )}
                  </div>
                )
              })}

            {!isLoading && !items.length && (
              <div className="md:col-span-2 py-16 text-center text-gray-400">
                <Headphones size={34} className="mx-auto mb-2 text-gray-300" />
                No sections found
              </div>
            )}
          </div>
          </>
        )}
      </div>
    </div>
  )
}

