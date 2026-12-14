import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseCSV, parseICS, preview, exportICS, gradeHeader, pdfTable } from '../frontend/imports'
import { lanes, slots, startWeek } from '../frontend/calendarTime'
import { weighted } from '../frontend/grades'
import type { Data } from '../frontend/model'

const blank: Pick<Data, 'grades' | 'lessons' | 'absences' | 'subjects'> = {
  grades: [],
  lessons: [],
  absences: [],
  subjects: [],
}
const sample = (name: string) => readFileSync('examples/' + name, 'utf8')
const calendar = sample('planning.ics')
const grades = sample('notes.csv')

describe('CSV Companion', () => {
  it('prefills transcript fields without inventing missing IDs, semesters or units', () => {
    const draft = pdfTable('Résultats\n12/12/2026 Mécanique TP 8,5/10 coeff. 3')
    expect(draft).toContain(';Mécanique;;;12/12/2026;TP;8,5;10;3;;')
    expect(parseCSV(draft).rows).toHaveLength(0)
    expect(pdfTable('Aucun chiffre reconnu')).toBe(gradeHeader + '\n')
  })
  it('handles accents, decimal commas, custom scales and duplicate reimports without mutation', () => {
    const batch = parseCSV(grades)
    const result = preview(batch, blank)
    expect(result.issues).toEqual([])
    expect(result.patch.subjects).toHaveLength(1)
    expect(weighted(result.patch.grades!)).toBe(14.5)
    expect(blank.grades).toHaveLength(0)
    const again = preview(batch, { ...blank, ...result.patch })
    expect(again.duplicates).toBe(3)
    expect(again.patch.grades).toEqual(result.patch.grades)
    expect(again.changes).toEqual([])
  })
  it('reports invalid lines with reasons, keeping the previous snapshot unchanged', () => {
    const changed = parseCSV(
      [
        gradeHeader,
        'x;A;S1;UE;2026-02-29;CM;15;20;1;;',
        'y;A;S1;UE;2026-02-13;TP;ABS;20;2;;',
        'z;A;S1;UE;2026-02-14;TD;20;20;0;;',
        't;A;S1;UE;2026-02-13;CC;21;20;1;;',
      ].join('\n'),
    )
    const res = preview(changed, blank)
    expect(res.issues.map((i) => i.line)).toEqual([2, 3, 4, 5])
    expect(res.patch).toEqual({})
    expect(res.issues[1].reason).toContain('Absence')
    expect(preview(parseCSV('bad;headers\nbad;data'), blank).patch).toEqual({})
  })
  it('rejects duplicate IDs with different values and previews source corrections', () => {
    const batch = parseCSV(grades.replace('meca-t1', 'meca-p1'))
    expect(preview(batch, blank).issues.map((i) => i.line)).toEqual([2, 4])
    const data = { ...blank, ...preview(parseCSV(grades), blank).patch }
    const res = preview(parseCSV(grades.replace('15;20', '0;20')), data)
    expect(res.changes[0].update).toBe(true)
    expect(res.patch.grades![0].score).toBe(0)
    expect(data.grades[0].score).toBe(15)
  })
  it('keeps absence attachments and reminders', () => {
    const csv = sample('absences.csv')
    const data = { ...blank, ...preview(parseCSV(csv), blank).patch }
    data.absences[0].attachments.push({ name: 'fiche', url: 'data:application/pdf;base64,QQ==' })
    data.absences[0].reminder = '2026-10-23T12:30'
    const result = preview(parseCSV(csv.replace('90', '80')), data)
    expect(result.patch.absences![0]).toEqual({ ...data.absences[0], duration: 80 })
  })
})
describe('Planning ICS', () => {
  it('invalid calendar dates cannot silently replace a lesson', () => {
    const batch = parseICS(calendar.replaceAll('20261216', '20260231'))
    expect(batch.issues.length).toBeGreaterThan(0)
  })
  it('counts overlaps once, ignores cancellations and keeps a free period after the later end', () => {
    const base = preview(parseICS(calendar), blank).patch.lessons![0]
    const course = (id: string, a: string, b: string) => ({
      ...base,
      id,
      start: '2026-03-16T' + a,
      end: '2026-03-16T' + b,
    })
    const day = [course('a', '09:00', '11:30'), course('b', '09:30', '10:00'), course('c', '12:00', '13:30')]
    expect(startWeek('2027-01-03')).toBe('2026-12-28')
    expect(lanes(day).map((e) => [e.width, e.lane])).toEqual([
      [2, 0],
      [2, 1],
      [1, 0],
    ])
    const result = slots([...day, { ...course('e', '12:00', '14:00'), cancelled: true }])
    expect(result.gaps.c.duration).toBe(30)
    expect(result.overlap.has('b')).toBe(true)
    expect(result.total).toBe(240)
  })
  it('converts Paris time, recognizes exams, previews room/time changes and cancellations', () => {
    const first = preview(parseICS(calendar), blank)
    expect(first.issues).toEqual([])
    const data = { ...blank, ...first.patch }
    expect(new Date(data.lessons[0].start).toISOString()).toBe('2026-12-16T08:00:00.000Z')
    expect(data.lessons[1].type).toBe('Examen')
    expect(preview(parseICS(calendar), data).duplicates).toBe(2)
    data.lessons[1].preparation = 80
    const changes = calendar
      .replace('B12', 'F21')
      .replace('T090000', 'T093000')
      .replace('SUMMARY:Partiel', 'STATUS:CANCELLED\nSUMMARY:Partiel')
    const result = preview(parseICS(changes), data)
    expect(result.changes).toHaveLength(2)
    expect(result.changes[0].detail).toContain('Salle B12 → F21')
    expect(result.changes[0].detail).toContain('Début')
    expect(result.patch.lessons![1]).toMatchObject({ cancelled: true, preparation: 80 })
    const match = preview(
      parseICS(
        'BEGIN:VCALENDAR\nMETHOD:CANCEL\nBEGIN:VEVENT\nUID:exemple-atelier@companion.local\nEND:VEVENT\nEND:VCALENDAR',
      ),
      data,
    )
    expect(match.patch.lessons![0].cancelled).toBe(true)
  })
  it('expands recurrence with EXDATE, refuses unbounded recurrence and all-day events', () => {
    const daily = calendar.replace(
      'LOCATION:B12',
      'RRULE:FREQ=DAILY;COUNT=3\nEXDATE;TZID=Europe/Paris:20261217T090000',
    )
    const batch = parseICS(daily)
    expect(batch.rows).toHaveLength(3)
    expect(batch.issues).toEqual([])
    expect(parseICS(daily.replace(';COUNT=3', '')).issues[0]?.reason).toContain('longue')
    expect(
      parseICS(calendar.replace(';TZID=Europe/Paris:20261216T090000', ';VALUE=DATE:20261216')).issues,
    ).toHaveLength(1)
    expect(preview(parseICS('malformed'), blank).patch).toEqual({})
  })
  it('round-trips an exported lesson safely without creating duplicates', () => {
    const data = { ...blank, ...preview(parseICS(calendar), blank).patch }
    data.lessons[0].subject = 'Aéronautique, vol ; A'
    const exported = exportICS(data.lessons)
    expect(exported).toContain('BEGIN:VCALENDAR')
    const result = preview(parseICS(exported), data)
    expect(result.issues).toEqual([])
    expect(result.duplicates).toBe(2)
    data.lessons[0].subject = 'X\r\nEND:VEVENT'
    expect(exportICS(data.lessons).split('\r\nEND:VEVENT')).toHaveLength(3)
  })
})
