import { useEffect, useRef, useState, type RefObject } from 'react'
import { workerBatch } from './ImportPanel'
import { preview, reconcileEdusign, type Batch } from './imports'
import type { Data } from './model'

const pauseKey = 'ipsa.edusign.paused'
const interval = 15 * 60 * 1000

export function calendarUpdate(batch: Batch, d: Data) {
  if (d.demo || batch.source !== 'ICS' || batch.issues.length || !batch.rows.length) throw Error('invalid')
  batch = reconcileEdusign(batch, d.lessons)
  const ids = new Set(d.lessons.map((l) => l.id))
  if (!batch.rows.some((r) => ids.has(r.value.id))) throw Error('profile')
  const result = preview(batch, d)
  if (result.issues.length) throw Error('invalid')
  return result
}

export function Edusign({
  latest,
  save,
  visible,
}: {
  latest: RefObject<Data>
  save: (patch: Partial<Data>) => Promise<boolean> | undefined
  visible: boolean
}) {
  const [paused, pause] = useState(() => localStorage.getItem(pauseKey) === '1')
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key === pauseKey) pause(event.newValue === '1')
    }
    window.addEventListener('storage', changed)
    return () => window.removeEventListener('storage', changed)
  }, [])
  const [busy, setBusy] = useState(false)
  const [status, update] = useState('En attente de la première actualisation.')
  const [run, trigger] = useState(0)
  const checked = useRef(0)
  useEffect(() => {
    setBusy(false)
    if (paused) return
    let active: AbortController | undefined
    let disposed = false
    async function sync(force = false) {
      if (
        disposed ||
        active ||
        document.hidden ||
        latest.current.demo ||
        localStorage.getItem(pauseKey) === '1'
      )
        return
      if (!force && Date.now() - checked.current < interval) return
      if (!latest.current.lessons.some((l) => l.id.startsWith('ics:'))) {
        update('Importe une première fois le calendrier ICS de ton compte pour associer cet espace.')
        return
      }
      if (!navigator.onLine) {
        update('Hors ligne. Reprise à la reconnexion.')
        return
      }
      active = new AbortController()
      const signal = AbortSignal.any([active.signal, AbortSignal.timeout(40000)])
      setBusy(true)
      checked.current = Date.now()
      try {
        const res = await fetch('/edusign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
          signal,
          cache: 'no-store',
        })
        if (!res.ok) throw Error(res.status === 404 ? 'restart' : 'network')
        const body = await res.json()
        if (!body.ics) throw Error(body.error)
        signal.throwIfAborted()
        const batch = await workerBatch(body.ics, 'ICS', signal)
        signal.throwIfAborted()
        if (disposed || localStorage.getItem(pauseKey) === '1') return
        const { patch, changes } = calendarUpdate(batch, latest.current)
        if (changes.length && !(await save({ lessons: patch.lessons, history: patch.history })))
          throw Error('save')
        if (!disposed)
          update(
            'Vérifié le ' +
              new Date().toLocaleString('fr-FR') +
              ' · ' +
              (changes.length ? changes.length + ' changement(s)' : 'Calendrier à jour'),
          )
      } catch (e) {
        if (disposed) return
        const messages: Record<string, string> = {
          profile: 'Aucun identifiant commun. Vérifie le calendrier dans l’import manuel.',
          invalid: 'Calendrier incomplet ou contradictoire. Aucune modification appliquée.',
          save: 'Sauvegarde impossible. Vérifie les autres fenêtres ouvertes.',
          missing: 'Jeton Edusign absent dans ce profil Windows.',
          restart: 'Ferme le serveur précédent et relance Companion.',
        }
        update(messages[(e as Error).message] || 'Edusign indisponible. Le planning existant est conservé.')
      } finally {
        active = undefined
        if (!disposed) setBusy(false)
      }
    }
    const check = () => void sync()
    const online = () => void sync(true)
    const timer = setInterval(check, 30000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', online)
    void sync(true)
    return () => {
      disposed = true
      active?.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', online)
    }
  }, [paused, run, latest, save])
  if (!visible) return null
  return (
    <section className="card stack" style={{ marginBottom: 16 }}>
      <div className="between">
        <h2>Edusign</h2>
        <span className="pill">{paused ? 'En pause' : 'Toutes les 15 min'}</span>
      </div>
      <p role="status">
        {paused ? 'Actualisation automatique suspendue.' : busy ? 'Actualisation du planning…' : status}
      </p>
      <p className="muted">
        À l’ouverture et tant que Companion est visible. Les cours absents du flux sont conservés. Une
        annulation explicite met à jour le cours.
      </p>
      <div className="row">
        <button className="primary" disabled={busy || paused} onClick={() => trigger((x) => x + 1)}>
          Actualiser maintenant
        </button>
        <button
          onClick={() => {
            localStorage.setItem(pauseKey, paused ? '0' : '1')
            pause(!paused)
          }}
        >
          {paused ? 'Reprendre' : 'Mettre en pause'}
        </button>
      </div>
    </section>
  )
}
