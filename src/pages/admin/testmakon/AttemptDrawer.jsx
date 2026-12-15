import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, X, XCircle } from 'lucide-react'
import api from '../../../api/client'
import { ErrorBox, ExamBadge, LoadingBox, StatusBadge } from './shared'
import { dateTime } from './format'

const SCORE_KEYS = ['band', 'score', 'points', 'total']
const MAX_KEYS = ['max_score', 'max_points', 'max']
const TEXT_KEYS = ['feedback', 'comment', 'summary', 'explanation', 'notes']

const humanize = (key) => String(key).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

/** Right-hand drawer with one attempt: score, per-question table (R/L) or criteria (W/S). */
export default function AttemptDrawer({ attemptId, onClose }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['testmakon-attempt', attemptId],
    queryFn: () => api.get(`/admin/testmakon/attempts/${attemptId}/`).then((r) => r.data),
    enabled: !!attemptId,
  })

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Yopish" className="absolute inset-0 bg-black/30" onClick={onClose} />
      <aside role="dialog" aria-modal="true" className="relative w-full max-w-3xl h-full bg-white shadow-2xl overflow-y-auto">
        <div className="sticky top-0 z-10 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-black text-gray-900 truncate">{data?.title || data?.mock_id || 'Urinish'}</h2>
            <p className="text-[11px] text-gray-400 font-mono truncate">{attemptId}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Yopish" className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
            <X size={18} />
          </button>
        </div>
        {isLoading ? <LoadingBox /> : error ? <ErrorBox error={error} onRetry={refetch} /> : <AttemptBody a={data} />}
      </aside>
    </div>
  )
}

function AttemptBody({ a }) {
  const result = a.result || {}
  const objective = a.section === 'reading' || a.section === 'listening'
  return (
    <div className="p-5 space-y-5">
      <ScoreHeader a={a} />
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
        <Info label="O'quvchi" value={`${a.user_name || '—'} (${a.user_id})`} />
        <Info label="Telefon" value={a.user_phone || '—'} />
        <Info label="Mock" value={a.mock_id} />
        <Info label="Boshlangan" value={dateTime(a.started_at)} />
        <Info label="Topshirilgan" value={dateTime(a.submitted_at)} />
        <Info label="Baholangan" value={dateTime(a.scored_at)} />
        <Info label="Webhook" value={a.webhook_status ? `${a.webhook_status} (${a.webhook_attempts})` : '—'} />
      </dl>
      {a.error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{a.error}</p>}
      {a.webhook_error && <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800">Webhook: {a.webhook_error}</p>}
      {!a.result ? (
        <p className="text-sm text-gray-400">Natija hali tayyor emas.</p>
      ) : objective ? (
        <ObjectiveResult result={result} />
      ) : (
        <SubjectiveResult a={a} result={result} />
      )}
      <details className="rounded-xl border border-gray-100">
        <summary className="cursor-pointer px-4 py-2.5 text-xs font-bold text-gray-500">To'liq JSON</summary>
        <pre className="px-4 pb-4 text-[11px] text-gray-600 overflow-x-auto whitespace-pre-wrap break-words">
          {JSON.stringify({ result: a.result, answers: a.answers }, null, 2)}
        </pre>
      </details>
    </div>
  )
}

function ScoreHeader({ a }) {
  const isCefr = a.exam === 'cefr'
  const main = isCefr ? (a.score ?? '—') : (a.band ?? '—')
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-gradient-to-br from-green-50 to-emerald-50 p-4">
      <div>
        <p className="text-xs text-gray-500 font-medium">{isCefr ? 'Ball' : 'Band'}</p>
        <p className="text-3xl font-black text-gray-900 tabular-nums">
          {main}{isCefr && a.score != null && <span className="text-base text-gray-400"> / {a.max_score}</span>}
        </p>
      </div>
      {isCefr && a.level && (
        <div>
          <p className="text-xs text-gray-500 font-medium">Daraja</p>
          <p className="text-3xl font-black text-emerald-600">{a.level === 'BELOW' ? 'B1 dan past' : a.level}</p>
        </div>
      )}
      <div className="ml-auto flex flex-col items-end gap-1.5">
        <ExamBadge exam={a.exam} section={a.section} />
        <StatusBadge status={a.status} />
      </div>
    </div>
  )
}

function Info({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-gray-400">{label}</dt>
      <dd className="font-semibold text-gray-700 truncate" title={String(value)}>{value}</dd>
    </div>
  )
}

