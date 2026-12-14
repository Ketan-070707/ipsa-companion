import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  FileText,
  FileUp,
  FileSpreadsheet,
  History,
  ShieldCheck,
} from 'lucide-react'
import type { Data, Props } from './model'
import { parseCSV, pdfTable, gradeHeader, absenceHeader, preview, type Batch } from './imports'

export function download(name: string, content: string, type: string) {
  const href = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 30000)
}

export function HistoryPanel({ data }: { data: Data }) {
  if (!data.history?.length) return null
  return (
    <section className="card cal-stack">
      <h3 className="row">
        <History size={17} /> Historique des modifications
      </h3>
      {data.history.map((item, i) => (
        <details key={item.date + i} className="cal-history">
          <summary>
            {new Date(item.date).toLocaleString('fr-FR')} · {item.source} · {item.changes.length} changement
            {item.changes.length > 1 ? 's' : ''}
          </summary>
          {item.changes.length ? (
            item.changes.map((change, j) => <p key={j}>{change}</p>)
          ) : (
            <p>Données déjà à jour</p>
          )}
        </details>
      ))}
    </section>
  )
}

function workerBatch(text: string, source: string, signal: AbortSignal) {
  return new Promise<Batch>((resolve, reject) => {
    const worker = new Worker(new URL('./importsWorker.ts', import.meta.url), { type: 'module' })
    function cleanup() {
      worker.terminate()
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
    }
    const cancel = () => {
      cleanup()
      reject(new Error())
    }
    const timer = setTimeout(cancel, 15000)
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = (e) => {
      cleanup()
      resolve(e.data)
    }
    worker.onerror = cancel
    worker.postMessage({ text, source })
  })
}

