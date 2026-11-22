import { useAuthStore } from '../store/authStore'

/**
 * The site opened from a bot button inside Telegram (a Mini App). Telegram puts its signed
 * initData into the address (#tgWebAppData=...); the server checks the signature and signs
 * the student in as their Telegram's account, so the button lands right on the page.
 */
export function telegramInitData() {
  try {
    const hash = window.location.hash.slice(1)
    if (!hash.includes('tgWebAppData=')) return ''
    return new URLSearchParams(hash).get('tgWebAppData') || ''
  } catch {
    return ''
  }
}

/** Telegram's own script, only inside Telegram: open full height, hide the loading screen. */
function prepareTelegramView() {
  const script = document.createElement('script')
  script.src = 'https://telegram.org/js/telegram-web-app.js'
  script.async = true
  script.onload = () => {
    const app = window.Telegram?.WebApp
    try {
      app?.ready()
      app?.expand()
    } catch { /* an old Telegram: the page works as it is */ }
  }
  document.head.appendChild(script)
}

/** Resolves at once outside Telegram; inside it, once the sign-in was tried. */
export async function signInFromTelegram() {
  const initData = telegramInitData()
  if (!initData) return
  prepareTelegramView()
  await useAuthStore.getState().telegramAppLogin(initData)
}
