import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Search, X } from 'lucide-react'
import api from '../../../api/client'
import { EmptyBox, ErrorBox, ExamBadge, LoadingBox, Pager, StatusBadge } from './shared'
import { EXAM_LABEL, INPUT, SECTION_LABEL, STATUS_LABEL, TD, TH, dateTime, scoreText } from './format'

const SEARCH_DELAY_MS = 350

function Select({ value, onChange, label, options }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={INPUT}>
      <option value="">{label}: barchasi</option>
      {Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  )
}

/** "Urinishlar" tab: every partner attempt, filtered; a row opens the detail drawer. */
export default function AttemptsTab({ student, onClearStudent, onOpenAttempt }) {
  const [filters, setFilters] = useState({ exam: '', section: '', status: '' })
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const userId = student?.platform_uid || ''

  useEffect(() => {
    const id = setTimeout(() => { setQuery(input.trim()); setPage(1) }, SEARCH_DELAY_MS)
    return () => clearTimeout(id)
  }, [input])

  const setFilter = (key) => (value) => { setFilters((f) => ({ ...f, [key]: value })); setPage(1) }

  const params = { ...filters, q: query, user_id: userId, page }
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['testmakon-attempts', params],
    queryFn: () => api.get('/admin/testmakon/attempts/', {
      params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '')),
    }).then((r) => r.data),
    placeholderData: keepPreviousData,
  })

  const rows = data?.results || []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select label="Imtihon" value={filters.exam} onChange={setFilter('exam')} options={EXAM_LABEL} />
        <Select label="Bo'lim" value={filters.section} onChange={setFilter('section')} options={SECTION_LABEL} />
        <Select label="Holat" value={filters.status} onChange={setFilter('status')} options={STATUS_LABEL} />
        <div className="relative flex-1 min-w-[220px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            placeholder="O'quvchi, mock yoki urinish ID..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className={`${INPUT} w-full pl-9`}
          />
        </div>
      </div>

      {student && (
        <div className="inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700">
          O'quvchi: {student.name || student.platform_uid} ({student.platform_uid})
          <button type="button" onClick={() => { onClearStudent(); setPage(1) }} aria-label="Filtrni olib tashlash" className="hover:text-green-900">
            <X size={13} />
          </button>
        </div>
      )}

      <div className={`bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden transition-opacity ${isFetching && !isLoading ? 'opacity-60' : ''}`}>
        {isLoading ? <LoadingBox /> : error ? <ErrorBox error={error} onRetry={refetch} /> : rows.length === 0 ? (
          <EmptyBox text="Urinish topilmadi" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className={TH}>O'quvchi</th>
                    <th className={TH}>Mock</th>
                    <th className={TH}>Bo'lim</th>
                    <th className={TH}>Holat</th>
                    <th className={TH}>Natija</th>
                    <th className={TH}>Boshlangan</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => (
                    <tr
                      key={a.attempt_id}
                      onClick={() => onOpenAttempt(a.attempt_id)}
                      className="border-b border-gray-50 hover:bg-green-50/40 cursor-pointer transition-colors"
                    >
                      <td className={TD}>
                        <p className="font-semibold text-gray-800">{a.user_name || '—'}</p>
                        <p className="text-[11px] text-gray-400 font-mono">{a.user_id}</p>
                      </td>
                      <td className={`${TD} text-gray-600`}>
                        <p className="truncate max-w-[240px]">{a.title || a.mock_id}</p>
                        <p className="text-[11px] text-gray-400 font-mono">{a.mock_id}</p>
                      </td>
                      <td className={TD}><ExamBadge exam={a.exam} section={a.section} /></td>
                      <td className={TD}><StatusBadge status={a.status} /></td>
                      <td className={`${TD} font-bold text-gray-800 tabular-nums whitespace-nowrap`}>{scoreText(a)}</td>
                      <td className={`${TD} text-gray-400 text-xs whitespace-nowrap`}>{dateTime(a.started_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} count={data.count} pageSize={data.page_size} hasMore={data.has_more} onPage={setPage} />
          </>
        )}
      </div>
    </div>
  )
}
