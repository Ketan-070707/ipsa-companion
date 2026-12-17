import { expect, test } from 'vitest'
import { parseAurigaExams } from '../frontend/aurigaExams'

const header = ['Unité pédagogique', 'Salle', 'Durée', "Type d'activité.Code", 'Début', 'Fin']
const exam = ['Mécanique', 'A10', '1h', 'PAR', '01/01/2027 10:00', '01/01/2027 11:00']

test('only exact PAR rows are exams when a code column exists', () => {
  const rows = [
    header,
    exam,
    ...['TD', '', 'par', 'PAR2', 'PARTIEL'].map((code) => [...exam.slice(0, 3), code, '', '']),
  ]
  const original = JSON.stringify(rows)
  const { exams, rejected } = parseAurigaExams(rows)
  expect(rejected).toBe(0)
  expect(exams).toEqual([
    {
      id: expect.stringMatching(/^auriga-exam:/),
      subject: 'Mécanique',
      type: 'Examen',
      start: '2027-01-01T10:00',
      end: '2027-01-01T11:00',
      room: 'A10',
      teacher: '',
      campus: '',
      group: '',
      cancelled: false,
    },
  ])
  expect(JSON.stringify(rows)).toBe(original)
})

test('French weekdays, nonbreaking spaces, short end time and cancellation', () => {
  const result = parseAurigaExams([
    ['Type d’activité.Code', 'Début', 'Fin', 'Unité pédagogique', 'Groupe', 'Intervenant', 'Site', 'État'],
    ['PAR', 'mer. 03/02/2027 à 9h15', '11 h 45', '  Analyse   II ', 'G2', 'M. Test', 'Site A', 'Annulée'],
    ['PAR', 'mardi 2 février 2027, 08:00:00', '09:30:00', 'Anglais', '', '', '', 'Non annulé'],
  ])
  expect(result.rejected).toBe(0)
  expect(result.exams).toMatchObject([
    { subject: 'Anglais', start: '2027-02-02T08:00', end: '2027-02-02T09:30', cancelled: false },
    {
      subject: 'Analyse II',
      start: '2027-02-03T09:15',
      end: '2027-02-03T11:45',
      group: 'G2',
      teacher: 'M. Test',
      campus: 'Site A',
      cancelled: true,
    },
  ])
})

test('generic exam tables accept explicit dates, time ranges or an explicit duration', () => {
  for (const [head, row] of [
    [
      ['Partiel', 'Date', 'Heure début', 'Heure fin'],
      ['Analyse', '3/4/2027', '8h', '9h30'],
    ],
    [
      ['Épreuve', 'Date de l’épreuve', 'Horaires'],
      ['Analyse', '03.04.2027', 'de 08:00 à 09:30'],
    ],
    [
      ['Intitulé de l’examen', 'Début', 'Durée'],
      ['Analyse', '2027-04-03T08:00:00', '1h30'],
    ],
    [
      ['Examen', 'Date et heure de début', 'Durée'],
      ['Analyse', '03-04-2027 08:00', '90 min'],
    ],
    [
      ['Matière', 'Date du partiel'],
      ['Analyse', 'samedi 03/04/2027 8h00 – 9h30'],
    ],
  ]) {
    const result = parseAurigaExams([head, row])
    expect(result.rejected, head.join(' ')).toBe(0)
    expect(result.exams).toMatchObject([
      { subject: 'Analyse', start: '2027-04-03T08:00', end: '2027-04-03T09:30' },
    ])
  }
})

test('no assumed day, year or duration and no silent rollover of invalid dates', () => {
  const bad = [
    ['Test', '31/11/2026 10:00', '12:00'],
    ['Test', '10:00', '12:00'],
    ['Test', '29/02/2027 10:00', '12:00'],
    ['Test', '01/02 10:00', '12:00'],
    ['Test', '03/02/2027 24:00', '12:00'],
    ['Test', '03/02/2027 09:99', '12:00'],
    ['Test', '03/02/2027 09:00', ''],
    ['Test', '03/02/2027 09:00', '09:00'],
    ['Test', '03/02/2027 09:00', '08:00'],
    ['Test', '03/02/2027 09:00', '01/02/2027 10:00'],
    ['Test', '03/02/2027', '12:00'],
    ['', '03/02/2027 10:00', '12:00'],
  ]
  expect(parseAurigaExams([['Examen', 'Début', 'Fin'], ...bad])).toEqual({ exams: [], rejected: bad.length })
  expect(parseAurigaExams([])).toEqual({ exams: [], rejected: 0 })
  expect(
    parseAurigaExams([
      ['Matière', 'Début', 'Fin'],
      ['Cours', '01/01/2027 10:00', '12:00'],
    ]).exams,
  ).toEqual([])
  expect(
    parseAurigaExams([
      ['Examen', 'Début', 'Fin'],
      ['Test', '29/02/2028 10:00', '11:30'],
    ]).rejected,
  ).toBe(0)
})

test('multiroom rows coalesce only within the same normalized session', () => {
  const original = parseAurigaExams([header, exam]).exams[0]
  const otherRoom = [' MECANIQUE ', 'A2', '', 'PAR', '1/1/2027 10h', '11:00']
  const rows = [header, exam, otherRoom, exam, ['Anglais', ...exam.slice(1)]]
  const result = parseAurigaExams(rows)
  expect(result.rejected).toBe(0)
  expect(result.exams).toHaveLength(2)
  expect(result.exams.find((e) => e.id === original.id)?.room).toBe('A2 / A10')
  expect(parseAurigaExams([header, otherRoom]).exams[0].id).toBe(original.id)
  const groups = parseAurigaExams([
    [...header, 'Groupe'],
    [...exam, 'TD1'],
    [...otherRoom, 'TD2'],
  ])
  expect(new Set(groups.exams.map((e) => e.id)).size).toBe(2)
})

test('invalid durations never replace a missing end, explicit end wins', () => {
  const result = parseAurigaExams([
    ['Examen', 'Date', 'Début', 'Fin', 'Durée'],
    ['Algèbre', '01/01/2027', '08:00', '09:30', '2h'],
    ['Optique', '01/01/2027', '08:00', '', '1:'],
    ['Thermique', '01/01/2027', '08:00', '', '1h60'],
    ['Transferts', '01/01/2027', '08:00', '', '120'],
    ['Thermique', '01/01/2027', '08:00', 'erreur', '1h30'],
  ])
  expect(result.rejected).toBe(4)
  expect(result.exams).toMatchObject([{ subject: 'Algèbre', end: '2027-01-01T09:30' }])
})

test('explicit IDs survive schedule changes and preserve parallel sessions', () => {
  const head = ['ID séance', 'Examen', 'Date', 'Début', 'Fin', 'Annulé']
  const row = ['E-1', 'Calcul', '03/02/2027', '09:30', '11:00', 'Non']
  const result = parseAurigaExams([head, row, ['E-2', ...row.slice(1)]])
  expect(result.rejected).toBe(0)
  expect(new Set(result.exams.map((e) => e.id)).size).toBe(2)
  const moved = ['E-1', 'Calcul', '03/02/2027', '10:30', '12:00', 'Oui']
  expect(parseAurigaExams([head, moved]).exams[0]).toMatchObject({ id: result.exams[0].id, cancelled: true })
  expect(parseAurigaExams([head, row, moved])).toEqual({ exams: [], rejected: 2 })
})
