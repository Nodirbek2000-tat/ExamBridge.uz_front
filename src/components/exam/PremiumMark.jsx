import { useNavigate } from 'react-router-dom'
import { Lock } from 'lucide-react'

/** "Premium" or "Free" next to a test's title (the same look as the IELTS lists). */
export function PlanBadge({ premium }) {
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold flex-shrink-0 ${
      premium ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
    }`}>
      {premium ? 'Premium' : 'Free'}
    </span>
  )
}

/** In place of "Start test" on a Premium test, for an account without Premium. */
export function PremiumButton() {
  const navigate = useNavigate()
  return (
    <button
      type="button"
      onClick={() => navigate('/app/subscription')}
      className="inline-flex items-center gap-1 self-start sm:self-auto px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-600 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors hover:bg-sky-100 hover:border-sky-300"
    >
      <Lock size={10} /> Premium
    </button>
  )
}

/** The lock before a Premium test's title. */
export function LockMark() {
  return <Lock size={14} className="text-amber-500 flex-shrink-0" />
}
