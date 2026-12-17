import { useState, useEffect, type RefObject } from 'react'
import { updateLinkedGrades } from './grades'
import ICAL from 'ical.js'
import Papa from 'papaparse'
import { timestamp } from './imports'
import { examSnapshot } from './examSchedule'
import type { Data, Page, Task } from './model'

export function mergeMoodle(ics: string, previous: Task[]) {
  const calendar = new ICAL.Component(ICAL.parse(ics.trim()))
  if (calendar.name !== 'vcalendar') throw Error()
  const tasks = new Map(previous.map((t) => [t.id, t]))
  const seen = new Set<string>()
  let skipped = 0
  for (const component of calendar.getAllSubcomponents('vevent')) {
    try {
      const e = new ICAL.Event(component)
      if (component.getFirstPropertyValue('status') === 'CANCELLED') continue
      if (!e.uid || !e.summary?.trim() || !e.startDate || e.uid.length > 500 || e.summary.length > 8000)
        throw Error()
      const id = 'moodle-' + e.uid
      const deadline = e.startDate.isDate
        ? e.startDate.toString() + 'T23:59'
        : timestamp(e, e.startDate, 'dtstart')
      if (!Number.isFinite(Date.parse(deadline))) throw Error()
      const base: Task = tasks.get(id) ?? {
        id,
        subject: 'Moodle',
        kind: 'Devoir',
        priority: 'Normale',
        status: 'À faire',
        subtasks: [],
        attachments: [],
        title: '',
        deadline,
      }
      tasks.set(id, { ...base, title: e.summary.trim(), deadline })
      seen.add(id)
    } catch {
      skipped++
    }
  }
  return { tasks: [...tasks.values()], count: seen.size, skipped }
}

const labels = { grades: 'Notes', attendance: 'Absences', exams: 'Partiels' }
type Section = keyof typeof labels
function readTable(text: string): [Section, string[][]] | null {
  if (!text.trim() || text.length > 1000000) return null
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), {
    skipEmptyLines: 'greedy',
    delimitersToGuess: ['\t', ';', ','],
  })
  if (parsed.errors.length || parsed.data.length < 2 || parsed.data.length > 3001) return null
  const [header, ...body] = parsed.data.map((r) => r.map((c) => c.trim()))
  const kept = header.map((_, i) => i).filter((i) => header[i])
  if (!kept.length || kept.length > 32 || body.some((r) => kept.some((i) => r[i] === undefined))) return null
  const rows = [header, ...body].map((r) => kept.map((i) => r[i]))
  if (rows.some((r) => r.some((c) => c.length > 500) || !r.some(Boolean))) return null
  const keys = rows[0].map((c) =>
    c
      .toLowerCase()
      .replaceAll('’', "'")
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, ''),
  )
  const h = keys.join(' ')
  const code = keys.indexOf("type d'activite.code")
  const section =
    h.includes('mes notes') && h.includes('evaluation')
      ? 'grades'
      : /absence|justifi/.test(h)
        ? 'attendance'
        : (/partiel|examen|epreuve/.test(h) && /date|debut/.test(h)) ||
            (code >= 0 &&
              /date|debut/.test(h) &&
              /fin|duree|horaires?/.test(h) &&
              rows.slice(1).every((r) => r[code] === 'PAR'))
          ? 'exams'
          : null
  return section ? [section, rows] : null
}

