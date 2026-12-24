export type CareMode = 'real' | 'demo'
export const modeKey = 'kinavi-mode'

export function preferredMode(): CareMode | null {
  const value = localStorage.getItem(modeKey)
  return value === 'real' || value === 'demo' ? value : null
}

export function switchMode(mode: CareMode, route = '/dashboard') {
  localStorage.setItem(modeKey, mode)
  // A new document drops every in-memory query, recording and draft.
  location.replace(route)
}
