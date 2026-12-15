import type { Attachment, Data, Grade, Subject } from './model'

/** All thresholds are optional hypotheses for one specific semester. */
export type Rules = {
  semester: string
  source: string
  reference?: Attachment
  subjectMin?: number
  unitMin?: number
  gradeMin?: number
  semesterMin?: number
  credits?: number
  compensation: 'none' | 'unit' | 'semester'
  resit: 'none' | 'best' | 'latest'
}

export function decimal(input: string) {
  const raw = input.trim().replace(',', '.')
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)) return null
  const value = Number(raw)
  return Number.isFinite(value) ? value : null
}

export function isScore(score: unknown): score is number {
  return typeof score === 'number' && score >= 0 && score <= 20
}
export function isWeight(weight: unknown): weight is number {
  return typeof weight === 'number' && weight > 0 && Number.isFinite(weight)
}

/** Missing marks never become zeroes. Positive weights only, no intermediate rounding. */
export function weighted(rows: ReadonlyArray<{ score: number | null; weight: number }>): number | null {
  let total = 0,
    sum = 0
  for (const { score, weight } of rows) {
    if (!isScore(score) || !isWeight(weight)) continue
    total += weight
    sum += score * weight
  }
  if (!total) return null
  if (Number.isFinite(sum) && Number.isFinite(total)) return Math.min(20, sum / total)
  // Avoid overflow for large but finite imported coefficients.
  const scale = rows.reduce((m, r) => (isWeight(r.weight) && isScore(r.score) ? Math.max(m, r.weight) : m), 0)
  return weighted(rows.map((r) => ({ ...r, weight: r.weight / scale }))) as number | null
}

type Book = Pick<Data, 'grades' | 'subjects' | 'profile'>
type SubjectResult = Subject & {
  grades: Grade[]
  average: number | null
  weightSum: number
  automatic: boolean
}
export function summary(data: Book, semester = data.profile.semester) {
  const bySubject = new Map<string, SubjectResult>()
  const credits = new Map<string, number>()
  const add = (line: Subject, automatic: boolean) => {
    if (!credits.has(line.ue)) credits.set(line.ue, line.ects)
    const row: SubjectResult = {
      ...line,
      ects: credits.get(line.ue)!,
      grades: [],
      average: null,
      weightSum: 0,
      automatic,
    }
    bySubject.set(line.subject, row)
    return row
  }
  for (const s of data.subjects) if (s.semester === semester) add(s, false)
  let rejected = 0
  for (const g of data.grades) {
    if (g.semester !== semester) continue
    if (!isScore(g.score) || !isWeight(g.weight) || !g.subject.trim()) {
      rejected++
      continue
    }
    const row =
      bySubject.get(g.subject) ??
      add(
        {
          semester,
          subject: g.subject,
          ue: g.ue || 'Général',
          weight: 1,
          ects: 1,
        },
        true,
      )
    row.grades.push(g)
    row.weightSum += g.weight
  }
  const subjects = [...bySubject.values()]
  const groups = new Map<string, SubjectResult[]>()
  for (const s of subjects) {
    s.average = weighted(s.grades)
    if (!groups.has(s.ue)) groups.set(s.ue, [])
    groups.get(s.ue)!.push(s)
  }
  const units = Array.from(groups, ([ue, members]) => {
    const counted = members.filter((s) => !s.excluded)
    return {
      ue,
      subjects: members,
      ects: members[0].ects,
      average: weighted(counted.map((s) => ({ score: s.average, weight: s.weight }))),
      missing: counted.some((s) => s.average === null),
      pending: counted.some((s) => !!s.remaining),
    }
  })
  const average = weighted(units.map((u) => ({ score: u.average, weight: u.ects })))
  return { subjects, units, average, rejected }
}

/** Smallest mark to the next hundredth. Solve the affine interval [0,20] after insertion. */
export function minimum(low: number | null, high: number | null, goal: number) {
  if (low === null || high === null || !isScore(goal) || high + 1e-10 < goal) return null
  if (low + 1e-10 >= goal) return 0
  return Math.min(20, Math.ceil((2000 * (goal - low)) / (high - low) - 1e-8) / 100)
}

export function needed(subject: string, data: Book, weight: number, goal: number) {
  if (!isWeight(weight)) return null
  const grades = data.grades.filter((g) => g.semester === data.profile.semester && g.subject === subject)
  return minimum(
    weighted([...grades, { weight, score: 0 }]),
    weighted([...grades, { weight, score: 20 }]),
    goal,
  )
}

