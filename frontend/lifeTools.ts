import { localDate, type Absence, type Attachment, type Lesson, type Route, type Task } from './model'

/** Retards et absences justifiées compris. Les plages de cours superposées ne comptent qu'une fois. */
export function attendance(absences: Absence[], lessons: Lesson[], now = new Date()) {
  const today = localDate(now)
  const byDay = new Map<string, number>()
  let taught = 0,
    end = -Infinity
  for (const lesson of [...lessons].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))) {
    const start = Math.max(end, Date.parse(lesson.start))
    const finish = Date.parse(lesson.end)
    if (lesson.cancelled || !(finish > start && finish <= +now)) continue
    const minutes = (finish - start) / 60000
    const day = localDate(new Date(lesson.start))
    taught += minutes
    byDay.set(day, (byDay.get(day) ?? 0) + minutes)
    end = finish
  }
  let missed = 0
  for (const absence of absences) {
    if (absence.date.slice(0, 10) > today) continue
    const day = absence.date.slice(0, 10)
    missed += absence.duration
    byDay.set(day, (byDay.get(day) ?? 0) - absence.duration)
  }
  const incomplete = !taught || [...byDay.values()].some((minutes) => minutes < 0)
  return { taught, missed, rate: incomplete ? null : ((taught - missed) * 100) / taught }
}

export function departure(lessons: Lesson[], route: Route, now = new Date()) {
  const lesson = lessons
    .filter((l) => !l.cancelled && Date.parse(l.start) > +now)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0]
  if (!lesson) return null
  const leave = new Date(Date.parse(lesson.start) - (route.duration + route.margin) * 60000)
  return { lesson, leave }
}

export function formatDuration(minutes: number) {
  const total = Math.round(minutes)
  const h = Math.floor(total / 60),
    m = total % 60
  return h ? `${h} h${m ? ' ' + String(m).padStart(2, '0') : ''}` : `${m} min`
}

export function parseLimit(input: string) {
  const normalized = input.trim().replace(',', '.')
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null
  const value = Number(normalized)
  return value > 0 && value <= 8760 ? value : null
}

export function absenceCsv(entries: Absence[]) {
  // Neutraliser les formules de tableur, y compris derrière une espace ou un caractère de contrôle.
  const cell = (value: string) => {
    const plain = value.replace(/[\u0000-\u001f]/g, ' ')
    return '"' + (/^\s*[=+@-]/.test(plain) ? "'" : '') + plain.replaceAll('"', '""') + '"'
  }
  const rows = entries.map((a) => [
    a.date,
    a.subject,
    String(a.duration),
    a.status,
    String(a.attachments.length),
  ])
  return (
    '\uFEFFDate;Matière;Durée (min);Statut;Justificatifs\r\n' +
    rows.map((row) => row.map(cell).join(';')).join('\r\n')
  )
}

export function calendarDays(day: string) {
  const [year, month] = day.split('-').map(Number)
  const first = new Date(year, month - 1, 1)
  const offset = (first.getDay() + 6) % 7
  const lastDay = new Date(year, month, 0).getDate()
  return Array.from({ length: Math.ceil((lastDay + offset) / 7) * 7 }, (_, i) =>
    localDate(new Date(year, month - 1, i - offset + 1)),
  )
}

export function byDeadline(a: Task, b: Task) {
  return (
    Number(a.status === 'Terminé') - Number(b.status === 'Terminé') ||
    a.deadline.localeCompare(b.deadline, 'fr')
  )
}

export const attachmentTypes: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  pdf: 'application/pdf',
  webp: 'image/webp',
  txt: 'text/plain',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}
export const maxBytes = 2 * 1024 * 1024

function mime(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return Object.hasOwn(attachmentTypes, ext) ? attachmentTypes[ext] : null
}

export function validAttachment(input: unknown): input is Attachment {
  if (typeof input !== 'object' || !input || !('name' in input) || !('url' in input)) return false
  const { name, url } = input
  if (
    typeof name !== 'string' ||
    typeof url !== 'string' ||
    name.length > 200 ||
    !/^.+\.[a-z0-9]+$/i.test(name) ||
    /[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(name)
  )
    return false
  const type = mime(name)
  const prefix = 'data:' + type + ';base64,'
  if (!type || !url.startsWith(prefix)) return false
  const body = url.slice(prefix.length)
  if (
    !body.length ||
    body.length % 4 ||
    body.length > Math.ceil(maxBytes / 3) * 4 ||
    !/^[a-zA-Z0-9+/]+=*$/.test(body) ||
    body.endsWith('===')
  )
    return false
  return (body.length / 4) * 3 - (body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0) <= maxBytes
}

export async function readAttachment(file: File): Promise<Attachment> {
  const type = mime(file.name)
  if (!type || !file.size || file.size > maxBytes) {
    throw new Error('Choisis un fichier compatible, non vide et de 2 Mo maximum.')
  }
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reader.onabort = () =>
      reject(new Error('Lecture impossible. Réessaie avec un autre fichier.'))
    reader.readAsDataURL(file.slice(0, file.size, type))
  })
  const attachment = { name: file.name, url }
  if (!validAttachment(attachment)) throw new Error('Nom ou format de fichier non pris en charge.')
  return attachment
}
