import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  FileUp,
  MapPin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { type Props, type Lesson, type Data, localDate, uid } from './model'
import { diffLesson, exportICS, lessonTypes, withHistory } from './imports'
import { download, HistoryPanel, ImportPanel } from './ImportPanel'
import {
  byDay,
  clock,
  dayOffset,
  duration,
  lanes,
  minutes,
  move,
  shortDate,
  slots,
  startWeek,
} from './calendarTime'
import './calendar.css'
import Exams, { preparation } from './Exams'
import { examSnapshot, fromAuriga, saveExamPlan } from './examSchedule'

type View = 'Jour' | 'Semaine' | 'Mois' | 'Liste'
type Edit = (lesson: Lesson) => void
const longDate = (date: string) =>
  shortDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const title = (l: Lesson) =>
  [
    l.subject,
    l.type === 'Examen' ? 'Partiel · Examen' : l.type,
    clock(l),
    duration(minutes(l)),
    l.room,
    l.teacher,
    l.group,
    l.campus,
    l.cancelled ? 'Annulé' : '',
  ]
    .filter(Boolean)
    .join(' · ')
const blank = (data: Data, day: string, exam: boolean): Lesson => ({
  id: uid(),
  subject: '',
  type: exam ? 'Examen' : 'CM',
  start: day + 'T09:00',
  end: day + 'T10:30',
  room: '',
  teacher: '',
  group: data.profile.td,
  campus: data.profile.campus,
})
const colors = ['#3467e7', '#128578', '#ac631b', '#8653d9', '#c94b71', '#127999', '#5d7928', '#b8542e']
function accent(l: Lesson) {
  const n = Array.from(l.subject).reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0), 0)
  return {
    '--accent': l.cancelled
      ? 'var(--muted)'
      : l.type === 'Examen'
        ? 'var(--exam-accent)'
        : colors[Math.abs(n) % colors.length],
  } as CSSProperties
}
function validLink(value: string) {
  try {
    const u = new URL(value)
    return u.protocol === 'https:' && !u.username && !u.password
  } catch {
    return false
  }
}

