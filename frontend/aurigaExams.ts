import type { Lesson } from './model'

const clean = (s: string) => s.trim().replace(/\s+/g, ' ')
const fold = (s: string) =>
  clean(s)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
const headerKey = (s: string) => fold(s).replace(/[^a-z0-9]/g, '')
const pad = (n: number) => String(n).padStart(2, '0')

const months = [
  'janvier',
  'fevrier',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'aout',
  'septembre',
  'octobre',
  'novembre',
  'decembre',
]
const weekdays =
  /^(?:le )?(?:lun(?:di)?|mar(?:di)?|mer(?:credi)?|jeu(?:di)?|ven(?:dredi)?|sam(?:edi)?|dim(?:anche)?)\.?,?\s+/

// Keep the school's wall time. Date.parse would interpret 03/04 as March 4 in some environments.
function splitDate(text: string) {
  const raw = fold(text).replace(weekdays, '')
  const fr = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/.exec(raw)
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?=\b|t)/.exec(raw)
  const words = /^(\d{1,2})(?:er)? ([a-z]+)\.? (\d{4})\b/.exec(raw)
  const match = fr ?? iso ?? words
  if (!match) return { date: '', time: raw }
  const day = iso ? +iso[3] : +match[1]
  let month = +match[2]
  if (words) {
    const matches = months.filter((m) => m.startsWith(words[2]))
    if (words[2].length < 3 || matches.length !== 1) return null
    month = months.indexOf(matches[0]) + 1
  }
  const date = (iso ? iso[1] : match[3]) + '-' + pad(month) + '-' + pad(day)
  const parsed = new Date(date)
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== date) return null
  return { date, time: raw.slice(match[0].length).replace(/^[,\s–—-]*(?:t|a |de )?/, '') }
}

function clock(raw: string) {
  const m = /^(\d{1,2})\s*(?::\s*(\d{2})(?::00)?|h(?:\s*(\d{2})(?:\s*min)?)?)$/.exec(raw)
  if (!m || +m[1] > 23) return ''
  const minutes = m[2] ?? m[3] ?? '00'
  return +minutes < 60 ? pad(+m[1]) + ':' + minutes : ''
}

function durationMinutes(text: string) {
  const raw = fold(text)
  const min = /^(\d{1,4})\s*(?:min(?:utes?)?|mn)$/.exec(raw)
  if (min) return +min[1]
  const m = /^(\d{1,2})\s*(?:h(?:eures?)?(?:\s*(\d{1,2})(?:\s*min)?)?|:(\d{2})(?::00)?)$/.exec(raw)
  if (!m) return 0
  const minutes = Number(m[2] ?? m[3] ?? 0)
  return minutes < 60 ? +m[1] * 60 + minutes : 0
}

function interval(date: string, startText: string, endText: string, duration: string) {
  const day = splitDate(date)
  const from = splitDate(startText)
  const until = splitDate(endText)
  if (!day || !from || !until || (date && !day.date)) return null
  if (day.date && from.date && day.date !== from.date) return null
  const startDay = from.date || day.date
  const [first, second, extra] = (from.time || day.time).replace(/^de /, '').split(/\s*(?:[-–—]|\ba\b)\s*/)
  const startClock = clock(first)
  if (!startDay || !startClock || extra !== undefined) return null
  const start = startDay + 'T' + startClock
  let end = ''
  if (endText || second !== undefined) {
    const endClock = clock(until.time || second)
    if (!endClock || (second && clock(second) !== endClock)) return null
    end = (until.date || startDay) + 'T' + endClock
  } else {
    const minutes = durationMinutes(duration)
    if (!minutes || minutes > 1440) return null
    // UTC here is just arithmetic on local date components, independent of the device time zone.
    end = new Date(Date.parse(start + 'Z') + minutes * 60000).toISOString().slice(0, 16)
  }
  return end > start ? { start, end } : null
}

