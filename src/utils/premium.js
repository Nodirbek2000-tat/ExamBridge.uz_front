/** A Premium test this account cannot start (admins may open everything). */
export const isLocked = (item, user) => Boolean(item?.is_premium) && !user?.is_premium && !user?.is_staff

/** Free tests first, Premium after them; the order inside each stays as it was. */
export const freeFirst = (items) => [...items.filter((i) => !i.is_premium), ...items.filter((i) => i.is_premium)]

/** The server refused because the test is Premium. */
export const premiumRefused = (error) =>
  error?.response?.status === 403 && error.response.data?.code === 'premium_required'
