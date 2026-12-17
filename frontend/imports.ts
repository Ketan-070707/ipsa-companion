import ICAL from 'ical.js'
import Papa from 'papaparse'
import { localDate, type Absence, type Data, type Grade, type Lesson, type Subject } from './model'

export const gradeHeader = 'id;matiere;semestre;ue;date;type;note;bareme;coefficient;poids_matiere;ects'
export const absenceHeader = 'id;matiere;date;minutes;statut'
const maxRows = 3000
type Item =
  | { kind: 'lessons'; value: Lesson }
  | { kind: 'cancel'; value: { id: string } }
  | { kind: 'grades'; value: Grade; subject?: Subject }
  | { kind: 'absences'; value: Absence }
type Entry = Item & { line: number }
type Issue = { line: number; reason: string }
export type Batch = { source: string; rows: Entry[]; issues: Issue[] }
export const lessonTypes = ['CM', 'TD', 'TP', 'Khôlle', 'Examen', 'Cours', 'Autre']

class Invalid extends Error {}
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Invalid(message)
}
function reject(batch: Batch, line: number, error: unknown) {
  batch.issues.push({ line, reason: error instanceof Invalid ? error.message : 'Format invalide' })
}
function tidy(s: string) {
  return s
    .trim()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\s_-]+/g, '')
}
function field(s: string | undefined, name: string) {
  check(s && s.trim() && s.length <= 160 && !/[\u0000-\u001f\ufffd]/.test(s), name + ' manquant ou invalide')
  return s.trim()
}
function numeric(s: string, name: string, zero = false) {
  const n = Number(s?.replace(',', '.'))
  check(
    /^\d+(?:[,.]\d+)?$/.test(s) && Number.isFinite(n) && n <= 1e5 && (zero ? n >= 0 : n > 0),
    name + ' invalide',
  )
  return n
}
function dateValue(s: string) {
  const date = s?.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, '$3-$2-$1')
  check(
    /^\d{4}-\d\d-\d\d$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0, 10) === date,
    'Date incorrecte',
  )
  return date
}

/** Suggest editable fields only. An identifier, semester and UE remain
 * mandatory before accepting any unstructured transcript line. */
export function pdfTable(text: string) {
  const lines = text.split(/\r?\n/).map((s) => s.trim())
  const header = lines.findIndex((s) => /^id\s*;\s*mati[eè]re/i.test(s))
  if (header >= 0) return lines.slice(header).join('\n')
  const suggestions: string[][] = []
  for (const line of lines) {
    if (line.length > 400) continue
    const date = line.match(/\b(?:\d{4}-\d\d-\d\d|\d\d\/\d\d\/\d{4})\b/)?.[0] ?? ''
    const entry = line.replace(date, '').trim()
    const parts = entry.match(
      /^(.+?)\s+(\d{1,3}(?:[.,]\d+)?)\s*\/\s*(\d{1,3})(?:\s+(?:coef{1,2}(?:icient)?\.?\s*|[x×]\s*)(\d+(?:[.,]\d+)?))?$/i,
    )
    if (!parts) continue
    const type = parts[1].match(/\b(?:DS|TP|TD|CC|examen|partiel|projet)\b/i)?.[0] ?? ''
    const subject = parts[1].replace(type, '').trim()
    suggestions.push(['', subject, '', '', date, type, parts[2], parts[3], parts[4] ?? '', '', ''])
  }
  return gradeHeader + '\n' + Papa.unparse(suggestions, { delimiter: ';', escapeFormulae: true })
}

