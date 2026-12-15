import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Check, Copy, KeyRound, Loader2, Save, ShieldCheck, Webhook } from 'lucide-react'
import api from '../../../api/client'
import { useCanWriteAdmin } from '../AdminWriteContext'
import { ErrorBox, LoadingBox } from './shared'
import { INPUT, dateTime, errorText } from './format'

const QUERY_KEY = ['testmakon-partner']

/** "API" tab: the partner key (re-issue, shown once), webhook, daily AI limit, on/off switch. */
export default function ApiTab() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: () => api.get('/admin/testmakon/partner/').then((r) => r.data),
  })
  // Shown-once values live here, above the cards, so a save or a refetch never drops one
  // before the admin has copied it.
  const [shownKey, setShownKey] = useState('')
  const [shownSecret, setShownSecret] = useState('')
  if (isLoading) return <LoadingBox />
  if (error && !data) return <ErrorBox error={error} onRetry={refetch} />
  return (
    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <KeyCard partner={data} shownKey={shownKey} onShownKey={setShownKey} />
      <SettingsCard partner={data} shownSecret={shownSecret} onShownSecret={setShownSecret} />
    </div>
  )
}

const formFrom = (partner) => ({
  webhook_url: partner.webhook_url || '', daily_ai_limit: String(partner.daily_ai_limit), is_active: partner.is_active,
})

/** The limit as a whole number >= 0, or null when the field is empty or not one. */
const parseLimit = (raw) => {
  const text = String(raw).trim()
  return /^\d+$/.test(text) ? parseInt(text, 10) : null
}

function useCanWrite(partner) {
  const canWriteAdmin = useCanWriteAdmin()
  return canWriteAdmin && partner.can_write !== false
}

function Card({ icon, title, subtitle, children }) {
  const Icon = icon
  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm space-y-4">
      <div>
        <h2 className="flex items-center gap-2 font-bold text-gray-900"><Icon size={17} className="text-green-600" /> {title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-gray-500">{subtitle}</p>}
      </div>
      {children}
    </section>
  )
}

function SecretOnce({ label, value, warning }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard blocked: the value stays selectable */ }
  }
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-bold text-amber-800"><AlertTriangle size={14} /> {label}</p>
      <div className="flex items-center gap-2">
        <code className="flex-1 min-w-0 break-all rounded-lg bg-white px-3 py-2 text-xs text-gray-800 select-all">{value}</code>
        <button type="button" onClick={copy} className="flex-shrink-0 inline-flex items-center gap-1 rounded-lg bg-gray-900 px-3 py-2 text-xs font-bold text-white hover:bg-gray-800">
          {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Nusxalandi' : 'Nusxalash'}
        </button>
      </div>
      <p className="text-[11px] text-amber-800">{warning}</p>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm py-1.5 border-b border-gray-50 last:border-0">
      <span className="text-gray-500">{label}</span>
      <span className="font-semibold text-gray-800 text-right">{value}</span>
    </div>
  )
}

