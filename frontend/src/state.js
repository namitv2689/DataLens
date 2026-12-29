import { createContext, useContext, useEffect, useState } from 'react'
import { get } from './api.js'
import { groupName } from './lib/format.js'
import { periodName } from './lib/period.js'

/**
 * What every screen shares: who is signed in, the open ledger, the chosen period, segment and region,
 * and the "Explain this figure" panel. Frame.jsx holds the values.
 */
export const SharedState = createContext(null)

export const useShared = () => useContext(SharedState)

/** The chosen part of the ledger as a web address query. A null segment or region means all of them. */
export function queryOf({ period, segment, region }) {
  const query = new URLSearchParams({ start: period.start, months: period.months })
  if (segment !== null) query.set('segment', segment)
  if (region !== null) query.set('region', region)
  return query.toString()
}

/** "FY 2026-27, Retail, all regions" */
export const scopeName = ({ period, segment, region }) =>
  [
    periodName(period),
    segment === null ? 'all segments' : groupName(segment),
    region === null ? 'all regions' : groupName(region),
  ].join(', ')

/**
 * Reads one address of the backend. The last answer stays on screen while the next one loads,
 * and an answer that arrives too late is ignored. Without a path there is nothing to read.
 */
export function useResult(path) {
  const [result, setResult] = useState({ path: null, data: null, problem: '' })
  useEffect(() => {
    if (!path) return
    let latest = true
    get(path).then(
      (data) => latest && setResult({ path, data, problem: '' }),
      (error) => latest && setResult({ path, data: null, problem: error.message }),
    )
    return () => {
      latest = false
    }
  }, [path])
  return {
    data: path ? result.data : null,
    problem: path && result.path === path ? result.problem : '',
    loading: Boolean(path) && result.path !== path,
  }
}

/** The figures of the open ledger for the chosen period, segment and region. */
export function useFigures() {
  const { ledger, status, query } = useShared()
  return useResult(status === 'ready' ? `/files/${ledger.id}/figures?${query}` : null)
}