export function parseCSV(text: string, source = 'CSV'): Batch {
  const csv = Papa.parse<string[]>(text.trim().replace(/^\uFEFF/, ''), {
    delimitersToGuess: [';', ',', '\t'],
  })
  const batch: Batch = { source, rows: [], issues: [] }
  const keys = (csv.data[0] ?? []).map(tidy)
  const absence = keys.includes('minutes')
  const required = (absence ? absenceHeader : 'id;matiere;semestre;ue;date;type;note;coefficient')
    .split(';')
    .filter((k) => !keys.includes(tidy(k)))
  if (required.length || new Set(keys).size !== keys.length || csv.errors.length) {
    batch.issues.push({
      line: (csv.errors[0]?.row ?? 0) + 1,
      reason: required.length
        ? 'Colonnes requises · ' + required.join(', ')
        : 'Guillemets, délimiteur ou en-têtes invalides',
    })
    return batch
  }
  if (csv.data.length > maxRows + 1)
    return { ...batch, issues: [{ line: 1, reason: 'Maximum 3 000 lignes par import' }] }
  csv.data.slice(1).forEach((row, index) => {
    const line = index + 2
    if (row.every((s) => !s.trim())) return
    try {
      check(row.length === keys.length, 'Nombre de colonnes invalide')
      const r: Record<string, string> = Object.fromEntries(keys.map((k, i) => [k, row[i].trim()]))
      const id = 'csv:' + field(r.id, 'Identifiant')
      const date = dateValue(r.date)
      const subject = field(r.matiere, 'Matière')
      if (absence) {
        const duration = numeric(r.minutes, 'Durée')
        check(
          Number.isInteger(duration) && duration <= 1440,
          'Durée attendue en minutes entières de 1 à 1 440',
        )
        const status = (['Justifiée', 'Non justifiée', 'Retard'] as const).find(
          (v) => tidy(v) === tidy(r.statut),
        )
        check(status, 'Statut inconnu')
        batch.rows.push({
          line,
          kind: 'absences',
          value: { id, date, subject, duration, status, attachments: [] },
        })
      } else {
        check(!/^abs/i.test(r.note), 'Absence à importer dans le fichier des absences')
        const points = numeric(r.note, 'Note', true)
        const scale = r.bareme ? numeric(r.bareme, 'Barème') : 20
        check(points <= scale, 'Note supérieure au barème')
        const semester = field(r.semestre, 'Semestre'),
          ue = field(r.ue, 'UE')
        const value = {
          id,
          date,
          subject,
          semester,
          ue,
          type: field(r.type, 'Évaluation'),
          score: (points / scale) * 20,
          weight: numeric(r.coefficient, 'Coefficient'),
        }
        const meta =
          r.poidsmatiere || r.ects
            ? {
                subject,
                semester,
                ue,
                weight: numeric(r.poidsmatiere, 'Poids de la matière'),
                ects: numeric(r.ects, 'ECTS de l’UE'),
              }
            : undefined
        batch.rows.push({ line, kind: 'grades', value, subject: meta })
      }
    } catch (e) {
      reject(batch, line, e)
    }
  })
  return batch
}

