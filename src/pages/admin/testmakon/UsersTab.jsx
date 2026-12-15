import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Crown, Search } from 'lucide-react'
import api from '../../../api/client'
import { Tile } from '../stats/shared'
import { timeAgo } from '../stats/format'
import { EmptyBox, ErrorBox, LoadingBox, Pager } from './shared'
import { INPUT, TD, TH, dateOnly } from './format'

const SEARCH_DELAY_MS = 350

/** "Foydalanuvchilar" tab: TestMakon students, server-side search and paging. */
export default function UsersTab({ onOpenUser }) {
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    const id = setTimeout(() => { setQuery(input.trim()); setPage(1) }, SEARCH_DELAY_MS)
    return () => clearTimeout(id)
  }, [input])

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['testmakon-users', query, page],
    queryFn: () => api.get('/admin/testmakon/users/', { params: { q: query || undefined, page } }).then((r) => r.data),
    placeholderData: keepPreviousData,
  })

  const users = data?.users || []

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Tile label="Jami" value={data?.total_users} />
        <Tile label="Premium" value={data?.premium_users} />
        <Tile label="Bugun aktiv" value={data?.active_today} />
        <Tile label="Bu hafta" value={data?.active_week} />
      </div>

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="search"
          placeholder="Ism, telefon yoki TestMakon ID bo'yicha qidiring..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className={`${INPUT} w-full pl-9`}
        />
      </div>

      <div className={`bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden transition-opacity ${isFetching && !isLoading ? 'opacity-60' : ''}`}>
        {isLoading ? <LoadingBox /> : error ? <ErrorBox error={error} onRetry={refetch} /> : users.length === 0 ? (
          <EmptyBox text="Foydalanuvchi topilmadi" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className={TH}>Foydalanuvchi</th>
                    <th className={TH}>TestMakon ID</th>
                    <th className={TH}>Telefon</th>
                    <th className={TH}>Urinishlar</th>
                    <th className={TH}>Eng yaxshi CEFR</th>
                    <th className={TH}>Eng yaxshi IELTS</th>
                    <th className={TH}>Oxirgi faollik</th>
                    <th className={TH}>Ro'yxatdan</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr
                      key={u.id}
                      onClick={() => onOpenUser(u)}
                      className="border-b border-gray-50 hover:bg-green-50/40 cursor-pointer transition-colors"
                      title="Urinishlarini ko'rish"
                    >
                      <td className={TD}>
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center text-white font-bold text-xs flex-shrink-0">
                            {(u.name || u.platform_uid || '?')[0].toUpperCase()}
                          </div>
                          <span className="font-semibold text-gray-800 flex items-center gap-1">
                            {u.name || '—'}
                            {u.is_premium && <Crown size={12} className="text-amber-500" aria-label="Premium" />}
                          </span>
                        </div>
                      </td>
                      <td className={`${TD} text-gray-500 font-mono text-xs`}>{u.platform_uid || '—'}</td>
                      <td className={`${TD} text-gray-500`}>{u.phone || '—'}</td>
                      <td className={`${TD} tabular-nums`}>
                        <span className="font-bold text-gray-800">{u.attempts.total}</span>
                        <span className="text-[11px] text-gray-400"> (CEFR {u.attempts.cefr} · IELTS {u.attempts.ielts})</span>
                      </td>
                      <td className={`${TD} font-bold text-emerald-600 tabular-nums`}>
                        {u.best_cefr ? `${u.best_cefr.score}/75 · ${u.best_cefr.level}` : '—'}
                      </td>
                      <td className={`${TD} font-bold text-violet-600 tabular-nums`}>
                        {u.best_ielts_band != null ? `Band ${u.best_ielts_band}` : '—'}
                      </td>
                      <td className={`${TD} text-gray-500 text-xs`}>{u.last_activity ? timeAgo(u.last_activity) : '—'}</td>
                      <td className={`${TD} text-gray-400 text-xs`}>{dateOnly(u.date_joined)}</td>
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