function ObjectiveResult({ result }) {
  const questions = result.questions || []
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-700">
        To'g'ri javoblar: <span className="font-black">{result.correct ?? '—'} / {result.total ?? '—'}</span>
      </p>
      {result.parts?.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {result.parts.map((p) => (
            <span key={p.part} className="px-2.5 py-1 rounded-lg bg-gray-50 text-xs text-gray-600">
              {p.part}-qism: <b className="tabular-nums">{p.correct}/{p.total}</b>
            </span>
          ))}
        </div>
      )}
      {questions.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-gray-100">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-500">
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Qism</th>
                <th className="px-3 py-2">Turi</th>
                <th className="px-3 py-2">Javobi</th>
                <th className="px-3 py-2">To'g'ri javob</th>
                <th className="px-3 py-2" aria-label="Natija" />
              </tr>
            </thead>
            <tbody>
              {questions.map((q) => (
                <tr key={q.id} className="border-t border-gray-50 align-top">
                  <td className="px-3 py-2 font-bold tabular-nums">{q.number}</td>
                  <td className="px-3 py-2 tabular-nums">{q.part}</td>
                  <td className="px-3 py-2 text-gray-400">{q.type}</td>
                  <td className={`px-3 py-2 ${q.is_correct ? 'text-emerald-700' : 'text-red-600'}`}>{q.your_answer || '—'}</td>
                  <td className="px-3 py-2 text-gray-700">
                    {q.correct_answer}
                    {q.explanation && <p className="mt-1 text-[11px] text-gray-400">{q.explanation}</p>}
                  </td>
                  <td className="px-3 py-2">
                    {q.is_correct
                      ? <CheckCircle2 size={15} className="text-emerald-500" aria-label="To'g'ri" />
                      : <XCircle size={15} className="text-red-400" aria-label="Noto'g'ri" />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function SubjectiveResult({ a, result }) {
  const groups = [result.criteria, result.tasks, result.parts].filter((g) => g && typeof g === 'object')
  const transcripts = Array.isArray(result.transcripts) ? result.transcripts : []
  const essays = a.section === 'writing' && a.answers && typeof a.answers === 'object' && !Array.isArray(a.answers)
    ? Object.entries(a.answers).filter(([, v]) => typeof v === 'string' && v.trim())
    : []
  return (
    <div className="space-y-4">
      {result.summary && <p className="text-sm text-gray-700 leading-relaxed">{result.summary}</p>}
      {result.word_count != null && <p className="text-xs text-gray-500">So'zlar soni: <b>{result.word_count}</b></p>}
      {groups.map((group, i) => (
        <div key={i} className="grid sm:grid-cols-2 gap-3">
          {(Array.isArray(group) ? group.map((v, j) => [v?.part || v?.key || j + 1, v]) : Object.entries(group))
            .map(([name, value]) => <CriterionCard key={name} name={name} value={value} />)}
        </div>
      ))}
      {essays.map(([key, text]) => (
        <div key={key}>
          <p className="text-xs font-bold text-gray-500 mb-1">Javob: {key}-topshiriq</p>
          <p className="rounded-xl bg-gray-50 p-3 text-sm text-gray-700 whitespace-pre-wrap">{text}</p>
        </div>
      ))}
      {transcripts.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-gray-500">Transkriptlar</p>
          {transcripts.map((t, i) => (
            <div key={t.question_id || i} className="rounded-xl bg-gray-50 p-3 text-xs">
              <p className="font-semibold text-gray-700">{t.question_id} {t.question && `— ${t.question}`}</p>
              <p className="mt-1 text-gray-600 whitespace-pre-wrap">{t.transcript || '—'}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** One criterion / task / part; the shapes differ per scorer, so only known keys are picked out. */
function CriterionCard({ name, value }) {
  if (value === null || typeof value !== 'object') {
    return (
      <div className="rounded-xl border border-gray-100 p-3">
        <p className="text-xs font-bold text-gray-500">{humanize(name)}</p>
        <p className="text-lg font-black text-gray-900">{String(value ?? '—')}</p>
      </div>
    )
  }
  const scoreKey = SCORE_KEYS.find((k) => typeof value[k] === 'number')
  const maxKey = MAX_KEYS.find((k) => typeof value[k] === 'number')
  const texts = TEXT_KEYS.filter((k) => typeof value[k] === 'string' && value[k].trim())
  return (
    <div className="rounded-xl border border-gray-100 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-bold text-gray-500">{value.title || humanize(name)}</p>
        {scoreKey && (
          <p className="text-lg font-black text-gray-900 tabular-nums">
            {value[scoreKey]}{maxKey && <span className="text-xs text-gray-400"> / {value[maxKey]}</span>}
          </p>
        )}
      </div>
      {texts.map((k) => <p key={k} className="mt-1 text-xs text-gray-600 leading-relaxed">{value[k]}</p>)}
    </div>
  )
}
