import { expect, test } from 'vitest'
import type { Grade } from '../frontend/model'
import { aurigaId, examWeight, matchSubject, preset, updateLinkedGrades } from '../frontend/grades'
test('Pondération des évaluations et nomenclature', () => {
  expect(
    ['Partiel', 'DS', 'Devoir sur table', 'TP / CC', 'CC', 'Contrôle continu', 'Projet'].map(examWeight),
  ).toEqual([3, 2, 2, 1, 1, 1, undefined])
  expect(matchSubject(['', '', 'Aéronautique I'])?.subject).toBe('Aéronautique 1')
  expect(matchSubject(['', '', 'Pratique de la programmation en Python 1'])?.weight).toBe(16)
  for (const ue of new Set(preset().map((s) => s.ue)))
    expect(
      preset()
        .filter((s) => s.ue === ue && !s.excluded)
        .reduce((a, s) => a + s.weight, 0),
    ).toBe(100)
})

test('invalid Auriga dates do not enter the linked gradebook', () => {
  const subjects = preset()
  const subject = subjects[0]
  const row = (label: string, date: string, score = '15') =>
    ['A2', 'Ma211', label, 'DS', score, '20', '14', '6', date]
  const linked = row('DS 1', '10/10/2026')
  const grade: Grade = {
    id: aurigaId(linked), score: 15, weight: 2, date: '2026-10-10', type: 'DS',
    subject: subject.subject, ue: subject.ue, semester: 'S1',
  }
  const invalid = row('DS 2', '31/11/2026')
  const valid = row('DS 3', '30/11/2026 10:00')
  const updates = updateLinkedGrades(
    { grades: [grade], subjects },
    [[], row('DS 1', '10/10/2026', '16'), invalid, valid],
  )
  expect(updates.map(({ score, date }) => ({ score, date }))).toEqual([
    { score: 16, date: '2026-10-10' },
    { score: 15, date: '2026-11-30' },
  ])
})
