async function request(path, options) {
  const response = await fetch(`/api${path}`, options)
  if (!response.ok) throw new Error(`The backend answered with ${response.status}`)
  return response.json()
}

export const getHealth = () => request('/health')

export const getTestRecords = () => request('/test-records')

export const addTestRecord = (note) =>
  request('/test-records', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ note }),
  })
