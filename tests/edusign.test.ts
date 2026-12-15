import { it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { empty } from '../frontend/data'
import { localDate } from '../frontend/model'
import { parseICS, preview } from '../frontend/imports'
import { calendarUpdate } from '../frontend/Edusign'
const raw = readFileSync('examples/planning.ics', 'utf8')
it('Synchronise une salle, un horaire et une annulation sans doublon ni perte de saisie', () => {
  const d = empty()
  Object.assign(d, preview(parseICS(raw), d).patch)
  d.lessons.push({ ...d.lessons[0], id: 'manual', room: 'X' })
  const batch = parseICS(
    raw.replace('B12', 'A102').replace('T090000', 'T091500').replace('LOCATION:Amphi A', 'STATUS:CANCELLED'),
  )
  const result = calendarUpdate(batch, d)
  expect(result.changes).toHaveLength(2)
  Object.assign(d, result.patch)
  expect(d.lessons).toHaveLength(3)
  expect(d.lessons[0].room).toBe('A102')
  const expectedStart = new Date('2026-12-16T08:15:00Z')
  expect(d.lessons[0].start).toBe(localDate(expectedStart) + 'T' + expectedStart.toTimeString().slice(0, 5))
  expect(d.lessons[1].cancelled).toBe(true)
  expect(d.lessons[2].room).toBe('X')
  expect(calendarUpdate(batch, d).changes).toHaveLength(0)
  expect(() => calendarUpdate(parseICS('invalid'), d)).toThrow()
  expect(() => calendarUpdate(batch, empty())).toThrow()
})

it('Identifiants Edusign renouvelés, puis salle et horaire modifiés', () => {
  const feed = (uid: string) => raw.replaceAll('@companion.local', uid + '@edusign.app')
  const d = empty()
  Object.assign(d, preview(parseICS(feed('1')), d).patch)
  d.lessons.push({ ...d.lessons[0], id: 'manuel' })
  expect(calendarUpdate(parseICS(feed('2')), d).changes).toHaveLength(0)
  const change = calendarUpdate(parseICS(feed('3').replace('B12', 'A105').replace('140000', '141500')), d)
  expect(change.changes).toHaveLength(2)
  expect(change.changes.every((c) => c.update)).toBe(true)
  expect(change.patch.lessons).toHaveLength(3)
  expect(change.patch.lessons?.[2].room).toBe('B12')
  expect(preview(parseICS(feed('4')), d).changes).toHaveLength(0)
})
