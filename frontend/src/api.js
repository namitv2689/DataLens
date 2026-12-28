const BACKEND_PROBLEM = 'The backend isn’t answering. Check that its Command Prompt window is open, then try again.'

async function request(path, options) {
  const response = await fetch(`/api${path}`, options).catch(() => {
    throw new Error(BACKEND_PROBLEM)
  })
  if (!response.ok) {
    // The backend explains problems a person can fix. The proxy answers 500 or 502 when it is off.
    const detail = await response.json().then((body) => body.detail, () => null)
    throw new Error(typeof detail === 'string' ? detail : BACKEND_PROBLEM)
  }
  return response.status === 204 ? null : response.json()
}

const send = (method, path, body) =>
  request(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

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
