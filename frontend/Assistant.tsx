import { useEffect, useState, useRef } from 'react'
import { Sparkles, Send, ShieldCheck } from 'lucide-react'
import type { Props, Task, Data } from './model'
import { sorted, shift } from './data'
import { summary, needed } from './grades'
import { fmt } from './Home'
const localServer = () => location.origin === 'http://127.0.0.1:4174'
const intents = {
  priorite: 'Quelle matière travailler en priorité ?',
  objectif: 'Combien viser au prochain partiel ?',
  demain: 'Quels cours demain ?',
  devoirs: 'Quels sont mes prochains devoirs ?',
  baisse: 'Quelles notes ont fait baisser ma moyenne ?',
  revisions: 'Planifie mes révisions',
  prochain: 'Quel est mon prochain cours ?',
}
const normalize = (q: string) =>
  q
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
export function answer(d: Data, question: string, intent = '', weight = 1) {
  const q = normalize(question)
  const key =
    intent ||
    (/demain/.test(q)
      ? 'demain'
      : /baisse|baisser|chut/.test(q)
        ? 'baisse'
        : /combien|viser|objectif|obtenir|atteindre/.test(q)
          ? 'objectif'
          : /devoir|tache|projet/.test(q)
            ? 'devoirs'
            : /organise|planifi|revision/.test(q)
              ? 'revisions'
              : /cours|emploi du temps/.test(q)
                ? 'prochain'
                : /priorit|travaill|faible/.test(q)
                  ? 'priorite'
                  : '')
  const lessons = sorted(d.lessons)
  const subjects = summary(d)
    .subjects.filter((s) => s.average != null && !s.excluded)
    .sort((a, b) => a.average! - b.average!)
  const exact = subjects.find((s) => q.includes(normalize(s.subject)))
  const matches = subjects.filter((s) =>
    normalize(s.subject)
      .split(/\W+/)
      .some((t) => t.length >= 4 && q.includes(t)),
  )
  if (key === 'objectif' && !exact && matches.length > 1)
    return 'Précise la matière parmi ' + matches.map((m) => m.subject).join(', ') + '.'
  const subject = exact || matches[0] || subjects[0]
  if (key === 'demain' || key === 'prochain') {
    const events =
      key === 'demain'
        ? lessons.filter((l) => l.start.startsWith(shift(1)))
        : lessons.filter((l) => Date.parse(l.start) > Date.now()).slice(0, 1)
    return (
      events
        .map((l) =>
          [l.start.replace('T', ' ') + ' – ' + l.end.slice(11, 16), l.subject, l.room]
            .filter(Boolean)
            .join(' · '),
        )
        .join('\n') || 'Aucun cours renseigné pour cette période.'
    )
  }
  if (key === 'devoirs')
    return (
      d.tasks
        .filter((t) => t.status !== 'Terminé')
        .sort((a, b) => a.deadline.localeCompare(b.deadline))
        .map((t) => t.deadline.replace('T', ' ') + ' · ' + t.title)
        .join('\n') || 'Aucune tâche en attente.'
    )
  if (key === 'revisions') {
    const list = [
      ...new Set([
        ...lessons
          .filter((l) => l.type === 'Examen' && Date.parse(l.start) > Date.now())
          .map((l) => l.subject),
        ...subjects.map((s) => s.subject),
      ]),
    ]
    if (!list.length) return 'Renseigne des notes ou des partiels pour créer un plan.'
    return (
      'Proposition sur sept jours, à adapter à tes disponibilités\n' +
      Array.from({ length: 7 }, (_, i) => shift(i) + ' · 30 min · ' + list[i % list.length]).join('\n')
    )
  }
  if (key === 'baisse') {
    const gs = d.grades
      .filter((g) => g.semester === d.profile.semester)
      .sort((a, b) => a.date.localeCompare(b.date))
    let prev: number | null = null
    return (
      gs
        .map((g, i) => {
          const a = summary({ ...d, grades: gs.slice(0, i + 1) }).average
          const line =
            a != null && prev != null && a < prev
              ? g.subject + ' · ' + g.score + '/20 le ' + g.date + ' (' + fmt(a - prev) + ' pt)'
              : ''
          prev = a
          return line
        })
        .filter(Boolean)
        .join('\n') || 'Aucune baisse calculée pour ce semestre.'
    )
  }
  if (key === 'objectif' && subject) {
    const match = q.match(/(?:atteindre|viser|obtenir|avoir)\s+(\d+(?:[.,]\d+)?)/)
    const goal = match ? Number(match[1].replace(',', '.')) : d.profile.goal
    if (goal > 20) return 'Objectif impossible sur 20.'
    const score = needed(subject.subject, d, weight, goal)
    return (
      subject.subject +
      ' · objectif ' +
      goal +
      '/20 dans cette matière · coefficient ' +
      weight +
      '\n' +
      (score == null
        ? 'Objectif inaccessible en une seule évaluation.'
        : 'Note minimale à obtenir : ' + fmt(score) + '/20.')
    )
  }
  if (key === 'priorite' && subjects[0])
    return (
      subjects[0].subject +
      ' a la moyenne la plus basse du semestre (' +
      fmt(subjects[0].average) +
      '/20). Objectif personnel : ' +
      d.profile.goal +
      '/20.'
    )
  return key
    ? 'Données insuffisantes pour cette question.'
    : 'Choisis un exemple ou reformule ta question sur les cours, les tâches ou les notes.'
}
export function Assistant({ data }: Props) {
  const [q, set] = useState(''),
    [result, display] = useState(''),
    [models, list] = useState<string[]>([]),
    [model, choose] = useState(''),
    [weight, change] = useState(1),
    [busy, wait] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  async function ask(question: string, detect = false) {
    set(question)
    wait(true)
    let intent = ''
    try {
      if (detect || model) {
        if (!localServer()) throw Error()
        controller.current = new AbortController()
        const res = await fetch('/intent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(detect ? { question: '' } : { question, model }),
          signal: AbortSignal.any([controller.current.signal, AbortSignal.timeout(65000)]),
        })
        if (!res.ok) throw Error()
        const body = await res.json()
        if (detect) {
          list(body.models)
          display(
            body.models.length
              ? 'Modèles détectés. Sélectionne un modèle pour l’utiliser.'
              : 'Aucun modèle local détecté.',
          )
          return
        }
        if (Object.hasOwn(intents, body.intent)) intent = body.intent
      }
      display(answer(data, question, intent, weight))
    } catch {
      display(
        controller.current?.signal.aborted
          ? 'Requête annulée.'
          : 'Ollama indisponible. ' +
              (detect
                ? 'Vérifie le serveur Companion et Ollama sur cet ordinateur.'
                : answer(data, question, '', weight)),
      )
    } finally {
      wait(false)
    }
  }
  return (
    <div className="stack">
      <div className="card stack">
        <div className="between">
          <h2>
            <Sparkles /> Assistant étudiant
          </h2>
          <span className="pill">Local · 0 €</span>
        </div>
        <p>
          Les réponses utilisent tes données et le moteur de calcul. Pour viser une moyenne, précise la
          matière et la cible, par exemple « Combien en anglais pour atteindre 15 ? ». Sans matière reconnue,
          le calcul porte sur la moyenne la plus basse.
        </p>
        <div className="row">
          {Object.values(intents).map((s) => (
            <button key={s} disabled={busy} onClick={() => ask(s)}>
              {s}
            </button>
          ))}
        </div>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            ask(q)
          }}
        >
          <label>
            Ta question
            <textarea value={q} maxLength={500} required onChange={(e) => set(e.target.value)} />
          </label>
          <div className="between">
            <label>
              Coefficient envisagé
              <input
                type="number"
                step="any"
                min={0.01}
                required
                value={weight || ''}
                onChange={(e) => change(+e.target.value)}
              />
            </label>
            {busy ? (
              <button type="button" onClick={() => controller.current?.abort()}>
                Annuler
              </button>
            ) : (
              <button className="primary">
                <Send />
                Demander
              </button>
            )}
          </div>
        </form>
        {result && (
          <div role="status" className="card" style={{ whiteSpace: 'pre-line', background: 'var(--soft)' }}>
            {result}
          </div>
        )}
      </div>
      {localServer() && (
        <section className="card stack">
          <h2>Interprétation facultative avec Ollama</h2>
          <p>
            Le serveur local transmet uniquement ta question au modèle sélectionné pour en reconnaître le
            sujet. Aucun fournisseur payant n’est activé.
          </p>
          <div className="row">
            <button disabled={busy} onClick={() => ask(q, true)}>
              Détecter Ollama
            </button>
            <select
              aria-label="Modèle"
              style={{ width: 'auto' }}
              value={model}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Sans IA</option>
              {models.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
        </section>
      )}
    </div>
  )
}
const choices = {
  next: 'Prochain cours',
  lessons: 'Planning',
  exams: 'Partiels',
  grades: 'Moyennes',
  tasks: 'Tâches',
  notices: 'Notifications',
  add: 'Créer des tâches',
  open: 'Ouvrir une fenêtre',
}
type Scope = keyof typeof choices
function snapshot(d: Data, scopes: Scope[]) {
  const ls = sorted(d.lessons).map(({ subject, room, start, end, type, campus }) => ({
    subject,
    room,
    start,
    end,
    type,
    campus,
  }))
  const book = summary(d)
  const available = {
    next: ls.find((l) => Date.parse(l.start) > Date.now()) ?? null,
    lessons: ls,
    exams: ls.filter((l) => l.type === 'Examen'),
    grades: {
      average: book.average,
      subjects: book.subjects.map(({ subject, average }) => ({ subject, average })),
    },
    tasks: d.tasks.map(({ title, status, deadline }) => ({ title, status, deadline })),
    notices: d.notices.map(({ date, title, detail }) => ({ date, title, detail })),
    add: null,
    open: null,
  }
  return Object.fromEntries(scopes.filter((k) => k !== 'add' && k !== 'open').map((k) => [k, available[k]]))
}
export function Noor({ page, data, save, flash }: Props & { flash: (m: string) => void }) {
  const [scopes, allow] = useState<Scope[]>([]),
    [token, key] = useState(''),
    [message, msg] = useState('')
  const live = useRef(data)
  live.current = data
  useEffect(() => {
    if (!token) return
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }
    let running = false,
      active = true
    const received = new Set<string>()
    const stop = () => {
      active = false
      void fetch('/revoke', { method: 'POST', headers, body: '{}', keepalive: true }).catch(() => {})
    }
    async function sync() {
      if (running || !active) return
      running = true
      try {
        const res = await fetch('/bridge', {
          method: 'POST',
          headers,
          body: JSON.stringify({ scopes, snapshot: snapshot(live.current, scopes), ack: [...received] }),
          signal: AbortSignal.timeout(6000),
        })
        if (!res.ok) throw Error()
        const { inbox } = (await res.json()) as { inbox: Pick<Task, 'id' | 'title' | 'deadline'>[] }
        if (!active) return
        if (scopes.includes('add')) inbox.forEach((t) => received.add(t.id))
        msg('Session active · jeton confidentiel')
        const tasks = [...live.current.tasks]
        if (scopes.includes('add'))
          for (const t of inbox)
            if (!tasks.some((a) => a.id === t.id))
              tasks.push({
                ...t,
                status: 'À faire',
                subject: '',
                priority: 'Normale',
                kind: 'Autre',
                subtasks: [],
                attachments: [],
              })
        if (tasks.length !== live.current.tasks.length) {
          save({ tasks })
          flash('Tâche ajoutée par Noor')
        }
      } catch {
        if (active) {
          msg('Serveur local indisponible ou session déjà utilisée. Accès interrompu.')
          key('')
        }
      } finally {
        running = false
      }
    }
    void sync()
    const timer = setInterval(sync, 8000)
    window.addEventListener('pagehide', stop)
    return () => {
      clearInterval(timer)
      window.removeEventListener('pagehide', stop)
      stop()
    }
  }, [token])
  if (page !== 'settings' || !localServer()) return null
  return (
    <section className="card stack" style={{ marginTop: 18 }}>
      <h2>
        <ShieldCheck /> Passerelle Noor
      </h2>
      <p>
        Accès temporaire depuis cet ordinateur. Partage uniquement les rubriques cochées avec le détenteur du
        jeton. Laisse l’application ouverte.
      </p>
      <div className="grid2">
        {(Object.keys(choices) as Scope[]).map((k) => (
          <label key={k} className="row">
            <input
              type="checkbox"
              disabled={!!token}
              checked={scopes.includes(k)}
              onChange={(e) => allow(e.target.checked ? [...scopes, k] : scopes.filter((s) => s !== k))}
            />
            {choices[k]}
          </label>
        ))}
      </div>
      {message && <p>{message}</p>}
      {token && (
        <input
          aria-label="Jeton Noor"
          readOnly
          type="password"
          value={token}
          onFocus={(e) => e.target.select()}
        />
      )}
      <div className="row">
        {token ? (
          <>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(token)
                  flash('Jeton copié')
                } catch {
                  flash('Copie indisponible')
                }
              }}
            >
              Copier le jeton
            </button>
            <button
              onClick={() => {
                key('')
                msg('Accès arrêté. Expiration sous 35 secondes au plus.')
              }}
            >
              Révoquer
            </button>
          </>
        ) : (
          <button
            disabled={!scopes.length}
            onClick={() => {
              msg('Connexion…')
              key(
                Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
                  n.toString(16).padStart(2, '0'),
                ).join(''),
              )
            }}
          >
            Autoriser Noor
          </button>
        )}
      </div>
    </section>
  )
}
