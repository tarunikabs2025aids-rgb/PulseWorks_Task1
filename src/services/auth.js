const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'
const API_URL = `${BASE_URL}/api/auth`
const AUTH_TOKEN_KEY = 'pulseworks-auth-token'

export const getAuthToken = () => {
  try {
    return sessionStorage.getItem(AUTH_TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export const setAuthToken = (token) => {
  try {
    if (token) {
      sessionStorage.setItem(AUTH_TOKEN_KEY, token)
    } else {
      sessionStorage.removeItem(AUTH_TOKEN_KEY)
    }
  } catch {
    // Ignore sessionStorage errors
  }
}

export const getAuthHeaders = (extra = {}) => {
  const token = getAuthToken()
  return token
    ? { ...extra, Authorization: `Bearer ${token}` }
    : { ...extra }
}

// Register a new user
export const registerUser = async (userData) => {
  const response = await fetch(`${API_URL}/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(userData),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.message || 'Registration failed')
  }

  return result
}

// Login existing user (token stored per-tab in sessionStorage)
export const loginUser = async (credentials) => {
  const response = await fetch(`${API_URL}/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    credentials: 'include',
    body: JSON.stringify(credentials),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.message || 'Login failed')
  }

  if (result.token) {
    setAuthToken(result.token)
  }

  return result
}

// Get currently authenticated user for THIS tab only
export const getCurrentUser = async () => {
  const token = getAuthToken()
  if (!token) {
    throw new Error('Authentication required')
  }

  const response = await fetch(`${API_URL}/me`, {
    method: 'GET',
    headers: getAuthHeaders(),
    credentials: 'include',
  })

  const result = await response.json()

  if (!response.ok) {
    setAuthToken('')
    throw new Error(result.message || 'Authentication required')
  }

  return result
}

// Logout current tab user
export const logoutUser = async () => {
  setAuthToken('')

  const response = await fetch(`${API_URL}/logout`, {
    method: 'POST',
    credentials: 'include',
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.message || 'Logout failed')
  }

  return result
}
