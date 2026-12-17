import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  AlarmClock,
  ArrowUpRight,
  BookOpen,
  CalendarCheck2,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Search,
  Target,
  X,
} from 'lucide-react'
import type { Lesson } from './model'
import { clock, duration, minutes, shortDate } from './calendarTime'
import { fromAuriga } from './examSchedule'
import './exams.css'

type Action = (l: Lesson) => void
type Props = {
  items: Lesson[]
  now: number
  edit: Action
  update: Action
  add: () => void
  show: Action
  imports: () => void
  rejected: number
  selected?: string
  select: (id: string) => void
  validLink: (value: string) => boolean
}
const ended = (l: Lesson, now: number) => !!l.cancelled || Date.parse(l.end) <= now
const date = (s: string) => shortDate(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
function countdown(l: Lesson, now: number) {
  if (l.cancelled) return 'Annulé'
  if (ended(l, now)) return 'Terminé'
  const mins = Math.ceil((Date.parse(l.start) - now) / 60000)
  if (mins <= 0) return 'En cours'
  if (mins < 1440) return 'Dans ' + duration(mins)
  const hours = Math.floor((mins % 1440) / 60)
  return 'Dans ' + Math.floor(mins / 1440) + ' j' + (hours ? ' ' + hours + ' h' : '')
}
export function preparation(l: Lesson) {
  if (l.preparation != null) return l.preparation
  if (l.chapters?.length)
    return Math.round((l.chapters.filter((c) => c.done).length * 100) / l.chapters.length)
}
function Detail({
  item: l,
  next,
  now,
  edit,
  update,
  show,
  validLink,
}: Pick<Props, 'now' | 'edit' | 'update' | 'show' | 'validLink'> & { item: Lesson; next: boolean }) {
  const past = ended(l, now),
    chapters = l.chapters ?? [],
    percent = preparation(l)
  const [progress, setProgress] = useState<number>()
  const value = progress ?? percent
  return (
    <article className="card exam-detail" aria-label="Fiche du partiel">
      <div className="exam-hero">
        <div className="between">
          <span className="exam-kicker">
            <CalendarCheck2 />
            {next ? 'Prochain partiel' : fromAuriga(l) ? 'Partiel Auriga' : 'Partiel'}
          </span>
          <span className="exam-count">
            <AlarmClock />
            {countdown(l, now)}
          </span>
        </div>
        <h2>{l.subject}</h2>
        <div className="exam-date">{date(l.start)}</div>
        <div className="exam-location">
          <span>
            <Clock3 />
            {clock(l)}
          </span>
          <span>
            <MapPin />
            {l.room || 'Salle à préciser'}
          </span>
        </div>
        <div className="exam-meta">
          {[
            duration(minutes(l)),
            l.weight ? 'Coeff. ' + l.weight.toLocaleString('fr-FR') : null,
            l.campus,
            l.group,
            l.teacher,
          ]
            .filter(Boolean)
            .join(' · ')}
        </div>
        <div className="exam-cta">
          <button onClick={() => show(l)}>
            <CalendarDays />
            Voir dans le planning
          </button>
          <button aria-label={'Modifier ' + l.subject} title="Modifier la fiche" onClick={() => edit(l)}>
            <Pencil />
          </button>
        </div>
      </div>
      <div className="exam-prep">
        <div className="between">
          <h3>
            <BookOpen /> Préparation
          </h3>
          <b>{value == null ? 'Non renseignée' : value + ' %'}</b>
        </div>
        {past ? (
          <progress value={value ?? 0} max={100} aria-label="Préparation" />
        ) : (
          <input
            type="range"
            aria-label={'Préparation ' + l.subject}
            value={value ?? 0}
            min="0"
            max="100"
            style={{ '--value': (value ?? 0) + '%' } as CSSProperties}
            onChange={(e) => setProgress(+e.target.value)}
            onBlur={() => {
              if (progress != null) {
                update({ ...l, preparation: progress })
                setProgress(undefined)
              }
            }}
            onPointerUp={(e) => {
              update({ ...l, preparation: +e.currentTarget.value })
              setProgress(undefined)
            }}
            onKeyUp={(e) => {
              if (progress != null) {
                update({ ...l, preparation: +e.currentTarget.value })
                setProgress(undefined)
              }
            }}
          />
        )}
        {chapters.length > 0 &&
          (l.preparation == null ? (
            <small>Calculée à partir des chapitres cochés</small>
          ) : (
            !past && (
              <button className="exam-auto ghost" onClick={() => update({ ...l, preparation: undefined })}>
                Calculer à partir des chapitres cochés
              </button>
            )
          ))}
        {l.goal && (
          <p>
            <Target />
            {l.goal}
          </p>
        )}
        {chapters.length > 0 && (
          <div className="exam-checks">
            <div className="between">
              <strong>Chapitres à réviser</strong>
              <small>
                {chapters.filter((c) => c.done).length} / {chapters.length}
              </small>
            </div>
            {chapters.map((c, i) => (
              <label key={i} className="cal-check">
                <input
                  type="checkbox"
                  checked={c.done}
                  disabled={past}
                  onChange={() =>
                    update({
                      ...l,
                      chapters: chapters.map((a, j) => (j === i ? { ...a, done: !a.done } : a)),
                    })
                  }
                />
                {c.done ? <s>{c.title}</s> : c.title}
              </label>
            ))}
          </div>
        )}
        {l.revision && (
          <div className="exam-session">
            <CalendarDays />
            <div>
              <strong>Planning de révision</strong>
              <div>
                {date(l.revision)} · {l.revision.slice(11, 16)}
              </div>
            </div>
          </div>
        )}
        {l.link && validLink(l.link) && (
          <a href={l.link} rel="noreferrer" target="_blank">
            <ExternalLink />
            Document de révision
          </a>
        )}
        {!past && (
          <button className="exam-plan" onClick={() => edit(l)}>
            {chapters.length || l.revision ? <Pencil /> : <Plus />}
            {chapters.length || l.revision ? 'Modifier les révisions' : 'Planifier mes révisions'}
          </button>
        )}
      </div>
    </article>
  )
}
const pageSize = 6
export default function Exams(props: Props) {
  const { items, now, add, select, selected, rejected, imports } = props
  const [query, search] = useState('')
  const active = items.find((l) => l.id === selected)
  const [history, past] = useState(() =>
    active ? ended(active, now) : items.length > 0 && items.every((l) => ended(l, now)),
  )
  const [offset, move] = useState(0)
  const focus = useRef<HTMLDivElement>(null)
  const upcoming = items.filter((l) => !ended(l, now)),
    previous = items.filter((l) => ended(l, now)).reverse()
  const term = norm(query.trim())
  const all = history ? previous : upcoming
  const list = !term
    ? all
    : all.filter((l) => norm([l.subject, l.room, l.group, l.campus, l.teacher].join(' ')).includes(term))
  const chosen = list.findIndex((l) => l.id === selected)
  const index = chosen >= 0 ? chosen : offset < list.length ? offset : 0
  const start = Math.floor(index / pageSize) * pageSize
  const current = list[index]
  function pick(l: Lesson) {
    select(l.id)
    if (focus.current && getComputedStyle(focus.current).position !== 'sticky') {
      requestAnimationFrame(() => {
        focus.current?.focus({ preventScroll: true })
        focus.current?.scrollIntoView({ block: 'start' })
      })
    }
  }
  function filter(value: boolean) {
    past(value)
    move(0)
    select('')
    search('')
  }
  useEffect(() => {
    if (active) {
      past(ended(active, now))
      if (!list.includes(active)) search('')
    }
  }, [selected, active?.start, active?.end, active?.cancelled, active?.subject])
  const sessions = upcoming
    .filter((l) => l.revision && Date.parse(l.revision) > now)
    .sort((a, b) => a.revision!.localeCompare(b.revision!))
  return (
    <div className="cal-exams">
      <div className="exam-toolbar">
        <div className="exam-tabs">
          <button aria-pressed={!history} onClick={() => filter(false)}>
            À venir <span>{upcoming.length}</span>
          </button>
          <button aria-pressed={history} onClick={() => filter(true)}>
            Historique <span>{previous.length}</span>
          </button>
        </div>
        <div className="exam-buttons">
          <button aria-label="Importer des partiels" title="Importer des partiels" onClick={imports}>
            <ArrowUpRight />
            <span>Importer</span>
          </button>
          <button className="primary" onClick={add}>
            <Plus />
            Ajouter un partiel
          </button>
        </div>
      </div>
      {!!rejected && (
        <div className="exam-warning">
          <span>
            {rejected === 1
              ? '1 ligne Auriga sans créneau exploitable'
              : rejected + ' lignes Auriga sans créneau exploitable'}
          </span>
          <button className="ghost" onClick={imports}>
            Vérifier dans Imports
            <ArrowUpRight />
          </button>
        </div>
      )}
      <div className={'exam-layout' + (current ? '' : ' is-empty')}>
        <div className="exam-sidebar">
          <section className="card exam-agenda">
            <div className="exam-find">
              <Search />
              <input
                type="search"
                aria-label="Rechercher un partiel"
                placeholder="Matière, salle, groupe…"
                value={query}
                onChange={(e) => {
                  search(e.target.value)
                  move(0)
                  select('')
                }}
              />
              {query && (
                <button aria-label="Effacer la recherche" className="ghost icon" onClick={() => search('')}>
                  <X />
                </button>
              )}
            </div>
            {!list.length && (
              <div className="exam-empty">
                <CalendarPlus />
                <h2>
                  {query ? 'Aucun résultat' : history ? 'Aucun partiel passé' : 'Aucun partiel à venir'}
                </h2>
                <p>
                  {query
                    ? 'Essaie une autre matière ou une salle.'
                    : history
                      ? 'Les épreuves terminées ou annulées apparaîtront ici.'
                      : 'Ajoute une épreuve ou importe ton relevé Auriga. Les dates apparaîtront dans ton emploi du temps.'}
                </p>
              </div>
            )}
            {list.slice(start, start + pageSize).map((l, i) => {
              const month = shortDate(l.start, { month: 'long', year: 'numeric' })
              const percent = preparation(l)
              return (
                <div key={l.id}>
                  {(!i || list[start + i - 1].start.slice(0, 7) !== l.start.slice(0, 7)) && (
                    <h3 className="exam-month">{month}</h3>
                  )}
                  <button className="exam-row" aria-pressed={current === l} onClick={() => pick(l)}>
                    <time dateTime={l.start}>
                      <span>{shortDate(l.start, { weekday: 'short' }).replace('.', '')}</span>
                      <b>{l.start.slice(8, 10)}</b>
                    </time>
                    <span className="exam-info">
                      <strong>{l.subject}</strong>
                      <small>
                        {l.cancelled ? 'Annulé' : clock(l)}
                        {l.room ? ' · ' + l.room : ''}
                      </small>
                      {(fromAuriga(l) || l.group) && (
                        <small>
                          {[fromAuriga(l) ? 'Auriga' : '', l.group && 'Groupe ' + l.group]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      )}
                    </span>
                    {percent != null && !l.cancelled && (
                      <span
                        className="exam-ring"
                        title={'Préparation ' + percent + ' %'}
                        style={{ '--value': percent + '%' } as CSSProperties}
                      >
                        <span>{percent === 100 ? <Check /> : percent + '%'}</span>
                      </span>
                    )}
                    <ChevronRight />
                  </button>
                </div>
              )
            })}
            {list.length > pageSize && (
              <div className="between exam-pages">
                <button
                  aria-label="Partiels précédents"
                  disabled={!start}
                  onClick={() => {
                    select('')
                    move(start - pageSize)
                  }}
                >
                  <ChevronLeft />
                </button>
                <small>
                  {start + 1}–{Math.min(list.length, start + pageSize)} sur {list.length}
                </small>
                <button
                  aria-label="Partiels suivants"
                  disabled={start + pageSize >= list.length}
                  onClick={() => {
                    select('')
                    move(start + pageSize)
                  }}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </section>
          {!history && !!sessions.length && !query && (
            <section className="card exam-revisions">
              <h3>
                <CalendarDays />
                Séances à venir
              </h3>
              {sessions.slice(0, 4).map((l) => (
                <button key={l.id} onClick={() => pick(l)}>
                  <span>
                    {l.subject}
                    <small>
                      {date(l.revision!)} · {l.revision!.slice(11, 16)}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
            </section>
          )}
        </div>
        {current && (
          <div ref={focus} className="exam-focus" tabIndex={-1}>
            <Detail
              key={current.id}
              item={current}
              next={current === upcoming[0] && Date.parse(current.start) > now}
              {...props}
            />
          </div>
        )}
      </div>
    </div>
  )
}
