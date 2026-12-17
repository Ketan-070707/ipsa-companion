import { checkRules } from './grades'
import { z } from 'zod'
import { validAttachment } from './lifeTools'
import { widgets } from './data'
import type { Data, Attachment } from './model'
// Avoid Zod's dynamic Function probe under the app's strict script policy.
z.config({ jitless: true })

const str = z.string().max(8000),
  id = str.min(1),
  date = z.iso.date(),
  time = z.iso.datetime({ local: true }),
  opt = time.or(z.literal('')).optional(),
  num = z.number().nonnegative(),
  positive = z.number().positive(),
  score = num.max(20),
  flag = z.boolean()
const attachment = z.custom<Attachment>(validAttachment)
const check = z.array(z.object({ title: str, done: flag }))
const page = z.enum([
  'home',
  'grades',
  'simulator',
  'stats',
  'calendar',
  'exams',
  'import',
  'tasks',
  'attendance',
  'travel',
  'assistant',
  'notifications',
  'settings',
])
const snapshot = z.object({ date: time, rows: z.array(z.array(z.string().max(500)).max(32)).max(3001) })
const plan = {
  reminder: num.optional(),
  weight: positive.optional(),
  preparation: num.max(100).optional(),
  chapters: check.optional(),
  goal: str.optional(),
  link: str.refine((s) => !s || /^https?:\/\//i.test(s)).optional(),
  revision: opt,
}
const schema = z.object({
  profile: z.object({
    name: str,
    year: str,
    campus: str,
    td: str,
    tp: str,
    semester: id,
    goal: score,
    holiday: date.or(z.literal('')),
    filter: flag.optional(),
  }),
  demo: flag,
  moodleEnabled: flag.optional(),
  auriga: z.object({ grades: snapshot, attendance: snapshot, exams: snapshot }).partial().optional(),
  dark: flag,
  native: flag,
  muted: z.array(page),
  frequency: num,
  revisionMinutes: num,
  grades: z.array(
    z.object({ id, subject: id, semester: id, ue: str, weight: positive, score, type: str, date }),
  ),
  subjects: z.array(
    z.object({
      subject: id,
      semester: id,
      ue: id,
      weight: positive,
      ects: positive,
      remaining: num.optional(),
      excluded: flag.optional(),
    }),
  ),
  rules: z
    .object({
      semester: id,
      source: str,
      reference: attachment.optional(),
      subjectMin: score.optional(),
      unitMin: score.optional(),
      gradeMin: score.optional(),
      semesterMin: score.optional(),
      credits: num.optional(),
      compensation: z.enum(['none', 'unit', 'semester']),
      resit: z.enum(['none', 'best', 'latest']),
    })
    .optional(),
  examPlans: z.array(z.object({ id, ...plan })).optional(),
  lessons: z.array(
    z
      .object({
        id,
        subject: id,
        start: time,
        end: time,
        room: str,
        teacher: str,
        type: str,
        group: str,
        campus: str,
        cancelled: flag.optional(),
        ...plan,
      })
      .refine((l) => Date.parse(l.end) > Date.parse(l.start)),
  ),
  tasks: z.array(
    z.object({
      id,
      title: id,
      subject: str,
      kind: str,
      priority: z.enum(['Haute', 'Normale', 'Basse']),
      status: z.enum(['À faire', 'En cours', 'Terminé']),
      deadline: time,
      reminder: opt,
      subtasks: check,
      attachments: z.array(attachment),
    }),
  ),
  absences: z.array(
    z.object({
      id,
      subject: id,
      date,
      duration: positive,
      status: z.enum(['Justifiée', 'Non justifiée', 'Retard']),
      reminder: opt,
      attachments: z.array(attachment),
    }),
  ),
  absenceLimit: num.optional(),
  routes: z.array(z.object({ id, name: id, duration: positive, margin: num, legs: str, reminder: flag })),
  notices: z.array(z.object({ id, title: str, detail: str, date: time, page, read: flag })),
  history: z.array(z.object({ date: time, source: str, changes: z.array(str) })).optional(),
  widgets: z
    .array(z.object({ id: id.refine((v) => Object.hasOwn(widgets, v)), hidden: flag, wide: flag }))
    .length(Object.keys(widgets).length),
})
export function validate(input: unknown): Data {
  const data = schema.parse(input)
  for (const rows of [data.tasks, data.grades, data.absences, data.lessons, data.examPlans ?? [], data.routes, data.widgets])
    if (new Set(rows.map((r) => r.id)).size !== rows.length) throw Error('ID dupliqué')
  if (
    new Set(data.subjects.map((s) => JSON.stringify([s.semester, s.subject]))).size !== data.subjects.length
  )
    throw Error('Matière dupliquée')
  if (data.rules) checkRules(data.rules, data.rules.semester)
  const units = new Map<string, number>()
  for (const s of data.subjects) {
    const k = JSON.stringify([s.semester, s.ue])
    if (units.has(k) && units.get(k) !== s.ects) throw Error('ECTS incompatibles')
    units.set(k, s.ects)
  }
  data.native = false
  return data
}
export function backup(d: Data) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' }))
  a.download = 'companion-' + new Date().toISOString().slice(0, 10) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
