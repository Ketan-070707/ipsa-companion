import { localDate, type Data, type Page, type Lesson } from './model'
import { summary } from './grades'
import { departure } from './lifeTools'
export const widgets: Record<string, string> = {
  next: 'Prochain cours',
  average: 'Moyenne générale',
  today: 'Ma journée',
  todo: 'Mes tâches',
  recent: 'Dernières notes',
  exams: 'Prochains partiels',
  focus: 'Objectifs par matière',
  overview: 'Mon semestre',
  alerts: 'Notifications récentes',
}
export function empty(): Data {
  return {
    demo: false,
    dark: false,
    profile: {
      name: '',
      year: 'Aéro 2',
      campus: 'Ivry',
      td: '',
      tp: '',
      semester: 'S1',
      goal: 14,
      holiday: '',
    },
    grades: [],
    lessons: [],
    absences: [],
    routes: [],
    tasks: [],
    subjects: [],
    notices: [],
    widgets: Object.keys(widgets).map((id) => ({ id, hidden: false, wide: false })),
    muted: [],
    frequency: 0,
    native: false,
    revisionMinutes: 0,
  }
}
export const shift = (n: number, d = new Date()) => {
  const day = new Date(d)
  day.setDate(day.getDate() + n)
  return localDate(day)
}
export const subjects = [
  'Aérodynamique',
  'Mathématiques',
  'Mécanique du solide',
  'Anglais',
  'Informatique',
  'Thermodynamique',
]
export function demo(): Data {
  const d = empty()
  d.demo = true
  d.profile = { ...d.profile, name: 'Alex', td: 'B2', tp: 'B2a', goal: 15, holiday: shift(14) }
  const slots = [
    ['08:30', '10:00', 'B.204', 'M. Laurent', 'TD'],
    ['10:15', '11:45', 'Amphi 1', 'S. Faure', 'CM'],
    ['13:30', '15:00', 'Labo 3', 'J. Vidal', 'TP'],
    ['15:15', '16:45', 'A.102', 'R. Smith', 'TD'],
  ]
  for (let i = -5; i < 10; i++) {
    slots.forEach(([a, b, room, teacher, type], j) => {
      const sub = subjects[(j + Math.abs(i)) % 6]
      d.lessons.push({
        id: 'c' + i + j,
        subject: sub,
        start: shift(i) + 'T' + a,
        end: shift(i) + 'T' + b,
        room,
        teacher,
        type,
        group: type === 'TP' ? 'B2a' : 'B2',
        campus: 'Ivry',
      })
    })
  }
  for (const n of [2, 5, 8])
    d.lessons.push({
      ...d.lessons[0],
      id: 'e' + n,
      subject: subjects[n % 4],
      start: shift(n) + 'T17:00',
      end: shift(n) + 'T18:30',
      type: 'Examen',
      weight: 3,
      preparation: n === 2 ? 65 : 20,
      chapters: [
        { title: 'Relire les fiches', done: n === 2 },
        { title: 'Annales', done: false },
      ],
    })
  d.grades = [11, 15, 12, 16, 14, 16, 11, 17, 14, 18, 13, 17].map((score, i) => ({
    id: 'g' + i,
    score,
    subject: subjects[i % 6],
    semester: 'S1',
    ue: i % 6 < 3 ? 'Sciences' : 'Applications',
    type: ['DS', 'TP', 'Partiel'][i % 3],
    date: shift(i * 4 - 45),
    weight: i < 6 ? 1 : 2,
  }))
  d.tasks = [
    'Finaliser le compte rendu de TP',
    'Réviser les intégrales',
    'Préparer la présentation',
    'Rendre le projet Python',
    'Relire le cours de mécanique',
  ].map((title, i) => ({
    title,
    kind: i ? 'Devoir' : 'Compte rendu de TP',
    id: 't' + i,
    subject: subjects[[0, 1, 3, 4, 2][i]],
    deadline: shift([0, 1, 3, 5, 0][i]) + 'T19:00',
    priority: i === 0 ? 'Haute' : 'Normale',
    status: i === 4 ? 'Terminé' : 'À faire',
    subtasks: [],
    attachments: [],
  }))
  d.absences = [
    { id: 'a', date: shift(-1), subject: subjects[1], duration: 90, status: 'Justifiée', attachments: [] },
  ]
  d.notices = [
    {
      id: 'initial',
      title: 'Nouvelle note',
      detail: 'Thermodynamique · 17/20',
      date: new Date().toISOString(),
      read: false,
      page: 'grades',
    },
  ]
  d.revisionMinutes = 140
  return d
}
export const sorted = (ls: Lesson[]) =>
  ls.filter((l) => !l.cancelled).sort((a, b) => a.start.localeCompare(b.start))
