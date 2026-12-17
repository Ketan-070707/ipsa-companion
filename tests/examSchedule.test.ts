import { expect, test, vi } from 'vitest'
import { backup, validate } from '../frontend/backup'
import { empty } from '../frontend/data'
import { fromAuriga, saveExamPlan, scheduled } from '../frontend/examSchedule'
import { parseICS } from '../frontend/imports'
import type { Data, Lesson } from '../frontend/model'

const start = '2027-01-21T09:00'
const end = '2027-01-21T11:00'
const portal = (subject = 'Mécanique', room = 'A12') => ({
  exams: {
    date: '2027-01-15T12:00:00.000Z',
    rows: [
      ['Unité pédagogique', 'Salle', 'Type d’activité.Code', 'Début', 'Fin'],
      [subject, room, 'PAR', '21/01/2027 09:00', '11:00'],
    ],
  },
})
const local = (id: string, subject: string): Lesson => ({
  id,
  subject,
  start,
  end,
  room: 'B14',
  type: 'Examen',
  campus: '',
  teacher: '',
  group: '',
  chapters: [{ title: 'Annales', done: true }],
})
const preparation = {
  preparation: 65,
  weight: 3,
  reminder: 90,
  chapters: [
    { title: 'Cinématique', done: true },
    { title: 'Dynamique', done: false },
  ],
  goal: 'Faire deux sujets',
  revision: '2027-01-19T18:00',
  link: 'https://example.org/revisions',
}

test.each([
  ['ics:["examen-fictif",""]', 'EXAMEN - MECANIQUE'],
  ['manual-01', 'Mécanique (partiel)'],
])('un examen local équivalent reste unique et conserve sa préparation · %s', (id, label) => {
  const lesson = local(id, label)
  const data = { ...empty(), lessons: [lesson], auriga: portal() }
  const result = scheduled(data)
  expect(result.lessons).toEqual([lesson])
  expect(fromAuriga(result.lessons[0])).toBe(false)
  expect(scheduled(result).lessons).toEqual([lesson])
})

test('des matières distinctes ou un TD au même horaire ne masquent pas le partiel', () => {
  const lessons = [
    local('manual-02', 'Thermodynamique'),
    { ...local('ics:["td",""]', 'Mécanique'), type: 'TD' },
  ]
  const data = { ...empty(), lessons, auriga: portal() }
  const original = JSON.stringify(data)
  const result = scheduled(data)
  expect(result.lessons).toHaveLength(3)
  expect(result.lessons.filter(fromAuriga)).toMatchObject([
    { subject: 'Mécanique', type: 'Examen', room: 'A12', start, end },
  ])
  expect(scheduled(result).lessons).toEqual(result.lessons)
  expect(JSON.stringify(data)).toBe(original)
})

function prepared(): Data {
  const data = { ...empty(), auriga: portal() }
  const [exam] = scheduled(data).lessons
  return { ...data, ...saveExamPlan(data, { ...exam, ...preparation }) }
}

test('un créneau annulé ou appartenant à un autre groupe ne masque pas une épreuve active', () => {
  const auriga = portal()
  auriga.exams.rows[0].push('Groupe')
  auriga.exams.rows[1].push('A')
  for (const change of [{ cancelled: true }, { group: 'B' }]) {
    const data = { ...empty(), auriga, lessons: [{ ...local('existant', 'Mécanique'), ...change }] }
    expect(scheduled(data).lessons).toHaveLength(2)
    expect(scheduled({ ...scheduled(data), auriga: undefined }).lessons).toEqual(data.lessons)
  }
})

test('une nouvelle entrée ICS équivalente reprend les révisions déjà définies', () => {
  const entry = local('ics:entry', 'Mécanique')
  delete entry.chapters
  const data = { ...prepared(), lessons: [entry] }
  expect(scheduled(data).lessons).toEqual([{ ...entry, ...preparation }])
  expect(data.lessons[0].goal).toBeUndefined()
})

test('ICS reconnaît les intitulés de partiel avant le groupe TD et respecte le mot « par »', () => {
  const rows = ['Partiel - TD A', 'Examens de mécanique', 'Cours par projet'].map((subject, i) =>
    [
      'BEGIN:VEVENT',
      'UID:synthetic' + i,
      'SUMMARY:' + subject,
      'DTSTART:20990401T100000',
      'DTEND:20990401T110000',
      'END:VEVENT',
    ].join('\r\n'),
  )
  const batch = parseICS(['BEGIN:VCALENDAR', 'VERSION:2.0', ...rows, 'END:VCALENDAR', ''].join('\r\n'))
  expect(batch.issues).toEqual([])
  expect(batch.rows.map((row) => row.kind === 'lessons' && row.value.type)).toEqual([
    'Examen',
    'Examen',
    'Cours',
  ])
})

test('changer de salle actualise le planning sans réinitialiser les révisions', () => {
  const data = prepared()
  const [before] = scheduled(data).lessons
  expect(data.examPlans).toEqual([{ id: before.id, ...preparation }])
  const changed = { ...data, auriga: portal('Mécanique', 'C42') }
  const [after] = scheduled(changed).lessons
  expect(after).toEqual({ ...before, room: 'C42' })
  expect(after).toMatchObject(preparation)
  const patch = saveExamPlan(changed, { ...after, preparation: 100 })
  expect(patch.examPlans).toHaveLength(1)
  expect(scheduled({ ...changed, ...patch }).lessons[0].preparation).toBe(100)
  expect(data.lessons).toEqual([])
})

test('le nouveau relevé remplace la projection sans transférer un objectif à une autre épreuve', () => {
  const personal = local('manual-03', 'Anglais')
  const data = { ...prepared(), lessons: [personal] }
  expect(scheduled(data).lessons.map((l) => l.subject)).toEqual(['Anglais', 'Mécanique'])
  const changed = { ...data, auriga: portal('Analyse') }
  const next = scheduled(changed)
  expect(next.lessons.map((l) => l.subject)).toEqual(['Anglais', 'Analyse'])
  expect(next.lessons[1].preparation).toBeUndefined()
  const removed = { ...data, auriga: undefined }
  expect(scheduled(removed).lessons).toEqual([personal])
  expect(scheduled({ ...removed, auriga: portal() }).lessons[1]).toMatchObject(preparation)
})

test('aller-retour de la sauvegarde JSON sans dupliquer les horaires projetés', async () => {
  const data = prepared()
  const link = { href: '', download: '', click: vi.fn() }
  const createURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:synthetic')
  vi.stubGlobal('document', { createElement: () => link })
  vi.useFakeTimers()
  try {
    backup(data)
    expect(link.click).toHaveBeenCalledOnce()
    const blob = createURL.mock.calls[0][0] as Blob
    const restored = validate(JSON.parse(await blob.text()))
    expect(restored.lessons).toEqual([])
    expect(restored.examPlans).toEqual(data.examPlans)
    expect(scheduled(restored).lessons).toEqual(scheduled(data).lessons)
  } finally {
    createURL.mockRestore()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})