export function Portals({
  latest,
  save,
  page,
}: {
  latest: RefObject<Data>
  save: (patch: Partial<Data>) => Promise<boolean> | undefined
  page: Page
}) {
  const [extension, setExtension] = useState<{ enabled: boolean; status: string } | null>(null)
  const [syncError, setSyncError] = useState('')
  function request(cmd: string) {
    const dates = Object.values(latest.current.auriga ?? {}).map((v) => v?.date)
    window.postMessage(
      {
        app: 'ipsa-request',
        cmd,
        since: dates.length === 3 && dates.every((d) => d === dates[0]) ? dates[0] : undefined,
      },
      location.origin,
    )
  }
  useEffect(() => {
    function receive(e: MessageEvent) {
      if (
        e.origin !== location.origin ||
        e.source !== window ||
        e.data?.app !== 'ipsa-result' ||
        latest.current.demo
      )
        return
      const { enabled, status, snapshot, date } = e.data
      setExtension({ enabled, status })
      if (!enabled) {
        setSyncError('')
        return
      }
      if (!snapshot || document.hidden) return
      try {
        if (
          typeof date !== 'string' ||
          new Date(date).toISOString() !== date ||
          Date.parse(date) > Date.now() + 60000
        )
          throw Error()
        const auriga: Data['auriga'] = {}
        for (const key of ['grades', 'attendance', 'exams'] as const) {
          const prev = latest.current.auriga?.[key]
          if (prev && Date.parse(prev.date) >= Date.parse(date)) return
          const raw = snapshot[key]
          if (
            !Array.isArray(raw) ||
            !raw.every((r) => Array.isArray(r) && r.every((c) => typeof c === 'string'))
          )
            throw Error()
          const parsed = readTable(Papa.unparse(raw, { delimiter: '\t', quotes: true }))
          if (!parsed || parsed[0] !== key || parsed[1].length !== raw.length) throw Error()
          const rows = parsed[1]
          if (prev && rows.length < prev.rows.length) throw Error()
          if (prev && prev.rows.length > 1) {
            const identities = new Set(
              prev.rows
                .slice(1)
                .map((r) =>
                  JSON.stringify(
                    key === 'grades' ? [r[2], r[8]] : key === 'attendance' ? [r[0], r[1]] : [r[0], r[4]],
                  ),
                ),
            )
            if (
              !rows
                .slice(1)
                .some((r) =>
                  identities.has(
                    JSON.stringify(
                      key === 'grades' ? [r[2], r[8]] : key === 'attendance' ? [r[0], r[1]] : [r[0], r[4]],
                    ),
                  ),
                )
            )
              throw Error()
          }
          auriga[key] = { rows, date }
        }
        setSyncError('')
        void save({
          auriga,
          ...(auriga.grades ? { grades: updateLinkedGrades(latest.current, auriga.grades.rows) } : {}),
        })
      } catch {
        setSyncError(
          'Relevé incomplet ou différent. Copie précédente conservée. Vérifie ton compte et les tableaux Auriga.',
        )
      }
    }
    const poll = () => {
      if (!document.hidden) request('status')
    }
    window.addEventListener('message', receive)
    document.addEventListener('visibilitychange', poll)
    poll()
    const timer = setInterval(poll, 5000)
    return () => {
      clearInterval(timer)
      window.removeEventListener('message', receive)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [latest, save])
  const enabled = latest.current.moodleEnabled
  const [status, setStatus] = useState('')
  const [run, refresh] = useState(0)
  const [input, edit] = useState('')
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let pending = false
    async function sync() {
      if (document.hidden || pending) return
      pending = true
      setStatus('Actualisation…')
      try {
        const response = await fetch('/moodle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
          signal: controller.signal,
        })
        const result = await response.json()
        if (controller.signal.aborted || !latest.current.moodleEnabled) return
        if (!result.ics) throw Error()
        const previous = latest.current.tasks
        const { tasks, count, skipped } = mergeMoodle(result.ics, previous)
        if (JSON.stringify(previous) !== JSON.stringify(tasks) && !(await save({ tasks }))) throw Error()
        setStatus(
          count +
            ' événements Moodle dans les tâches · ' +
            new Date().toLocaleTimeString('fr-FR') +
            (skipped ? ' · ignorés ' + skipped : ''),
        )
      } catch {
        if (!controller.signal.aborted)
          setStatus('Moodle indisponible. Vérifie la connexion ou lance Configurer_Moodle.cmd.')
      } finally {
        pending = false
      }
    }
    void sync()
    const timer = setInterval(sync, 900000)
    document.addEventListener('visibilitychange', sync)
    return () => {
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [enabled, run, latest, save])
  const [offset, setOffset] = useState({ grades: 0, attendance: 0, exams: 0 })
  const preview = readTable(input)
  const imports = page === 'import'
  const sections = (Object.keys(labels) as Section[]).filter(
    (k) => imports || (page === k && k !== 'exams' && latest.current.auriga?.[k]),
  )
  if (!sections.length) return null
  return (
    <>
      {imports && (
        <section className="card stack" style={{ marginBottom: 16 }}>
          <h2>Moodle</h2>
          <p>
            Calendrier vers les tâches toutes les 15 minutes quand Companion est visible. Les anciennes tâches
            sont conservées.
          </p>
          {enabled && <p role="status">{status}</p>}
          <div className="row">
            <button onClick={() => save({ moodleEnabled: !enabled })}>
              {enabled ? 'Suspendre Moodle' : 'Activer Moodle'}
            </button>
            {enabled && <button onClick={() => refresh((n) => n + 1)}>Actualiser Moodle</button>}
          </div>
        </section>
      )}
      <section className="card stack" style={{ marginBottom: 16, overflowWrap: 'anywhere' }}>
        <h2>Auriga</h2>
        <p>Copie locale. Les notes reconnues du S1 sont actualisées après la première association.</p>
        {imports && (
          <p>
            Les partiels datés sont intégrés au planning dès l’import.{' '}
            <a href="#exams">Ouvrir les partiels</a>
          </p>
        )}
        {imports &&
          (!extension ? (
            <p>
              Actualisation manuelle. Pour automatiser, charge le dossier AurigaChrome dans Chrome puis
              recharge cette page.
            </p>
          ) : (
            <>
              <p role="status">
                {!extension.enabled
                  ? 'Synchronisation désactivée'
                  : extension.status === 'login'
                    ? 'Ouvre Auriga et reconnecte-toi. Reprise au prochain contrôle.'
                    : extension.status === 'failed'
                      ? 'Lecture impossible. Nouvelle tentative au prochain contrôle.'
                      : extension.status === 'running'
                        ? 'Lecture des trois relevés…'
                        : syncError || 'Synchronisation toutes les 15 min quand Chrome est ouvert.'}
              </p>
              <div className="row">
                <button onClick={() => request(extension.enabled ? 'pause' : 'enable')}>
                  {extension.enabled ? 'Suspendre Auriga' : 'Activer Auriga'}
                </button>
                {extension.enabled && (
                  <button disabled={extension.status === 'running'} onClick={() => request('sync')}>
                    Synchroniser maintenant
                  </button>
                )}
              </div>
            </>
          ))}
        {sections.map((k) => {
          const snapshot = latest.current.auriga?.[k]
          if (!snapshot) return <span key={k}>{labels[k]} · En attente</span>
          const [header, ...rows] = snapshot.rows
          const result = k === 'exams' ? examSnapshot(snapshot.rows) : undefined
          const start = offset[k] < rows.length ? offset[k] : 0
          const move = (n: number) => setOffset((o) => ({ ...o, [k]: n }))
          return (
            <details key={k} open={!imports && (k !== 'grades' || rows.length === 1)}>
              <summary>
                {labels[k]} · {rows.length} lignes · {new Date(snapshot.date).toLocaleString('fr-FR')}
              </summary>
              {result && (
                <p>
                  {result.exams.length} épreuve{result.exams.length > 1 ? 's' : ''} avec horaire
                  {result.rejected > 0 &&
                    ' · ' +
                      result.rejected +
                      ' ligne' +
                      (result.rejected > 1 ? 's' : '') +
                      ' à vérifier (matière, date, début et fin ou durée)'}
                </p>
              )}
              {rows.length > 10 && (
                <div className="row">
                  <button disabled={!start} onClick={() => move(start - 10)}>
                    Précédent
                  </button>
                  <span aria-live="polite">
                    {start + 1}–{Math.min(start + 10, rows.length)} sur {rows.length}
                  </span>
                  <button disabled={start + 10 >= rows.length} onClick={() => move(start + 10)}>
                    Suivant
                  </button>
                </div>
              )}
              {rows.slice(start, start + 10).map((r, i) => (
                <p key={i} style={{ paddingBlock: 10, borderBottom: '1px solid currentColor' }}>
                  {r.map(
                    (v, j) =>
                      v && (
                        <span key={j} style={{ display: 'block' }}>
                          {header[j]} <strong>{v}</strong>
                        </span>
                      ),
                  )}
                </p>
              ))}
            </details>
          )
        })}
        {imports && (
          <>
            <a href="https://auriga.ipsa.fr/" target="_blank" rel="noreferrer">
              Ouvrir Auriga ↗
            </a>
            <label>
              Tableau Auriga
              <textarea
                value={input}
                onChange={(e) => edit(e.target.value)}
                placeholder="Colle un tableau avec ses en-têtes ou le contenu du CSV"
                style={{ width: '100%' }}
              />
            </label>
            {input && !preview && (
              <p role="alert">Tableau non reconnu. Vérifie les colonnes et les en-têtes.</p>
            )}
            {preview && (
              <button
                className="primary"
                onClick={async () => {
                  const [key, rows] = preview
                  if (
                    await save({
                      auriga: { ...latest.current.auriga, [key]: { date: new Date().toISOString(), rows } },
                    })
                  )
                    edit('')
                }}
              >
                Remplacer la copie · {labels[preview[0]]} · {preview[1].length - 1} lignes
              </button>
            )}
          </>
        )}
      </section>
    </>
  )
}
