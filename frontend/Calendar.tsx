import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  AlarmClock,
  BookOpen,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  FileUp,
  MapPin,
  Pencil,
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

type View = 'Jour' | 'Semaine' | 'Mois' | 'Liste'
type Edit = (lesson: Lesson) => void
const longDate = (date: string) =>
  shortDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const title = (l: Lesson) =>
  [
    l.subject,
    l.type,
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
  return { '--accent': l.cancelled ? 'var(--muted)' : colors[Math.abs(n) % colors.length] } as CSSProperties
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
            {remove ? 'Modifier' : 'Ajouter'} {exam ? 'un partiel' : 'un cours'}
          </h2>
          <button type="button" className="icon ghost" onClick={close} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>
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
                Préparation · {item.preparation ?? 0} %
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={item.preparation ?? 0}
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
        <label className="cal-check">
          <input
            type="checkbox"
            checked={!!item.cancelled}
            onChange={(e) => patch({ cancelled: e.target.checked })}
          />{' '}
          {exam ? 'Partiel annulé' : 'Cours annulé'}
        </label>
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
            className={'cal-lesson ' + (l.cancelled ? 'is-cancelled' : '')}
            onClick={() => edit(l)}
          >
            <span>
              <b>{clock(l)}</b>
              <small>{duration(minutes(l))}</small>
            </span>
            <span>
              <strong>
                {l.type} · {l.subject}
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
  edit,
}: {
  days: string[]
  daysMap: Map<string, Lesson[]>
  date: string
  setDate: (d: string) => void
  edit: Edit
}) {
  const lessons = days.flatMap((day) => daysMap.get(day) ?? [])
  const first = Math.floor(Math.min(8, ...lessons.map((l) => dayOffset(l.start))))
  const last = Math.ceil(Math.max(18, ...lessons.map((l) => dayOffset(l.end))))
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
        {days.map((day) => (
          <div key={day} className={day === today ? 'cal-today' : ''}>
            <button
              className={'cal-date ' + (day === date ? 'on' : '')}
              aria-label={longDate(day)}
              onClick={() => setDate(day)}
            >
              <small>{shortDate(day, { weekday: 'short' })}</small>
              <b>{Number(day.slice(-2))}</b>
            </button>
            <div className="cal-lane">
              {lanes(daysMap.get(day) ?? []).map(({ lesson: l, lane, width }) => {
                const start = dayOffset(l.start)
                const block = dayOffset(l.end) - start
                return (
                  <button
                    key={l.id}
                    title={title(l)}
                    aria-label={title(l)}
                    className={'cal-block ' + (l.cancelled ? 'is-cancelled' : '')}
                    onClick={() => edit(l)}
                    style={{
                      ...accent(l),
                      top: (100 * (start - first)) / span + '%',
                      height: 'calc(' + (100 * block) / span + '% - 3px)',
                      left: (100 * lane) / width + '%',
                      width: 'calc(' + 100 / width + '% - 5px)',
                    }}
                  >
                    <b>{l.cancelled ? 'Annulé' : l.subject}</b>
                    {block >= 0.8 && <span>{clock(l)}</span>}
                    {block >= 1.15 && <span>{[l.type, l.room].filter(Boolean).join(' · ')}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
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
        return (
          <button
            key={day}
            aria-label={longDate(day) + ' · ' + list.length + ' cours'}
            className={[
              day === today ? 'cal-today' : '',
              day === date ? 'picked' : '',
              day.slice(0, 7) !== date.slice(0, 7) ? 'outside' : '',
            ].join(' ')}
            onClick={() => pick(day)}
          >
            <b>{Number(day.slice(-2))}</b>
            {list.slice(0, 2).map((l) => (
              <span style={accent(l)} key={l.id}>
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

function Exams({ items, now, edit, update }: { items: Lesson[]; now: number; edit: Edit; update: Edit }) {
  const [past, setPast] = useState(false)
  const list = items.filter((l) => past === (Date.parse(l.end) < now || !!l.cancelled))
  if (past) list.reverse()
  const plan = list
    .filter((l) => l.revision && !l.cancelled)
    .sort((a, b) => a.revision!.localeCompare(b.revision!))
  return (
    <>
      <div className="row">
        <div className="tabs">
          <button className={!past ? 'active' : ''} onClick={() => setPast(false)}>
            À venir
          </button>
          <button className={past ? 'active' : ''} onClick={() => setPast(true)}>
            Historique
          </button>
        </div>
        <small>
          {list.length} partiel{list.length > 1 ? 's' : ''}
        </small>
      </div>
      {!list.length && <div className="card">Aucun partiel {past ? 'dans l’historique' : 'à venir'}.</div>}
      {!past && plan.length > 0 && (
        <section className="card cal-stack">
          <h3 className="row">
            <CalendarDays size={17} /> Planning de révision
          </h3>
          {plan.map((l) => (
            <div key={l.id} className="between">
              <b>
                {shortDate(l.revision!)} · {l.revision!.slice(11)}
              </b>
              <span>
                {l.subject} {l.goal ? '· ' + l.goal : ''}
              </span>
              <button onClick={() => edit(l)}>Modifier</button>
            </div>
          ))}
        </section>
      )}
      <div className="cal-exams">
        {list.map((l) => {
          const gap = Math.ceil((Date.parse(l.start) - now) / 60000)
          const count =
            gap > 1440 ? Math.floor(gap / 1440) + ' j ' + Math.floor((gap % 1440) / 60) + ' h' : duration(gap)
          return (
            <article className="card cal-stack cal-exam" style={accent(l)} key={l.id}>
              <div className="between">
                <span className="pill">
                  <AlarmClock size={14} />
                  {l.cancelled ? 'Annulé' : past ? 'Passé' : gap > 0 ? 'Dans ' + count : 'En cours'}
                </span>
                <button aria-label={'Modifier ' + l.subject} className="icon ghost" onClick={() => edit(l)}>
                  <Pencil size={16} />
                </button>
              </div>
              <div>
                <h2>{l.subject}</h2>
                <p>{longDate(l.start)}</p>
                <p className="muted">
                  {[clock(l), l.room, l.weight ? 'Coeff. ' + l.weight : ''].filter(Boolean).join(' · ')}
                </p>
              </div>
              <div className="cal-stack">
                <div className="between">
                  <strong>Préparation</strong>
                  <b>{l.preparation != null ? l.preparation + ' %' : 'À renseigner'}</b>
                </div>
                <progress max={100} value={l.preparation ?? 0} aria-label={'Préparation ' + l.subject} />
                {l.goal && <p>{l.goal}</p>}
                {l.chapters?.map((c, i) => (
                  <label className="cal-check" key={i}>
                    <input
                      type="checkbox"
                      checked={c.done}
                      disabled={past}
                      onChange={() =>
                        update({
                          ...l,
                          chapters: l.chapters!.map((v, j) => (j === i ? { ...v, done: !v.done } : v)),
                        })
                      }
                    />
                    {c.done ? <s>{c.title}</s> : c.title}
                  </label>
                ))}
              </div>
              {l.link && validLink(l.link) && (
                <a href={l.link} target="_blank" rel="noopener noreferrer">
                  Document de révision ↗
                </a>
              )}
              {!past && (
                <button onClick={() => edit(l)}>
                  <BookOpen size={16} />
                  Préparer ce partiel
                </button>
              )}
            </article>
          )
        })}
      </div>
    </>
  )
}

export default function Calendar(props: Props) {
  const { data, go, save, page, editing, onClose } = props
  const exams = page === 'exams'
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
  if (past && !search) groups.reverse()
  const { total, overlap } = slots(period)
  const existing = draft && data.lessons.find((l) => l.id === draft.id)
  function close() {
    setDraft(undefined)
    onClose?.()
  }
  function update(l: Lesson) {
    const previous = data.lessons.find((e) => e.id === l.id)
    const lessons = previous ? data.lessons.map((e) => (e.id === l.id ? l : e)) : [...data.lessons, l]
    const diff = diffLesson(previous, l)
    save({ lessons, ...(diff ? { history: withHistory(data, 'Saisie', [diff]) } : {}) })
  }
  function submit(l: Lesson) {
    update(l)
    setDate(l.start.slice(0, 10))
    setQuery('')
    if (mode === 'Liste') setPast(Date.parse(l.end) < now)
    close()
  }
  function remove() {
    if (!existing) return
    save({
      lessons: data.lessons.filter((e) => e.id !== existing.id),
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
      <div className="between cal-actions">
        <div className="row">
          {!exams && (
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
          )}
          {exams && (
            <button onClick={() => go('calendar')}>
              <CalendarDays size={16} />
              Voir le planning
            </button>
          )}
        </div>
        <div className="row">
          {!exams && (
            <>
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
            </>
          )}
          <button
            className="primary"
            onClick={() => edit(blank(data, exams || view === 'Liste' ? today : date, exams))}
          >
            <Plus size={16} />
            {exams ? 'Ajouter un partiel' : 'Ajouter un cours'}
          </button>
        </div>
      </div>
      {exams ? (
        <Exams items={sorted.filter((l) => l.type === 'Examen')} now={now} edit={edit} update={update} />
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
                  {period.length} cours · {duration(total)}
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
                    <small>{duration(total)} de cours</small>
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
                {overlap.size > 0 && (
                  <small className="cal-error">
                    {overlap.size} chevauchement{overlap.size > 1 ? 's' : ''} · Temps commun compté une seule
                    fois
                  </small>
                )}
              </>
            )}
            {view === 'Semaine' && (
              <Week days={week} daysMap={daysMap} date={date} setDate={setDate} edit={edit} />
            )}
            {view === 'Jour' && <DayList day={date} lessons={daysMap.get(date) ?? []} edit={edit} />}
            {view === 'Mois' && (
              <Month
                first={first}
                date={date}
                daysMap={daysMap}
                pick={(day) => {
                  setDate(day)
                  setMode('Jour')
                }}
              />
            )}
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
          remove={existing ? remove : undefined}
        />
      )}
    </div>
  )
}