export function changes(old: Data, d: Data, now = Date.now()) {
  const additions: Data['notices'] = []
  const push = (page: Page, title: string, detail: string, id = crypto.randomUUID() as string) => {
    if (!d.muted.includes(page) && !d.notices.some((n) => n.id === id))
      additions.push({ id, title, detail, page, date: new Date(now).toISOString(), read: false })
  }
  for (const key of ['grades', 'attendance', 'exams'] as const) {
    const snapshot = d.auriga?.[key]
    if (
      snapshot &&
      snapshot !== old.auriga?.[key] &&
      JSON.stringify(snapshot.rows.slice(1)) !== JSON.stringify(old.auriga?.[key]?.rows.slice(1))
    )
      push(
        key,
        'Auriga · ' + { grades: 'Notes', attendance: 'Absences', exams: 'Partiels' }[key],
        'Le relevé a changé.',
      )
  }
  const due = (
    stamp: string | undefined,
    minutes: number,
    tag: string,
    page: Page,
    title: string,
    detail: string,
  ) => {
    if (!stamp) return
    const gap = Date.parse(stamp) - now
    if (gap <= minutes * 60000 && gap >= -3600000) push(page, title, detail, tag + stamp + minutes)
  }
  if (d.grades !== old.grades) {
    const prev = new Map(old.grades.map((g) => [g.id, g]))
    for (const g of d.grades) {
      const p = prev.get(g.id)
      if (!p || JSON.stringify(g) !== JSON.stringify(p))
        push('grades', p ? 'Note modifiée' : 'Nouvelle note', g.subject + ' · ' + g.score + '/20')
    }
  }
  if (d.grades !== old.grades || d.subjects !== old.subjects) {
    if ((summary(d).average ?? 21) < d.profile.goal && (summary(old).average ?? 21) >= d.profile.goal)
      push('simulator', 'Moyenne sous l’objectif', d.profile.goal + '/20')
  }
  const before = new Map(old.lessons.map((l) => [l.id, l]))
  for (const l of d.lessons) {
    const p = before.get(l.id)
    if (p && p !== l) {
      if (!p.cancelled && l.cancelled)
        push('calendar', 'Cours annulé', l.subject + ' · ' + l.start.replace('T', ' '))
      if (p.room !== l.room)
        push('calendar', 'Changement de salle', l.subject + ' · ' + p.room + ' → ' + l.room)
      if (p.start !== l.start || p.end !== l.end)
        push('calendar', 'Horaire modifié', l.subject + ' · ' + l.start.replace('T', ' '))
    }
    if (l.cancelled) continue
    if (l.type === 'Examen' && Date.parse(l.start) >= now)
      due(l.start, 1440, 'exam' + l.id, 'exams', 'Partiel imminent', l.subject)
    if (l.reminder != null && Date.parse(l.start) > now - 60000)
      due(l.start, l.reminder, 'course' + l.id, 'calendar', 'Rappel de cours', l.subject + ' · ' + l.room)
  }
  for (const t of d.tasks)
    if (t.status !== 'Terminé' && Date.parse(t.deadline) > now - 3600000)
      due(t.reminder || t.deadline, t.reminder ? 0 : 60, 'task' + t.id, 'tasks', t.kind + ' à venir', t.title)
  const hours = (d: Data) => d.absences.reduce((s, a) => s + a.duration, 0) / 60
  for (const a of d.absences) {
    if (old.absences !== d.absences && !old.absences.some((b) => b.id === a.id))
      push('attendance', 'Absence enregistrée', a.subject + ' · ' + a.status)
    if (a.status !== 'Justifiée')
      due(a.reminder, 0, 'absence' + a.id, 'attendance', 'Justificatif à transmettre', a.subject)
  }
  if (
    d.absenceLimit != null &&
    hours(d) > d.absenceLimit &&
    (old.absenceLimit == null || hours(old) <= old.absenceLimit)
  )
    push('attendance', 'Seuil d’absences dépassé', d.absenceLimit + ' h')
  for (const route of d.routes)
    if (route.reminder) {
      const trip = departure(d.lessons, route, new Date(now))
      if (trip && +trip.leave >= now)
        due(
          trip.leave.toISOString(),
          10,
          'trip' + route.id,
          'travel',
          'Départ dans moins de 10 min',
          route.name,
        )
    }
  return additions
}
