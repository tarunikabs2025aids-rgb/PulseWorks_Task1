const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'
const CHAT_API_URL = `${BASE_URL}/api/chat`

export const getChatUsers = async (userId) => {
  const params = new URLSearchParams()
  if (userId) params.set('userId', userId)

  const response = await fetch(`${CHAT_API_URL}/users?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
  })

  const result = await response.json()
  if (!response.ok) {
    throw new Error(result.message || 'Failed to load chat users')
  }
  return result.data
}

export const getChatMessages = async (userId, peerId) => {
  const params = new URLSearchParams({ userId, peerId })
  const response = await fetch(`${CHAT_API_URL}/messages?${params.toString()}`, {
    method: 'GET',
    credentials: 'include',
  })

  const result = await response.json()
  if (!response.ok) {
    throw new Error(result.message || 'Failed to load messages')
  }
  return result.data
}
