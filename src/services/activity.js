import { getAuthHeaders } from './auth'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'
const API_URL = `${BASE_URL}/api`

export const getActivities = async () => {
  const response = await fetch(`${API_URL}/activities`, {
    method: 'GET',
    headers: getAuthHeaders(),
    credentials: 'include',
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.message || 'Failed to fetch activities')
  }

  return result.data
}
