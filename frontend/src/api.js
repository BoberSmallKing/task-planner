const API_BASE = '/api'
const ACCESS_TOKEN_KEY = 'taskplanner.accessToken'
const REFRESH_TOKEN_KEY = 'taskplanner.refreshToken'
const USER_KEY = 'taskplanner.user'
const CALENDAR_KEY = 'taskplanner.activeCalendarId'
let refreshRequest = null
let activeCalendarId = localStorage.getItem(CALENDAR_KEY) || ''

async function request(path, options = {}) {
  const send = () => {
    const token = localStorage.getItem(ACCESS_TOKEN_KEY)
    const headers = {
      ...options.headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(activeCalendarId ? { 'X-Calendar-ID': activeCalendarId } : {}),
    }
    return fetch(`${API_BASE}${path}`, { ...options, headers })
  }
  let response = await send()
  const publicEndpoint = ['/user/lookup', '/user/register', '/user/login', '/user/refresh'].includes(path)
  if (response.status === 401 && !publicEndpoint && localStorage.getItem(REFRESH_TOKEN_KEY)) {
    try { await refreshAccessToken(); response = await send() } catch {
      clearSession()
      window.dispatchEvent(new Event('taskplanner:session-expired'))
    }
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.error || 'Ошибка запроса к серверу.')
  }
  if (response.status === 204) return null
  return response.json()
}

const json = body => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const getTasks = () => request('/tasks')
export async function subscribeTaskChanges(onChange, signal, onConnected = () => {}, onPresence = () => {}) {
  while (!signal.aborted) {
    let reader
    try {
      const token = localStorage.getItem(ACCESS_TOKEN_KEY)
      if (!token) return
      const response = await fetch(`${API_BASE}/tasks/events`, {
        headers: {
          Authorization: `Bearer ${token}`,
          ...(activeCalendarId ? { 'X-Calendar-ID': activeCalendarId } : {}),
        },
        signal,
      })
      if (response.status === 401 && localStorage.getItem(REFRESH_TOKEN_KEY)) {
        try { await refreshAccessToken(); continue } catch {
          clearSession()
          window.dispatchEvent(new Event('taskplanner:session-expired'))
          return
        }
      }
      if (!response.ok || !response.body) throw new Error('Не удалось подключиться к обновлениям календаря.')

      onConnected()
      reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      while (!signal.aborted) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
        let boundary
        while ((boundary = buffer.indexOf('\n\n')) !== -1) {
          const eventBlock = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          const eventName = eventBlock.match(/^event:\s*(\S+)\s*$/m)?.[1]
          if (eventName === 'tasks') onChange()
          if (eventName === 'presence') {
            const data = eventBlock.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n')
            try { onPresence(JSON.parse(data)) } catch { /* Ignore malformed presence events. */ }
          }
        }
      }
    } catch (error) {
      if (signal.aborted) return
    } finally {
      reader?.releaseLock()
    }
    if (!signal.aborted) {
      await new Promise(resolve => {
        const timer = window.setTimeout(resolve, 1200)
        signal.addEventListener('abort', () => { window.clearTimeout(timer); resolve() }, { once: true })
      })
    }
  }
}
export function publishPresence(presence) {
  return request('/tasks/presence', json(presence)).catch(() => {})
}
export const createTask = task => request('/tasks', json(task))
export const updateTask = (id, changes) => request(`/tasks/${id}`, { ...json(changes), method: 'PATCH' })
export const removeTask = id => request(`/tasks/${id}`, { method: 'DELETE' })

export const registerUser = credentials => request('/user/register', json(credentials))
export const loginUser = credentials => request('/user/login', json(credentials))
export const lookupUser = credentials => request('/user/lookup', json(credentials))
export const logoutUser = () => request('/user/logout', json({}))
export const getTelegramStatus = () => request('/user/telegram/status')
export const createTelegramLinkCode = () => request('/user/telegram/link-code', json({}))
export const unlinkTelegram = () => request('/user/telegram', { method: 'DELETE' })
export const getCalendars = () => request('/calendars')
export const getCalendarParticipants = () => request('/calendar/participants')
export const inviteToCalendar = invitation => request('/calendar/invitations', json(invitation))
export const getCalendarInvitations = () => request('/calendar/invitations')
export const acceptCalendarInvitation = ownerId => request(`/calendar/invitations/${ownerId}/accept`, json({}))
export const declineCalendarInvitation = ownerId => request(`/calendar/invitations/${ownerId}`, { method: 'DELETE' })
export const removeCalendarParticipant = userId => request(`/calendar/participants/${userId}`, { method: 'DELETE' })

export function setActiveCalendarId(ownerId) {
  activeCalendarId = ownerId ? String(ownerId) : ''
  if (activeCalendarId) localStorage.setItem(CALENDAR_KEY, activeCalendarId)
  else localStorage.removeItem(CALENDAR_KEY)
}

export function getActiveCalendarId() {
  return activeCalendarId
}

export function saveSession(session) {
  localStorage.setItem(ACCESS_TOKEN_KEY, session.accessToken)
  localStorage.setItem(REFRESH_TOKEN_KEY, session.refreshToken)
  localStorage.setItem(USER_KEY, JSON.stringify(session.user))
}

async function refreshAccessToken() {
  if (!refreshRequest) {
    refreshRequest = (async () => {
      const response = await fetch(`${API_BASE}/user/refresh`, {
        ...json({ refreshToken: localStorage.getItem(REFRESH_TOKEN_KEY) }),
      })
      if (!response.ok) throw new Error('Сессия истекла.')
      const pair = await response.json()
      saveSession({ ...pair, user: getStoredUser() })
      return pair.accessToken
    })().finally(() => { refreshRequest = null })
  }
  return refreshRequest
}

export function getStoredUser() {
  if (!localStorage.getItem(ACCESS_TOKEN_KEY) || !localStorage.getItem(REFRESH_TOKEN_KEY)) return null
  try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null') } catch { return null }
}

export function clearSession() {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  localStorage.removeItem('taskplanner.authToken')
  setActiveCalendarId('')
}
