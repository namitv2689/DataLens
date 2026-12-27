import { createContext, useContext } from 'react'

/** The chosen period and the open "Explain this figure" panel, shared by every screen. */
export const SharedState = createContext(null)

export const useShared = () => useContext(SharedState)
