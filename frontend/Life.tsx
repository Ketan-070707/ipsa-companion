import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AlarmClock,
  ArrowUpRight,
  CalendarDays,
  CheckCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Columns3,
  Download,
  FileText,
  List,
  ListChecks,
  MapPin,
  Paperclip,
  Pencil,
  Plus,
  Search,
  TrainFront,
  Trash2,
  X,
} from 'lucide-react'
import {
  localDate,
  uid,
  type Absence,
  type Attachment,
  type Data,
  type Props,
  type Route,
  type Task,
} from './model'
import {
  absenceCsv,
  attachmentTypes,
  attendance,
  byDeadline,
  calendarDays,
  departure,
  formatDuration,
  parseLimit,
  readAttachment,
  validAttachment,
} from './lifeTools'
import './life.css'

const kinds = [
  'Devoir',
  'Projet',
  'Compte rendu de TP',
  'Présentation',
  'Démarche administrative',
  'Travail de groupe',
  'Autre',
]
const priorities = ['Haute', 'Normale', 'Basse'] as const
const stages = ['À faire', 'En cours', 'Terminé'] as const
const absenceTypes = ['Non justifiée', 'Justifiée', 'Retard'] as const

function at(value: string) {
  return new Date(value.includes('T') ? value : value + 'T12:00')
}

function dateLabel(value: string, full = false) {
  return at(value).toLocaleString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: full ? 'numeric' : undefined,
    ...(value.includes('T') ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}

function matching(value: string, query: string) {
  const clean = (s: string) =>
    s
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
  return clean(value).includes(clean(query))
}

function upsert<T extends { id: string }>(items: T[], item: T) {
  return items.some((row) => row.id === item.id)
    ? items.map((row) => (row.id === item.id ? item : row))
    : [...items, item]
}

function Empty({ children, title }: { children: ReactNode; title: string }) {
  return (
    <div className="card lf-empty">
      <strong>{title}</strong>
      <div className="muted">{children}</div>
    </div>
  )
}

type EditorOptions = {
  title: string
  close: () => void
  submit: () => void
  remove?: () => void
  children: ReactNode
  busy?: boolean
}

function Editor({ title, close, submit, remove, children, busy }: EditorOptions) {
  const box = useRef<HTMLDialogElement>(null)
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    const current = box.current!
    current.showModal()
    current.querySelector<HTMLInputElement>('input')?.focus()
    return () => current.close()
  }, [])
  return (
    <dialog
      className="lf-dialog"
      ref={box}
      aria-labelledby="lf-editor-title"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!confirm && !busy) submit()
        }}
      >
        <div className="between">
          <h2 id="lf-editor-title">{title}</h2>
          <button type="button" className="icon ghost" aria-label="Fermer" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {children}
        {confirm ? (
          <div className="lf-confirm" role="alert">
            <p>Supprimer cet élément et ses fichiers locaux ?</p>
            <div className="row">
              <button type="button" onClick={() => setConfirm(false)}>
                Conserver
              </button>
              <button type="button" className="danger" onClick={remove}>
                Confirmer la suppression
              </button>
            </div>
          </div>
        ) : (
          <div className="row lf-actions">
            {remove && (
              <button
                className="icon danger"
                type="button"
                aria-label="Supprimer"
                onClick={() => setConfirm(true)}
              >
                <Trash2 size={17} />
              </button>
            )}
            <button type="button" onClick={close}>
              Annuler
            </button>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Lecture…' : 'Enregistrer'}
            </button>
          </div>
        )}
      </form>
    </dialog>
  )
}