// Without a VTIMEZONE, ICAL.js treats a named zone as floating. Recover its
// local wall time via Intl, including summer time transitions, or reject.
type Stamp = InstanceType<typeof ICAL.Time>
type Event = InstanceType<typeof ICAL.Event>
function offsetTime(time: Stamp, zone: string) {
  const fmt = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const target = Date.UTC(time.year, time.month - 1, time.day, time.hour, time.minute)
  let result = target
  for (let i = 0; i < 4; i++) {
    const parts = Object.fromEntries(fmt.formatToParts(result).map((x) => [x.type, +x.value]))
    const delta = target - Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute)
    if (delta === 0) return new Date(result)
    result += delta
  }
  throw new Invalid('Heure inexistante dans ce fuseau')
}
export function timestamp(event: Event, time: Stamp, property: string) {
  check(time && !time.isDate, 'Un horaire de début et de fin est nécessaire')
  const prop = event.component.getFirstProperty(property) ?? event.component.getFirstProperty('dtstart')
  const zone = String(prop?.getParameter('tzid') ?? '')
  const date = zone && time.zone === ICAL.Timezone.localTimezone ? offsetTime(time, zone) : time.toJSDate()
  check(Number.isFinite(+date), 'Horaire invalide')
  return localDate(date) + 'T' + date.toTimeString().slice(0, 5)
}
function eventValue(event: Event, id: string, start: Stamp, end: Stamp, cancelled: boolean) {
  const subject = field(event.summary, 'Intitulé')
  const read = (key: string) =>
    String(event.component.getFirstPropertyValue('x-companion-' + key) ?? '')
      .trim()
      .slice(0, 160)
  const kind =
    read('type') ||
    subject.match(/\b(examens?|partiels?|exam)\b/i)?.[0] ||
    subject.match(/\b(TD|TP|CM|kh[oô]lle)\b/i)?.[0] ||
    ''
  const type = /^(partiels?|examens?|exam|PAR)$/i.test(kind)
    ? 'Examen'
    : (lessonTypes.find((t) => tidy(t) === tidy(kind)) ?? 'Cours')
  const value: Lesson = {
    id,
    subject,
    type,
    start: timestamp(event, start, 'dtstart'),
    end: timestamp(event, end, 'dtend'),
    room: (event.location || '').trim().slice(0, 160),
    teacher: read('teacher'),
    group: read('group'),
    campus: read('campus'),
    cancelled,
  }
  check(
    value.start < value.end && value.start.slice(0, 10) === value.end.slice(0, 10),
    'Fin manquante ou cours sur plusieurs jours',
  )
  return value
}
function calendarId(uid: string, occurrence = '') {
  return 'ics:' + JSON.stringify([field(uid, 'UID'), occurrence])
}
// Check jCal values before ICAL.Time rolls invalid dates into the next month.
function validateCalendarTimes(event: InstanceType<typeof ICAL.Component>) {
  for (const name of ['dtstart', 'dtend', 'recurrence-id', 'exdate', 'rdate']) {
    for (const prop of event.getAllProperties(name)) {
      const values: unknown[] = prop.toJSON().slice(3)
      for (const value of values) {
        check(
          typeof value === 'string' &&
            /^\d{4}-\d\d-\d\d(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\dZ?)?$/.test(value),
          'Horaire incorrect',
        )
        dateValue(value.slice(0, 10))
      }
    }
  }
}
export function parseICS(text: string): Batch {
  const batch: Batch = { source: 'ICS', rows: [], issues: [] }
  try {
    const cal = new ICAL.Component(ICAL.parse(text.trim().replace(/^\uFEFF/, '')))
    const events = cal.getAllSubcomponents('vevent')
    check(
      cal.name === 'vcalendar' && events.length && events.length <= maxRows,
      'Calendrier absent, vide ou trop volumineux',
    )
    const cancelled = (e: Event) =>
      String(cal.getFirstPropertyValue('method')).toUpperCase() === 'CANCEL' ||
      String(e.component.getFirstPropertyValue('status')).toUpperCase() === 'CANCELLED'
    const masters = new Set(
      events.filter((e) => !e.hasProperty('recurrence-id')).map((e) => e.getFirstPropertyValue('uid')),
    )
    const exceptions = new Map<string, typeof events>()
    for (const e of events)
      if (e.hasProperty('recurrence-id')) {
        const key = String(e.getFirstPropertyValue('uid'))
        exceptions.set(key, [...(exceptions.get(key) ?? []), e])
      }
    let count = 0
    events.forEach((component, i) => {
      const line = i + 1
      try {
        const uid = String(component.getFirstPropertyValue('uid') ?? '')
        if (component.hasProperty('recurrence-id') && masters.has(uid)) return
        validateCalendarTimes(component)
        if (!component.hasProperty('recurrence-id'))
          for (const exception of exceptions.get(uid) ?? []) validateCalendarTimes(exception)
        const event = new ICAL.Event(component, {
          exceptions: component.hasProperty('recurrence-id') ? [] : (exceptions.get(uid) ?? []),
        })
        if (event.isRecurring()) {
          const iterator = event.iterator()
          const entries: Entry[] = []
          for (let occ = iterator.next(); occ; occ = iterator.next()) {
            check(
              entries.length < 512 && ++count <= maxRows,
              'Série trop longue · exporter une période limitée',
            )
            const { item, startDate, endDate } = event.getOccurrenceDetails(occ)
            const id = calendarId(uid, occ.toString())
            entries.push({
              line,
              kind: 'lessons',
              value: eventValue(item, id, startDate, endDate, cancelled(item) || cancelled(event)),
            })
          }
          batch.rows.push(...entries)
        } else {
          const id = calendarId(uid, event.recurrenceId?.toString())
          if (
            cancelled(event) &&
            (!event.summary ||
              !event.startDate ||
              (!component.hasProperty('dtend') && !component.hasProperty('duration')))
          ) {
            batch.rows.push({ kind: 'cancel', line, value: { id } })
          } else
            batch.rows.push({
              kind: 'lessons',
              line,
              value: eventValue(event, id, event.startDate, event.endDate, cancelled(event)),
            })
          count++
        }
      } catch (e) {
        reject(batch, line, e)
      }
    })
    check(count <= maxRows, 'Maximum 3 000 occurrences par import')
  } catch (e) {
    batch.rows = []
    reject(batch, 0, e)
  }
  return batch
}