/** Read the local snapshot only. Non-PAR activities are outside the exam count. */
export function parseAurigaExams(rows: string[][]): { exams: Lesson[]; rejected: number } {
  const [header = [], ...body] = rows
  const keys = header.map(headerKey)
  const column = (...names: string[]) =>
    names.map((name) => keys.indexOf(headerKey(name))).find((i) => i >= 0) ?? -1
  const code = column('Type d’activité.Code', 'Type activité.Code', 'Code type activité')
  if (code < 0 && !keys.some((k) => /partiel|examen|epreuve/.test(k))) {
    return { exams: [], rejected: body.length }
  }
  const title = column(
    'Unité pédagogique',
    'Matière',
    'Discipline',
    'Enseignement',
    'Module',
    'Intitulé',
    'Libellé',
    'Libellé épreuve',
    'Libellé de l’épreuve',
    'Intitulé épreuve',
    'Intitulé de l’épreuve',
    'Intitulé examen',
    'Intitulé de l’examen',
    'Nom examen',
    'Nom de l’examen',
    'Épreuve',
    'Examen',
    'Partiel',
  )
  const date = column(
    'Date',
    'Date début',
    'Date de début',
    'Date d’examen',
    'Date examen',
    'Date de l’examen',
    'Date partiel',
    'Date du partiel',
    'Date épreuve',
    'Date d’épreuve',
    'Date de l’épreuve',
  )
  const start = column(
    'Début',
    'Date & heure de début',
    'Date & heure début',
    'Date et heure début',
    'Date et heure de début',
    'Heure début',
    'Heure de début',
    'Heure',
    'Horaires',
    'Horaire',
    'Créneau',
    'Date & heure',
    'Date et heure',
  )
  const end = column(
    'Fin',
    'Date & heure de fin',
    'Date & heure fin',
    'Date et heure fin',
    'Date et heure de fin',
    'Heure fin',
    'Heure de fin',
    'Date fin',
    'Date de fin',
  )
  const duration = column('Durée', 'Durée épreuve', 'Durée de l’épreuve')
  const room = column('Salle', 'Salles', 'Lieu', 'Local', 'Salle.Code')
  const teacher = column(
    'Enseignant',
    'Enseignants',
    'Intervenant',
    'Intervenants',
    'Professeur',
    'Professeurs',
    'Prof',
  )
  const group = column('Groupe', 'Groupes', 'Groupe pédagogique', 'Groupe de TD', 'Groupe.Code', 'Classe')
  const campus = column('Campus', 'Site', 'Établissement')
  const state = column('Statut', 'État', 'Statut de l’activité', 'Statut épreuve')
  const cancel = column('Annulé', 'Annulée', 'Annulation')
  const identifier = column(
    'ID événement',
    'ID séance',
    'ID activité',
    'ID examen',
    'ID épreuve',
    'Événement.ID',
    'Séance.ID',
    'Activité.ID',
    'Identifiant séance',
    'Identifiant événement',
    'Identifiant de séance',
    'N° séance',
    'N° événement',
    'UID',
    'Identifiant',
    'ID',
  )
  const records = new Map<
    string,
    { exam: Lesson; rooms: Map<string, string>; count: number; ambiguous: boolean }
  >()
  let rejected = 0
  for (const row of body) {
    const value = (index: number) => clean(row[index] ?? '')
    if (code >= 0 && value(code) !== 'PAR') continue
    const subject = value(title)
    const times = interval(value(date), value(start), value(end), value(duration))
    if (!times || !subject || /^[-–—]+$/.test(subject)) {
      rejected++
      continue
    }
    const key = value(identifier)
    const identity = key ? [key] : [fold(subject), times.start, fold(value(group)), fold(value(campus))]
    const id = 'auriga-exam:' + JSON.stringify(identity)
    const exam: Lesson = {
      id,
      subject,
      ...times,
      type: 'Examen',
      room: value(room),
      teacher: value(teacher),
      group: value(group),
      campus: value(campus),
      cancelled:
        /^(?:annulee?|annulation|cancelled|canceled)$/.test(fold(value(state))) ||
        /^(?:oui|true|vrai|1|x|annulee?)$/.test(fold(value(cancel))),
    }
    const record = records.get(id) ?? { exam, rooms: new Map<string, string>(), count: 0, ambiguous: false }
    // Never combine incompatible sessions just because the portal used the same identifier.
    const earlier = record.exam
    if (
      earlier.start !== exam.start ||
      earlier.end !== exam.end ||
      earlier.cancelled !== exam.cancelled ||
      (['subject', 'teacher', 'campus', 'group'] as const).some((k) => fold(earlier[k]) !== fold(exam[k]))
    ) {
      record.ambiguous = true
    }
    if (exam.room && !record.rooms.has(fold(exam.room))) record.rooms.set(fold(exam.room), exam.room)
    record.count++
    records.set(id, record)
  }
  const exams: Lesson[] = []
  for (const { exam, rooms, count, ambiguous } of records.values()) {
    const room = [...rooms.values()].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })).join(' / ')
    if (ambiguous || room.length > 8000) rejected += count
    else exams.push({ ...exam, room })
  }
  exams.sort((a, b) => a.start.localeCompare(b.start) || a.subject.localeCompare(b.subject, 'fr'))
  return { exams, rejected }
}
