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
export async function read() {
  const row = await records.get(1)
  rev = row?.rev ?? 0
  return row?.data ?? demo()
}
export function persist(data: Data) {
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
    })
  return queue
}
