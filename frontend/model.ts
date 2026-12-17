import type { Rules } from './grades'
export type Page =
  | 'home'
  | 'grades'
  | 'simulator'
  | 'stats'
  | 'calendar'
  | 'exams'
  | 'import'
  | 'tasks'
  | 'attendance'
  | 'travel'
  | 'assistant'
  | 'notifications'
  | 'settings'
export type Grade = {
  id: string
  subject: string
  semester: string
  ue: string
  weight: number
  score: number
  type: string
  date: string
}
export type Subject = {
  subject: string
  semester: string
  ue: string
  weight: number
  ects: number
  remaining?: number
  excluded?: boolean
}
export type Lesson = {
  id: string
  subject: string
  start: string
  end: string
  room: string
  teacher: string
  type: string
  group: string
  campus: string
  cancelled?: boolean
  reminder?: number
  weight?: number
  preparation?: number
  chapters?: { title: string; done: boolean }[]
  goal?: string
  link?: string
  revision?: string
}
export type Attachment = { name: string; url: string }
export type ExamPlan = Pick<
  Lesson,
  'id' | 'weight' | 'preparation' | 'chapters' | 'goal' | 'link' | 'revision' | 'reminder'
>
export type Task = {
  id: string
  title: string
  subject: string
  kind: string
  priority: 'Haute' | 'Normale' | 'Basse'
  status: 'À faire' | 'En cours' | 'Terminé'
  deadline: string
  reminder?: string
  subtasks: { title: string; done: boolean }[]
  attachments: Attachment[]
}
export type Absence = {
  id: string
  subject: string
  date: string
  duration: number
  status: 'Justifiée' | 'Non justifiée' | 'Retard'
  reminder?: string
  attachments: Attachment[]
}
export type Route = {
  id: string
  name: string
  duration: number
  margin: number
  legs: string
  reminder: boolean
}
export type Notice = { id: string; title: string; detail: string; date: string; page: Page; read: boolean }
export type Profile = {
  name: string
  year: string
  campus: string
  td: string
  tp: string
  semester: string
  goal: number
  holiday: string
  filter?: boolean
}
export type Data = {
  demo: boolean
  moodleEnabled?: boolean
  auriga?: Partial<Record<'grades' | 'attendance' | 'exams', { date: string; rows: string[][] }>>
  profile: Profile
  grades: Grade[]
  subjects: Subject[]
  rules?: Rules
  lessons: Lesson[]
  examPlans?: ExamPlan[]
  tasks: Task[]
  absences: Absence[]
  routes: Route[]
  absenceLimit?: number
  history?: { date: string; source: string; changes: string[] }[]
  notices: Notice[]
  widgets: { id: string; hidden: boolean; wide: boolean }[]
  dark: boolean
  muted: Page[]
  frequency: number
  native: boolean
  revisionMinutes: number
}
export type Props = {
  page: Page
  data: Data
  save: (patch: Partial<Data>) => void
  go: (page: Page, editing?: string) => void
  editing?: string
  onClose?: () => void
}
export function localDate(d = new Date()) {
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export function uid() {
  return crypto.randomUUID()
}