function KeyCard({ partner, shownKey, onShownKey }) {
  const canWrite = useCanWrite(partner)
  const qc = useQueryClient()
  const issue = useMutation({
    mutationFn: () => api.post('/admin/testmakon/partner/key/').then((r) => r.data),
    onSuccess: (d) => { onShownKey(d.api_key); qc.setQueryData(QUERY_KEY, d.partner) },
  })
  const onIssue = () => {
    const question = partner.has_key
      ? "Yangi kalit yaratilsinmi? Eski kalit DARHOL ishlamay qoladi va TestMakon serverida yangisini qo'yish kerak bo'ladi."
      : 'API kalit yaratilsinmi?'
    if (window.confirm(question)) issue.mutate()
  }

  return (
    <Card icon={KeyRound} title="API kalit" subtitle="TestMakon serveri har so'rovda X-API-Key sarlavhasida yuboradi.">
      <div>
        <Row label="Kalit" value={partner.has_key ? <code className="text-xs">{partner.key_prefix}…</code> : <span className="text-gray-400">Yaratilmagan</span>} />
        <Row label="Yaratilgan" value={dateTime(partner.key_created_at)} />
        <Row label="Oxirgi foydalanish" value={dateTime(partner.last_used_at)} />
        <Row label="Holat" value={partner.is_active
          ? <span className="text-emerald-600">Faol</span>
          : <span className="text-red-600">O'chirilgan</span>} />
      </div>
      {shownKey && (
        <SecretOnce
          label="Yangi kalit — faqat hozir ko'rsatiladi"
          value={shownKey}
          warning="Bu kalitni hozir nusxalab TestMakon serveriga qo'ying. Sahifa yangilangach u qayta ko'rsatilmaydi. Eski kalit endi ishlamaydi."
        />
      )}
      {issue.error && <p className="text-xs text-red-600">{errorText(issue.error)}</p>}
      {canWrite && (
        <button
          type="button"
          onClick={onIssue}
          disabled={issue.isPending}
          className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-gray-800 disabled:opacity-60"
        >
          {issue.isPending ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />} Yangi kalit yaratish
        </button>
      )}
    </Card>
  )
}

function SettingsCard({ partner, shownSecret, onShownSecret }) {
  const canWrite = useCanWrite(partner)
  const qc = useQueryClient()
  const [form, setForm] = useState(() => formFrom(partner))
  const [saved, setSaved] = useState(false)
  const [limitError, setLimitError] = useState('')

  const save = useMutation({
    mutationFn: (payload) => api.patch('/admin/testmakon/partner/', payload).then((r) => r.data),
    onSuccess: (d) => {
      qc.setQueryData(QUERY_KEY, d)
      setForm(formFrom(d))                 // the form shows what the server saved
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    },
  })
  const secret = useMutation({
    mutationFn: () => api.post('/admin/testmakon/partner/webhook-secret/').then((r) => r.data),
    onSuccess: (d) => { onShownSecret(d.webhook_secret); qc.setQueryData(QUERY_KEY, d.partner) },
  })

  const errors = save.error?.response?.data || {}
  const onSubmit = (e) => {
    e.preventDefault()
    const limit = parseLimit(form.daily_ai_limit)
    if (limit === null) {
      // Number('') is 0: an emptied field would silently stop every writing / speaking submit
      setLimitError('Butun son kiriting (0 yoki undan katta).')
      return
    }
    setLimitError('')
    save.mutate({ webhook_url: form.webhook_url.trim(), is_active: form.is_active, daily_ai_limit: limit })
  }
  const onSecret = () => {
    const question = partner.has_webhook_secret
      ? "Yangi webhook secret yaratilsinmi? Eski secret bilan imzolar tekshiruvdan o'tmay qoladi."
      : 'Webhook secret yaratilsinmi?'
    if (window.confirm(question)) secret.mutate()
  }
  const fieldError = (k) => errors[k] && <span className="mt-1 block text-xs text-red-600">{[].concat(errors[k]).join(' ')}</span>

  return (
    <Card icon={Webhook} title="Webhook va limitlar" subtitle="Natija tayyor bo'lganda ExamBridge shu manzilga POST yuboradi.">
      <form onSubmit={onSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-gray-600">Webhook URL</span>
          <input
            type="url"
            value={form.webhook_url}
            onChange={(e) => setForm((f) => ({ ...f, webhook_url: e.target.value }))}
            disabled={!canWrite}
            placeholder="https://testmakon.uz/api/exambridge/webhook/"
            className={`${INPUT} w-full disabled:bg-gray-50`}
          />
          {fieldError('webhook_url')}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-gray-600">Kunlik AI limiti (writing + speaking)</span>
          <input
            type="number"
            min="0"
            value={form.daily_ai_limit}
            onChange={(e) => setForm((f) => ({ ...f, daily_ai_limit: e.target.value }))}
            disabled={!canWrite}
            className={`${INPUT} w-full disabled:bg-gray-50`}
          />
          {limitError ? <span className="mt-1 block text-xs text-red-600">{limitError}</span> : fieldError('daily_ai_limit')}
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-gray-700">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
            disabled={!canWrite}
            className="h-4 w-4 accent-green-600"
          />
          API faol (o'chirilsa barcha so'rovlar 401 qaytaradi)
        </label>
        {save.error && !Object.keys(errors).some((k) => k in form) && (
          <p className="text-xs text-red-600">{errorText(save.error)}</p>
        )}
        {canWrite && (
          <div className="flex items-center gap-3">
            <button type="submit" disabled={save.isPending} className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-gray-800 disabled:opacity-60">
              {save.isPending ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Saqlash
            </button>
            {saved && <span className="text-sm font-medium text-emerald-600">Saqlandi</span>}
          </div>
        )}
      </form>

      <div className="border-t border-gray-100 pt-4 space-y-3">
        <p className="flex items-center gap-2 text-sm text-gray-600">
          <ShieldCheck size={15} className={partner.has_webhook_secret ? 'text-emerald-500' : 'text-gray-300'} />
          Webhook secret: {partner.has_webhook_secret ? 'bor' : "yo'q"}
        </p>
        {partner.webhook_url && !partner.has_webhook_secret && (
          <p className="text-xs text-amber-700">Secret yaratilmaguncha webhook yuborilmaydi.</p>
        )}
        {shownSecret && (
          <SecretOnce
            label="Webhook secret — faqat hozir ko'rsatiladi"
            value={shownSecret}
            warning="TestMakon shu secret bilan X-ExamBridge-Signature imzosini tekshiradi. Qayta ko'rsatilmaydi."
          />
        )}
        {secret.error && <p className="text-xs text-red-600">{errorText(secret.error)}</p>}
        {canWrite && (
          <button type="button" onClick={onSecret} disabled={secret.isPending} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-4 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-60">
            {secret.isPending ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />} Webhook secret yaratish
          </button>
        )}
      </div>
    </Card>
  )
}
