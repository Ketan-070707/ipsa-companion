import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  BookOpen,
  Calculator,
  ChevronDown,
  Download,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { Dialog } from './ui'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { localDate, uid, type Data, type Grade, type Props, type Subject } from './model'
import {
  examWeight,
  matchSubject,
  aurigaGradeDate,
  aurigaId,
  checkRules,
  decimal,
  isScore,
  isWeight,
  minimum,
  preset,
  progress,
  simulate,
  summary,
  validation,
  type Report,
  type Rules,
  type Scenario,
} from './grades'
import { attendance, formatDuration, readAttachment, validAttachment } from './lifeTools'
import './grades.css'

const fr = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const mark = (n: number | null) => (n === null ? '—' : fr.format(n))
const num = (n: number) => String(n).replace('.', ',')
const day = (date: string) => date.split('-').reverse().join('/')
const delta = (a: number | null, b: number | null) => (a === null || b === null ? null : a - b)
const unique = (values: string[]) => [...new Set(values)]
const types = ['Contrôle continu', 'DS', 'Partiel', 'TP', 'Projet', 'Khôlle', 'Autre']

type Section = Props & {
  semester: string
  report: Report
  openSubject: (s?: Subject) => void
  openGrade: (g?: Grade) => void
}
type Editor = { kind: 'grade'; grade?: Grade } | { kind: 'subject'; subject?: Subject } | { kind: 'rules' }

function Change({ value }: { value: number | null }) {
  if (value === null) return <small>—</small>
  return (
    <span className={Math.abs(value) < 0.005 ? 'muted' : value > 0 ? 'g-good' : 'g-warn'}>
      {value >= 0.005 ? '+' : ''}
      {mark(Math.abs(value) < 0.005 ? 0 : value)}
    </span>
  )
}

function Controls({
  error,
  remove,
  close,
}: {
  error: string
  remove?: (() => void) | false
  close: () => void
}) {
  return (
    <>
      {error && (
        <div className="g-error" role="alert">
          {error}
        </div>
      )}
      <div className="between">
        {remove && (
          <button type="button" className="danger" onClick={remove}>
            <Trash2 size={16} /> Supprimer
          </button>
        )}
        <div className="row g-actions">
          <button type="button" onClick={close}>
            Annuler
          </button>
          <button type="submit" className="primary">
            Enregistrer
          </button>
        </div>
      </div>
    </>
  )
}

type EditProps = Pick<Section, 'data' | 'save' | 'semester' | 'report'> & { close: () => void }
function GradeEditor({ grade: g, data, save, semester, report, close }: EditProps & { grade?: Grade }) {
  const [subject, setSubject] = useState(g?.subject ?? '')
  const [unit, setUnit] = useState(g?.ue ?? 'Général')
  const [error, setError] = useState('')
  const match = report.subjects.find((s) => s.subject === subject.trim())
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const field = (k: string) => String(f.get(k) ?? '').trim()
    const score = decimal(field('score')),
      weight = decimal(field('weight')),
      type = field('type')
    const ue = match?.ue ?? unit.trim()
    if (!subject.trim() || !ue || !type || !field('date'))
      return setError('Renseigne la matière, l’UE, le type et la date.')
    if (!isScore(score)) return setError('Saisis une note entre 0 et 20. Exemple accepté : 14,5.')
    if (!isWeight(weight)) return setError('Le coefficient doit être strictement positif.')
    const entry: Grade = {
      id: g?.id ?? uid(),
      type,
      score,
      weight,
      subject: subject.trim(),
      semester,
      ue,
      date: field('date'),
    }
    if (
      !g &&
      data.grades.some(
        (other) =>
          other.subject === entry.subject &&
          other.semester === semester &&
          other.type === entry.type &&
          other.date === entry.date &&
          other.score === score &&
          other.weight === weight,
      ) &&
      !confirm('Une évaluation identique existe déjà. Ajouter une autre note ?')
    )
      return
    save({ grades: g ? data.grades.map((n) => (n.id === g.id ? entry : n)) : [...data.grades, entry] })
    close()
  }
  function remove() {
    if (g && confirm('Supprimer la note de ' + g.subject + ' (' + mark(g.score) + '/20) ?')) {
      save({ grades: data.grades.filter((n) => n.id !== g.id) })
      close()
    }
  }
  return (
    <Dialog title={g ? 'Modifier la note' : 'Ajouter une note'} close={close}>
      <form className="stack" onSubmit={submit}>
        <div className="g-pair">
          <label>
            Matière
            <input
              list="grade-subjects"
              required
              maxLength={120}
              value={subject}
              placeholder="Mécanique"
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>
          <datalist id="grade-subjects">
            {report.subjects.map((s) => (
              <option key={s.subject} value={s.subject} />
            ))}
          </datalist>
          <label>
            Unité d’enseignement
            <input
              list="grade-units"
              readOnly={!!match}
              required
              maxLength={80}
              value={match?.ue ?? unit}
              onChange={(e) => setUnit(e.target.value)}
            />
          </label>
          <datalist id="grade-units">
            {report.units.map((u) => (
              <option key={u.ue} value={u.ue} />
            ))}
          </datalist>
          <label>
            Note sur 20
            <input
              name="score"
              inputMode="decimal"
              placeholder="14,5"
              required
              defaultValue={g ? num(g.score) : ''}
            />
          </label>
          <label>
            Coefficient
            <input name="weight" inputMode="decimal" required defaultValue={g ? num(g.weight) : '1'} />
          </label>
          <label>
            Type d’évaluation
            <input
              name="type"
              list="grade-types"
              onChange={(e) => {
                const w = examWeight(e.target.value)
                const field = e.target.form?.elements.namedItem('weight')
                if (w && field instanceof HTMLInputElement) field.value = String(w)
              }}
              required
              maxLength={80}
              defaultValue={g?.type ?? types[0]}
            />
          </label>
          <datalist id="grade-types">
            {types.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <label>
            Date
            <input
              name="date"
              type="date"
              required
              min="1900-01-01"
              max="9999-12-31"
              defaultValue={g?.date ?? localDate()}
            />
          </label>
        </div>
        <small>
          {semester} ·{' '}
          {match
            ? 'L’UE se modifie dans la fiche matière.'
            : 'Nouvelle matière. Vérifie sa pondération dans « Matières et UE ».'}
        </small>
        <Controls error={error} remove={!!g && remove} close={close} />
      </form>
    </Dialog>
  )
}