// Keep arbitrary source UIDs out of shared calendars. Two accumulators avoid
// collisions from stripping punctuation or accented letters.
function sharedUid(id: string) {
  let a = 5381,
    b = 2166136261
  for (const char of id) {
    const n = char.codePointAt(0)!
    a = Math.imul(a, 33) ^ n
    b = Math.imul(b ^ n, 16777619)
  }
  return (a >>> 0).toString(16) + '-' + (b >>> 0).toString(16) + '@companion.local'
}
export function exportICS(lessons: Lesson[]) {
  const cal = new ICAL.Component('vcalendar')
  cal.addPropertyWithValue('version', '2.0')
  cal.addPropertyWithValue('prodid', '-//IPSA Companion//Planning 1//FR')
  for (const lesson of lessons) {
    const ev = new ICAL.Event()
    const clean = (s: string) => s.replace(/[\u0000-\u001f]/g, ' ')
    ev.uid = sharedUid(lesson.id)
    ev.component.addPropertyWithValue('dtstamp', ICAL.Time.fromJSDate(new Date(), true))
    ev.summary = clean(lesson.subject)
    ev.location = clean(lesson.room)
    ev.startDate = ICAL.Time.fromJSDate(new Date(lesson.start), true)
    ev.endDate = ICAL.Time.fromJSDate(new Date(lesson.end), true)
    if (lesson.cancelled) ev.component.addPropertyWithValue('status', 'CANCELLED')
    for (const key of ['teacher', 'group', 'type', 'campus'] as const) {
      if (lesson[key]) ev.component.addPropertyWithValue('x-companion-' + key, clean(lesson[key]))
    }
    cal.addSubcomponent(ev.component)
  }
  return cal.toString() + '\r\n'
}

export function diffLesson(before: Lesson | undefined, after: Lesson) {
  const describe = (e: Lesson) =>
    [
      e.type,
      e.subject,
      e.start.replace('T', ' '),
      e.end.slice(11),
      e.room,
      e.teacher,
      e.group,
      e.campus,
      e.cancelled ? 'Annulé' : '',
    ]
      .filter(Boolean)
      .join(' · ')
  if (!before) return 'Ajout · ' + describe(after)
  const diffs: string[] = []
  for (const [key, label] of [
    ['room', 'Salle'],
    ['start', 'Début'],
    ['end', 'Fin'],
    ['subject', 'Matière'],
    ['type', 'Type'],
    ['teacher', 'Enseignant'],
    ['group', 'Groupe'],
    ['campus', 'Campus'],
  ] as const) {
    if (before[key] !== after[key])
      diffs.push(label + ' ' + (before[key] || '—') + ' → ' + (after[key] || '—'))
  }
  if (!!before.cancelled !== !!after.cancelled) diffs.push(after.cancelled ? 'Annulation' : 'Maintenu')
  return diffs.length ? after.subject + ' · ' + after.start.replace('T', ' ') + ' · ' + diffs.join(' · ') : ''
}

