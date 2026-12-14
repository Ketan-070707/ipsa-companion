import { describe, expect, it } from 'vitest'
import {
  absenceCsv,
  attendance,
  byDeadline,
  calendarDays,
  departure,
  formatDuration,
  parseLimit,
  validAttachment,
} from '../frontend/lifeTools'
import { type Lesson, type Task, type Absence, type Route } from '../frontend/model'

const day = '2026-03-19'
const now = new Date(day + 'T12:00')
function lesson(start: string, end: string, cancelled = false): Lesson {
  return {
    id: start,
    subject: 'Mécanique',
    start: day + 'T' + start,
    end: day + 'T' + end,
    room: '',
    teacher: '',
    type: 'CM',
    group: '',
    campus: '',
    cancelled,
  }
}
function absence(duration = 30, status: Absence['status'] = 'Non justifiée'): Absence {
  return { id: 'a', subject: 'Mécanique', status, date: day, duration, attachments: [] }
}

describe('Présence estimée', () => {
  it('inclut les retards, exclut les annulations et les cours futurs ou en cours', () => {
    const rows = [absence(15, 'Retard'), absence(10), absence(5, 'Justifiée')]
    const lessons = [
      lesson('07:00', '08:00', true),
      lesson('08:00', '10:00'),
      lesson('11:00', '13:00'),
      lesson('16:00', '17:00'),
    ]
    expect(attendance(rows, lessons, now)).toEqual({ missed: 30, taught: 120, rate: 75 })
  })
  it('ne compte qu’une fois les plages superposées, même dans le désordre', () => {
    const lessons = [lesson('09:30', '10:30'), lesson('08:00', '10:00'), lesson('08:00', '10:00')]
    expect(attendance([absence(30)], lessons, now)).toEqual({ missed: 30, taught: 150, rate: 80 })
    expect(attendance([], lessons, now).rate).toEqual(100)
  })
  it('ne présente pas de pourcentage avec un planning lacunaire', () => {
    expect(attendance([], [], now).rate).toBeNull()
    expect(attendance([absence(75)], [lesson('08:00', '09:00')], now).rate).toBeNull()
    expect(
      attendance([{ ...absence(), date: '2026-03-18' }], [lesson('08:00', '10:00')], now).rate,
    ).toBeNull()
    expect(attendance([{ ...absence(), date: '2026-03-20' }], [], now).missed).toBe(0)
  })
  it('distingue assiduité nulle et données insuffisantes', () => {
    expect(attendance([absence(60)], [lesson('08:00', '09:00')], now).rate).toBe(0)
  })
  it('formate les durées, vérifie les seuils personnels en heures', () => {
    expect([0, 5, 60, 125].map(formatDuration)).toEqual(['0 min', '5 min', '1 h', '2 h 05'])
    expect(parseLimit(' 10,50 ')).toBe(10.5)
    expect(parseLimit('10.5')).toBe(10.5)
    for (const bad of ['', 'NaN', '1.0001', 'e', '0', '-0,5', '8761', 'Infinity'])
      expect(parseLimit(bad)).toBeNull()
  })
  it('exporte du CSV avec séparateurs échappés, sans formule ni pièce jointe', () => {
    const csv = absenceCsv([
      { ...absence(), subject: '\t=1;"x"', attachments: [{ name: 'secret.txt', url: 'confidentiel' }] },
    ])
    expect(csv).toContain(`"' =1;""x"""`)
    expect(csv).not.toContain('secret')
    expect(csv).not.toContain('confidentiel')
  })
})

describe('Trajets', () => {
  const route: Route = { id: '1', name: 'Maison', legs: '', duration: 90, margin: 15, reminder: true }
  it('déduit la durée et la marge du premier cours à venir non annulé', () => {
    const l = [
      lesson('17:00', '18:00'),
      lesson('13:00', '14:00', true),
      lesson('15:00', '16:00'),
      lesson('10:00', '11:00'),
    ]
    const plan = departure(l, route, now)
    expect(plan?.lesson.id).toBe('15:00')
    expect(plan?.leave).toEqual(new Date(day + 'T13:15'))
    expect(l[0].id).toBe('17:00')
    expect(departure([l[3]], route, now)).toBeNull()
  })
  it('autorise un départ la veille', () => {
    expect(departure([lesson('00:30', '05:00')], route, new Date('2026-03-18T18:00'))?.leave).toEqual(
      new Date('2026-03-18T22:45'),
    )
  })
})

describe('Tâches et fichiers', () => {
  it('affiche les semaines de lundi à dimanche, dont le 29 février', () => {
    const dates = calendarDays('2024-02-20')
    expect(dates[0]).toBe('2024-01-29')
    expect(dates.at(-1)).toBe('2024-03-03')
    expect(dates).toContain('2024-02-29')
  })
  it('regroupe les tâches terminées en fin de liste', () => {
    const rows = [
      { deadline: '2026-03-20', status: 'En cours' },
      { deadline: '2026-03-18', status: 'Terminé' },
      { deadline: '2026-03-19', status: 'À faire' },
    ] as Task[]
    expect(rows.sort(byDeadline).map((t) => t.status)).toEqual(['À faire', 'En cours', 'Terminé'])
  })
  it('autorise uniquement les formats locaux attendus et les noms sans chemin', () => {
    const file = { name: 'reçu.pdf', url: 'data:application/pdf;base64,JVBERg==' }
    expect(validAttachment(file)).toBe(true)
    for (const bad of [
      'data:text/html;base64,QQ==',
      'https://exemple.fr',
      'data:application/pdf;base64,A=%=',
      'javascript:1',
    ]) {
      expect(validAttachment({ ...file, url: bad })).toBe(false)
    }
    expect(validAttachment({ ...file, name: '../f.pdf' })).toBe(false)
    expect(validAttachment({ ...file, name: 'f.png' })).toBe(false)
    expect(validAttachment({ ...file, name: 'reçu.pdf.exe' })).toBe(false)
    expect(validAttachment({ ...file, url: 'data:application/pdf;base64,' + 'A'.repeat(2800000) })).toBe(
      false,
    )
  })
})
