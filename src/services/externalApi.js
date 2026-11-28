import { z } from 'zod'

const TODOS_ENDPOINT = 'https://jsonplaceholder.typicode.com/todos'
const DEFAULT_TIMEOUT_MS = 8000

export const externalTodoSchema = z.object({
  userId: z.number().int().positive(),
  id: z.number().int().positive(),
  title: z.string().trim().min(1),
  completed: z.boolean(),
})

/**
 * Fetches sample todos from the public JSONPlaceholder API safely using
 * AbortController timeouts and Zod runtime validation.
 */
export async function fetchExternalTodos({
  limit = 6,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  signal,
} = {}) {
  const controller = new AbortController()
  let timedOut = false

  const timeoutId = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  const handleExternalAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId)
      throw new DOMException('Request was cancelled.', 'AbortError')
    }
    signal.addEventListener('abort', handleExternalAbort, { once: true })
  }

  try {
    const response = await fetch(TODOS_ENDPOINT, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`External API returned HTTP ${response.status}.`)
    }

    const rawData = await response.json()

    if (!Array.isArray(rawData)) {
      throw new Error('External API returned an unexpected response format.')
    }

    if (rawData.length === 0) {
      return []
    }

    const validTodos = []
    for (const item of rawData) {
      const parsed = externalTodoSchema.safeParse(item)
      if (parsed.success) {
        validTodos.push(parsed.data)
        if (validTodos.length >= limit) break
      }
    }

    if (validTodos.length === 0) {
      throw new Error('External API response did not match the expected todo schema.')
    }

    return validTodos
  } catch (error) {
    if (error.name === 'AbortError') {
      if (timedOut) {
        const durationLabel =
          timeoutMs >= 1000
            ? `${Math.round(timeoutMs / 1000)} seconds`
            : `${timeoutMs} ms`
        throw new Error(`Request timed out after ${durationLabel}.`)
      }
      throw error
    }
    if (error instanceof TypeError) {
      throw new Error('Network error: unable to reach the external API service.')
    }
    throw error instanceof Error ? error : new Error('Failed to load external API insights.')
  } finally {
    clearTimeout(timeoutId)
    if (signal) {
      signal.removeEventListener('abort', handleExternalAbort)
    }
  }
}