type Local = Pick<Data, 'grades' | 'subjects' | 'lessons' | 'absences' | 'history'>
type Change = { line: number; detail: string; update: boolean }
const describeGrade = (g: Grade) =>
  [
    g.subject,
    g.semester,
    g.ue,
    g.type,
    g.date,
    g.score.toLocaleString('fr-FR', { maximumFractionDigits: 4 }) + '/20',
    '× ' + g.weight,
  ].join(' · ')
const describeAbsence = (a: Absence) => [a.subject, a.date, a.duration + ' min', a.status].join(' · ')
export function withHistory(data: Pick<Data, 'history'>, source: string, changes: string[]) {
  return [{ date: new Date().toISOString(), source, changes }, ...(data.history ?? [])].slice(0, 100)
}

// Edusign issues fresh random UIDs on every export. Reserve stable IDs first,
// then match only unambiguous pairs from this provider. Never match a manual entry.
export function reconcileEdusign(batch: Batch, existing: Lesson[]): Batch {
  if (batch.source !== 'ICS') return batch
  const fromFeed = (lesson: Lesson) => /^ics:\["[^"]+@edusign\.app",""\]$/i.test(lesson.id)
  const incoming = batch.rows.flatMap((r) => (r.kind === 'lessons' && fromFeed(r.value) ? [r.value] : []))
  if (!incoming.length) return batch
  const known = new Set(existing.map((l) => l.id))
  const reserved = new Set(incoming.map((l) => l.id))
  const old = existing.filter((l) => fromFeed(l) && !reserved.has(l.id))
  const fresh = incoming.filter((l) => !known.has(l.id))
  const remap = new Map<string, string>()
  const subject = (l: Lesson) => l.subject.trim().toLowerCase().replace(/\s+/g, ' ')
  function pair(key: (l: Lesson) => string, allow: (a: Lesson, b: Lesson) => boolean = () => true) {
    function unique(values: Lesson[]) {
      const byKey = new Map<string, Lesson | null>()
      for (const l of values) {
        const k = key(l)
        byKey.set(k, byKey.has(k) ? null : l)
      }
      return byKey
    }
    const before = unique(old.filter((l) => !reserved.has(l.id)))
    const after = unique(fresh.filter((l) => !remap.has(l.id)))
    for (const [k, b] of after) {
      const a = before.get(k)
      if (!a || !b || !allow(a, b)) continue
      reserved.add(a.id)
      remap.set(b.id, a.id)
    }
  }
  pair((l) => JSON.stringify([subject(l), l.start, l.end, l.room]))
  pair((l) => JSON.stringify([subject(l), l.start]))
  pair(
    (l) => JSON.stringify([subject(l), l.start.slice(0, 10)]),
    (a, b) => !a.cancelled && (a.room === b.room || a.end === b.end),
  )
  return {
    ...batch,
    rows: batch.rows.map((row) =>
      row.kind === 'lessons' && remap.has(row.value.id)
        ? { ...row, value: { ...row.value, id: remap.get(row.value.id)! } }
        : row,
    ),
  }
}

/** Recomputed against current state immediately before approval, never mutates
 * input. An import describes a subset; a missing course does not cancel it. */