export function ImportPanel({ data, save, go }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [batch, setBatch] = useState<Batch>()
  const [pdf, setPdf] = useState('')
  const [csv, setCsv] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [ack, setAck] = useState(false)
  const [loading, setLoading] = useState(false)
  const active = useRef<AbortController | null>(null)
  const result = useMemo(() => (batch ? preview(batch, data) : null), [batch, data])
  const latest = data.history?.find((h) => ['ICS', 'CSV', 'PDF'].includes(h.source))
  useEffect(() => () => active.current?.abort(), [])
  function reset() {
    active.current?.abort()
    setLoading(false)
    setBatch(undefined)
    setError('')
    setSuccess('')
    setAck(false)
    setPdf('')
    setCsv('')
  }
  async function load(file: File) {
    reset()
    if (file.size > 5 * 1024 * 1024 || !/\.(ics|csv|pdf)$/i.test(file.name)) {
      setError('Choisis un fichier ICS, CSV ou PDF de 5 Mo maximum.')
      return
    }
    const source = file.name.split('.').pop()!.toUpperCase()
    const { signal } = (active.current = new AbortController())
    setLoading(true)
    try {
      if (source === 'PDF') {
        const { readTranscript } = await import('./importsPdf')
        const text = await readTranscript(file, signal)
        signal.throwIfAborted()
        setPdf(text)
        setCsv(pdfTable(text))
      } else {
        const text = await file.text()
        signal.throwIfAborted()
        const parsed = await workerBatch(text, source, signal)
        signal.throwIfAborted()
        setBatch(parsed)
      }
    } catch {
      if (!signal.aborted)
        setError(
          source === 'PDF'
            ? 'PDF illisible. Utilise un relevé avec du texte sélectionnable, non protégé, de 30 pages maximum.'
            : 'Lecture impossible ou trop longue. Vérifie le format et réduis la période du fichier.',
        )
    } finally {
      if (!signal.aborted) setLoading(false)
    }
  }
  function apply() {
    if (!result || !batch) return
    save(result.patch)
    const n = result.changes.length
    reset()
    setSuccess(
      n
        ? n + ' modification' + (n > 1 ? 's enregistrées' : ' enregistrée') + '.'
        : 'Tes données sont déjà à jour.',
    )
  }
  const updates = result?.changes.filter((c) => c.update).length ?? 0
  return (
    <div className="stack calendar">
      <section className="card cal-stack">
        <div className="between">
          <h2>Importer un relevé ou un calendrier</h2>
          <span className="pill">
            <ShieldCheck size={14} /> Traitement local
          </span>
        </div>
        <p className="muted">
          Choisis un export que tu es autorisé à consulter. Tu pourras vérifier les changements avant de les
          enregistrer. Aucun compte Auriga n’est connecté.
        </p>
        <div
          className="cal-drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const file = e.dataTransfer.files[0]
            if (file) void load(file)
          }}
        >
          <FileUp size={28} color="var(--blue)" />
          <b>{loading ? 'Lecture du fichier…' : 'Dépose ton fichier ici'}</b>
          <small>ICS, CSV ou PDF · 5 Mo maximum</small>
          <input
            ref={input}
            hidden
            type="file"
            accept=".ics,.csv,.pdf"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void load(file)
            }}
          />
          {loading ? (
            <button onClick={reset}>Annuler</button>
          ) : (
            <button className="primary" onClick={() => input.current?.click()}>
              Choisir un fichier
            </button>
          )}
        </div>
        {latest && (
          <small>
            Dernier import confirmé · {latest.source} · {new Date(latest.date).toLocaleString('fr-FR')}
          </small>
        )}
        {error && (
          <p role="alert" className="cal-error">
            {error}
          </p>
        )}
        {success && (
          <div className="row" role="status">
            <CheckCircle2 size={18} color="var(--green)" />
            {success}
          </div>
        )}
      </section>
      {pdf && (
        <section className="card cal-stack">
          <h3>Vérifier le texte extrait du PDF</h3>
          <p className="muted">
            Vérifie chaque suggestion et complète les lignes manquantes à partir du relevé. Chaque note doit
            avoir son propre identifiant, sa matière, son semestre et son UE.
          </p>
          <label>
            Texte local du relevé
            <textarea readOnly value={pdf} rows={6} />
          </label>
          <label>
            Tableau à importer
            <textarea
              value={csv}
              rows={5}
              onChange={(e) => {
                setCsv(e.target.value)
                setBatch(undefined)
                setAck(false)
              }}
            />
          </label>
          <div className="row">
            <button onClick={reset}>Annuler</button>
            <button className="primary" onClick={() => setBatch(parseCSV(csv, 'PDF'))}>
              Prévisualiser
            </button>
          </div>
        </section>
      )}
      {result && batch && (
        <section className="card cal-stack" aria-live="polite">
          <div className="between">
            <h2>Aperçu · {batch.source}</h2>
            <button onClick={reset}>Fermer</button>
          </div>
          <div className="row">
            <span className="pill">Ajouts · {result.changes.length - updates}</span>
            <span className="pill">Modifications · {updates}</span>
            <span className="pill">Doublons · {result.duplicates}</span>
            <span className="pill">Rejets · {result.issues.length}</span>
          </div>
          {result.issues.length > 0 && (
            <div className="cal-preview cal-error">
              {result.issues.map((v, i) => (
                <p key={i}>
                  {v.line > 0 ? (batch.source === 'ICS' ? 'Événement ' : 'Ligne ') + v.line + ' · ' : ''}
                  {v.reason}
                </p>
              ))}
            </div>
          )}
          {result.changes.length > 0 && (
            <div className="cal-preview">
              {result.changes.map((change, i) => (
                <p key={i}>
                  <b>
                    {batch.source === 'ICS' ? 'Événement ' : 'Ligne '}
                    {change.line}
                  </b>{' '}
                  · {change.detail}
                </p>
              ))}
            </div>
          )}
          {result.changes.length || result.duplicates ? (
            <>
              {batch.rows.some((r) => r.kind === 'grades') && (
                <small>
                  Les notes sont converties sur 20. Si les poids de matière et ECTS manquent, vérifie les
                  hypothèses dans Notes.
                </small>
              )}
              {Boolean(updates || result.issues.length) && (
                <label className="cal-check">
                  <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                  J’accepte les changements indiqués et l’exclusion des lignes rejetées.
                </label>
              )}
              <div>
                <button
                  className="primary"
                  disabled={Boolean(updates || result.issues.length) && !ack}
                  onClick={apply}
                >
                  {result.changes.length ? 'Confirmer l’import' : 'Confirmer la vérification'}{' '}
                  <ArrowRight size={16} />
                </button>
              </div>
            </>
          ) : (
            <p>Aucune ligne valide. Tes données sont inchangées.</p>
          )}
        </section>
      )}
      <div className="grid3">
        <section className="card cal-stack">
          <CalendarDays color="var(--blue)" size={22} />
          <h3>Planning ICS</h3>
          <p className="muted">
            Réimporte ton calendrier pour comparer les horaires et les salles. Seule une annulation explicite
            retire un créneau du décompte.
          </p>
          <div>
            <button onClick={() => go('calendar')}>Voir le planning</button>
          </div>
        </section>
        <section className="card cal-stack">
          <FileSpreadsheet color="var(--green)" size={22} />
          <h3>CSV depuis Excel</h3>
          <p className="muted">
            Enregistre en CSV UTF-8. Garde un identifiant unique par ligne, stable d’un export à l’autre.
          </p>
          <div className="row">
            <button onClick={() => download('modele-notes.csv', '\uFEFF' + gradeHeader + '\r\n', 'text/csv')}>
              Modèle notes
            </button>
            <button
              onClick={() => download('modele-absences.csv', '\uFEFF' + absenceHeader + '\r\n', 'text/csv')}
            >
              Modèle absences
            </button>
          </div>
        </section>
        <section className="card cal-stack">
          <FileText color="var(--orange)" size={22} />
          <h3>Relevé PDF</h3>
          <p className="muted">
            Extrais le texte, puis vérifie les colonnes avant de valider. Les scans sans texte nécessitent une
            saisie manuelle.
          </p>
          <div>
            <button onClick={() => go('grades', 'new')}>Saisir une note</button>
          </div>
        </section>
      </div>
      <HistoryPanel data={data} />
    </div>
  )
}
