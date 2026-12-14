import { useState } from 'react'
import { Download, Upload, Trash2, ArrowRight } from 'lucide-react'
import type { Data, Page, Profile, Props } from './model'
import { demo, empty } from './data'
import { pages } from './main'
export function ProfileForm({
  initial,
  submit,
  semesters = [],
}: {
  initial: Profile
  semesters?: string[]
  submit: (v: Profile) => void
}) {
  const [p, set] = useState(initial)
  const field = (k: Exclude<keyof Profile, 'filter'>, title: string) => (
    <label>
      {title}
      <input
        type={k === 'holiday' ? 'date' : 'text'}
        required={['year', 'campus', 'name'].includes(k)}
        pattern={k === 'holiday' ? undefined : '.*\\S.*'}
        maxLength={55}
        value={p[k]}
        onChange={(e) => set({ ...p, [k]: e.target.value })}
      />
    </label>
  )
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        submit({ ...p, name: p.name.trim() })
      }}
    >
      <div className="grid2">
        {field('name', 'Prénom ou pseudo')}
        {field('year', 'Promotion')}
        {field('campus', 'Campus')}
        <label>
          Semestre
          <select value={p.semester} onChange={(e) => set({ ...p, semester: e.target.value })}>
            {[
              ...new Set([...Array.from({ length: 10 }, (_, i) => 'S' + (i + 1)), p.semester, ...semesters]),
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {field('td', 'Groupe TD')}
        {field('tp', 'Groupe TP')}
        <label>
          Objectif sur 20
          <input
            type="number"
            step=".01"
            min={0}
            max={20}
            required
            defaultValue={p.goal}
            onChange={(e) => set({ ...p, goal: +e.target.value })}
          />
        </label>
        {field('holiday', 'Début des vacances')}
      </div>
      <label className="row">
        <input
          type="checkbox"
          checked={!!p.filter}
          onChange={(e) => set({ ...p, filter: e.target.checked })}
        />
        Limiter les cours de l’accueil à mon campus et à mes groupes TD et TP
      </label>
      <div>
        <button className="primary">Enregistrer</button>
      </div>
    </form>
  )
}
export function SettingsPage({
  data: d,
  save,
  replace,
  start,
  flash,
  go,
}: Props & { replace: (v: Data) => void; start: () => void; flash: (m: string) => void }) {
  const [msg, message] = useState('')
  return (
    <div className="stack">
      {d.demo && (
        <section className="card between">
          <div>
            <h2>Mode démo</h2>Les données initiales sont fictives.
          </div>
          <button className="primary" onClick={start}>
            Créer mon espace <ArrowRight />
          </button>
        </section>
      )}
      <section className="card stack">
        <h2>Mon profil</h2>
        <ProfileForm
          semesters={d.grades.map((g) => g.semester)}
          initial={d.profile}
          submit={(profile) => {
            save({ profile })
            flash('Profil mis à jour')
          }}
        />
      </section>
      <div className="card row">
        <button onClick={() => save({ dark: !d.dark })}>{d.dark ? 'Mode clair' : 'Mode sombre'}</button>
        <button onClick={() => go('notifications')}>Gérer les notifications</button>
        <button onClick={() => go('import')}>Importer depuis Auriga</button>
      </div>
      <section className="card stack">
        <h2>Données sur cet appareil</h2>
        <p>
          Ce navigateur conserve tes données dans IndexedDB. La restauration accepte les fichiers de 100 Mo
          maximum. La sauvegarde JSON inclut les pièces jointes en clair. Garde-la dans un emplacement privé.
          Sur un autre appareil, restaure le fichier pour transférer ton espace.
        </p>
        <div className="row">
          <button
            onClick={async () => {
              ;(await import('./backup')).backup(d)
            }}
          >
            <Download />
            Exporter
          </button>
          <label className="filectl">
            <Upload />
            Restaurer
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                try {
                  if (f.size > 100 * 1024 * 1024) throw Error()
                  const v = (await import('./backup')).validate(JSON.parse(await f.text()))
                  if (confirm('Remplacer intégralement les données locales par cette sauvegarde ?'))
                    replace(v)
                } catch {
                  message('Sauvegarde invalide ou supérieure à 100 Mo. Aucune modification.')
                }
              }}
            />
          </label>
          {!d.demo && (
            <button
              onClick={() => {
                if (confirm('Remplacer les données actuelles par des exemples fictifs ?')) replace(demo())
              }}
            >
              Charger la démo
            </button>
          )}
          <button
            className="danger"
            onClick={() => {
              if (prompt('Saisis EFFACER pour supprimer toutes les données de cet espace.') === 'EFFACER')
                replace(empty())
            }}
          >
            <Trash2 />
            Effacer mes données
          </button>
        </div>
        {msg && <span role="alert">{msg}</span>}
      </section>
      <section className="card stack">
        <h2>Installation</h2>
        <p>
          Dans Chrome ou Edge, utilise la commande d’installation du site. Sur iPhone, ouvre la version HTTPS
          dans Safari puis utilise Partager et Sur l’écran d’accueil. Le stockage est propre à chaque appareil
          et adresse.
        </p>
        <small>IPSA Companion · Projet étudiant indépendant, sans affiliation officielle avec l’IPSA.</small>
      </section>
    </div>
  )
}
export function Notifications({ data: d, save, go }: Props) {
  const [filter, set] = useState(''),
    [msg, message] = useState('')
  const topics: Page[] = ['grades', 'simulator', 'calendar', 'exams', 'tasks', 'attendance', 'travel']
  const visible = d.notices.filter((n) => !filter || n.page === filter || (filter === 'new' && !n.read))
  return (
    <div className="stack">
      <section className="card stack">
        <div className="between">
          <select
            aria-label="Filtrer"
            style={{ width: 'auto' }}
            value={filter}
            onChange={(e) => set(e.target.value)}
          >
            <option value="">Tous les événements</option>
            <option value="new">Non lus</option>
            {topics.map((p) => (
              <option key={p} value={p}>
                {pages[p][0]}
              </option>
            ))}
          </select>
          <button onClick={() => save({ notices: d.notices.map((n) => ({ ...n, read: true })) })}>
            Tout marquer comme lu
          </button>
        </div>
        {visible.map((n) => (
          <button
            key={n.id}
            className="mini ghost"
            onClick={() => {
              save({ notices: d.notices.map((a) => (a === n ? { ...a, read: true } : a)) })
              go(n.page)
            }}
          >
            <span>
              {!n.read ? '● ' : ''}
              {n.title}
              <small>{n.detail}</small>
            </span>
            <small>{new Date(n.date).toLocaleString('fr-FR')}</small>
          </button>
        ))}
        {!visible.length && <p>Aucune notification à afficher.</p>}
      </section>
      <section className="card stack">
        <h2>Rappels et alertes</h2>
        <p>
          Les rappels dépendent de l’application ouverte et des autorisations de l’appareil. Les systèmes
          mobiles peuvent suspendre les vérifications en arrière-plan.
        </p>
        <div className="grid2">
          {topics.map((p) => (
            <label key={p} className="row">
              <input
                type="checkbox"
                checked={!d.muted.includes(p)}
                onChange={(e) =>
                  save({ muted: e.target.checked ? d.muted.filter((x) => x !== p) : [...d.muted, p] })
                }
              />
              {p === 'simulator' ? 'Moyenne sous l’objectif' : pages[p][0]}
            </label>
          ))}
        </div>
        <div className="row">
          <label>
            Intervalle entre alertes
            <select value={d.frequency} onChange={(e) => save({ frequency: +e.target.value })}>
              <option value={0}>Immédiat</option>
              <option value={15}>15 minutes</option>
              <option value={60}>1 heure</option>
            </select>
          </label>
          <button
            onClick={async () => {
              if (d.native) {
                save({ native: false })
                return
              }
              try {
                if (!('Notification' in window) || (await Notification.requestPermission()) !== 'granted')
                  throw Error()
                save({ native: true })
                message('')
              } catch {
                message('Permission refusée ou notifications non disponibles sur cet appareil.')
              }
            }}
          >
            {d.native ? 'Désactiver' : 'Activer'} les notifications système
          </button>
        </div>
        {msg && <p>{msg}</p>}
      </section>
    </div>
  )
}