export function preview(batch: Batch, data: Local) {
  batch = reconcileEdusign(batch, data.lessons)
  const issues = [...batch.issues],
    changes: Change[] = []
  const lessons = new Map(data.lessons.map((e) => [e.id, e]))
  const shared = new Map(data.lessons.map((e) => [calendarId(sharedUid(e.id)), e.id]))
  const grades = new Map(data.grades.map((g) => [g.id, g]))
  const absences = new Map(data.absences.map((a) => [a.id, a]))
  const subjects = [...data.subjects]
  const seen = new Map<string, string>()
  const conflicts = new Set<string>()
  const key = (entry: Entry) => (entry.kind === 'cancel' ? 'lessons' : entry.kind) + ':' + entry.value.id
  for (const row of batch.rows) {
    const value = JSON.stringify({ ...row, line: 0 })
    if (seen.has(key(row)) && seen.get(key(row)) !== value) conflicts.add(key(row))
    seen.set(key(row), value)
  }
  let duplicates = 0
  for (const row of batch.rows) {
    const line = row.line
    try {
      check(!conflicts.has(key(row)), 'Même identifiant, valeurs contradictoires dans le fichier')
      if (row.kind === 'lessons' || row.kind === 'cancel') {
        const id = shared.get(row.value.id) ?? row.value.id
        const current = lessons.get(id)
        let next: Lesson
        if (row.kind === 'cancel') {
          check(current, 'Annulation sans cours correspondant')
          next = { ...current, cancelled: true }
        } else {
          next = { ...current, ...row.value, id }
          // Imported events rarely include these fields. Keep manual details.
          if (current) for (const k of ['teacher', 'group', 'campus'] as const) next[k] ||= current[k]
        }
        const detail = diffLesson(current, next)
        if (!detail) {
          duplicates++
          continue
        }
        changes.push({ line, detail, update: !!current })
        lessons.set(id, next)
      } else if (row.kind === 'absences') {
        const a = row.value
        const before = absences.get(a.id)
        const detail = describeAbsence(a)
        if (before && describeAbsence(before) === detail) {
          duplicates++
          continue
        }
        absences.set(a.id, { ...a, attachments: before?.attachments ?? [], reminder: before?.reminder })
        changes.push({
          line,
          detail: (before ? describeAbsence(before) + ' → ' : 'Ajout · ') + detail,
          update: !!before,
        })
      } else {
        const g = row.value
        const before = grades.get(g.id)
        const sameSubject = (s: Grade | Subject) => s.semester === g.semester && s.subject === g.subject
        const sub = subjects.find(sameSubject)
        const meta = row.subject
        check(!sub || sub.ue === g.ue, 'La matière est déjà rattachée à une autre UE')
        check(
          !Array.from(grades.values()).some(
            (other) => other.id !== g.id && sameSubject(other) && other.ue !== g.ue,
          ),
          'UE incompatible avec les autres notes de la matière',
        )
        const newSubject = meta && !sub
        if (meta) {
          check(!sub || meta.weight === sub.weight, 'Poids différent de celui de la matière configurée')
          check(
            !subjects.some((s) => s.semester === meta.semester && s.ue === meta.ue && s.ects !== meta.ects),
            'ECTS différents de ceux de l’UE configurée',
          )
          if (newSubject) subjects.push(meta)
        }
        if (!newSubject && before && (Object.keys(g) as (keyof Grade)[]).every((k) => g[k] === before[k])) {
          duplicates++
          continue
        }
        const detail = (before ? describeGrade(before) + ' → ' : 'Ajout · ') + describeGrade(g)
        changes.push({
          line,
          detail: detail + (newSubject ? ' · poids ' + meta.weight + ' · ' + meta.ects + ' ECTS' : ''),
          update: !!before,
        })
        grades.set(g.id, g)
      }
    } catch (e) {
      reject({ issues, rows: [], source: '' }, line, e)
    }
  }
  const patch: Partial<Data> =
    changes.length || duplicates
      ? {
          lessons: [...lessons.values()],
          absences: [...absences.values()],
          grades: [...grades.values()],
          subjects,
          history: withHistory(
            data,
            batch.source,
            changes.map((c) => c.detail),
          ),
        }
      : {}
  return { issues, changes, duplicates, patch }
}