function SubjectEditor({
  subject: s,
  semester,
  report,
  data,
  save,
  close,
}: EditProps & { subject?: Subject }) {
  const [error, setError] = useState('')
  const [unit, setUnit] = useState(s?.ue ?? '')
  const [credits, setCredits] = useState(num(s?.ects ?? 1))
  const [exclude, setExclude] = useState(s?.excluded ?? false)
  const same = (o: Pick<Subject, 'subject' | 'semester'>) =>
    s?.subject === o.subject && o.semester === semester
  const attached = data.grades.some(same)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const field = (k: string) => String(f.get(k) ?? '').trim()
    const subject = field('subject'),
      ue = unit.trim()
    if (!subject || !ue) return setError('Renseigne la matière et son UE.')
    if (report.subjects.some((o) => o.subject === subject && !same(o)))
      return setError('Ce nom existe déjà dans le semestre.')
    const weight = exclude ? 1 : decimal(field('weight')),
      ects = decimal(credits)
    const remaining = field('remaining') === '' ? undefined : decimal(field('remaining'))
    if (!isWeight(weight) || !isWeight(ects))
      return setError('Le poids et les ECTS doivent être strictement positifs.')
    if (remaining === null || (remaining !== undefined && (!Number.isInteger(remaining) || remaining > 999)))
      return setError('Saisis un nombre entier de 0 à 999 pour les évaluations restantes.')
    const next: Subject = { subject, ue, semester, weight, ects, remaining, excluded: exclude }
    const subjects = data.subjects
      .filter((o) => !same(o))
      .map((o) => (o.semester === semester && o.ue === ue ? { ...o, ects } : o))
    const grades = data.grades.map((g) =>
      same(g) && (g.subject !== subject || g.ue !== ue) ? { ...g, subject, ue } : g,
    )
    save({ subjects: [...subjects, next], grades })
    close()
  }
  function remove() {
    if (s && confirm('Supprimer cette matière sans note ?')) {
      save({ subjects: data.subjects.filter((o) => !same(o)) })
      close()
    }
  }
  return (
    <Dialog title={s ? 'Modifier la matière' : 'Ajouter une matière'} close={close}>
      <form className="stack" onSubmit={submit}>
        <label>
          Matière
          <input name="subject" required maxLength={120} defaultValue={s?.subject} />
        </label>
        <div className="g-pair">
          <label>
            Unité d’enseignement
            <input
              list="subject-units"
              required
              maxLength={80}
              placeholder="Sciences"
              value={unit}
              onChange={(e) => {
                setUnit(e.target.value)
                const u = report.units.find((o) => o.ue === e.target.value.trim())
                if (u) setCredits(num(u.ects))
              }}
            />
          </label>
          <datalist id="subject-units">
            {report.units.map((u) => (
              <option key={u.ue} value={u.ue} />
            ))}
          </datalist>
          <label>
            ECTS de l’UE
            <input
              inputMode="decimal"
              required
              value={credits}
              onChange={(e) => setCredits(e.target.value)}
            />
          </label>
          <label>
            Poids dans l’UE
            <input
              name="weight"
              inputMode="decimal"
              disabled={exclude}
              required
              defaultValue={num(s?.weight ?? 1)}
            />
          </label>
          <label>
            Évaluations restantes
            <input
              name="remaining"
              inputMode="numeric"
              placeholder="Facultatif"
              defaultValue={s?.remaining}
            />
          </label>
        </div>
        <label className="g-check">
          <input type="checkbox" checked={exclude} onChange={(e) => setExclude(e.target.checked)} /> Exclure
          de la moyenne et de la validation
        </label>
        <small>
          {semester} · Les ECTS s’appliquent à toute l’UE. Les changements de nom ou d’UE s’appliquent aux
          notes associées. Mets à jour le nombre restant manuellement.
        </small>
        <Controls error={error} remove={!!s && !attached && remove} close={close} />
      </form>
    </Dialog>
  )
}

const limits = {
  subjectMin: 'Minimum par matière',
  unitMin: 'Minimum par UE',
  semesterMin: 'Minimum semestriel',
  gradeMin: 'Plancher par note',
  credits: 'ECTS requis',
}
function RuleEditor({ data, save, semester, close }: EditProps) {
  const [draft, setDraft] = useState<Rules>(
    data.rules?.semester === semester
      ? data.rules
      : { semester, source: '', compensation: 'none', resit: 'none' },
  )
  const [error, setError] = useState('')
  const [version, reset] = useState(0)
  async function load(file: File) {
    try {
      if (file.name.toLowerCase().endsWith('.pdf')) {
        const reference = await readAttachment(file)
        if (!(await file.slice(0, 5).text()).startsWith('%PDF-')) throw new Error('PDF illisible.')
        setDraft((d) => ({ ...d, reference }))
      } else {
        if (file.size > 50000) throw new Error('JSON trop volumineux.')
        const next = checkRules(JSON.parse(await file.text()), semester)
        setDraft((d) => ({ ...next, reference: d.reference }))
        reset((v) => v + 1)
      }
      setError('')
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof SyntaxError)
          ? e.message
          : 'Fichier illisible. Choisis un PDF ou un JSON de règles valide.',
      )
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const raw = Object.fromEntries(f)
    for (const k of Object.keys(limits)) {
      if (raw[k] === '') delete raw[k]
      else Object.assign(raw, { [k]: decimal(String(raw[k])) })
    }
    try {
      const rules = checkRules({ ...raw, semester }, semester)
      if (
        data.rules &&
        data.rules.semester !== semester &&
        !confirm(
          'Remplacer les règles du ' +
            data.rules.semester +
            ' et sa pièce jointe par celles du ' +
            semester +
            ' ?',
        )
      )
        return
      save({ rules: { ...rules, reference: draft.reference } })
      close()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  function remove() {
    if (confirm('Supprimer ces règles et le document associé ?')) {
      save({ rules: undefined })
      close()
    }
  }
  return (
    <Dialog title={'Règles personnelles · ' + semester} close={close}>
      <form className="stack" key={version} onSubmit={submit}>
        <small>
          Un seul jeu de règles actif. Ajoute le règlement en PDF puis renseigne les seuils vérifiés. Un champ
          vide désactive le critère.
        </small>
        <label>
          Règlement PDF (2 Mo) ou règles JSON
          <input
            type="file"
            accept=".pdf,.json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void load(file)
              e.target.value = ''
            }}
          />
        </label>
        {draft.reference && validAttachment(draft.reference) && (
          <div className="row">
            <a download={draft.reference.name} href={draft.reference.url}>
              {draft.reference.name}
            </a>
            <button type="button" onClick={() => setDraft({ ...draft, reference: undefined })}>
              Détacher
            </button>
          </div>
        )}
        <label>
          Source, cursus et année
          <input
            name="source"
            maxLength={200}
            placeholder="Hypothèse personnelle"
            defaultValue={draft.source}
          />
        </label>
        <div className="g-pair">
          {Object.entries(limits).map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                inputMode="decimal"
                name={k}
                placeholder={k === 'credits' ? 'ECTS' : 'Sur 20'}
                defaultValue={draft[k as keyof typeof limits]}
              />
            </label>
          ))}
          <label>
            Compensation
            <select name="compensation" defaultValue={draft.compensation}>
              <option value="none">Aucune</option>
              <option value="unit">Dans l’UE</option>
              <option value="semester">Par semestre</option>
            </select>
          </label>
        </div>
        <label>
          Rattrapage simulé
          <select name="resit" defaultValue={draft.resit}>
            <option value="none">Désactivé</option>
            <option value="best">Meilleure des deux notes</option>
            <option value="latest">Dernière note</option>
          </select>
        </label>
        <small>
          Une UE au seuil compense ses matières si tu actives la compensation dans l’UE. Un semestre au seuil
          peut compenser à la fois les UE et les matières. Le plancher par note reste impératif. Les ECTS
          comptent par UE complète remplissant les critères.
        </small>
        <Controls error={error} remove={data.rules?.semester === semester && remove} close={close} />
      </form>
    </Dialog>
  )
}