function Files({
  files,
  change,
  loading,
}: {
  files: Attachment[]
  change: (files: Attachment[]) => void
  loading: (busy: boolean) => void
}) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function add(list: File[]) {
    setError('')
    if (files.length + list.length > 4) {
      setError('Quatre pièces jointes maximum par fiche.')
      return
    }
    loading(true)
    setBusy(true)
    try {
      const additions = await Promise.all(list.map(readAttachment))
      change([...files, ...additions])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Lecture impossible.')
    } finally {
      loading(false)
      setBusy(false)
    }
  }
  return (
    <div className="lf-files">
      <label>
        Pièces jointes locales
        <input
          type="file"
          disabled={busy || files.length >= 4}
          multiple
          accept={Object.keys(attachmentTypes)
            .map((ext) => '.' + ext)
            .join(',')}
          onChange={(e) => {
            void add(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        <small>4 fichiers de 2 Mo chacun au maximum · PDF, JPG, PNG, WebP, TXT, CSV, DOCX, XLSX, PPTX</small>
      </label>
      {error && (
        <span role="alert" className="lf-error">
          {error}
        </span>
      )}
      {files.map((file, i) => (
        <div className="lf-file" key={i}>
          {validAttachment(file) ? (
            <a href={file.url} download={file.name}>
              <Download size={15} /> {file.name}
            </a>
          ) : (
            <span>Fichier invalide</span>
          )}
          <button
            type="button"
            className="icon ghost"
            aria-label={'Retirer ' + file.name}
            disabled={busy}
            onClick={() => change(files.filter((_, n) => n !== i))}
          >
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  )
}

function SubjectInput({
  data,
  value,
  change,
  required,
}: {
  data: Data
  value: string
  change: (s: string) => void
  required?: boolean
}) {
  const subjects = [
    ...new Set(
      [...data.subjects, ...data.lessons, ...data.grades, ...data.absences]
        .map((row) => row.subject)
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, 'fr'))
  return (
    <label>
      Matière{!required && ' (facultatif)'}
      <input
        required={required}
        pattern={required ? '.*\\S.*' : undefined}
        value={value}
        list="lf-subjects"
        maxLength={100}
        onChange={(e) => change(e.target.value)}
      />
      <datalist id="lf-subjects">
        {subjects.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </datalist>
    </label>
  )
}

function TaskEditor({ data, save, initial, close }: Props & { initial: Task; close: () => void }) {
  const [task, setTask] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [line, setLine] = useState('')
  const existing = data.tasks.some((t) => t.id === initial.id)
  const patch = (p: Partial<Task>) => setTask((prev) => ({ ...prev, ...p }))
  const withLine = () =>
    line.trim() ? [...task.subtasks, { title: line.trim(), done: false }] : task.subtasks
  const add = () => {
    patch({ subtasks: withLine() })
    setLine('')
  }
  function submit() {
    save({
      tasks: upsert(data.tasks, {
        ...task,
        title: task.title.trim(),
        subject: task.subject.trim(),
        subtasks: withLine(),
        reminder: task.reminder || undefined,
      }),
    })
    close()
  }
  return (
    <Editor
      title={existing ? 'Modifier la tâche' : 'Nouvelle tâche'}
      close={close}
      submit={submit}
      busy={busy}
      remove={
        existing
          ? () => {
              save({ tasks: data.tasks.filter((t) => t.id !== task.id) })
              close()
            }
          : undefined
      }
    >
      <label>
        Titre
        <input
          value={task.title}
          required
          pattern=".*\S.*"
          maxLength={160}
          placeholder="Ex. Rendre le rapport de TP"
          onChange={(e) => patch({ title: e.target.value })}
        />
      </label>
      <div className="lf-fields">
        <SubjectInput data={data} value={task.subject} change={(subject) => patch({ subject })} />
        <label>
          Catégorie
          <select value={task.kind} onChange={(e) => patch({ kind: e.target.value })}>
            {[...new Set([...kinds, task.kind])].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Priorité
          <select
            value={task.priority}
            onChange={(e) => patch({ priority: e.target.value as Task['priority'] })}
          >
            {priorities.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          Statut
          <select value={task.status} onChange={(e) => patch({ status: e.target.value as Task['status'] })}>
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Échéance
          <input
            type="datetime-local"
            value={task.deadline}
            required
            onChange={(e) => patch({ deadline: e.target.value })}
          />
        </label>
        <label>
          Rappel (facultatif)
          <input
            type="datetime-local"
            max={task.deadline}
            value={task.reminder ?? ''}
            onChange={(e) => patch({ reminder: e.target.value })}
          />
        </label>
      </div>
      <small>
        Sans heure personnalisée, un rappel est prévu 1 h avant l’échéance tant que la tâche reste à faire.
      </small>
      <div className="lf-subtasks">
        <label htmlFor="lf-subtask">Sous-tâches</label>
        {task.subtasks.map((s, i) => (
          <div className="lf-file" key={i}>
            <label className="lf-check">
              <input
                type="checkbox"
                checked={s.done}
                onChange={() =>
                  patch({
                    subtasks: task.subtasks.map((line, n) =>
                      n !== i ? line : { ...line, done: !line.done },
                    ),
                  })
                }
              />
              <span>{s.title}</span>
            </label>
            <button
              type="button"
              aria-label={'Retirer ' + s.title}
              className="icon ghost"
              onClick={() => patch({ subtasks: task.subtasks.filter((_, n) => i !== n) })}
            >
              <X size={16} />
            </button>
          </div>
        ))}
        <div className="lf-file">
          <input
            id="lf-subtask"
            value={line}
            maxLength={140}
            placeholder="Ajouter une étape"
            onChange={(e) => setLine(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              }
            }}
          />
          <button
            type="button"
            className="icon"
            aria-label="Ajouter la sous-tâche"
            disabled={!line.trim()}
            onClick={add}
          >
            <Plus size={16} />
          </button>
        </div>
      </div>
      <Files files={task.attachments} change={(attachments) => patch({ attachments })} loading={setBusy} />
    </Editor>
  )
}

function TaskRow({
  task: t,
  open,
  move,
}: {
  task: Task
  open: () => void
  move: (s: Task['status']) => void
}) {
  const done = t.status === 'Terminé'
  const late = !done && +at(t.deadline) < Date.now()
  const tone = t.priority === 'Haute' ? 'red' : t.priority === 'Basse' ? 'muted' : 'blue'
  return (
    <article
      className={'lf-task' + (done ? ' lf-done' : '')}
      draggable
      onDragStart={(e) => e.dataTransfer.setData('application/x-companion-task', t.id)}
    >
      <div className="lf-task-body">
        <button
          className="lf-checkbox ghost"
          aria-pressed={done}
          aria-label={(done ? 'Rouvrir ' : 'Terminer ') + t.title}
          onClick={() => move(done ? 'À faire' : 'Terminé')}
        >
          <span>{done && <CheckCheck size={14} />}</span>
        </button>
        <button className="lf-link ghost" onClick={open}>
          <strong>{t.title}</strong>
          <small>{[t.kind, t.subject].filter(Boolean).join(' · ')}</small>
        </button>
      </div>
      <div className="lf-meta">
        {t.subtasks.length > 0 && (
          <span>
            <ListChecks size={15} />
            {t.subtasks.filter((s) => s.done).length}/{t.subtasks.length}
          </span>
        )}
        {t.attachments.length > 0 && (
          <span>
            <Paperclip size={14} />
            {t.attachments.length}
          </span>
        )}
        {t.reminder && !done && (
          <span title={'Rappel le ' + dateLabel(t.reminder)}>
            <AlarmClock size={15} />
          </span>
        )}
        <span className="lf-priority" style={{ color: 'var(--' + tone + ')' }}>
          {t.priority}
        </span>
        <time dateTime={t.deadline} className={late ? 'lf-error' : ''}>
          {late ? 'En retard · ' : ''}
          {dateLabel(t.deadline)}
        </time>
      </div>
      <select
        value={t.status}
        aria-label={'Statut de ' + t.title}
        onChange={(e) => move(e.target.value as Task['status'])}
      >
        {stages.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </article>
  )
}

function TaskMonth({
  date,
  choose,
  tasks,
}: {
  date: string
  choose: (value: string) => void
  tasks: Task[]
}) {
  function step(n: number) {
    const d = at(date)
    choose(localDate(new Date(d.getFullYear(), d.getMonth() + n, 1)))
  }
  return (
    <section className="card lf-month">
      <div className="between">
        <button className="icon" onClick={() => step(-1)} aria-label="Mois précédent">
          <ChevronLeft size={17} />
        </button>
        <h3>{at(date).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h3>
        <button className="icon" onClick={() => step(1)} aria-label="Mois suivant">
          <ChevronRight size={17} />
        </button>
      </div>
      <div className="lf-days">
        {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((day) => (
          <small key={day}>{day}</small>
        ))}
        {calendarDays(date).map((day) => {
          const due = tasks.filter((t) => t.deadline.slice(0, 10) === day)
          return (
            <button
              key={day}
              onClick={() => choose(day)}
              aria-pressed={date === day}
              aria-label={dateLabel(day, true) + ' · ' + due.length + ' tâche(s)'}
              className={day === date ? 'active' : day.slice(0, 7) !== date.slice(0, 7) ? 'lf-adjacent' : ''}
            >
              <span>{Number(day.slice(-2))}</span>
              {due.length > 0 && (
                <span className={due.every((t) => t.status === 'Terminé') ? 'lf-complete' : ''}>
                  {due.length}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="between">
        <small>Le nombre indique les échéances du jour.</small>
        <button onClick={() => choose(localDate())}>Aujourd’hui</button>
      </div>
    </section>
  )
}

const displays = [
  { title: 'Liste', Icon: List },
  { title: 'Kanban', Icon: Columns3 },
  { title: 'Calendrier', Icon: CalendarDays },
]

function Tasks(props: Props) {
  const { data, save } = props
  const [view, setView] = useState('Liste')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [date, setDate] = useState(localDate)
  const [editing, edit] = useState<Task | null>(null)
  const [drop, setDrop] = useState('')
  const done = data.tasks.filter((t) => t.status === 'Terminé').length
  const tasks = data.tasks
    .filter(
      (t) =>
        matching([t.title, t.subject, t.kind].join(' '), query) &&
        (!filter ||
          t.priority === filter ||
          (filter === 'actives' && t.status !== 'Terminé') ||
          (filter === 'retard' && t.status !== 'Terminé' && +at(t.deadline) < Date.now())),
    )
    .sort(byDeadline)
  const calendar = view === 'Calendrier'
  const selected = calendar ? tasks.filter((t) => t.deadline.startsWith(date)) : tasks
  function move(t: Task, status: Task['status']) {
    save({ tasks: upsert(data.tasks, { ...t, status }) })
  }
  const row = (task: Task) => (
    <TaskRow key={task.id} task={task} move={(s) => move(task, s)} open={() => edit(task)} />
  )
  function create() {
    edit({
      id: uid(),
      title: '',
      kind: kinds[0],
      status: 'À faire',
      priority: 'Normale',
      subject: '',
      deadline: (calendar ? date : localDate()) + 'T23:59',
      attachments: [],
      subtasks: [],
    })
  }
  useEffect(() => {
    if (props.editing === 'new') create()
    else if (props.editing) edit(data.tasks.find((t) => t.id === props.editing) ?? null)
  }, [props.editing])
  return (
    <div className="lf stack">
      <div className="between">
        <div className="row lf-progress">
          <CheckSquare size={19} />
          <strong>
            {done} / {data.tasks.length} terminées
          </strong>
          <progress value={done} max={data.tasks.length || 1} aria-label="Progression des tâches" />
        </div>
        <button className="primary" onClick={create}>
          <Plus size={16} />
          Nouvelle tâche
        </button>
      </div>
      <div className="between">
        <div className="tabs lf-tabs">
          {displays.map(({ title, Icon }) => (
            <button
              key={title}
              className={view === title ? 'active' : ''}
              aria-pressed={view === title}
              onClick={() => setView(title)}
            >
              <Icon size={16} />
              {title}
            </button>
          ))}
        </div>
        <div className="row lf-filter">
          <label>
            <Search size={16} />
            <input
              aria-label="Rechercher une tâche"
              type="search"
              placeholder="Rechercher"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <select aria-label="Filtrer les tâches" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Toutes</option>
            <option value="actives">À terminer</option>
            <option value="retard">En retard</option>
            {priorities.map((s) => (
              <option key={s} value={s}>
                Priorité {s.toLowerCase()}
              </option>
            ))}
          </select>
        </div>
      </div>
      {calendar && (
        <>
          <TaskMonth date={date} choose={setDate} tasks={tasks} />
          <h3>Échéances du {dateLabel(date, true)}</h3>
        </>
      )}
      {view === 'Kanban' ? (
        <div className="lf-board" onDragEnd={() => setDrop('')}>
          {stages.map((s, i) => {
            const column = tasks.filter((t) => t.status === s)
            return (
              <section
                key={s}
                className={drop === s ? 'lf-target' : ''}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDrop(s)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  setDrop('')
                  const t = tasks.find((t) => t.id === e.dataTransfer.getData('application/x-companion-task'))
                  if (t) move(t, s)
                }}
              >
                <div className="between">
                  <h3>
                    <span className={'lf-dot lf-dot-' + i} />
                    {s}
                  </h3>
                  <small>{column.length}</small>
                </div>
                {column.length ? column.map(row) : <small>Aucune tâche</small>}
              </section>
            )
          })}
        </div>
      ) : selected.length ? (
        <div className="card lf-list">{selected.map(row)}</div>
      ) : (
        <Empty title="Aucune tâche">
          {query || filter ? 'Essaie un autre filtre.' : 'Ajoute une échéance pour organiser ton travail.'}
        </Empty>
      )}
      {editing && (
        <TaskEditor
          {...props}
          key={editing.id}
          initial={editing}
          close={() => {
            edit(null)
            props.onClose?.()
          }}
        />
      )}
    </div>
  )
}

function AbsenceEditor({ data, save, initial, close }: Props & { initial: Absence; close: () => void }) {
  const [record, setRecord] = useState(initial)
  const [busy, setBusy] = useState(false)
  const existing = data.absences.some((a) => a.id === initial.id)
  const patch = (p: Partial<Absence>) => setRecord((prev) => ({ ...prev, ...p }))
  function submit() {
    save({
      absences: upsert(data.absences, {
        ...record,
        subject: record.subject.trim(),
        reminder: record.reminder || undefined,
      }),
    })
    close()
  }
  return (
    <Editor
      title={existing ? 'Modifier le relevé' : 'Ajouter une absence'}
      close={close}
      submit={submit}
      busy={busy}
      remove={
        existing
          ? () => {
              save({ absences: data.absences.filter((a) => a.id !== record.id) })
              close()
            }
          : undefined
      }
    >
      <SubjectInput data={data} value={record.subject} change={(subject) => patch({ subject })} required />
      <div className="lf-fields">
        <label>
          Date
          <input
            type="date"
            value={record.date}
            max={localDate()}
            required
            onChange={(e) => patch({ date: e.target.value })}
          />
        </label>
        <label>
          Durée (min)
          <input
            type="number"
            value={record.duration || ''}
            inputMode="numeric"
            min={1}
            max={1440}
            required
            onChange={(e) => patch({ duration: Number(e.target.value) })}
          />
        </label>
      </div>
      <label>
        Statut
        <select
          value={record.status}
          onChange={(e) => patch({ status: e.target.value as Absence['status'] })}
        >
          {absenceTypes.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {record.status !== 'Justifiée' && (
        <label>
          Rappel d’envoi du justificatif (facultatif)
          <input
            type="datetime-local"
            value={record.reminder ?? ''}
            onChange={(e) => patch({ reminder: e.target.value })}
          />
        </label>
      )}
      <Files files={record.attachments} change={(attachments) => patch({ attachments })} loading={setBusy} />
      <small>Les justificatifs restent dans ce navigateur. Transmets-les toi-même à l’école.</small>
    </Editor>
  )
}

function exportCsv(records: Absence[]) {
  const link = document.createElement('a')
  link.download = 'absences-' + localDate() + '.csv'
  link.href = URL.createObjectURL(new Blob([absenceCsv(records)], { type: 'text/csv;charset=utf-8' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}

function Limits({ data, save, missed }: Props & { missed: number }) {
  const [limit, setLimit] = useState(data.absenceLimit?.toLocaleString('fr-FR', { useGrouping: false }) ?? '')
  const [error, fail] = useState(false)
  const hours = data.absenceLimit
  const over = hours !== undefined && missed > hours * 60
  return (
    <section className="card lf-limit">
      <div>
        <h3>Seuil d’alerte personnel</h3>
        <p className="muted">
          {hours ? 'Alerte au-delà de ' + hours.toLocaleString('fr-FR') + ' h.' : 'Aucun seuil défini.'}{' '}
          Vérifie le règlement applicable avant de le saisir.
        </p>
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          const v = parseLimit(limit)
          fail(v === null)
          if (v !== null) save({ absenceLimit: v })
        }}
      >
        <label>
          Heures manquées
          <input
            aria-invalid={error}
            inputMode="decimal"
            value={limit}
            placeholder="Heures"
            maxLength={8}
            onChange={(e) => {
              setLimit(e.target.value)
              fail(false)
            }}
          />
        </label>
        <button>Appliquer</button>
        {hours !== undefined && (
          <button
            className="icon danger"
            type="button"
            aria-label="Retirer le seuil"
            onClick={() => {
              save({ absenceLimit: undefined })
              setLimit('')
              fail(false)
            }}
          >
            <Trash2 size={16} />
          </button>
        )}
      </form>
      {error && (
        <span className="lf-error" role="alert">
          Entre 0,01 h et 8 760 h, avec deux décimales au maximum.
        </span>
      )}
      {over && (
        <span className="lf-error row" role="alert">
          <CircleAlert size={16} />
          Seuil dépassé de {formatDuration(missed - 60 * hours)}
        </span>
      )}
    </section>
  )
}

function Attendance(props: Props) {
  const { data } = props
  const [editing, edit] = useState<Absence | null>(null)
  const [filter, setFilter] = useState('')
  const [subject, setSubject] = useState('')
  const { missed, taught, rate } = attendance(data.absences, data.lessons)
  const subjects = new Map<string, number>()
  for (const a of data.absences) subjects.set(a.subject, (subjects.get(a.subject) ?? 0) + a.duration)
  const records = data.absences
    .filter((a) => (!filter || filter === a.status) && (!subject || subject === a.subject))
    .sort((a, b) => b.date.localeCompare(a.date))
  function create() {
    edit({ id: uid(), subject, date: localDate(), duration: 0, status: 'Non justifiée', attachments: [] })
  }
  useEffect(() => {
    if (props.editing === 'new') create()
    else if (props.editing) edit(data.absences.find((a) => a.id === props.editing) ?? null)
  }, [props.editing])
  return (
    <div className="lf stack">
      <div className="between">
        <button onClick={() => exportCsv(records)} disabled={!records.length}>
          <Download size={16} />
          Exporter la sélection
        </button>
        <button className="primary" onClick={create}>
          <Plus size={16} />
          Ajouter une absence
        </button>
      </div>
      <div className="lf-overview">
        <section className="card">
          <h3>Présence estimée</h3>
          <strong className="lf-value">
            {rate === null ? '—' : rate.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %'}
          </strong>
          <small>
            {rate === null
              ? 'Planning incomplet ou sans cours terminé.'
              : 'Sur ' + formatDuration(taught) + ' de cours terminés.'}
          </small>
        </section>
        <section className="card">
          <h3>Temps manqué</h3>
          <strong className="lf-value">{formatDuration(missed)}</strong>
          <small>Retards et absences justifiées compris.</small>
        </section>
        <section className="card lf-breakdown">
          {absenceTypes.map((s) => {
            const group = data.absences.filter((a) => a.status === s)
            return (
              <div className="between" key={s}>
                <span>
                  {s} · {group.length}
                </span>
                <strong>{formatDuration(group.reduce((sum, a) => sum + a.duration, 0))}</strong>
              </div>
            )
          })}
        </section>
      </div>
      <Limits {...props} missed={missed} />
      {subjects.size > 0 && (
        <section className="card">
          <div className="between">
            <h3>Temps manqué par matière</h3>
            {subject && <button onClick={() => setSubject('')}>Toutes les matières</button>}
          </div>
          <div className="lf-subjects">
            {[...subjects]
              .sort((a, b) => b[1] - a[1])
              .map(([name, minutes]) => (
                <button
                  key={name}
                  onClick={() => setSubject(name === subject ? '' : name)}
                  className={name === subject ? 'active' : ''}
                >
                  <span>{name}</span>
                  <strong>{formatDuration(minutes)}</strong>
                </button>
              ))}
          </div>
        </section>
      )}
      <div className="between">
        <h3>Historique{subject ? ' · ' + subject : ''}</h3>
        <select aria-label="Filtrer les absences" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">Tous les statuts</option>
          {absenceTypes.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      {records.length ? (
        <div className="card lf-list">
          {records.map((a) => (
            <div key={a.id} className="lf-record">
              <div>
                <strong>{a.subject}</strong>
                <small>
                  {dateLabel(a.date, true)} · {formatDuration(a.duration)}
                </small>
              </div>
              <div className="lf-meta">
                {a.reminder && a.status !== 'Justifiée' && (
                  <span>
                    <AlarmClock size={15} />
                    {dateLabel(a.reminder)}
                  </span>
                )}
                {a.attachments.length > 0 && (
                  <span>
                    <FileText size={15} />
                    {a.attachments.length}
                  </span>
                )}
                <span
                  className="pill"
                  style={{
                    color:
                      a.status === 'Justifiée'
                        ? 'var(--green)'
                        : a.status === 'Retard'
                          ? 'var(--orange)'
                          : 'var(--red)',
                  }}
                >
                  {a.status}
                </span>
              </div>
              <button
                onClick={() => edit(a)}
                className="icon ghost"
                aria-label={'Modifier le relevé de ' + a.subject}
              >
                <Pencil size={16} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <Empty title="Aucun relevé">
          {filter || subject
            ? 'Essaie un autre filtre.'
            : 'Ajoute une absence ou un retard et classe tes justificatifs.'}
        </Empty>
      )}
      {editing && (
        <AbsenceEditor
          {...props}
          key={editing.id}
          initial={editing}
          close={() => {
            edit(null)
            setSubject('')
            props.onClose?.()
          }}
        />
      )}
    </div>
  )
}

function RouteEditor({ data, save, initial, close }: Props & { initial: Route; close: () => void }) {
  const existing = data.routes.some((r) => r.id === initial.id)
  const [route, setRoute] = useState(initial)
  const patch = (p: Partial<Route>) => setRoute((prev) => ({ ...prev, ...p }))
  function submit() {
    save({ routes: upsert(data.routes, { ...route, name: route.name.trim(), legs: route.legs.trim() }) })
    close()
  }
  return (
    <Editor
      title={existing ? 'Modifier le trajet' : 'Nouveau trajet'}
      close={close}
      submit={submit}
      remove={
        existing
          ? () => {
              save({ routes: data.routes.filter((r) => r.id !== route.id) })
              close()
            }
          : undefined
      }
    >
      <label>
        Nom du trajet
        <input
          value={route.name}
          required
          pattern=".*\S.*"
          maxLength={90}
          placeholder="Gare → Campus"
          onChange={(e) => patch({ name: e.target.value })}
        />
      </label>
      <label>
        Étapes et lignes empruntées
        <textarea
          rows={3}
          value={route.legs}
          maxLength={640}
          placeholder="TER, RER, métro, bus…"
          onChange={(e) => patch({ legs: e.target.value })}
        />
      </label>
      <div className="lf-fields">
        <label>
          Durée totale (min)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={1440}
            required
            value={route.duration || ''}
            onChange={(e) => patch({ duration: Number(e.target.value) })}
          />
        </label>
        <label>
          Marge (min)
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={720}
            required
            defaultValue={initial.margin}
            onChange={(e) => patch({ margin: Number(e.target.value) })}
          />
        </label>
      </div>
      <label className="lf-check">
        <input
          type="checkbox"
          checked={route.reminder}
          onChange={(e) => patch({ reminder: e.target.checked })}
        />
        Rappel 10 min avant le départ
      </label>
      <small>
        Le calcul utilise le prochain cours non annulé. Vérifie les horaires et les correspondances avant de
        partir.
      </small>
    </Editor>
  )
}

const transport = [
  ['TER Hauts-de-France', 'https://www.ter.sncf.com/hauts-de-france'],
  ['Trafic RATP', 'https://www.ratp.fr/infos-trafic'],
  ['Île-de-France Mobilités', 'https://me-deplacer.iledefrance-mobilites.fr/itineraire'],
]

function Travel(props: Props) {
  const { data, go } = props
  const [editing, edit] = useState<Route | null>(null)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])
  function create() {
    edit({ id: uid(), name: '', duration: 0, margin: 0, legs: '', reminder: false })
  }
  useEffect(() => {
    if (props.editing === 'new') create()
    else if (props.editing) edit(data.routes.find((r) => r.id === props.editing) ?? null)
  }, [props.editing])
  return (
    <div className="lf stack">
      <div className="between">
        <h3>Trajets habituels</h3>
        <button className="primary" onClick={create}>
          <Plus size={16} />
          Nouveau trajet
        </button>
      </div>
      {!data.routes.length && (
        <Empty title="À quelle heure partir ?">
          Renseigne ton temps de trajet et une marge pour calculer le départ avant ton prochain cours.
        </Empty>
      )}
      {data.routes.map((route) => {
        const plan = departure(data.lessons, route, now)
        const late = plan && plan.leave < now
        return (
          <section className="card lf-route" key={route.id}>
            <div>
              <div className="between">
                <h3>
                  <TrainFront size={18} />
                  {route.name}
                </h3>
                <button
                  className="icon ghost"
                  aria-label={'Modifier ' + route.name}
                  onClick={() => edit(route)}
                >
                  <Pencil size={16} />
                </button>
              </div>
              {route.legs && <p>{route.legs}</p>}
              <div className="lf-meta">
                <span>{formatDuration(route.duration)} de trajet</span>
                <span>+ {formatDuration(route.margin)} de marge</span>
                {route.reminder && (
                  <span>
                    <AlarmClock size={15} />
                    10 min avant
                  </span>
                )}
              </div>
            </div>
            {plan ? (
              <div className="lf-departure">
                <small className={late ? 'lf-error' : ''}>
                  {late ? 'Départ théorique dépassé' : 'Départ conseillé'}
                </small>
                <strong className="lf-value">
                  {plan.leave.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </strong>
                <span>{dateLabel(localDate(plan.leave), true)}</span>
                <div>
                  <MapPin size={14} />
                  {plan.lesson.subject} · {dateLabel(plan.lesson.start)}
                </div>
              </div>
            ) : (
              <div className="lf-departure">
                <p>Pas de prochain cours prévu.</p>
                <button onClick={() => go('calendar')}>Ouvrir l’emploi du temps</button>
              </div>
            )}
          </section>
        )
      })}
      <section className="card">
        <h3>Horaires et perturbations</h3>
        <p className="muted">
          Les estimations utilisent tes durées. Consulte les réseaux pour connaître les conditions de
          circulation.
        </p>
        <div className="row lf-links">
          {transport.map(([label, url]) => (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer">
              {label}
              <ArrowUpRight size={16} />
            </a>
          ))}
        </div>
      </section>
      {editing && (
        <RouteEditor
          {...props}
          key={editing.id}
          initial={editing}
          close={() => {
            edit(null)
            props.onClose?.()
          }}
        />
      )}
    </div>
  )
}

export default function Life(props: Props) {
  if (props.page === 'tasks') return <Tasks {...props} />
  if (props.page === 'attendance') return <Attendance {...props} />
  return <Travel {...props} />
}
