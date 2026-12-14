import { useState, useEffect, type ReactNode } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  ArrowDown,
  ArrowUp,
  Maximize2,
  Minimize2,
  Eye,
  EyeOff,
  CalendarDays,
  Clock3,
  MapPin,
  UserRound,
  BookOpen,
  ChevronRight,
  ChevronLeft,
  Check,
  Plus,
  SlidersHorizontal,
  GraduationCap,
  ListChecks,
  TrendingUp,
  TrendingDown,
  NotebookText,
  Target,
  CalendarClock,
  Bell,
  ChartNoAxesColumn,
  Plane,
  type LucideIcon,
} from 'lucide-react'
import { localDate, type Props, type Page } from './model'
import { summary } from './grades'
import { sorted, shift, widgets } from './data'
import { formatDuration } from './lifeTools'
import { Dialog } from './ui'
export const fmt = (n: number | null) => (n == null ? '—' : n.toFixed(2).replace('.', ','))
export const dateLabel = (s: string) =>
  s === localDate()
    ? 'Aujourd’hui'
    : s === shift(1)
      ? 'Demain'
      : new Date(s + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
const colors = ['#3466ff', '#8d5be9', '#02a68b', '#ed8c38', '#da5385', '#089cd1']
function Trend({ values }: { values: number[] }) {
  const [hover, set] = useState<number>()
  if (values.length < 2) return <small>La courbe apparaît après deux notes.</small>
  const min = Math.min(...values) - 0.4,
    max = Math.max(...values) + 0.4
  const pts = values.map((v, i) => [(i * 360) / (values.length - 1), 66 - (64 * (v - min)) / (max - min)])
  let path = 'M0 ' + pts[0][1]
  pts.slice(1).forEach(([x, y], i) => {
    const a = pts[i],
      h = (x - a[0]) * 0.42
    path += ' C' + (a[0] + h) + ' ' + a[1] + ' ' + (x - h) + ' ' + y + ' ' + x + ' ' + y
  })
  const [x, y] = pts[hover ?? pts.length - 1] ?? pts.at(-1)!
  return (
    <div
      className="trend"
      onPointerLeave={() => set(undefined)}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        set(Math.round((values.length - 1) * Math.max(0, Math.min(1, (e.clientX - box.x) / box.width))))
      }}
    >
      <svg viewBox="-4 -4 370 86" preserveAspectRatio="none" role="img" aria-label="Évolution de la moyenne">
        <defs>
          <linearGradient id="area" x2="0" y2="1">
            <stop stopColor="#326aff" stopOpacity=".23" />
            <stop offset="1" stopColor="#326aff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={path + ' V82 H0 Z'} fill="url(#area)" />
        <path d={path} fill="none" stroke="#326aff" strokeWidth="2.8" vectorEffect="non-scaling-stroke" />
        <circle cx={x} cy={y} r={5} fill="#326aff" stroke="white" strokeWidth="2" />
      </svg>
      {hover != null && (
        <b style={{ left: Math.max(9, Math.min(91, x / 3.6)) + '%' }}>{fmt(values[hover])}</b>
      )}
    </div>
  )
}
export function Home({ data: d, save, go, add }: Props & { add: () => void }) {
  const [now, tick] = useState(Date.now),
    [offset, move] = useState(0),
    [custom, configure] = useState(false)
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 10000)
    return () => clearInterval(t)
  }, [])
  const p = d.profile,
    day = shift(offset),
    ls = sorted(d.lessons).filter((l) => {
      if (!p.filter) return true
      const match = (a: string, b: string) => !a || !b || a.trim().toLowerCase() === b.trim().toLowerCase()
      return match(l.campus, p.campus) && match(l.group, l.type === 'TD' ? p.td : l.type === 'TP' ? p.tp : '')
    }),
    next = ls.find((l) => Date.parse(l.start) > now),
    today = ls.filter((l) => l.start.startsWith(day)),
    delta = next ? Math.ceil((Date.parse(next.start) - now) / 60000) : 0
  const colorBySubject = new Map(
    [...new Set(ls.map((l) => l.subject))].map((s, i) => [s, colors[i % colors.length]]),
  )
  const grades = d.grades
    .filter((g) => g.semester === p.semester)
    .sort((a, b) => a.date.localeCompare(b.date))
  const { average, subjects } = summary(d)
  const values = grades
    .slice(-14)
    .map((g) => summary({ ...d, grades: grades.slice(0, grades.indexOf(g) + 1) }).average)
    .filter((a): a is number => a != null)
  const diff = values.length > 1 ? values.at(-1)! - values.at(-2)! : 0
  const tasks = [...d.tasks].sort(
    (a, b) =>
      Number(a.status === 'Terminé') - Number(b.status === 'Terminé') || a.deadline.localeCompare(b.deadline),
  )
  const exams = ls.filter((l) => l.type === 'Examen' && Date.parse(l.start) > now)
  const end = Date.parse(shift(7 - ((new Date().getDay() + 6) % 7)) + 'T00:00')
  let last = now,
    minutes = 0
  for (const l of ls) {
    const finish = Math.min(end, Date.parse(l.end))
    minutes += Math.max(0, finish - Math.max(last, Date.parse(l.start))) / 60000
    last = Math.max(last, finish)
  }
  const title = (key: string, Icon: LucideIcon, page: Page, action?: ReactNode) => (
    <div className="between heading">
      <h2>
        <Icon />
        {widgets[key]}
      </h2>
      {action ?? (
        <button className="ghost link" onClick={() => go(page)}>
          Tout voir <ArrowRight />
        </button>
      )}
    </div>
  )
  const empty = (text: string, page: Page) => (
    <button className="ghost no-data" onClick={() => go(page)}>
      {text} <ArrowRight />
    </button>
  )
  const label = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  const controls = (
    <div className="row controls">
      <button title="Personnaliser" aria-label="Personnaliser" onClick={() => configure(true)}>
        <SlidersHorizontal />
        <span>Personnaliser</span>
      </button>
      <button className="primary" aria-label="Ajouter" onClick={add}>
        <Plus />
        Ajouter
      </button>
    </div>
  )
  const cards: Record<string, ReactNode> = {
    next: (
      <>
        <div className="row flight-top">
          <span>
            <Plane /> Prochain cours
          </span>
          {next && (
            <b>{delta < 1440 ? 'Dans ' + formatDuration(delta) : dateLabel(next.start.slice(0, 10))}</b>
          )}
        </div>
        <h2>{next?.subject ?? 'Pas de cours à venir'}</h2>
        {next ? (
          <>
            <div className="row details">
              <span>
                <Clock3 />
                {next.start.slice(11, 16)} – {next.end.slice(11, 16)}
              </span>
              {next.room && (
                <span>
                  <MapPin />
                  {next.room}
                </span>
              )}
            </div>
            <div className="row details">
              {next.teacher && (
                <span>
                  <UserRound />
                  {next.teacher}
                </span>
              )}
              <span>
                <BookOpen />
                {[next.type, next.group].filter(Boolean).join(' · ')}
              </span>
            </div>
          </>
        ) : (
          <button onClick={() => go('import')}>
            Importer un planning <ArrowRight />
          </button>
        )}
        <button className="icon jump" aria-label="Ouvrir le planning" onClick={() => go('calendar')}>
          <ArrowUpRight />
        </button>
      </>
    ),
    average: (
      <>
        {title(
          'average',
          GraduationCap,
          'grades',
          <button className="ghost icon" aria-label="Voir les notes" onClick={() => go('grades')}>
            <ArrowUpRight />
          </button>,
        )}
        <div className="row avg">
          <strong>{fmt(average)}</strong>
          <span>/ 20</span>
          {!!diff && (
            <em title="Depuis la dernière note" className={diff < 0 ? 'negative' : ''}>
              {diff > 0 ? <TrendingUp /> : <TrendingDown />}
              {diff > 0 ? '+' : ''}
              {fmt(diff)}
            </em>
          )}
        </div>
        <small>
          Objectif {p.goal}/20 &nbsp;·&nbsp; {p.semester} provisoire
        </small>
        {average == null ? empty('Ajouter mes résultats', 'grades') : <Trend values={values} />}
      </>
    ),
    today: (
      <>
        {title(
          'today',
          CalendarDays,
          'calendar',
          <div className="row daynav">
            <button aria-label="Jour précédent" className="icon ghost" onClick={() => move(offset - 1)}>
              <ChevronLeft />
            </button>
            <button className="ghost" onClick={() => move(0)}>
              {dateLabel(day)}
            </button>
            <button aria-label="Jour suivant" className="icon ghost" onClick={() => move(offset + 1)}>
              <ChevronRight />
            </button>
          </div>,
        )}
        {today.map((l) => {
          const c = colorBySubject.get(l.subject)
          return (
            <button
              key={l.id}
              className={'lesson ghost ' + (l.id === next?.id ? 'upcoming' : '')}
              onClick={() => go('calendar', l.id)}
            >
              <span className="hours">
                {l.start.slice(11, 16)}
                <small>{l.end.slice(11, 16)}</small>
              </span>
              <i style={{ background: c }} />
              <span className="grow">
                {l.subject}
                <small>{l.teacher || l.campus}</small>
              </span>
              <span
                className="pill"
                style={{ color: c, background: 'color-mix(in srgb,' + c + ' 10%,var(--card))' }}
              >
                {l.type}
              </span>
              <span className="room">
                <MapPin />
                {l.room || '—'}
              </span>
            </button>
          )
        })}
        {!today.length && empty('Journée libre · Voir le calendrier', 'calendar')}
        <button className="ghost link footerlink" onClick={() => go('calendar')}>
          Voir l’emploi du temps <ArrowRight />
        </button>
      </>
    ),
    todo: (
      <>
        {title(
          'todo',
          ListChecks,
          'tasks',
          <button aria-label="Ajouter une tâche" className="icon" onClick={() => go('tasks', 'new')}>
            <Plus />
          </button>,
        )}
        {tasks.slice(0, 4).map((t) => (
          <div key={t.id} className="taskline">
            <button
              className="ghost icon"
              aria-label={'Terminer ' + t.title}
              aria-pressed={t.status === 'Terminé'}
              onClick={() =>
                save({
                  tasks: d.tasks.map((a) =>
                    a === t ? { ...a, status: t.status === 'Terminé' ? 'À faire' : 'Terminé' } : a,
                  ),
                })
              }
            >
              <i>{t.status === 'Terminé' && <Check />}</i>
            </button>
            <button className="ghost" onClick={() => go('tasks', t.id)}>
              <span>{t.title}</span>
              <small>{t.subject}</small>
            </button>
            <small style={{ color: t.deadline.slice(0, 10) <= localDate() ? 'var(--red)' : undefined }}>
              {dateLabel(t.deadline.slice(0, 10))}
            </small>
          </div>
        ))}
        {!tasks.length && empty('Créer ma première tâche', 'tasks')}
        <button className="ghost link footerlink" onClick={() => go('tasks')}>
          Toutes les tâches <ArrowRight />
        </button>
      </>
    ),
    recent: (
      <>
        {title('recent', NotebookText, 'grades')}
        {grades
          .slice(-3)
          .reverse()
          .map((g) => (
            <button className="mini ghost" key={g.id} onClick={() => go('grades', g.id)}>
              <span>
                {g.subject}
                <small>
                  {g.type} · {dateLabel(g.date)}
                </small>
              </span>
              <b>{fmt(g.score)} / 20</b>
            </button>
          ))}
        {!grades.length && empty('Pas encore de note', 'grades')}
      </>
    ),
    exams: (
      <>
        {title('exams', CalendarClock, 'exams')}
        {exams.slice(0, 3).map((e) => (
          <button className="mini ghost" key={e.id} onClick={() => go('exams', e.id)}>
            {e.subject}
            <b>{dateLabel(e.start.slice(0, 10))}</b>
          </button>
        ))}
        {!exams.length && empty('Planifier un partiel', 'exams')}
      </>
    ),
    focus: (
      <>
        {title(
          'focus',
          Target,
          'simulator',
          <button className="ghost link" onClick={() => go('simulator')}>
            Simuler <ArrowRight />
          </button>,
        )}
        {subjects
          .filter((s) => s.average != null && !s.excluded)
          .sort((a, b) => a.average! - b.average!)
          .slice(0, 4)
          .map((s) => (
            <div key={s.subject} className="mini">
              {s.subject}
              <b style={{ color: s.average! < p.goal ? 'var(--orange)' : 'var(--green)' }}>
                {fmt(s.average)} / {p.goal}
              </b>
            </div>
          ))}
        {!subjects.some((s) => s.average != null && !s.excluded) && empty('Saisir une note', 'grades')}
      </>
    ),
    overview: (
      <>
        {title('overview', ChartNoAxesColumn, 'stats', <span className="pill">{p.semester}</span>)}
        <div className="mini">
          Cours restants cette semaine<b>{formatDuration(minutes)}</b>
        </div>
        <div className="mini">
          Absences et retards<b>{d.absences.length}</b>
        </div>
        <div className="mini">
          Vacances dans
          <b>
            {p.holiday >= localDate()
              ? Math.round((Date.parse(p.holiday) - Date.parse(localDate())) / 86400000) + ' j'
              : 'Non renseigné'}
          </b>
        </div>
      </>
    ),
    alerts: (
      <>
        {title('alerts', Bell, 'notifications')}
        {d.notices.slice(0, 3).map((n) => (
          <div className="mini" key={n.id}>
            {n.title}
            <small>{n.detail}</small>
          </div>
        ))}
        {!d.notices.length && empty('Aucune alerte', 'notifications')}
      </>
    ),
  }
  return (
    <>
      <div className="intro between">
        <div>
          <h1>Bonjour{p.name ? ', ' + p.name : ''}</h1>
          <p>
            {label[0].toUpperCase() + label.slice(1)}
            <span>·</span>
            {[p.year, p.campus, p.td && 'TD ' + p.td, p.tp && 'TP ' + p.tp].filter(Boolean).join(' · ')}
          </p>
        </div>
        {controls}
      </div>
      <div className="dashboard">
        {d.widgets
          .filter((w) => !w.hidden)
          .map((w) => (
            <section key={w.id} className={'card widget ' + w.id + (w.wide ? ' wide' : '')}>
              {cards[w.id]}
            </section>
          ))}
      </div>
      {custom && (
        <Dialog title="Personnaliser l’accueil" close={() => configure(false)}>
          {d.widgets.map((w, i) => {
            function change(pos: number, patch = {}) {
              const a = [...d.widgets]
              a.splice(i, 1)
              a.splice(pos, 0, { ...w, ...patch })
              save({ widgets: a })
            }
            return (
              <div className="between widgetctl" key={w.id}>
                <span>{widgets[w.id]}</span>
                <div className="row">
                  <button title="Monter" disabled={!i} onClick={() => change(i - 1)}>
                    <ArrowUp />
                  </button>
                  <button
                    title="Descendre"
                    disabled={i === d.widgets.length - 1}
                    onClick={() => change(i + 1)}
                  >
                    <ArrowDown />
                  </button>
                  <button
                    title="Pleine largeur"
                    className={w.wide ? 'active' : ''}
                    onClick={() => change(i, { wide: !w.wide })}
                  >
                    {w.wide ? <Minimize2 /> : <Maximize2 />}
                  </button>
                  <button
                    title={w.hidden ? 'Afficher' : 'Masquer'}
                    onClick={() => change(i, { hidden: !w.hidden })}
                  >
                    {w.hidden ? <EyeOff /> : <Eye />}
                  </button>
                </div>
              </div>
            )
          })}
        </Dialog>
      )}
    </>
  )
}
