import { useState } from 'react'
import { BarChart3, ExternalLink, KeyRound, ListChecks, Users } from 'lucide-react'
import StatsTab from './testmakon/StatsTab'
import UsersTab from './testmakon/UsersTab'
import AttemptsTab from './testmakon/AttemptsTab'
import ApiTab from './testmakon/ApiTab'
import AttemptDrawer from './testmakon/AttemptDrawer'

const TESTMAKON_URL = 'https://testmakon.uz'

const TABS = [
  { key: 'stats', label: 'Statistika', icon: BarChart3 },
  { key: 'users', label: 'Foydalanuvchilar', icon: Users },
  { key: 'attempts', label: 'Urinishlar', icon: ListChecks },
  { key: 'api', label: 'API', icon: KeyRound },
]

/**
 * TestMakon: the partner that runs our CEFR / IELTS mocks on its own site through the Partner API.
 * Statistics, its students, their attempts (with full results) and the API key / webhook settings.
 */
export default function AdminTestmakonUsers() {
  const [tab, setTab] = useState('stats')
  const [student, setStudent] = useState(null)
  const [openAttempt, setOpenAttempt] = useState(null)

  const openUser = (user) => { setStudent(user); setTab('attempts') }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-green-500 to-emerald-400 flex items-center justify-center">
            <Users size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-black">TestMakon</h1>
            <p className="text-gray-500 text-sm">testmakon.uz orqali ishlangan CEFR va IELTS mocklar</p>
          </div>
        </div>
        <a
          href={TESTMAKON_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-green-500 text-white font-bold text-sm hover:bg-green-600 transition-colors"
        >
          <ExternalLink size={15} />
          TestMakon ga o'tish
        </a>
      </div>

      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-gray-100">
        {TABS.map(({ key, label, icon }) => {
          const Icon = icon
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold whitespace-nowrap border-b-2 -mb-px transition-colors ${
                tab === key ? 'border-green-500 text-green-700' : 'border-transparent text-gray-400 hover:text-gray-600'
              }`}
            >
              <Icon size={15} /> {label}
            </button>
          )
        })}
      </div>

      {tab === 'stats' && <StatsTab onOpenAttempt={setOpenAttempt} />}
      {tab === 'users' && <UsersTab onOpenUser={openUser} />}
      {tab === 'attempts' && (
        <AttemptsTab
          key={student?.platform_uid || 'all'}
          student={student}
          onClearStudent={() => setStudent(null)}
          onOpenAttempt={setOpenAttempt}
        />
      )}
      {tab === 'api' && <ApiTab />}

      {openAttempt && <AttemptDrawer attemptId={openAttempt} onClose={() => setOpenAttempt(null)} />}
    </div>
  )
}
