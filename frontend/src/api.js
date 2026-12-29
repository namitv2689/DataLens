const BACKEND_PROBLEM = 'The backend isn’t answering. Check that its Command Prompt window is open, then try again.'

async function request(path, options) {
  const response = await fetch(`/api${path}`, options).catch(() => {
    throw new Error(BACKEND_PROBLEM)
  })
  if (!response.ok) {
    // The session has ended, so the sign-in screen takes over.
    if (response.status === 401) window.dispatchEvent(new Event('signed-out'))
    // The backend explains problems a person can fix. The proxy answers 500 or 502 when it is off.
    const detail = await response.json().then((body) => body.detail, () => null)
    throw new Error(typeof detail === 'string' ? detail : BACKEND_PROBLEM)
  }
  return response.status === 204 ? null : response.json()
}

const send = (method, path, body) =>
  request(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export const get = (path) => request(path)

export const getSession = () => request('/session')

export const signIn = (name, password) => send('POST', '/session', { name, password })

export const signUp = (name, password) => send('POST', '/account', { name, password })

export const signOut = () => request('/session', { method: 'DELETE' })

export const changePassword = (old, next) => send('PUT', '/account/password', { old, new: next })

export const deleteAccount = (password) => send('POST', '/account/delete', { password })

export const getHealth = () => request('/health')

export const getTestRecords = () => request('/test-records')

export const addTestRecord = (note) => send('POST', '/test-records', { note })

export const getFiles = () => request('/files')

export const getFile = (id) => request(`/files/${id}`)

export function uploadFile(file) {
  const body = new FormData()
  body.append('file', file)
  return request('/files', { method: 'POST', body })
}

export const openFile = (id) => request(`/files/${id}/current`, { method: 'PUT' })

export const deleteFile = (id) => request(`/files/${id}`, { method: 'DELETE' })

export const chooseSheet = (id, sheet) => send('PUT', `/files/${id}/sheet`, { sheet })

export const saveMatches = (id, matches) => send('PUT', `/files/${id}/matches`, matches)

/** options: { page, search, sort, descending, only_problems } */
export const getRows = (id, options) => request(`/files/${id}/rows?${new URLSearchParams(options)}`)

export const getQuality = (id) => request(`/files/${id}/quality`)

export const getProblemCells = (id, problem, page) => request(`/files/${id}/quality/${problem}?page=${page}`)

/** fix: { problem, action, cells, value }. `cells` is null for every cell with the problem. */
export const saveFix = (id, fix) => send('POST', `/files/${id}/fixes`, fix)

export const undoFix = (id, fixId) => request(`/files/${id}/fixes/${fixId}/undo`, { method: 'PUT' })

export const getLedger = (id) => request(`/files/${id}/ledger`)

export const getAccounts = (id) => request(`/files/${id}/accounts`)

/** lines: { 'Shop rent': 'rent' } */
export const saveAccounts = (id, lines) => send('PUT', `/files/${id}/accounts`, lines)

export const askQuestion = (id, query, question) => send('POST', `/files/${id}/questions?${query}`, { question })

export const writeSummary = (id, query) => request(`/files/${id}/ai-summary?${query}`, { method: 'POST' })

// The student area. Every change answers with the whole area again: { settings, entries, living, startup, … }.

export const getStudent = () => request('/student')

export const saveStudentSettings = (changes) => send('PUT', '/student/settings', changes)

export const addEntry = (kind, entry) => send('POST', `/student/entries/${kind}`, entry)

export const saveEntry = (kind, id, entry) => send('PUT', `/student/entries/${kind}/${id}`, entry)

export const removeEntry = (kind, id) => request(`/student/entries/${kind}/${id}`, { method: 'DELETE' })

/** A bill was paid, expected money arrived or a customer paid. */
export const finishEntry = (kind, id, how = {}) => send('POST', `/student/entries/${kind}/${id}/done`, how)

/** quick: { text: 'chai 20', category, shared_with } */
export const addQuickExpense = (quick) => send('POST', '/student/quick', quick)

export const moveMoney = (amount, need) => send('POST', '/student/move', { amount, need })

export function readStatement(file) {
  const body = new FormData()
  body.append('file', file)
  return request('/student/statement', { method: 'POST', body })
}

export const addPayments = (payments) => send('POST', '/student/statement/add', { payments })