function Trend({ data, semester }: Pick<Section, 'data' | 'semester'>) {
  const points = useMemo(() => progress(data, semester), [data.grades, data.subjects, semester])
  return (
    <section className="card g-trend">
      <div className="between">
        <h2>Évolution de la moyenne</h2>
        <small className="row">
          <i /> Objectif {num(data.profile.goal)}/20
        </small>
      </div>
      <div className="g-plot">
        {points.length ? (
          <ResponsiveContainer initialDimension={{ width: 280, height: 175 }} width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 10, left: 0, right: 16, bottom: 0 }}>
              <defs>
                <linearGradient id="grade-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.25} />
                  <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4" />
              <XAxis
                dataKey="date"
                tickFormatter={(date) => day(date).slice(0, 5)}
                tickLine={false}
                axisLine={false}
                minTickGap={24}
                tickMargin={10}
              />
              <YAxis
                width={28}
                domain={[0, 20]}
                ticks={[0, 5, 10, 15, 20]}
                tickLine={false}
                axisLine={false}
              />
              <ReferenceLine y={data.profile.goal} stroke="var(--green)" strokeDasharray="6 4" />
              <Tooltip
                contentStyle={{
                  background: 'var(--card)',
                  border: '1px solid var(--line)',
                  borderRadius: 10,
                }}
                formatter={(v) => [mark(Number(v)) + ' / 20', 'Moyenne']}
                labelFormatter={(v) => day(String(v))}
              />
              <Area
                dataKey="average"
                strokeWidth={2.5}
                stroke="var(--blue)"
                fill="url(#grade-fill)"
                dot={points.length > 24 ? false : { r: 3, strokeWidth: 2, fill: 'var(--card)' }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <small>Ajoute une première note pour tracer ta progression.</small>
        )}
      </div>
    </section>
  )
}

function Metrics({ report }: Pick<Section, 'report'>) {
  const scores = report.subjects.flatMap((s) => s.grades.map((g) => g.score))
  const remaining = report.subjects.map((s) => s.remaining)
  const known = remaining.some((n) => n !== undefined)
  return (
    <section className="card g-metrics">
      <div>
        <small>Moyenne provisoire</small>
        <b className="g-blue">
          {mark(report.average)} <small>/ 20</small>
        </b>
      </div>
      <div>
        <small>Meilleure note</small>
        <b>{scores.length ? mark(Math.max(...scores)) : '—'}</b>
      </div>
      <div>
        <small>Note la plus basse</small>
        <b>{scores.length ? mark(Math.min(...scores)) : '—'}</b>
      </div>
      <div>
        <small>Évaluations restantes</small>
        <b>
          {known
            ? (remaining.includes(undefined) ? '≥ ' : '') +
              remaining.reduce<number>((t, n) => t + (n ?? 0), 0)
            : '—'}
        </b>
      </div>
    </section>
  )
}

function Empty({ openGrade, openSubject, go }: Pick<Section, 'openGrade' | 'openSubject' | 'go'>) {
  return (
    <section className="card g-empty stack">
      <BookOpen size={28} />
      <h2>Construis ton bulletin</h2>
      <small>Ajoute une note sur 20, prépare tes matières ou importe ton relevé.</small>
      <div className="row">
        <button onClick={() => openGrade()}>Saisir une note</button>
        <button onClick={() => openSubject()}>Créer une matière</button>
        <button onClick={() => go('import')}>Importer</button>
      </div>
    </section>
  )
}

