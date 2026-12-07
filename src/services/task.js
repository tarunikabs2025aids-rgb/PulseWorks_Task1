import { getAuthHeaders } from './auth'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'
const API_URL = `${BASE_URL}/api`

export const getTasks = async () => {
  const response = await fetch(`${API_URL}/tasks`, {
    method: 'GET',
    headers: getAuthHeaders(),
    credentials: 'include',
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.message || 'Failed to fetch tasks')
  }

  return result.data
}

export const createTask = async (taskData) => {
  const response = await fetch(`${API_URL}/tasks`, {
    method: 'POST',
    credentials: 'include',
    headers: getAuthHeaders({
      'Content-Type': 'application/json',
    }),
    body: JSON.stringify(taskData),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.message || 'Failed to create task')
  }

  return result.data
}

export const updateTask = async (id, updates) => {
  const response = await fetch(`${API_URL}/tasks/${id}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: getAuthHeaders({
      'Content-Type': 'application/json',
    }),
    body: JSON.stringify(updates),
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.message || 'Failed to update task')
  }

  return result.data
}

export const deleteTask = async (id) => {
  const response = await fetch(`${API_URL}/tasks/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
    credentials: 'include',
  })

  const result = await response.json()

  if (!response.ok) {
    throw new Error(result.message || 'Failed to delete task')
  }

  return result
}
