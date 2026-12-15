import { useQuery } from '@tanstack/react-query'
import api from '../../../api/client'
import Chart, { CHART_BLUE, CHART_ORANGE } from '../stats/Chart'
import { Panel, Tile, RowsSkeleton } from '../stats/shared'
import { shortDate } from '../stats/format'
import { ErrorBox, EmptyBox, ExamBadge, StatusBadge } from './shared'
import { EXAM_LABEL, SECTION_LABEL, TH, TD, scoreText, dateTime } from './format'

const LEVELS = ['C1', 'B2', 'B1', 'BELOW']
const LEVEL_COLOR = { C1: 'bg-emerald-500', B2: 'bg-sky-500', B1: 'bg-amber-400', BELOW: 'bg-gray-300' }

/** "Statistika" tab: totals, per section averages, 30-day attempts, top mocks, recent attempts. */
export default function StatsTab({ onOpenAttempt }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['testmakon-stats'],
    queryFn: () => api.get('/admin/testmakon/stats/').then((r) => r.data),
    refetchInterval: 60000,
  })

  if (error) return <ErrorBox error={error} onRetry={refetch} />
  const t = data?.totals || {}
  const aiPercent = t.ai_limit ? Math.min(100, Math.round((t.ai_today / t.ai_limit) * 100)) : 0

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Tile label="O'quvchilar" value={t.students} />
        <Tile label="Aktiv (7 kun)" value={t.active_7d} sub={t.active_30d !== undefined ? `30 kun: ${t.active_30d}` : undefined} />
        <Tile label="Urinishlar" value={t.attempts} />
        <Tile label="Baholangan" value={t.scored} />
        <Tile label="Xato" value={t.failed} sub={t.scoring_now !== undefined ? `Baholanmoqda: ${t.scoring_now}` : undefined} />
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 min-w-0">
          <p className="text-xs text-gray-400 font-medium mb-1">AI bugun</p>
          {isLoading ? <span className="inline-block w-14 h-6 bg-gray-100 rounded animate-pulse" /> : (
            <>
              <p className="text-2xl font-black text-gray-900 leading-tight tabular-nums">
                {t.ai_today}<span className="text-sm font-bold text-gray-400"> / {t.ai_limit}</span>
              </p>
              <div className="mt-2 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                <div className={`h-full rounded-full ${aiPercent >= 90 ? 'bg-red-500' : 'bg-green-500'}`} style={{ width: `${aiPercent}%` }} />
              </div>
            </>
          )}
        </div>
      </div>

      <Panel title="Kunlik urinishlar" subtitle="Oxirgi 30 kun (Toshkent vaqti)">
        <div className="p-5">
          {isLoading ? <RowsSkeleton rows={3} /> : (
            <Chart
              data={data.daily}
              xKey="date"
              kind="line"
              formatX={shortDate}
              series={[
                { key: 'attempts', label: 'Urinishlar', color: CHART_BLUE },
                { key: 'scored', label: 'Baholangan', color: CHART_ORANGE },
              ]}
            />
          )}
        </div>
      </Panel>

      <Panel title="Bo'limlar bo'yicha" subtitle="O'rtacha ball faqat baholangan urinishlar bo'yicha">
        {isLoading ? <RowsSkeleton /> : data.by_section.length === 0 ? <EmptyBox text="Hali urinish yo'q" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  <th className={TH}>Imtihon</th>
                  <th className={TH}>Urinishlar</th>
                  <th className={TH}>Baholangan</th>
                  <th className={TH}>Xato</th>
                  <th className={TH}>O'rtacha</th>
                  <th className={TH}>Darajalar (CEFR)</th>
                </tr>
              </thead>
              <tbody>
                {data.by_section.map((row) => (
                  <tr key={`${row.exam}-${row.section}`} className="border-b border-gray-50">
                    <td className={TD}><ExamBadge exam={row.exam} section={row.section} /></td>
                    <td className={`${TD} tabular-nums`}>{row.attempts}</td>
                    <td className={`${TD} tabular-nums`}>{row.scored}</td>
                    <td className={`${TD} tabular-nums text-red-600`}>{row.failed || '—'}</td>
                    <td className={`${TD} font-bold tabular-nums`}>
                      {row.exam === 'cefr'
                        ? (row.avg_score ?? '—') + (row.avg_score != null ? ' / 75' : '')
                        : (row.avg_band != null ? `Band ${row.avg_band}` : '—')}
                    </td>
                    <td className={`${TD} min-w-[180px]`}>{row.levels ? <LevelBar levels={row.levels} /> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid lg:grid-cols-2 gap-5">
        <Panel title="Eng ko'p ishlangan mocklar">
          {isLoading ? <RowsSkeleton /> : data.top_mocks.length === 0 ? <EmptyBox text="Hali urinish yo'q" /> : (
            <TopMocks rows={data.top_mocks} />
          )}
        </Panel>
        <Panel title="So'nggi urinishlar">
          {isLoading ? <RowsSkeleton /> : data.recent.length === 0 ? <EmptyBox text="Hali urinish yo'q" /> : (
            <ul className="divide-y divide-gray-50">
              {data.recent.map((a) => (
                <li key={a.attempt_id}>
                  <button
                    type="button"
                    onClick={() => onOpenAttempt(a.attempt_id)}
                    className="w-full flex items-center justify-between gap-3 px-5 py-3 text-left hover:bg-gray-50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-800 truncate">{a.user_name || a.user_id}</p>
                      <p className="text-[11px] text-gray-400 truncate">{a.title || a.mock_id} · {dateTime(a.started_at)}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="text-xs font-bold text-gray-700 tabular-nums">{scoreText(a)}</span>
                      <StatusBadge status={a.status} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}

function LevelBar({ levels }) {
  const total = LEVELS.reduce((sum, l) => sum + (levels[l] || 0), 0)
  if (!total) return <span className="text-gray-400 text-xs">—</span>
  return (
    <div>
      <div className="flex h-2 rounded-full overflow-hidden bg-gray-100">
        {LEVELS.map((l) => (levels[l] ? (
          <div key={l} className={LEVEL_COLOR[l]} style={{ width: `${(levels[l] / total) * 100}%` }} title={`${l}: ${levels[l]}`} />
        ) : null))}
      </div>
      <p className="mt-1 text-[11px] text-gray-500 tabular-nums">
        {LEVELS.map((l) => `${l === 'BELOW' ? 'B1 dan past' : l} ${levels[l] || 0}`).join(' · ')}
      </p>
    </div>
  )
}

function TopMocks({ rows }) {
  const max = Math.max(...rows.map((r) => r.attempts))
  return (
    <ul className="p-5 space-y-3">
      {rows.map((r) => (
        <li key={r.mock_id}>
          <div className="flex items-center justify-between gap-3 text-xs mb-1">
            <span className="font-semibold text-gray-700 truncate">
              {r.title || r.mock_id}
              <span className="ml-2 text-gray-400 font-normal">{EXAM_LABEL[r.exam]} {SECTION_LABEL[r.section]}</span>
            </span>
            <span className="text-gray-500 tabular-nums flex-shrink-0">
              {r.attempts}{r.avg != null ? ` · o'rt. ${r.avg}` : ''}
            </span>
          </div>
          <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${(r.attempts / max) * 100}%`, background: CHART_BLUE }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
