import { getAuthHeaders } from './auth'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'
const API_URL = `${BASE_URL}/api/documents`

export const getWorkspaceDocuments = async (taskId = '') => {
  const query = taskId ? `?taskId=${encodeURIComponent(taskId)}` : ''
  const response = await fetch(`${API_URL}${query}`, {
    method: 'GET',
    headers: getAuthHeaders(),
    credentials: 'include',
  })

  const result = await response.json()
  if (!response.ok) {
    throw new Error(result.message || 'Failed to load documents')
  }

  return result.data || []
}

export const uploadTaskDocument = async (taskId, file) => {
  const formData = new FormData()
  formData.append('taskId', taskId)
  formData.append('file', file)

  const response = await fetch(`${API_URL}/upload`, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
    body: formData,
  })

  const result = await response.json()
  if (!response.ok) {
    throw new Error(result.message || 'Failed to upload document')
  }

  return result.data
}

export const indexDocument = async (documentId) => {
  const response = await fetch(`${API_URL}/${encodeURIComponent(documentId)}/index`, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
  })

  const result = await response.json()
  if (!response.ok) {
    throw new Error(result.message || 'Failed to index document')
  }

  return result.data
}

export const getDocumentIndexStatus = async (documentId) => {
  const response = await fetch(
    `${API_URL}/${encodeURIComponent(documentId)}/index-status`,
    {
      method: 'GET',
      headers: getAuthHeaders(),
      credentials: 'include',
    }
  )

  const result = await response.json()
  if (!response.ok) {
    throw new Error(result.message || 'Failed to check document index status')
  }

  return result.data
}

export const askDocumentQuestion = async (documentId, question) => {
  const response = await fetch(`${API_URL}/${encodeURIComponent(documentId)}/ask`, {
    method: 'POST',
    headers: getAuthHeaders({
      'Content-Type': 'application/json',
    }),
    credentials: 'include',
    body: JSON.stringify({ question }),
  })

  const result = await response.json()
  if (!response.ok) {
    throw new Error(result.message || 'Failed to answer question')
  }

  return result.data
}

export const deleteDocument = async (documentId) => {
  const response = await fetch(`${API_URL}/${encodeURIComponent(documentId)}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
    credentials: 'include',
  })

  const result = await response.json()
  if (!response.ok) {
    throw new Error(result.message || 'Failed to delete document')
  }

  return result
}
