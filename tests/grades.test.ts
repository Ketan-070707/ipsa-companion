import { describe, expect, it } from 'vitest'
import type { Grade, Profile, Subject } from '../frontend/model'
import {
  checkRules,
  decimal,
  isScore,
  isWeight,
  minimum,
  needed,
  preset,
  progress,
  simulate,
  summary,
  validation,
  weighted,
} from '../frontend/grades'

const profile: Profile = {
  semester: 'S1',
  goal: 10,
  name: '',
  campus: '',
  year: '',
  tp: '',
  td: '',
  holiday: '',
}
const grade = (score: number, weight = 1, subject = 'Mécanique', ue = 'UE A', id = String(score)): Grade => ({
  score,
  weight,
  subject,
  ue,
  id,
  semester: 'S1',
  type: 'TP',
  date: '2026-03-15',
})
const subjects: Subject[] = [
  { semester: 'S1', ue: 'UE A', subject: 'Mécanique', weight: 3, ects: 6 },
  { semester: 'S1', ue: 'UE A', subject: 'Maths', weight: 1, ects: 6 },
  { semester: 'S1', ue: 'UE B', subject: 'Anglais', weight: 1, ects: 3 },
]
const book = {
  profile,
  subjects,
  grades: [grade(15, 3), grade(13, 2), grade(16), grade(6, 1, 'Maths'), grade(10, 1, 'Anglais', 'UE B')],
}
const rules = { semester: 'S1', source: 'Fictif', compensation: 'none', resit: 'none' } as const

describe('Saisie des valeurs', () => {
  it('accepte les virgules, les points et les bornes', () => {
    expect(decimal(' 14,50 ')).toBe(14.5)
    expect(decimal('14.5')).toBe(14.5)
    expect(isScore(0)).toBe(true)
    expect(isScore(20)).toBe(true)
    expect(isScore(20.1)).toBe(false)
    expect(isWeight(0)).toBe(false)
    expect(isWeight(Infinity)).toBe(false)
  })
  it.each(['', ' ', 'abs', '12/20', 'e2', '1.2.3', '1,0e20', '-5'])('rejette %j', (text) => {
    expect(decimal(text)).toBeNull()
  })
})
describe('Moyennes provisoires', () => {
  it('calcul manuel, permutation, zéro et lignes absentes', () => {
    const grades = book.grades.slice(0, 3)
    expect(weighted(grades)).toBe(14.5)
    expect(weighted([...grades.reverse(), { score: null, weight: 3 }, grade(5, 0)])).toBe(14.5)
    expect(weighted([grade(0), grade(20)])).toBe(10)
    expect(weighted([])).toBeNull()
    expect(weighted([grade(14, 1e308), grade(16, 1e308)])).toBe(15)
  })
  it('sépare les semestres et pondère les UE par ECTS', () => {
    const mixed = { ...book, grades: [...book.grades, { ...grade(0), semester: 'S2' }] }
    const report = summary(mixed)
    expect(report.units[0].average).toBe(12.375)
    expect(report.average).toBeCloseTo((12.375 * 6 + 30) / 9, 12)
    expect(summary(mixed, 'S2').average).toBe(0)
    expect(summary(mixed, 'S3').average).toBeNull()
    expect(summary({ ...book, grades: book.grades.slice(0, 3) }).average).toBe(14.5)
  })
  it('exclut les matières hors moyenne et signale les notes invalides', () => {
    const report = summary({
      ...book,
      subjects: subjects.map((s) => ({ ...s, excluded: s.subject !== 'Mécanique' })),
      grades: [...book.grades, grade(Number.NaN), grade(11, -1)],
    })
    expect(report.average).toBe(14.5)
    expect(report.rejected).toBe(2)
    expect(report.units[1].average).toBeNull()
  })
  it('retrace les moyennes cumulées par journée', () => {
    const grades = [grade(10), { ...grade(4), date: '2026-01-03' }, grade(19)]
    expect(progress({ ...book, grades }, 'S1')).toEqual([
      { date: '2026-01-03', average: 4 },
      { date: '2026-03-15', average: 11 },
    ])
  })
  it('présélection Aéro 2 limitée à S1 et 30 crédits', () => {
    const report = summary({ ...book, subjects: preset(), grades: [] })
    expect(report.units).toHaveLength(5)
    expect(report.units.reduce((n, u) => n + u.ects, 0)).toBe(30)
    expect(
      report.units.every((u) => u.subjects.reduce((n, s) => n + (s.excluded ? 0 : s.weight), 0) === 100),
    ).toBe(true)
  })
})
describe('Scénarios isolés', () => {
  it('calcule les seuils accessibles et impossibles, au centième supérieur', () => {
    expect(needed('Maths', book, 3, 10)).toBe(11.34)
    expect(needed('Maths', book, 1, 13)).toBe(20)
    expect(needed('Maths', book, 1, 14)).toBeNull()
    expect(needed('Mécanique', book, 1, 10)).toBe(0)
    expect(needed('Mécanique', book, 0, 10)).toBeNull()
    expect(needed('Nouveau', book, 1, 10)).toBe(10)
    expect(minimum(7, 7, 9)).toBeNull()
  })
  it('sépare les simulations, les notes et les rattrapages', () => {
    const before = JSON.stringify(book)
    const change = { subject: 'Maths', score: 4, weight: 1 }
    expect(simulate(book, 'S1', [change]).subjects[1].average).toBe(5)
    const retake = { ...change, replace: '6' }
    expect(simulate(book, 'S1', [retake], 'best').subjects[1].average).toBe(6)
    expect(simulate(book, 'S1', [retake], 'latest').subjects[1].average).toBe(4)
    expect(simulate(book, 'S1', [{ ...retake, score: 17 }], 'best').subjects[1].average).toBe(17)
    expect(simulate(book, 'S1', [retake]).subjects[1].average).toBe(6)
    expect(JSON.stringify(book)).toBe(before)
  })
})
describe('Hypothèses de validation', () => {
  it('ne fixe aucune règle implicite', () => {
    expect(validation(summary(book), rules).status).toBe('Règles à définir')
    expect(() => checkRules({ ...rules, unitMin: 40 }, 'S1')).toThrow()
    expect(() => checkRules({ ...rules, credits: 30 }, 'S1')).toThrow()
    expect(() => checkRules({ ...rules, compensation: 'semester' }, 'S1')).toThrow()
    expect(() => checkRules(rules, 'S2')).toThrow()
  })
  it('compense selon les critères choisis sans lever une note éliminatoire', () => {
    const report = summary(book)
    const config = checkRules({ ...rules, subjectMin: 10, unitMin: 10, credits: 9 }, 'S1')
    expect(validation(report, config).status).toBe('Objectif non atteint')
    expect(validation(report, { ...config, compensation: 'unit' }).credits).toBe(9)
    expect(validation(report, { ...config, compensation: 'unit', gradeMin: 7 }).credits).toBe(3)
    expect(validation(report, { ...config, compensation: 'semester', semesterMin: 11 }).status).toBe(
      'Objectif atteint',
    )
    expect(validation(summary({ ...book, grades: [] }), config).status).toBe('Données insuffisantes')
    const pending = summary({ ...book, subjects: subjects.map((s) => ({ ...s, remaining: 1 })) })
    expect(validation(pending, config).status).toBe('À surveiller')
  })
})
