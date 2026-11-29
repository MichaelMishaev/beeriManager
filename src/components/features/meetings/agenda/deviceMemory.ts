import { NAME_MAX_LENGTH } from '@/lib/meetings/agenda'

// What this device remembers about its parent: the name they send under and
// which topics they wrote. Storage can be missing or full (private mode), so
// every function swallows storage errors and falls back to "nothing saved".

const NAME_KEY = 'beeri.meeting.submitterName'
const MY_IDEAS_KEY = 'beeri.meeting.myIdeaIds'
const MAX_MY_IDEAS = 200

export function loadSavedName(): string {
  try {
    return (window.localStorage.getItem(NAME_KEY) ?? '').trim().slice(0, NAME_MAX_LENGTH)
  } catch {
    return ''
  }
}

export function saveName(name: string): void {
  try {
    window.localStorage.setItem(NAME_KEY, name)
  } catch {
    // The name just won't be remembered.
  }
}

function readMyIdeaIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(MY_IDEAS_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function loadMyIdeaIds(): Set<string> {
  return new Set(readMyIdeaIds())
}

export function rememberMyIdea(id: string): void {
  try {
    const ids = [...readMyIdeaIds().filter((known) => known !== id), id].slice(-MAX_MY_IDEAS)
    window.localStorage.setItem(MY_IDEAS_KEY, JSON.stringify(ids))
  } catch {
    // The topic just won't be marked as "mine" after a reload.
  }
}
