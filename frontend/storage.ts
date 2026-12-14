import Dexie from 'dexie'
import type { Data } from './model'
import { demo } from './data'
const db = new Dexie('ipsa-companion')
db.version(1).stores({ workspace: 'id' })
db.version(2)
  .stores({ workspace: 'id' })
  .upgrade((tx) =>
    tx
      .table('workspace')
      .toCollection()
      .modify((row) => {
        row.rev = 1
      }),
  )
const records = db.table<{ id: number; data: Data; rev: number }, number>('workspace')
let rev = 0,
  queue = Promise.resolve()
const checkpoint = 'companion-pending'
let staged: Data | undefined
// A navigation can cancel an IndexedDB transaction. Keep a single emergency
// checkpoint in this tab only, never a permanent second copy in localStorage.
export function checkpointOnExit() {
  if (!staged) return true
  try {
    sessionStorage.setItem(checkpoint, JSON.stringify({ rev, data: staged }))
    return true
  } catch {
    // Only ask to delay navigation when the emergency copy did not fit.
    return false
  }
}
export async function read() {
  const row = await records.get(1)
  rev = row?.rev ?? 0
  let raw
  try {
    raw = sessionStorage.getItem(checkpoint)
  } catch {
    /* unavailable */
  }
  if (raw) {
    let saved
    try {
      saved = JSON.parse(raw)
    } catch {
      saved = {}
    }
    if (saved?.rev === rev) {
      const { validate } = await import('./backup')
      let data
      try {
        data = validate(saved.data)
      } catch {
        /* keep last committed data */
      }
      if (data) {
        data.native = saved.data.native
        await persist(data)
        return data
      }
    }
    // Never overwrite a newer revision, including changes from another tab.
    sessionStorage.removeItem(checkpoint)
  }
  return row?.data ?? demo()
}
export function persist(data: Data) {
  staged = data
  queue = queue
    .catch(() => {})
    .then(() =>
      db.transaction('rw', records, async () => {
        const row = await records.get(1)
        if ((row?.rev ?? 0) !== rev)
          throw Error('Conflit entre fenêtres. Recharge la page pour voir les dernières modifications.')
        await records.put({ id: 1, data, rev: rev + 1 })
      }),
    )
    .then(() => {
      rev++
      if (staged === data) {
        staged = undefined
        try {
          sessionStorage.removeItem(checkpoint)
        } catch {
          /* unavailable */
        }
      }
    })
    .catch((error) => {
      if (staged === data) staged = undefined
      throw error
    })
  return queue
}
