const IDENTITY_STORAGE_KEY = 'pulseworks-chat-identity'

const createRandomId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 8)
  }
  return Math.random().toString(36).slice(2, 10).padEnd(8, '0')
}

const createFreshIdentity = (customName, customEmail) => {
  const shortId = createRandomId()
  const userId = `user_${shortId}`
  const displayName =
    typeof customName === 'string' && customName.trim()
      ? customName.trim().slice(0, 60)
      : `User-${shortId.slice(0, 4).toUpperCase()}`
  const email =
    typeof customEmail === 'string' && customEmail.trim()
      ? customEmail.trim().slice(0, 120)
      : `${userId}@pulseworks.chat`

  return {
    userId,
    displayName,
    email,
    siteOrigin: typeof window !== 'undefined' ? window.location.origin : '',
  }
}

export const getChatIdentity = () => {
  try {
    const raw = sessionStorage.getItem(IDENTITY_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (
        parsed &&
        typeof parsed.userId === 'string' &&
        /^[a-zA-Z0-9_-]{3,64}$/.test(parsed.userId)
      ) {
        return {
          userId: parsed.userId,
          displayName:
            typeof parsed.displayName === 'string' && parsed.displayName.trim()
              ? parsed.displayName.trim().slice(0, 60)
              : `User-${parsed.userId.slice(-4).toUpperCase()}`,
          email:
            typeof parsed.email === 'string' && parsed.email.trim()
              ? parsed.email.trim().slice(0, 120)
              : `${parsed.userId}@pulseworks.chat`,
          siteOrigin: typeof window !== 'undefined' ? window.location.origin : '',
        }
      }
    }
  } catch {
    // Ignore storage read errors and generate a fresh identity
  }

  const fresh = createFreshIdentity()
  try {
    sessionStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(fresh))
  } catch {
    // Ignore storage write errors
  }
  return fresh
}

export const updateChatProfileStorage = ({ displayName, email }) => {
  const current = getChatIdentity()
  const next = {
    ...current,
    displayName:
      typeof displayName === 'string' && displayName.trim()
        ? displayName.trim().slice(0, 60)
        : current.displayName,
    email:
      typeof email === 'string' && email.trim()
        ? email.trim().slice(0, 120)
        : current.email,
  }
  try {
    sessionStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage write errors
  }
  return next
}

export const regenerateChatIdentity = (customName, customEmail) => {
  const fresh = createFreshIdentity(customName, customEmail)
  try {
    sessionStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(fresh))
  } catch {
    // Ignore storage write errors
  }
  return fresh
}