export type Scenario = { subject: string; score: number; weight: number; replace?: string }
export function simulate(data: Book, semester: string, changes: Scenario[], resit: Rules['resit'] = 'none') {
  const scores = summary(data, semester).subjects
  let grades = data.grades.slice()
  const additions = new Map<string, number>()
  for (const { subject, weight, score, replace } of changes) {
    if (!isScore(score) || !isWeight(weight)) continue
    if (replace) {
      if (resit !== 'none')
        grades = grades.map((g) =>
          g.id === replace && g.semester === semester && g.subject === subject
            ? { ...g, score: resit === 'best' ? Math.max(score, g.score) : score }
            : g,
        )
    } else {
      additions.set(subject, (additions.get(subject) ?? 0) + 1)
      const ue = scores.find((s) => s.subject === subject)?.ue ?? 'Général'
      grades.push({
        id: 'sim-' + grades.length,
        semester,
        subject,
        date: '',
        type: 'Hypothèse',
        score,
        weight,
        ue,
      })
    }
  }
  const subjects = data.subjects.map((s) =>
    s.semester !== semester || s.remaining === undefined
      ? s
      : { ...s, remaining: Math.max(0, s.remaining - (additions.get(s.subject) ?? 0)) },
  )
  return summary({ ...data, grades, subjects }, semester)
}

export type Report = ReturnType<typeof summary>

export function checkRules(value: unknown, semester: string): Rules {
  if (!value || typeof value !== 'object') throw new Error('Règles illisibles.')
  const raw = value as Rules
  if (raw.semester !== semester) throw new Error('Le semestre doit correspondre à la sélection.')
  if (
    typeof raw.source !== 'string' ||
    !['none', 'unit', 'semester'].includes(raw.compensation) ||
    !['none', 'latest', 'best'].includes(raw.resit)
  )
    throw new Error('Source ou modes manquants.')
  const result: Rules = {
    semester,
    source: raw.source.trim().slice(0, 200),
    compensation: raw.compensation,
    resit: raw.resit,
  }
  for (const key of ['subjectMin', 'unitMin', 'gradeMin', 'semesterMin'] as const) {
    if (raw[key] === undefined) continue
    if (!isScore(raw[key])) throw new Error('Seuils attendus entre 0 et 20.')
    result[key] = raw[key]
  }
  if (raw.credits !== undefined) {
    if (!isWeight(raw.credits)) throw new Error('Les ECTS doivent être strictement positifs.')
    if (raw.unitMin === undefined) throw new Error('Précise le seuil des UE pour compter les ECTS.')
    result.credits = raw.credits
  }
  if (raw.compensation === 'unit' && raw.unitMin === undefined)
    throw new Error('Renseigne le seuil des UE pour la compensation.')
  if (raw.compensation === 'semester' && raw.semesterMin === undefined)
    throw new Error('Renseigne le seuil du semestre pour la compensation.')
  return result
}

const below = (actual: number | null, limit?: number) =>
  actual !== null && limit !== undefined && actual + 1e-10 < limit
export function validation(report: Report, rules: Rules) {
  const failures: string[] = []
  const configured = [rules.unitMin, rules.subjectMin, rules.gradeMin, rules.semesterMin].some(
    (n) => n !== undefined,
  )
  const semComp =
    rules.compensation === 'semester' &&
    rules.semesterMin !== undefined &&
    report.average !== null &&
    !below(report.average, rules.semesterMin)
  let credits = 0
  for (const u of report.units) {
    if (!u.subjects.some((s) => !s.excluded)) continue
    const ueComp =
      rules.compensation === 'unit' &&
      rules.unitMin !== undefined &&
      u.average !== null &&
      !below(u.average, rules.unitMin)
    const passed = failures.length
    for (const s of u.subjects) {
      if (s.excluded) continue
      if (s.grades.some((g) => below(g.score, rules.gradeMin)))
        failures.push(s.subject + ' · note éliminatoire')
      if (!ueComp && !semComp && below(s.average, rules.subjectMin))
        failures.push(s.subject + ' · seuil matière')
    }
    if (!semComp && below(u.average, rules.unitMin)) failures.push(u.ue + ' · seuil UE')
    if (!u.missing && failures.length === passed && rules.unitMin !== undefined) credits += u.ects
  }
  if (below(report.average, rules.semesterMin)) failures.push('Seuil semestriel')
  if (below(credits, rules.credits)) failures.push('ECTS insuffisants')
  const missing = report.average === null || report.units.some((u) => u.missing) || report.rejected > 0
  const pending = report.units.some((u) => u.pending)
  const status = !configured
    ? 'Règles à définir'
    : missing
      ? 'Données insuffisantes'
      : pending
        ? 'À surveiller'
        : failures.length
          ? 'Objectif non atteint'
          : 'Objectif atteint'
  return { credits, failures, status }
}

export function progress(data: Book, semester: string) {
  const sorted = data.grades
    .filter((g) => g.semester === semester)
    .sort((a, b) => a.date.localeCompare(b.date))
  const points: { date: string; average: number | null }[] = []
  // One point at the close of each recorded day, including all marks on that day.
  sorted.forEach((g, i) => {
    if (g.date === sorted[i + 1]?.date) return
    points.push({
      date: g.date,
      average: summary({ ...data, grades: sorted.slice(0, i + 1) }, semester).average,
    })
  })
  return points
}