function Editor({
  initial,
  data,
  close,
  submit,
  remove,
}: {
  initial: Lesson
  data: Data
  close: () => void
  submit: Edit
  remove?(): void
}) {
  const [item, setItem] = useState(initial)
  const [chapters, setChapters] = useState(initial.chapters?.map((c) => c.title).join('\n') ?? '')
  const [coef, setCoef] = useState(initial.weight?.toString() ?? '')
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
  const patch = (changes: Partial<Lesson>) => {
    setConfirm(false)
    setError('')
    setItem({ ...item, ...changes })
  }
  const exam = item.type === 'Examen'
  const imported = fromAuriga(item)
  const day = item.start.slice(0, 10)
  const suggestions = [...new Set([...data.subjects, ...data.grades, ...data.lessons].map((i) => i.subject))]
  function commit() {
    if (!item.subject.trim()) return setError('Indique une matière ou un intitulé.')
    if (!(Date.parse(item.start) < Date.parse(item.end)))
      return setError('La fin doit suivre le début du cours.')
    if (exam && item.link && !validLink(item.link))
      return setError('Utilise un lien HTTPS sans identifiants.')
    if (exam && item.revision && item.revision >= item.start)
      return setError('La révision doit précéder le partiel.')
    if (
      exam &&
      coef &&
      (!/^\d+([.,]\d+)?$/.test(coef) ||
        !(Number(coef.replace(',', '.')) > 0 && Number(coef.replace(',', '.')) <= 1e5))
    )
      return setError('Indique un coefficient positif ou laisse le champ vide.')
    const list = chapters
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
    const next = {
      ...item,
      subject: item.subject.trim(),
      room: item.room.trim(),
      teacher: item.teacher.trim(),
      group: item.group.trim(),
      campus: item.campus.trim(),
    }
    if (exam) {
      next.weight = coef ? Number(coef.replace(',', '.')) : undefined
      next.chapters = [...new Set(list)].map((title) => ({
        title,
        done: !!item.chapters?.some((c) => c.title === title && c.done),
      }))
    }
    submit(next)
  }
  return (
    <dialog
      ref={dialog}
      className="cal-dialog"
      aria-labelledby="lesson-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <form
        className="cal-stack"
        onSubmit={(e) => {
          e.preventDefault()
          commit()
        }}
      >
        <div className="between">
          <h2 id="lesson-title">
            {remove || imported ? 'Modifier' : 'Ajouter'} {exam ? 'un partiel' : 'un cours'}
          </h2>
          <button type="button" className="icon ghost" onClick={close} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>
        {imported ? (
          <div className="exam-source">
            <strong>{item.subject}</strong>
            <div>{[longDate(day), clock(item), item.room].filter(Boolean).join(' · ')}</div>
            <small>
              Les horaires et les salles viennent d’Auriga. Tu peux personnaliser tes révisions et ton rappel
              ici.
            </small>
          </div>
        ) : (
          <>
            <label>
              Matière
              <input
                autoFocus
                required
                maxLength={160}
                list="cal-subjects"
                value={item.subject}
                onChange={(e) => patch({ subject: e.target.value })}
              />
            </label>
            <datalist id="cal-subjects">
              {suggestions.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </datalist>
            <div className="cal-fields">
              <label>
                Type
                <select
                  value={item.type}
                  onChange={(e) => {
                    const type = e.target.value
                    patch({
                      type,
                      group: type === 'TP' ? data.profile.tp : type === 'TD' ? data.profile.td : item.group,
                    })
                  }}
                >
                  {[...new Set([...lessonTypes, item.type])].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label>
                Date
                <input
                  type="date"
                  min="1900-01-01"
                  max="2200-12-31"
                  required
                  value={day}
                  onChange={(e) => {
                    if (e.target.value)
                      patch({
                        start: e.target.value + item.start.slice(10),
                        end: e.target.value + item.end.slice(10),
                      })
                  }}
                />
              </label>
              <label>
                Début
                <input
                  type="time"
                  required
                  value={item.start.slice(11)}
                  onChange={(e) => patch({ start: day + 'T' + e.target.value })}
                />
              </label>
              <label>
                Fin
                <input
                  type="time"
                  required
                  value={item.end.slice(11)}
                  onChange={(e) => patch({ end: day + 'T' + e.target.value })}
                />
              </label>
              {(
                [
                  ['room', 'Salle'],
                  ['teacher', 'Enseignant'],
                  ['group', 'Groupe'],
                  ['campus', 'Campus'],
                ] as const
              ).map(([field, label]) => (
                <label key={field}>
                  {label}
                  <input
                    maxLength={160}
                    value={item[field]}
                    onChange={(e) => patch({ [field]: e.target.value })}
                  />
                </label>
              ))}
            </div>
          </>
        )}
        <label>
          Rappel avant le début (minutes)
          <input
            type="number"
            placeholder="Sans rappel personnel"
            min={0}
            max={43200}
            step={1}
            value={item.reminder ?? ''}
            onChange={(e) => patch({ reminder: e.target.value === '' ? undefined : Number(e.target.value) })}
          />
        </label>
        {exam && (
          <>
            <div className="cal-fields">
              <label>
                Coefficient
                <input
                  inputMode="decimal"
                  maxLength={12}
                  value={coef}
                  onChange={(e) => setCoef(e.target.value)}
                />
              </label>
              <label>
                Préparation · {preparation(item) ?? 0} %
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={preparation(item) ?? 0}
                  onChange={(e) => patch({ preparation: Number(e.target.value) })}
                />
              </label>
            </div>
            <label>
              Chapitres à réviser, un par ligne
              <textarea
                rows={3}
                maxLength={2000}
                value={chapters}
                onChange={(e) => setChapters(e.target.value)}
              />
            </label>
            <label>
              Objectif de révision
              <input
                maxLength={200}
                value={item.goal ?? ''}
                onChange={(e) => patch({ goal: e.target.value })}
              />
            </label>
            <label>
              Séance de révision
              <input
                type="datetime-local"
                value={item.revision ?? ''}
                onChange={(e) => patch({ revision: e.target.value })}
              />
            </label>
            <label>
              Document utile
              <input
                type="url"
                maxLength={1000}
                placeholder="https://…"
                value={item.link ?? ''}
                onChange={(e) => patch({ link: e.target.value })}
              />
            </label>
          </>
        )}
        {!imported && (
          <label className="cal-check">
            <input
              type="checkbox"
              checked={!!item.cancelled}
              onChange={(e) => patch({ cancelled: e.target.checked })}
            />{' '}
            {exam ? 'Partiel annulé' : 'Cours annulé'}
          </label>
        )}
        {error && (
          <p role="alert" className="cal-error">
            {error}
          </p>
        )}
        {confirm ? (
          <div className="between">
            <b>Retirer définitivement ce créneau ?</b>
            <div className="row">
              <button type="button" onClick={() => setConfirm(false)}>
                Conserver
              </button>
              <button type="button" className="danger" onClick={remove}>
                Supprimer
              </button>
            </div>
          </div>
        ) : (
          <div className="between">
            {remove && (
              <button
                type="button"
                className="danger icon"
                aria-label="Supprimer"
                onClick={() => setConfirm(true)}
              >
                <Trash2 size={17} />
              </button>
            )}
            <div className="row">
              <button type="button" onClick={close}>
                Annuler
              </button>
              <button className="primary">
                <Check size={16} />
                Enregistrer
              </button>
            </div>
          </div>
        )}
      </form>
    </dialog>
  )
}

function DayList({ day, lessons, edit }: { day: string; lessons: Lesson[]; edit: Edit }) {
  const { gaps, overlap, total } = slots(lessons)
  return (
    <article className="cal-day">
      <div className="between">
        <h3>{longDate(day)}</h3>
        <span className="muted">{duration(total)}</span>
      </div>
      {!lessons.length && <p className="muted">Aucun cours ce jour.</p>}
      {lessons.map((l) => (
        <div key={l.id}>
          {gaps[l.id] && (
            <p className="cal-gap">
              <Clock3 size={14} />
              {gaps[l.id].start} – {gaps[l.id].end} · {duration(gaps[l.id].duration)} de libre
            </p>
          )}
          <button
            style={accent(l)}
            data-lesson-id={l.id}
            className={
              'cal-lesson ' + (l.type === 'Examen' ? 'is-exam ' : '') + (l.cancelled ? 'is-cancelled' : '')
            }
            onClick={() => edit(l)}
          >
            <span>
              <b>{clock(l)}</b>
              <small>{duration(minutes(l))}</small>
            </span>
            <span>
              <strong>
                {l.type === 'Examen' ? <span className="cal-tag">Partiel</span> : l.type + ' · '} {l.subject}
              </strong>
              <small>
                {[l.teacher, l.group, l.campus, l.reminder != null ? 'Rappel ' + l.reminder + ' min' : '']
                  .filter(Boolean)
                  .join(' · ')}
              </small>
              {overlap.has(l.id) && <small className="cal-error">Chevauchement</small>}
            </span>
            <span>
              {l.cancelled
                ? 'Annulé'
                : l.room && (
                    <>
                      <MapPin size={14} /> {l.room}
                    </>
                  )}
            </span>
          </button>
        </div>
      ))}
    </article>
  )
}

function Week({
  days,
  daysMap,
  date,
  setDate,
  openDay,
  edit,
}: {
  days: string[]
  daysMap: Map<string, Lesson[]>
  date: string
  setDate: (d: string) => void
  openDay: (d: string) => void
  edit: Edit
}) {
  const lessons = days.flatMap((day) => daysMap.get(day) ?? [])
  const first = Math.floor(Math.min(8, ...lessons.map((l) => dayOffset(l.start))))
  const last = Math.ceil(
    Math.max(
      18,
      ...lessons.map((l) => (l.end.slice(0, 10) === l.start.slice(0, 10) ? dayOffset(l.end) : 24)),
    ),
  )
  const span = last - first
  const today = localDate()
  return (
    <>
      <div className="cal-week" style={{ '--hours': span } as CSSProperties}>
        <div className="cal-hours">
          {Array.from({ length: span }, (_, i) => (
            <small key={i}>{String(i + first).padStart(2, '0')}:00</small>
          ))}
        </div>
        {days.map((day) => {
          const entries = daysMap.get(day) ?? []
          const count = entries.filter((l) => l.type === 'Examen' && !l.cancelled).length
          const blocks = lanes(entries)
          return (
            <div key={day} className={day === today ? 'cal-today' : ''}>
              <button
                className={'cal-date ' + (count ? 'has-exam ' : '') + (day === date ? 'on' : '')}
                aria-label={
                  longDate(day) + (count ? ' · ' + count + ' partiel' + (count > 1 ? 's' : '') : '')
                }
                onClick={() => setDate(day)}
              >
                <small>{shortDate(day, { weekday: 'short' })}</small>
                <b>{Number(day.slice(-2))}</b>
              </button>
              <div className="cal-lane">
                {blocks.some((b) => b.width > 3) ? (
                  <button className="cal-many" onClick={() => openDay(day)}>
                    {entries.length} créneaux
                    {count > 0 && (
                      <span className="cal-tag">
                        {count} partiel{count > 1 ? 's' : ''}
                      </span>
                    )}
                    <ChevronRight />
                  </button>
                ) : (
                  blocks.map(({ lesson: l, lane, width }) => {
                    const start = dayOffset(l.start)
                    const block = (l.end.slice(0, 10) === day ? dayOffset(l.end) : 24) - start
                    return (
                      <button
                        key={l.id}
                        title={title(l)}
                        aria-label={title(l)}
                        className={
                          'cal-block ' +
                          (l.type === 'Examen' ? 'is-exam ' : '') +
                          (l.cancelled ? 'is-cancelled' : '')
                        }
                        onClick={() => edit(l)}
                        style={{
                          ...accent(l),
                          top: (100 * (start - first)) / span + '%',
                          height: 'calc(' + (100 * block) / span + '% - 3px)',
                          left: (100 * lane) / width + '%',
                          width: 'calc(' + 100 / width + '% - 5px)',
                        }}
                      >
                        <b>
                          {l.cancelled ? 'Annulé' : (l.type === 'Examen' ? 'Partiel · ' : '') + l.subject}
                        </b>
                        {block >= 0.8 && <span>{clock(l)}</span>}
                        {block >= 1.15 && (
                          <span>
                            {[l.type === 'Examen' ? '' : l.type, l.room].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </button>
                    )
                  })
                )}
              </div>
            </div>
          )
        })}
      </div>
      <div className="cal-mobile">
        <DayList day={date} lessons={daysMap.get(date) ?? []} edit={edit} />
      </div>
    </>
  )
}

function Month({
  first,
  date,
  daysMap,
  pick,
}: {
  first: string
  date: string
  daysMap: Map<string, Lesson[]>
  pick: (day: string) => void
}) {
  const today = localDate()
  return (
    <div className="cal-month">
      {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((day) => (
        <small key={day}>{day}</small>
      ))}
      {Array.from({ length: 42 }, (_, i) => {
        const day = move(startWeek(first), i)
        const list = (daysMap.get(day) ?? []).filter((l) => !l.cancelled)
        const count = list.filter((l) => l.type === 'Examen').length
        if (count) list.sort((a, b) => Number(b.type === 'Examen') - Number(a.type === 'Examen'))
        return (
          <button
            key={day}
            aria-label={
              longDate(day) +
              ' · ' +
              list.length +
              ' créneaux' +
              (count ? ' dont ' + count + ' partiel' + (count > 1 ? 's' : '') : '')
            }
            className={[
              count ? 'has-exam' : '',
              day === today ? 'cal-today' : '',
              day === date ? 'picked' : '',
              day.slice(0, 7) !== date.slice(0, 7) ? 'outside' : '',
            ].join(' ')}
            onClick={() => pick(day)}
          >
            <b>{Number(day.slice(-2))}</b>
            {list.slice(0, 2).map((l) => (
              <span style={accent(l)} key={l.id} title={title(l)}>
                {l.type === 'Examen' ? 'Partiel · ' : ''}
                {l.subject}
              </span>
            ))}
            {list.length > 2 && <small>+ {list.length - 2}</small>}
            {list.length > 0 && <em>{list.length}</em>}
          </button>
        )
      })}
    </div>
  )
}

export default function Calendar(props: Props & { sourceLessons: Lesson[] }) {
  const { data, go, save, page, editing, onClose } = props
  const exams = page === 'exams'
  const [selected, setSelected] = useState<string>(() => history.state?.examId ?? '')
  const [target, setTarget] = useState('')
  function select(id: string) {
    setSelected(id)
    if (exams) history.replaceState({ ...history.state, examId: id }, '')
  }
  useEffect(() => {
    if (page !== 'calendar' || !target) return
    const button = Array.from(document.querySelectorAll<HTMLButtonElement>('.cal-day [data-lesson-id]')).find(
      (el) => el.dataset.lessonId === target,
    )
    button?.focus({ preventScroll: true })
    button?.scrollIntoView({ block: 'nearest' })
    setTarget('')
  }, [page, target])
  const [date, setDate] = useState(() => localDate())
  const [mode, setMode] = useState<View>('Semaine')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<Lesson>()
  const [now, setNow] = useState(Date.now)
  const [limit, setLimit] = useState(20)
  const [past, setPast] = useState(false)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (exams && editing && editing !== 'new') {
      select(editing)
      onClose?.()
      return
    }
    if (editing) {
      const entry =
        editing === 'new' ? blank(data, localDate(), exams) : data.lessons.find((l) => l.id === editing)
      if (entry) {
        setDraft(entry)
        setDate(entry.start.slice(0, 10))
      }
    } else setDraft(undefined)
  }, [editing, page])
  if (page === 'import') return <ImportPanel {...props} />
  const today = localDate()
  const week = Array.from({ length: 7 }, (_, i) => move(startWeek(date), i))
  const first = date.slice(0, 8) + '01'
  const daysMap = byDay(data.lessons)
  const search = query.trim().toLocaleLowerCase('fr')
  const view = search ? 'Liste' : mode
  const sorted = [...daysMap.values()].flat()
  const examItems = sorted.filter((l) => l.type === 'Examen')
  const upcoming = examItems.find((l) => !l.cancelled && Date.parse(l.start) > now)
  const period = sorted.filter((l) =>
    view === 'Semaine'
      ? week.includes(l.start.slice(0, 10))
      : view === 'Mois'
        ? l.start.startsWith(date.slice(0, 7))
        : view === 'Jour'
          ? l.start.startsWith(date)
          : search
            ? title(l).toLocaleLowerCase('fr').includes(search)
            : past === Date.parse(l.end) < now,
  )
  const groups = Array.from(byDay(period))
  const examCount = period.filter((l) => !l.cancelled && l.type === 'Examen').length
  if (past && !search) groups.reverse()
  const { total, overlap } = slots(period)
  const existing = draft && data.lessons.find((l) => l.id === draft.id)
  function close() {
    setDraft(undefined)
    onClose?.()
  }
  function update(l: Lesson) {
    if (fromAuriga(l)) {
      save(saveExamPlan(data, l))
      return
    }
    const local = props.sourceLessons
    const previous = local.find((e) => e.id === l.id)
    const lessons = previous ? local.map((e) => (e.id === l.id ? l : e)) : [...local, l]
    const diff = diffLesson(previous, l)
    save({ lessons, ...(diff ? { history: withHistory(data, 'Saisie', [diff]) } : {}) })
  }
  function submit(l: Lesson) {
    update(l)
    if (l.type === 'Examen') select(l.id)
    setDate(l.start.slice(0, 10))
    setQuery('')
    if (mode === 'Liste') setPast(Date.parse(l.end) < now)
    close()
  }
  function remove() {
    if (!existing) return
    save({
      lessons: props.sourceLessons.filter((e) => e.id !== existing.id),
      history: withHistory(data, 'Saisie', ['Suppression · ' + title(existing)]),
    })
    close()
  }
  function next(n: number) {
    if (mode === 'Mois') {
      const d = new Date(first + 'T12:00')
      d.setMonth(d.getMonth() + n)
      setDate(localDate(d))
    } else setDate(move(date, n * (mode === 'Jour' ? 1 : 7)))
  }
  function openDay(day: string) {
    setDate(day)
    setMode('Jour')
    setQuery('')
  }
  function showExam(l: Lesson) {
    openDay(l.start.slice(0, 10))
    setTarget(l.id)
    if (exams) go('calendar')
  }
  const heading =
    view === 'Mois'
      ? shortDate(date, { month: 'long', year: 'numeric' })
      : view === 'Jour'
        ? longDate(date)
        : shortDate(week[0]) + ' – ' + shortDate(week[6], { day: 'numeric', month: 'long', year: 'numeric' })
  const compact =
    view === 'Mois'
      ? heading
      : view === 'Jour'
        ? shortDate(date, { day: 'numeric', month: 'short', year: 'numeric' })
        : shortDate(week[0], { day: 'numeric', month: 'short' }) +
          ' – ' +
          shortDate(week[6], { day: 'numeric', month: 'short' })
  const edit = (l: Lesson) => setDraft(l)
  return (
    <div className="stack calendar">
      {!exams && (
        <div className="between cal-actions">
          <div className="row">
            <label className="cal-find">
              <Search size={16} />
              <input
                aria-label="Rechercher un cours"
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setLimit(20)
                }}
                placeholder="Matière, salle, enseignant…"
              />
            </label>
          </div>
          <div className="row">
            <button className="cal-file" aria-label="Importer" onClick={() => go('import')}>
              <FileUp size={16} />
              <span>Importer</span>
            </button>
            <button
              className="cal-file"
              aria-label="ICS"
              disabled={!data.lessons.length}
              title="Exporter tout le planning pour Google Agenda, Outlook ou Apple Calendrier"
              onClick={() => download('planning.ics', exportICS(data.lessons), 'text/calendar')}
            >
              <Download size={16} />
              <span>ICS</span>
            </button>
            <button
              className="primary"
              onClick={() => edit(blank(data, view === 'Liste' ? today : date, false))}
            >
              <Plus size={16} />
              Ajouter un cours
            </button>
          </div>
        </div>
      )}
      {exams ? (
        <Exams
          items={examItems}
          now={now}
          edit={edit}
          update={update}
          select={select}
          selected={selected}
          validLink={validLink}
          add={() => edit(blank(data, today, true))}
          imports={() => go('import')}
          rejected={data.auriga?.exams ? examSnapshot(data.auriga.exams.rows).rejected : 0}
          show={showExam}
        />
      ) : (
        <>
          <section className="card cal-stack cal-board">
            <div className="between cal-modes">
              <div className="tabs cal-tabs">
                {(['Jour', 'Semaine', 'Mois', 'Liste'] as const).map((v) => (
                  <button
                    key={v}
                    className={view === v ? 'active' : ''}
                    onClick={() => {
                      setMode(v)
                      setQuery('')
                      setLimit(20)
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <button className="ghost" aria-label="Partiels" onClick={() => go('exams')}>
                <BookOpen size={16} />
                <span>Partiels</span>
                <ChevronRight size={14} />
              </button>
            </div>
            {view === 'Liste' ? (
              <div className="between">
                {search ? (
                  <h3>Résultats · Toutes les dates</h3>
                ) : (
                  <div className="tabs">
                    <button className={!past ? 'active' : ''} onClick={() => setPast(false)}>
                      À venir
                    </button>
                    <button className={past ? 'active' : ''} onClick={() => setPast(true)}>
                      Passés
                    </button>
                  </div>
                )}
                <small>
                  {period.length} créneau{period.length > 1 ? 'x' : ''} · {duration(total)}
                </small>
              </div>
            ) : (
              <>
                <div className="between cal-period">
                  <div className="row">
                    <button className="icon" aria-label="Période précédente" onClick={() => next(-1)}>
                      <ChevronLeft size={17} />
                    </button>
                    <button className="icon" aria-label="Période suivante" onClick={() => next(1)}>
                      <ChevronRight size={17} />
                    </button>
                    <h3>
                      <span>{heading}</span>
                      <span>{compact}</span>
                    </h3>
                  </div>
                  <div className="row">
                    <small>
                      {duration(total)}
                      {examCount ? (
                        <span className="cal-count">
                          {' '}
                          · {examCount} partiel{examCount > 1 ? 's' : ''}
                        </span>
                      ) : (
                        ' de cours'
                      )}
                    </small>
                    <button onClick={() => setDate(today)}>Aujourd’hui</button>
                    <label className="cal-picker">
                      <CalendarDays size={16} />
                      <input
                        type="date"
                        aria-label="Aller à la date"
                        value={date}
                        max="2200-12-31"
                        min="1900-01-01"
                        onChange={(e) => {
                          if (e.target.value && e.target.validity.valid) setDate(e.target.value)
                        }}
                      />
                    </label>
                  </div>
                </div>
                {upcoming && view === 'Semaine' && week.includes(today) && (
                  <button className="cal-next" onClick={() => showExam(upcoming)}>
                    <BookOpen />
                    <span>
                      <strong>Prochain partiel</strong> · {upcoming.subject}
                    </span>
                    <span>
                      {shortDate(upcoming.start, { day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
                      {clock(upcoming)}
                    </span>
                    <ChevronRight />
                  </button>
                )}
                {overlap.size > 0 && (
                  <small className="cal-error">
                    {overlap.size} chevauchement{overlap.size > 1 ? 's' : ''} · Temps commun compté une seule
                    fois
                  </small>
                )}
              </>
            )}
            {view === 'Semaine' && (
              <Week
                days={week}
                daysMap={daysMap}
                date={date}
                setDate={setDate}
                openDay={openDay}
                edit={edit}
              />
            )}
            {view === 'Jour' && <DayList day={date} lessons={daysMap.get(date) ?? []} edit={edit} />}
            {view === 'Mois' && <Month first={first} date={date} daysMap={daysMap} pick={openDay} />}
            {view === 'Liste' && (
              <>
                {!period.length && <p className="muted">Aucun cours pour cette sélection.</p>}
                {groups.slice(0, limit).map(([day, lessons]) => (
                  <DayList key={day} day={day} lessons={lessons} edit={edit} />
                ))}
                {groups.length > limit && (
                  <button onClick={() => setLimit(limit + 20)}>Afficher la suite</button>
                )}
              </>
            )}
          </section>
          <HistoryPanel data={data} />
        </>
      )}
      {draft && (
        <Editor
          key={draft.id}
          initial={draft}
          data={data}
          close={close}
          submit={submit}
          remove={existing && !fromAuriga(existing) ? remove : undefined}
        />
      )}
    </div>
  )
}