function Bulletin(props: Section) {
  const { data, go, report, semester, openGrade, openSubject } = props
  const [subject, setSubject] = useState(''),
    [type, setType] = useState('')
  const [view, setView] = useState('notes')
  useEffect(() => {
    setSubject('')
    setType('')
  }, [data.grades])
  const options = report.subjects.flatMap((s) => s.grades.map((g) => g.type))
  const list = useMemo(
    () =>
      report.subjects
        .flatMap((s) => s.grades.map((g) => ({ s, g })))
        .filter(({ g }) => (!subject || subject === g.subject) && (!type || g.type === type))
        .sort((a, b) => b.g.date.localeCompare(a.g.date)),
    [report, subject, type],
  )
  const [count, setCount] = useState(25)
  const rows = useMemo(
    () =>
      list.slice(0, count).map(({ s, g }) => {
        const without = summary({ ...data, grades: data.grades.filter((n) => n.id !== g.id) }, semester)
        return { s, g, impact: delta(report.average, without.average) }
      }),
    [list, count, data.grades, data.subjects, semester, report],
  )
  return (
    <>
      {report.subjects.length > 0 ? (
        <>
          <Metrics report={report} />
          {options.length > 0 && <Trend data={data} semester={semester} />}
          <section className="card stack">
            <div className="between">
              <div className="tabs">
                <button className={view === 'notes' ? 'active' : ''} onClick={() => setView('notes')}>
                  Notes ({options.length})
                </button>
                <button className={view === 'subjects' ? 'active' : ''} onClick={() => setView('subjects')}>
                  Matières et UE
                </button>
              </div>
              {view === 'notes' ? (
                <div className="row g-filter">
                  <select
                    aria-label="Filtrer par matière"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  >
                    <option value="">Toutes les matières</option>
                    {report.subjects.map((s) => (
                      <option key={s.subject}>{s.subject}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Filtrer par type"
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                  >
                    <option value="">Tous les types</option>
                    {unique(options).map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <button onClick={() => openSubject()}>
                  <Plus size={16} /> Ajouter une matière
                </button>
              )}
            </div>
            {view === 'notes' ? (
              <>
                {!rows.length && <small>Aucune note à afficher pour cette sélection.</small>}
                {rows.length > 0 && (
                  <div className="g-grades">
                    <div className="g-grade g-header">
                      <span>Évaluation</span>
                      <span>Note / 20</span>
                      <span>Coefficient</span>
                      <span>Poids matière</span>
                      <span>Impact semestre</span>
                      <span />
                    </div>
                    {rows.map(({ s, g, impact }) => (
                      <div key={g.id} className="g-grade">
                        <div>
                          <strong>{s.subject}</strong>
                          <small>
                            {g.type} · {day(g.date)}
                          </small>
                        </div>
                        <b className="g-blue">{mark(g.score)}</b>
                        <span>
                          <small>Coeff. </small>
                          {num(g.weight)}
                        </span>
                        <span>
                          <small>Poids </small>
                          {mark((g.weight / s.weightSum) * 100)} %
                        </span>
                        <span>
                          <small>Impact </small>
                          <Change value={impact} />
                        </span>
                        <button
                          className="icon ghost"
                          aria-label={'Modifier la note de ' + s.subject + ' du ' + day(g.date)}
                          onClick={() => openGrade(g)}
                        >
                          <Pencil size={15} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {rows.length < list.length && (
                  <button onClick={() => setCount((c) => c + 25)}>
                    Voir plus <ChevronDown size={16} />
                  </button>
                )}
                <small>
                  Le poids mesure la part de la note dans sa matière. L’impact correspond à la différence de
                  moyenne semestrielle avec et sans cette note. Les filtres modifient seulement la liste.
                </small>
              </>
            ) : (
              <Units {...props} />
            )}
          </section>
        </>
      ) : (
        <Empty {...props} />
      )}
      <div className="card between">
        <div>
          <h3>Teste une future note</h3>
          <small>Compare plusieurs scénarios sans changer ton bulletin.</small>
        </div>
        <button onClick={() => go('simulator')}>
          <Calculator size={16} /> Simuler <ArrowRight size={15} />
        </button>
      </div>
    </>
  )
}

function Units({ report, openSubject, data }: Section) {
  return (
    <>
      {report.units.map((u) => (
        <section className="g-unit" key={u.ue}>
          <div className="between">
            <h3>
              {u.ue} <small>· {num(u.ects)} ECTS</small>
            </h3>
            <b>{mark(u.average)} / 20</b>
          </div>
          {u.subjects.map((s) => {
            const state =
              s.average === null
                ? 'Données insuffisantes'
                : s.average >= data.profile.goal
                  ? 'Objectif atteint'
                  : s.remaining === 0
                    ? 'Objectif non atteint'
                    : 'À surveiller'
            return (
              <div key={s.subject} className="g-subject">
                <div>
                  <strong>{s.subject}</strong>
                  <small>
                    {s.excluded ? 'Hors moyenne' : 'Poids ' + num(s.weight)}
                    {s.automatic ? ' · à vérifier' : ''}
                    {s.remaining === undefined ? '' : ' · reste ' + s.remaining}
                  </small>
                </div>
                <span className={state === 'Objectif atteint' ? 'g-good' : 'muted'}>
                  {s.excluded ? '—' : state}
                </span>
                <b>{mark(s.average)}</b>
                <button
                  className="icon ghost"
                  aria-label={'Modifier la matière ' + s.subject}
                  onClick={() => openSubject(s)}
                >
                  <Pencil size={15} />
                </button>
              </div>
            )
          })}
        </section>
      ))}
      <small>
        Objectif personnel de {num(data.profile.goal)}/20. Le poids compare les matières d’une même UE. Les
        ECTS pondèrent les UE du semestre. Les matières sans note restent hors du calcul.
      </small>
    </>
  )
}

function gradesNeeded(l: number | null, h: number | null, goal: number | null) {
  if (goal === null || l === null || h === null) return '—'
  const n = minimum(l, h, goal)
  return n === null ? 'Impossible' : mark(n)
}
function Targets({
  report,
  data,
  semester,
  choose,
}: {
  report: Report
  data: Data
  semester: string
  choose: (subject: string, weight: number) => void
}) {
  const [goalText, setGoal] = useState(num(data.profile.goal)),
    [coefficient, setWeight] = useState('1')
  const target = decimal(goalText),
    weight = decimal(coefficient)
  const ranks = useMemo(() => {
    if (!isWeight(weight)) return []
    return report.subjects
      .filter((s) => !s.excluded)
      .map((s) => {
        const calculate = (score: number) => simulate(data, semester, [{ subject: s.subject, weight, score }])
        const low = calculate(0),
          high = calculate(20)
        const matter = (r: Report) => r.subjects.find((x) => x.subject === s.subject)!.average
        return {
          subject: s.subject,
          low: low.average,
          high: high.average,
          first: matter(low),
          last: matter(high),
          impact: ((high.average ?? 0) - (low.average ?? 0)) / 20,
        }
      })
      .sort((a, b) => b.impact - a.impact)
  }, [report, semester, weight])
  return (
    <section className="card stack">
      <div className="between">
        <div>
          <h2>Quelle note viser ?</h2>
          <small>Prochaine épreuve, une matière à la fois</small>
        </div>
        <div className="g-pair">
          <label>
            Objectif / 20
            <input inputMode="decimal" value={goalText} onChange={(e) => setGoal(e.target.value)} />
          </label>
          <label>
            Coefficient visé
            <input inputMode="decimal" value={coefficient} onChange={(e) => setWeight(e.target.value)} />
          </label>
        </div>
      </div>
      {!isScore(target) || !isWeight(weight) ? (
        <div role="alert" className="g-error">
          Choisis un objectif entre 0 et 20 et un coefficient strictement positif.
        </div>
      ) : (
        <>
          <div>
            <div className="g-rank g-header">
              <span>Matière</span>
              <span>Pour la matière</span>
              <span>Pour le semestre</span>
              <span>Impact par point</span>
              <span />
            </div>
            {ranks.map((r) => (
              <div key={r.subject} className="g-rank">
                <strong>{r.subject}</strong>
                <span>
                  <small>Matière </small>
                  {gradesNeeded(r.first, r.last, target)}
                </span>
                <span>
                  <small>Semestre </small>
                  {gradesNeeded(r.low, r.high, target)}
                </span>
                <span className="g-blue">
                  <small>Impact </small>+{r.impact.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}
                </span>
                <button
                  className="icon ghost"
                  aria-label={'Simuler en ' + r.subject}
                  onClick={() => choose(r.subject, weight)}
                >
                  <ArrowRight size={17} />
                </button>
              </div>
            ))}
          </div>
          <small>
            Chaque ligne part de tes notes enregistrées. Les deux minimums sont arrondis au centième
            supérieur. L’impact mesure le gain sur le semestre pour un point de plus à cette épreuve.
          </small>
        </>
      )}
    </section>
  )
}

function Validation({ report, rules, onRules }: { report: Report; rules: Rules; onRules: () => void }) {
  const result = validation(report, rules)
  const [all, setAll] = useState(false)
  const details = Object.entries(limits).flatMap(([k, label]) => {
    const limit = rules[k as keyof typeof limits]
    return limit === undefined ? [] : [label + ' ' + num(limit)]
  })
  function exportConfig() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ ...rules, reference: undefined }, null, 2)], { type: 'application/json' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'regles-' + rules.semester + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  return (
    <section className="card stack g-validation">
      <div className="between">
        <div>
          <h2>Validation simulée</h2>
          <small>
            {rules.source || 'Hypothèses personnelles'} · {rules.semester}
          </small>
        </div>
        <div className="row">
          <button
            className="icon"
            aria-label="Exporter les règles JSON"
            title="Exporter les règles JSON"
            onClick={exportConfig}
          >
            <Download size={16} />
          </button>
          <button onClick={onRules}>
            <Settings2 size={16} /> Configurer les règles
          </button>
        </div>
      </div>
      <div className="between g-inset">
        <strong>{result.status}</strong>
        {rules.unitMin !== undefined && (
          <span>
            {num(result.credits)}
            {rules.credits === undefined ? '' : ' / ' + num(rules.credits)} ECTS estimés
          </span>
        )}
      </div>
      {!!result.failures.length && (
        <div className="g-warn">
          {(all ? result.failures : result.failures.slice(0, 3)).map((reason, i) => (
            <div key={i}>{reason}</div>
          ))}
          {result.failures.length > 3 && (
            <button className="ghost" onClick={() => setAll(!all)}>
              {all ? 'Réduire' : 'Voir tous les écarts'}
            </button>
          )}
        </div>
      )}
      {details.length > 0 && (
        <small>
          {details.join(' · ')} · Compensation{' '}
          {{ unit: 'dans l’UE', semester: 'par semestre', none: 'désactivée' }[rules.compensation]}
        </small>
      )}
      {rules.reference && validAttachment(rules.reference) && (
        <a href={rules.reference.url} download={rules.reference.name}>
          <FileText size={15} /> {rules.reference.name}
        </a>
      )}
      <small>
        Ces critères s’appliquent aux seules données renseignées. Seul le jury décide de la validation
        officielle.
      </small>
    </section>
  )
}

type Hypothesis = { id: string; subject: string; score: string; weight: string; replace?: string }
function hypothetical(subject: string, weight = 1): Hypothesis {
  return { id: uid(), subject, score: '15', weight: num(weight) }
}
const modes = ['Pessimiste', 'Réaliste', 'Optimiste', 'Personnalisé']
function Simulator(props: Section & { onRules: () => void }) {
  const { report, semester, data, onRules } = props
  const { subjects } = report
  const rules: Rules =
    data.rules?.semester === semester
      ? data.rules
      : { semester, source: '', compensation: 'none', resit: 'none' }
  const [changes, setChanges] = useState(() => (subjects.length ? [hypothetical(subjects[0].subject)] : []))
  const [mode, setMode] = useState(3)
  const panel = useRef<HTMLDivElement>(null)
  function edit(index: number, patch: Partial<Hypothesis>) {
    setMode(3)
    setChanges((rows) => rows.map((h, i) => (i === index ? { ...h, ...patch } : h)))
  }
  function apply(index: number) {
    setMode(index)
    if (index === 3) return
    setChanges((rows) =>
      rows.map((h) => {
        const base = subjects.find((s) => s.subject === h.subject)?.average ?? data.profile.goal
        return {
          ...h,
          score: num(Math.min(20, Math.max(0, Math.round((base + (index - 1) * 3) * 100) / 100))),
        }
      }),
    )
  }
  function add(subject?: string, weight = 1) {
    const firstUnused = subjects.find((s) => !changes.some((h) => h.subject === s.subject))
    setChanges((rows) => [
      ...rows,
      hypothetical(subject ?? firstUnused?.subject ?? subjects[0].subject, weight),
    ])
    setMode(3)
  }
  const scenarios: Scenario[] = []
  const replaced = new Set<string>()
  changes.forEach((h) => {
    const weight = decimal(h.weight),
      score = decimal(h.score)
    if (!isScore(score) || !isWeight(weight) || !subjects.some((s) => s.subject === h.subject)) return
    const replace = rules.resit === 'none' ? undefined : h.replace
    if (replace) {
      if (replaced.has(replace)) return
      replaced.add(replace)
    }
    scenarios.push({ subject: h.subject, weight, score, replace })
  })
  const valid = changes.length === scenarios.length
  const after = valid ? simulate(data, semester, scenarios, rules.resit) : report
  const selected = unique(changes.map((h) => h.subject))
  const subjectLines = selected.map((label) => ({
    label,
    before: report.subjects.find((s) => s.subject === label)?.average ?? null,
    value: after.subjects.find((s) => s.subject === label)?.average ?? null,
  }))
  const unitLines = report.units
    .filter((u) => u.subjects.some((s) => selected.includes(s.subject)))
    .map((u) => ({
      label: 'UE · ' + u.ue,
      before: u.average,
      value: after.units.find((o) => o.ue === u.ue)?.average ?? null,
    }))
  const validationSection = <Validation report={after} rules={rules} onRules={onRules} />
  if (!subjects.length)
    return (
      <>
        <Empty {...props} />
        {validationSection}
      </>
    )
  return (
    <>
      {valid && (
        <>
          <Overview report={after} semester={semester} projected />
          <div className="card between">
            <span>Avant simulation · {mark(report.average)} / 20</span>
            <strong>Après · {mark(after.average)} / 20</strong>
            <Change value={delta(after.average, report.average)} />
          </div>
        </>
      )}
      <div className="g-simulator">
        <section ref={panel} className="card stack">
          <div className="between">
            <h2>Hypothèses</h2>
            <button
              className="ghost"
              onClick={() => {
                setChanges([hypothetical(subjects[0].subject)])
                setMode(3)
              }}
            >
              <RotateCcw size={15} /> Réinitialiser
            </button>
          </div>
          <div className="g-modes">
            {modes.map((label, i) => (
              <button
                aria-pressed={mode === i}
                key={label}
                className={mode === i ? 'active' : ''}
                onClick={() => apply(i)}
              >
                {label}
              </button>
            ))}
          </div>
          <small>
            {mode === 3
              ? 'Les notes simulées restent ici et disparaissent en quittant la page.'
              : 'Base personnelle par matière ou objectif si absent. Écart de ' +
                ['−3 points', '0 point', '+3 points'][mode] +
                '.'}
          </small>
          {changes.map((h, i) => {
            const score = decimal(h.score)
            const matter = subjects.find((s) => s.subject === h.subject)
            const retake = rules.resit !== 'none' && h.replace
            return (
              <div key={h.id} className="g-hypothesis stack">
                <div className="g-selectline">
                  <label>
                    Matière
                    <select
                      value={h.subject}
                      onChange={(e) => edit(i, { subject: e.target.value, replace: undefined })}
                    >
                      {subjects.map((s) => (
                        <option key={s.subject}>{s.subject}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="icon ghost"
                    aria-label={'Retirer l’hypothèse ' + (i + 1)}
                    onClick={() => setChanges((rows) => rows.filter((r) => r.id !== h.id))}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                {rules.resit !== 'none' && !!matter?.grades.length && (
                  <label>
                    Épreuve
                    <select
                      value={h.replace ?? ''}
                      onChange={(e) => {
                        const g = matter.grades.find((g) => g.id === e.target.value)
                        edit(i, { replace: g?.id, weight: num(g?.weight ?? 1) })
                      }}
                    >
                      <option value="">Nouvelle évaluation</option>
                      {matter.grades.map((g) => (
                        <option key={g.id} value={g.id}>
                          Rattrapage · {g.type} · {day(g.date)} · {mark(g.score)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="g-pair">
                  <label>
                    Note simulée / 20
                    <input
                      inputMode="decimal"
                      value={h.score}
                      onChange={(e) => edit(i, { score: e.target.value })}
                    />
                  </label>
                  <label>
                    Coefficient
                    <input
                      inputMode="decimal"
                      readOnly={!!retake}
                      value={h.weight}
                      onChange={(e) => edit(i, { weight: e.target.value })}
                    />
                  </label>
                </div>
                {!retake && (
                  <div className="row">
                    {['Partiel', 'DS', 'TP / CC'].map((label) => (
                      <button
                        type="button"
                        key={label}
                        aria-pressed={decimal(h.weight) === examWeight(label)}
                        onClick={() => edit(i, { weight: String(examWeight(label)) })}
                      >
                        {label} × {examWeight(label)}
                      </button>
                    ))}
                  </div>
                )}
                <div className="g-range">
                  <span>0</span>
                  <input
                    type="range"
                    min="0"
                    max="20"
                    step="0.05"
                    aria-label={'Curseur ' + h.subject}
                    value={isScore(score) ? score : 0}
                    onChange={(e) => edit(i, { score: num(Number(e.target.value)) })}
                  />
                  <span>20</span>
                </div>
                {retake && (
                  <small>
                    {rules.resit === 'best'
                      ? 'La meilleure note est retenue.'
                      : 'La dernière note est retenue.'}
                  </small>
                )}
              </div>
            )
          })}
          <button onClick={() => add()}>
            <Plus size={16} /> Ajouter une hypothèse
          </button>
        </section>
        <div className="stack">
          <section className="card stack" aria-live="polite">
            <div className="between">
              <h2>Impact sur le semestre</h2>
              <span className="pill">Simulation</span>
            </div>
            {valid ? (
              <>
                <div className="between g-inset">
                  <div>
                    <small>Moyenne projetée</small>
                    <div className="g-big">
                      {mark(after.average)} <small>/ 20</small>
                    </div>
                  </div>
                  <Change value={delta(after.average, report.average)} />
                </div>
                <div className="g-results">
                  <div>
                    <small>Moyenne</small>
                    <small>Actuelle</small>
                    <small>Projetée</small>
                  </div>
                  {[
                    ...subjectLines,
                    ...unitLines,
                    { label: 'Semestre', before: report.average, value: after.average },
                  ].map((s, i) => (
                    <div key={i}>
                      <span>{s.label}</span>
                      <span>{mark(s.before)}</span>
                      <b className="g-blue">{mark(s.value)}</b>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div role="alert" className="g-error">
                Vérifie les notes de 0 à 20, les coefficients positifs et les rattrapages en double.
              </div>
            )}
          </section>
          {valid ? validationSection : <button onClick={onRules}>Configurer les règles</button>}
        </div>
      </div>
      <Targets
        data={data}
        report={report}
        semester={semester}
        choose={(subject, weight) => {
          setChanges([hypothetical(subject, weight)])
          setMode(3)
          panel.current?.scrollIntoView({ block: 'start' })
        }}
      />
      <section className="card stack">
        <h2>Objectifs actuels par matière</h2>
        <Units {...props} />
      </section>
    </>
  )
}

function Stats({ data, save, report, semester, openSubject, go }: Section) {
  const { rate, taught } = attendance(data.absences, data.lessons)
  const [minutes, setMinutes] = useState(String(data.revisionMinutes))
  const [editing, setEditing] = useState(false)
  const [sort, setSort] = useState('asc')
  const [error, setError] = useState('')
  const ranked = report.subjects
    .filter((s) => s.average !== null)
    .sort((a, b) => (a.average! - b.average!) * (sort === 'asc' ? 1 : -1))
  const done = ranked.filter((s) => s.average! >= data.profile.goal).length
  const top = report.subjects
    .flatMap((s) => s.grades)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5)
  function update(e: FormEvent) {
    e.preventDefault()
    const n = decimal(minutes)
    if (n === null || !Number.isInteger(n) || n > 1e7)
      return setError('Saisis un nombre entier de minutes de 0 à 10 000 000.')
    save({ revisionMinutes: n })
    setEditing(false)
    setError('')
  }
  return (
    <>
      <Metrics report={report} />
      <Trend data={data} semester={semester} />
      <div className="g-simulator">
        <section className="card stack">
          <div className="between">
            <h2>Par matière</h2>
            <select aria-label="Trier les matières" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="asc">À renforcer</option>
              <option value="desc">Meilleures moyennes</option>
            </select>
          </div>
          <small>
            {done} / {ranked.length} objectifs atteints · cible {num(data.profile.goal)}/20
          </small>
          {ranked.map((s) => (
            <button
              className="g-bar ghost"
              key={s.subject}
              onClick={() => openSubject(s)}
              title="Modifier la matière"
            >
              <span>{s.subject}</span>
              <strong>{mark(s.average)}</strong>
              <span className="g-track">
                <span
                  style={{
                    width: s.average! * 5 + '%',
                    background: s.average! >= data.profile.goal ? 'var(--green)' : 'var(--blue)',
                  }}
                />
                <i style={{ left: data.profile.goal * 5 + '%' }} />
              </span>
            </button>
          ))}
          {!ranked.length && <button onClick={() => go('grades')}>Renseigner mes notes</button>}
        </section>
        <div className="stack">
          <section className="card stack">
            <h2>Moyennes par semestre</h2>
            {unique([semester, ...data.grades.map((g) => g.semester)])
              .sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }))
              .map((s) => (
                <div key={s} className="between">
                  <strong>{s}</strong>
                  <b>{mark(summary(data, s).average)} / 20</b>
                </div>
              ))}
          </section>
          <section className="card stack">
            <h2>Plus gros coefficients</h2>
            <small>Coefficients bruts des évaluations · {semester}</small>
            {top.map((g) => (
              <div key={g.id} className="between">
                <span>
                  {g.subject} · {g.type}
                </span>
                <b>× {num(g.weight)}</b>
              </div>
            ))}
            {!top.length && <small>Aucune évaluation.</small>}
          </section>
        </div>
      </div>
      <section className="card stack">
        <div className="between">
          <h2>Activité générale</h2>
          <small>Toutes périodes confondues</small>
        </div>
        <div className="g-metrics">
          <div>
            <small>Présence</small>
            <b>{rate === null ? '—' : mark(rate) + ' %'}</b>
          </div>
          <div>
            <small>Heures de cours</small>
            <b>{formatDuration(taught)}</b>
          </div>
          <div>
            <small>Tâches terminées</small>
            <b>
              {data.tasks.filter((t) => t.status === 'Terminé').length} / {data.tasks.length}
            </b>
          </div>
          <div>
            <small>Révisions</small>
            <div className="row">
              <b>{formatDuration(data.revisionMinutes)}</b>
              <button
                className="icon ghost"
                aria-label="Modifier le temps de révision"
                onClick={() => setEditing(!editing)}
              >
                <Pencil size={15} />
              </button>
            </div>
          </div>
        </div>
        {editing && (
          <form className="row" onSubmit={update}>
            <label>
              Total révisé en minutes
              <input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </label>
            <button className="primary">Enregistrer</button>
            {error && (
              <div className="g-error" role="alert">
                {error}
              </div>
            )}
          </form>
        )}
      </section>
    </>
  )
}

function Review({ data, save }: Section) {
  const [head, ...rows] = data.auriga?.grades?.rows ?? []
  const [message, setMessage] = useState('')
  if (!head || !rows.length) return null
  const options = preset()
  const key = aurigaId
  return (
    <details className="card stack">
      <summary>Associer les notes Auriga au S1 · {rows.length} évaluations</summary>
      <p>
        Vérifie la matière et le barème sur 20. Renseigne uniquement les coefficients confirmés. Un champ vide
        conserve le bulletin actuel.
      </p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const form = new FormData(e.currentTarget),
            grades = [...data.grades],
            subjects = [...data.subjects]
          let count = 0
          for (const [i, r] of rows.entries()) {
            const raw = String(form.get('w' + i) ?? '').trim()
            if (!raw) continue
            const subject = options.find((o) => o.subject === form.get('s' + i))
            const weight = decimal(raw),
              score = decimal(r[4] ?? '')
            const date = aurigaGradeDate(r[8])
            if (!date) return setMessage('Date invalide à la ligne ' + (i + 1) + '. Corrige le tableau importé.')
            if (!subject || !isWeight(weight) || !isScore(score))
              return setMessage('Vérifie la ligne ' + (i + 1) + '.')
            const id = key(r),
              type = r[3] || r[2] || 'Évaluation'
            const entry = {
              id,
              score,
              weight,
              date,
              type,
              subject: subject.subject,
              semester: 'S1',
              ue:
                subjects.find((s) => s.semester === 'S1' && s.subject === subject.subject)?.ue ?? subject.ue,
            }
            if (
              grades.some(
                (g) =>
                  g.id !== id &&
                  g.semester === 'S1' &&
                  g.subject === entry.subject &&
                  g.date === date &&
                  g.type === type,
              ) ||
              rows.filter((v) => key(v) === id).length > 1
            )
              return setMessage('Doublon possible à la ligne ' + (i + 1) + '. Vérifie le bulletin.')
            const index = grades.findIndex((g) => g.id === id)
            if (index < 0) grades.push(entry)
            else grades[index] = entry
            count++
          }
          if (!count) return setMessage('Indique au moins un coefficient.')
          for (const o of options)
            if (!subjects.some((s) => s.semester === 'S1' && s.subject === o.subject))
              subjects.push({
                ...o,
                ects: subjects.find((s) => s.semester === 'S1' && s.ue === o.ue)?.ects ?? o.ects,
              })
          save({ grades, subjects })
          setMessage(count + ' évaluations traitées · paramètres existants conservés.')
        }}
      >
        {rows.map((r, i) => {
          const guess = matchSubject(r)
          const current = data.grades.find((g) => g.id === key(r))
          return (
            <div key={key(r) + i} className="fdp-row">
              <strong>
                {i + 1}. {r[2] || r[1]} · {r[4]}{' '}
                <small>
                  {r[3]} {r[8]}
                </small>
              </strong>
              <select
                name={'s' + i}
                aria-label={'Matière Auriga ' + (i + 1)}
                defaultValue={current?.subject ?? guess?.subject ?? ''}
              >
                <option value="">Choisir la matière</option>
                {options.map((o) => (
                  <option key={o.subject} value={o.subject}>
                    {o.ue} · {o.subject}
                  </option>
                ))}
              </select>
              <input
                aria-label={'Coefficient Auriga ' + (i + 1)}
                name={'w' + i}
                inputMode="decimal"
                defaultValue={current?.weight ?? (guess ? examWeight(r[3] ?? '') : undefined)}
                placeholder="Coeff."
              />
            </div>
          )
        })}
        <button className="primary">Valider les coefficients et calculer</button>
        <small role="status">{message}</small>
      </form>
    </details>
  )
}
function Overview({
  report,
  semester,
  projected = false,
}: {
  report: Report
  semester: string
  projected?: boolean
}) {
  return (
    <section className="fdp">
      <div className="between">
        <div>
          <small>
            {semester} / {projected ? 'PROJECTION' : 'BULLETIN'}
          </small>
          <h2>{projected ? 'Moyenne simulée' : 'Moyenne provisoire'}</h2>
        </div>
        <b>
          {mark(report.average)} <small>/ 20</small>
        </b>
      </div>
      <div className="coefbar">
        <span>Partiel × 3</span>
        <span>DS × 2</span>
        <span>TP / CC × 1</span>
      </div>
      <small>
        Les UE sont pondérées par ECTS. Dans chaque UE, seuls les poids des matières déjà notées entrent dans
        la moyenne.
      </small>
      <div className="ueCards">
        {report.units.map((u) => {
          const total = u.subjects.reduce((n, s) => n + (s.excluded ? 0 : s.weight), 0)
          const pct = (w: number) =>
            Number(((100 * w) / (total || 1)).toFixed(2)).toLocaleString('fr-FR') + ' %'
          const covered = u.subjects.reduce(
            (n, s) => n + (s.excluded || s.average === null ? 0 : s.weight),
            0,
          )
          return (
            <details key={u.ue} open>
              <summary>
                <div>
                  <strong>{u.ue}</strong> · {u.ects} ECTS<small>{pct(covered)} du poids évalué</small>
                </div>
                <strong>{mark(u.average)}</strong>
              </summary>
              {u.subjects.map((s) => (
                <div key={s.subject} className="subjectLine">
                  <div>
                    {s.subject}
                    <small>
                      {s.grades.map((g) => mark(g.score) + ' × ' + g.weight).join('  +  ') ||
                        (s.excluded ? 'Hors moyenne' : 'En attente')}
                    </small>
                  </div>
                  <span>{pct(s.excluded ? 0 : s.weight)}</span>
                  <strong>{mark(s.average)}</strong>
                </div>
              ))}
            </details>
          )
        })}
      </div>
    </section>
  )
}
function Curriculum({ data, save, semester }: Pick<Section, 'data' | 'save' | 'semester'>) {
  if (semester !== 'S1') return null
  const available = preset().filter(
    (s) => !data.subjects.some((o) => o.semester === semester && o.subject === s.subject),
  )
  function apply() {
    if (
      !confirm(
        'Ajouter ' +
          available.length +
          ' matières au S1 ? Les noms identiques des notes sans pondération reprendront ces poids. Vérifie les libellés différents pour éviter les doublons.',
      )
    )
      return
    const known = data.subjects.filter((s) => s.semester === semester)
    save({
      subjects: [
        ...data.subjects,
        ...available.map((s) => ({ ...s, ects: known.find((o) => o.ue === s.ue)?.ects ?? s.ects })),
      ],
    })
  }
  return (
    <details className="card g-more">
      <summary>Grille IPSA · Aéro 2 S1 · 2026–2027</summary>
      <div className="stack">
        <small>
          Fiche IPSA Aéro 2 · promo 2030 · S1 2026–2027. 18 matières, 5 UE, 30 ECTS. Voltaire exclu, bonus de
          langue non appliqué. Les durées DS et partiel ne fixent pas les coefficients des épreuves. La
          moyenne par ECTS est une estimation.
        </small>
        {available.length ? (
          <button onClick={apply}>Ajouter les {available.length} matières manquantes</button>
        ) : (
          <small>Toutes les matières sont présentes.</small>
        )}
      </div>
    </details>
  )
}
export default function GradesPage(props: Props) {
  const { data, page, save, go, editing, onClose } = props
  const [selected, setSelected] = useState(data.profile.semester)
  const [dialog, setDialog] = useState<Editor>()
  const external = editing ? data.grades.find((g) => g.id === editing) : undefined
  const semester = external?.semester ?? selected
  const report = useMemo(() => summary(data, semester), [data.grades, data.subjects, semester])
  const semesters = unique([
    data.profile.semester,
    ...Array.from({ length: 10 }, (_, i) => 'S' + (i + 1)),
    ...data.grades.map((g) => g.semester),
    ...data.subjects.map((s) => s.semester),
  ]).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }))
  const editor: Editor | undefined = editing ? { kind: 'grade', grade: external } : dialog
  const edit = {
    data,
    save,
    semester,
    report,
    close: () => {
      if (editing) {
        setSelected(semester)
        onClose?.()
      }
      setDialog(undefined)
    },
  }
  const section: Section = {
    ...props,
    semester,
    report,
    openGrade: (grade) => setDialog({ kind: 'grade', grade }),
    openSubject: (subject) => setDialog({ kind: 'subject', subject }),
  }
  return (
    <div className="g-page stack">
      <div className="between g-tools">
        <div className="row">
          <select value={semester} aria-label="Semestre" onChange={(e) => setSelected(e.target.value)}>
            {semesters.map((s) => (
              <option key={s} value={s}>
                {s}
                {s === data.profile.semester ? ' · Actuel' : ''}
              </option>
            ))}
          </select>
          <small>
            {report.subjects.length} matière{report.subjects.length !== 1 ? 's' : ''} · {report.units.length}{' '}
            UE
          </small>
        </div>
        <div className="row">
          {page !== 'grades' && (
            <button onClick={() => go('grades')}>
              <BookOpen size={16} /> Mes notes
            </button>
          )}
          {page !== 'simulator' && (
            <button onClick={() => go('simulator')}>
              <SlidersHorizontal size={16} /> Simulateur
            </button>
          )}
          {page === 'grades' && (
            <button className="primary" onClick={() => section.openGrade()}>
              <Plus size={16} /> Ajouter une note
            </button>
          )}
          {page === 'simulator' && (
            <button onClick={() => section.openSubject()}>
              <Plus size={16} /> Ajouter une matière
            </button>
          )}
        </div>
      </div>
      {page === 'grades' && <Overview report={report} semester={semester} />}
      {page !== 'stats' && semester === 'S1' && (
        <>
          <Review {...section} />
          <Curriculum {...section} />
        </>
      )}
      {report.rejected > 0 && (
        <div className="g-error" role="alert">
          {report.rejected} ligne(s) invalide(s) exclue(s) de la moyenne.
        </div>
      )}
      {report.subjects.some((s) => s.automatic) && (
        <small>Les matières et UE sans pondération comptent chacune pour 1.</small>
      )}
      {page === 'grades' ? (
        <Bulletin key={semester} {...section} />
      ) : page === 'stats' ? (
        <Stats key={semester} {...section} />
      ) : (
        <Simulator
          key={semester + JSON.stringify(report.subjects.map((s) => s.subject).sort())}
          {...section}
          onRules={() => setDialog({ kind: 'rules' })}
        />
      )}

      {editor?.kind === 'grade' && <GradeEditor {...edit} grade={editor.grade} />}
      {editor?.kind === 'subject' && <SubjectEditor {...edit} subject={editor.subject} />}
      {editor?.kind === 'rules' && <RuleEditor {...edit} />}
    </div>
  )
}