// Poids et ECTS vérifiés sur la fiche IPSA AERO 2 2026–2027, S1, p. 1. Libellés abrégés.
// https://github.com/Ketan-070707/moyennes-auriga-ipsa (blob dd15c2698fa81c455660cd53ae81c2a954aece01)
const curriculum: [string, number, [string, number][]][] = [
  [
    'PSF 21',
    7,
    [
      ['Calcul différentiel', 54],
      ['Intégrales multiples et curvilignes', 46],
    ],
  ],
  [
    'PSI 21',
    6,
    [
      ['Thermodynamique 1', 28],
      ['Résistance des matériaux 1', 33],
      ['Mécanique du solide 1', 30],
      ['CAO 1', 9],
    ],
  ],
  [
    'PSI 22',
    7,
    [
      ['Électromagnétisme 1', 26],
      ['Physique des ondes 1', 32],
      ['Électronique 1', 26],
      ['Programmation Python 1', 16],
    ],
  ],
  [
    'PAS 21',
    7,
    [
      ['Aéronautique 1', 23],
      ['Grand projet programmation', 20],
      ['Physique de l’Univers', 24],
      ['Projet ROVER', 33],
    ],
  ],
  [
    'PSHL 21',
    3,
    [
      ['Éthique de l’ingénieur / Badges TEDS', 30],
      ['Gestion de projet', 10],
      ['Enseignement Voltaire', 0],
      ['Business English (TOEIC)', 60],
    ],
  ],
]
export function preset(): Subject[] {
  return curriculum.flatMap(([ue, ects, entries]) =>
    entries.map(([subject, weight]) => ({
      semester: 'S1',
      subject,
      ue,
      weight: weight || 1,
      ects,
      excluded: weight === 0,
    })),
  )
}

export function examWeight(type: string) {
  const k = type.toLowerCase().trim()
  if (/^(partiel|par)\b/.test(k)) return 3
  if (/^(ds|dst|devoir sur (table|surveill[eé])|devoir surveill[eé])\b/.test(k)) return 2
  if (/^(tp|cc|travaux pratiques|contr[oô]le continu)\b/.test(k)) return 1
  return undefined
}
export function aurigaGradeDate(raw: string | undefined) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})(?=$|\s)/.exec(raw?.trim() ?? '')
  if (!match) return undefined
  const [, day, month, year] = match
  const date = `${year}-${month}-${day}`
  const parsed = new Date(date)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : undefined
}

export const aurigaId = (r: string[]) => 'auriga:' + JSON.stringify([r[0], r[1], r[2], r[3], r[8]])
export function matchSubject(r: string[]) {
  const codes = [
    'ma211',
    'ma212',
    'phv211',
    'me213',
    'me212',
    'me211',
    'phs213',
    'phv212',
    'el211',
    'in211',
    'ae211',
    'gp211',
    'phv213',
    'gp212',
    'sh211',
    'mi211',
    'sh212',
    'la211',
  ]
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
  const text = norm(r.slice(1, 3).join(' '))
    .replace('aeronautiquei', 'aeronautique1')
    .replace('pratiquedelaprogrammationenpython', 'programmationpython')
  const hits = preset().filter((o, i) => text.includes(codes[i]) || text.includes(norm(o.subject)))
  return hits.length === 1 ? hits[0] : undefined
}
export function updateLinkedGrades(data: Pick<Data, 'grades' | 'subjects'>, table: string[][]) {
  const grades = [...data.grades]
  if (!grades.some((g) => g.id.startsWith('auriga:') && g.semester === 'S1')) return grades
  for (const r of table.slice(1)) {
    const score = decimal(r[4] ?? ''),
      id = aurigaId(r),
      date = aurigaGradeDate(r[8])
    if (!date || !isScore(score) || table.filter((x) => aurigaId(x) === id).length !== 1) continue
    const i = grades.findIndex((g) => g.id === id)
    if (i >= 0) {
      grades[i] = { ...grades[i], score }
      continue
    }
    const weight = examWeight(r[3] ?? '')
    if (!weight || date < '2026-08-01' || date >= '2027-02-01') continue
    const hit = matchSubject(r)
    const s = data.subjects.find((o) => o.semester === 'S1' && o.subject === hit?.subject)
    if (
      !s ||
      grades.some(
        (g) =>
          g.semester === 'S1' && g.subject === s.subject && g.date === date && examWeight(g.type) === weight,
      )
    )
      continue
    grades.push({ id, score, weight, date, type: r[3], ue: s.ue, subject: s.subject, semester: 'S1' })
  }
  return grades
}
