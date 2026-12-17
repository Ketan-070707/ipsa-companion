import type { Data, ExamPlan, Lesson } from './model'
import { parseAurigaExams } from './aurigaExams'

export const fromAuriga = (l: Lesson) => l.id.startsWith('auriga-exam:')
const snapshots = new WeakMap<string[][], ReturnType<typeof parseAurigaExams>>()
export function examSnapshot(rows: string[][]) {
  let result = snapshots.get(rows)
  if (!result) {
    result = parseAurigaExams(rows)
    snapshots.set(rows, result)
  }
  return result
}
function slot(l: Lesson) {
  const name = l.subject
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\b(partiels?|examens?|exam|par)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
  return JSON.stringify([name || l.subject, l.start.slice(0, 16), l.end.slice(0, 16), !!l.cancelled])
}

function compatible(a: string, b: string) {
  return !a || !b || a.trim().toLowerCase() === b.trim().toLowerCase()
}

// Keep the portal snapshot as the sole source of truth for its times and rooms.
// Never feed the projected lessons into the Edusign merge or a workspace export.
export function scheduled(data: Data): Data {
  const snapshot = data.auriga?.exams
  const local = data.lessons.filter((l) => !fromAuriga(l))
  const exams = snapshot ? examSnapshot(snapshot.rows).exams : []
  if (!exams.length) return local.length === data.lessons.length ? data : { ...data, lessons: local }
  const personal = new Map(data.examPlans?.map((p) => [p.id, p]))
  const existing = new Map<string, number[]>()
  local.forEach((l, i) => {
    if (l.type !== 'Examen') return
    const key = slot(l)
    const matches = existing.get(key) ?? []
    matches.push(i)
    existing.set(key, matches)
  })
  for (const l of exams) {
    const plan = personal.get(l.id)
    const matches = existing.get(slot(l))
    const index =
      matches?.findIndex(
        (i) => compatible(l.group, local[i].group) && compatible(l.campus, local[i].campus),
      ) ?? -1
    if (matches && index >= 0) {
      // One local entry can account for only one exam, even without a group in the ICS.
      const [i] = matches.splice(index, 1)
      const entry = local[i]
      if (plan && !entry.chapters && entry.preparation == null && !entry.goal && !entry.revision)
        local[i] = { ...plan, ...entry }
    } else {
      local.push(plan ? { ...l, ...plan } : l)
    }
  }
  return { ...data, lessons: local }
}

export function saveExamPlan(data: Data, l: Lesson) {
  const { id, reminder, weight, preparation, chapters, goal, link, revision } = l
  const plan: ExamPlan = { id, reminder, weight, preparation, chapters, goal, link, revision }
  return { examPlans: [...(data.examPlans ?? []).filter((p) => p.id !== id), plan] }
}
