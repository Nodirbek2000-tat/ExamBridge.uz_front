import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2 } from 'lucide-react'

import { STATUS_LABEL, EXAM_LABEL, SECTION_LABEL, errorText } from './format'

/** Small building blocks shared by the TestMakon admin tabs. */

const STATUS_BADGE = {
  in_progress: 'bg-gray-100 text-gray-600',
  scoring: 'bg-sky-100 text-sky-700',
  ready: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
}

const EXAM_BADGE = { cefr: 'bg-emerald-100 text-emerald-700', ielts: 'bg-violet-100 text-violet-700' }

export function StatusBadge({ status }) {
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${STATUS_BADGE[status] || 'bg-gray-100 text-gray-600'}`}>
      {STATUS_LABEL[status] || status}
    </span>
  )
}

export function ExamBadge({ exam, section }) {
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${EXAM_BADGE[exam] || 'bg-gray-100 text-gray-600'}`}>
      {EXAM_LABEL[exam] || exam}{section ? ` · ${SECTION_LABEL[section] || section}` : ''}
    </span>
  )
}

export function LoadingBox({ text = 'Yuklanmoqda...' }) {
  return (
    <div className="p-8 text-center text-gray-400 text-sm">
      <Loader2 size={28} className="animate-spin mx-auto mb-3 text-green-500" />
      {text}
    </div>
  )
}

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="p-6 flex flex-col items-center gap-3 text-center">
      <AlertTriangle size={28} className="text-red-400" />
      <p className="text-sm text-red-600">Ma'lumot yuklanmadi: {errorText(error)}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs font-bold hover:bg-gray-800">
          Qayta urinish
        </button>
      )}
    </div>
  )
}

export function EmptyBox({ text }) {
  return (
    <div className="p-8 text-center text-gray-400">
      <Inbox size={36} className="mx-auto mb-3 opacity-40" />
      <p className="text-sm">{text}</p>
    </div>
  )
}

export function Pager({ page, count, pageSize, hasMore, onPage }) {
  if (!count) return null
  const pages = Math.max(1, Math.ceil(count / pageSize))
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-gray-50 text-xs text-gray-500">
      <span>Jami: {count.toLocaleString()}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Oldingi sahifa"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30"
        >
          <ChevronLeft size={15} />
        </button>
        <span className="font-semibold text-gray-700 tabular-nums">{page} / {pages}</span>
        <button
          type="button"
          aria-label="Keyingi sahifa"
          disabled={!hasMore}
          onClick={() => onPage(page + 1)}
          className="p-1.5 rounded-lg hover:bg-gray-100 disabled:opacity-30"
        >
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  )
}
