import { it, expect } from 'vitest'
import { demo, empty, changes } from '../frontend/data'
import { validate } from '../frontend/backup'
import { answer } from '../frontend/Assistant'
import { preset } from '../frontend/grades'
it('sauvegarde JSON, profil démo et maquette Aéro 2', () => {
  const d = { ...demo(), subjects: preset() }
  expect(validate(JSON.parse(JSON.stringify(d)))).toEqual(d)
  expect(validate(empty())).toEqual(empty())
  expect(() => validate({ ...d, grades: [d.grades[0], d.grades[0]] })).toThrow()
  expect(() =>
    validate({
      ...d,
      tasks: [{ ...d.tasks[0], attachments: [{ name: 'bad.html', url: 'javascript:void(0)' }] }],
    }),
  ).toThrow()
  expect(() => validate({ ...d, lessons: [{ ...d.lessons[0], link: 'javascript:bad' }] })).toThrow()
})
it('changements de notes, de cours et désactivation', () => {
  const d = demo(),
    l = d.lessons[0],
    g = d.grades[0]
  d.profile.goal = 14
  const updates = changes(d, {
    ...d,
    lessons: [{ ...l, room: 'Z', cancelled: true, start: l.end }],
    grades: [{ ...g, score: 1 }],
  })
  expect(updates.map((a) => a.title)).toEqual(
    expect.arrayContaining([
      'Changement de salle',
      'Horaire modifié',
      'Cours annulé',
      'Note modifiée',
      'Moyenne sous l’objectif',
    ]),
  )
  expect(changes(d, { ...d, muted: ['grades', 'simulator', 'exams', 'tasks'], grades: [] })).toEqual([])
})
it('rappels sans doublons, absence et seuil', () => {
  const d = demo(),
    a = d.absences[0]
  const v = {
    ...d,
    absenceLimit: 1,
    tasks: [{ ...d.tasks[0], deadline: new Date(Date.now() + 300000).toISOString() }],
    absences: [{ ...a, id: 'b' }],
  }
  const notices = changes(empty(), v)
  expect(notices.map((n) => n.title)).toEqual(
    expect.arrayContaining(['Absence enregistrée', 'Seuil d’absences dépassé', 'Compte rendu de TP à venir']),
  )
  expect(changes(v, { ...v, notices })).toEqual([])
})
it('assistant déterministe et sans données', () => {
  expect(answer(empty(), 'mes devoirs')).toContain('Aucune')
  expect(answer(demo(), 'combien en anglais pour atteindre 15')).toContain('Anglais')
  expect(answer(demo(), 'quels cours demain')).toContain('08:30')
})
