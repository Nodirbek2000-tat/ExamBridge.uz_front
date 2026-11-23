import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Loader2, Star } from 'lucide-react'
import api from '../../api/client'
import { useCanWriteAdmin } from './AdminWriteContext'

/**
 * "Premium ✓" / "Premium": makes one CEFR test Premium or free, the same button as in the
 * IELTS admin. kind: test (a reading/listening mock or a grammar test) | reading | listening
 * (a single part) | writing | speaking.
 */
export default function PremiumToggle({ kind, id, active, queryKey }) {
  const canWrite = useCanWriteAdmin()
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  if (!canWrite) {
    // admins who may only look still see which tests are Premium
    return active ? (
      <span className="flex-shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 text-amber-700 text-xs font-bold">
        <Star size={11} fill="currentColor" /> Premium
      </span>
    ) : null
  }

  const toggle = async (e) => {
    e.stopPropagation()
    setBusy(true)
    try {
      await api.patch(`/admin/cefr/premium/${kind}/${id}/`, { is_premium: !active })
      await queryClient.invalidateQueries({ queryKey })
    } catch (err) {
      alert('Could not change it: ' + (err.response?.data?.detail || err.message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      title={active ? 'Remove premium' : 'Set as premium'}
      className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition disabled:opacity-50 ${
        active
          ? 'bg-amber-100 text-amber-700 hover:bg-amber-200'
          : 'bg-gray-100 text-gray-500 hover:bg-amber-50 hover:text-amber-600'
      }`}
    >
      {busy ? <Loader2 size={12} className="animate-spin" /> : <Star size={12} fill={active ? 'currentColor' : 'none'} />}
      {active ? 'Premium ✓' : 'Premium'}
    </button>
  )
}
