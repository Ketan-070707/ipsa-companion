import { Portals } from './Portals'
import { scheduled } from './examSchedule'
import { Edusign } from './Edusign'
import { createRoot } from 'react-dom/client'
import {
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
  lazy,
  Suspense,
  useCallback,
  type ReactNode,
} from 'react'
import {
  LayoutDashboard,
  CalendarDays,
  ListChecks,
  GraduationCap,
  Calculator,
  ChartNoAxesCombined,
  CalendarClock,
  UserRoundCheck,
  Sparkles,
  TrainFront,
  Settings,
  CloudDownload,
  Search,
  PanelLeft,
  Bell,
  Moon,
  Sun,
  Menu,
  ChevronRight,
  Plus,
  ChevronDown,
  ArrowRight,
  WifiOff,
  Check,
  type LucideIcon,
} from 'lucide-react'
import '@fontsource-variable/inter'
import './styles.css'
import { Home } from './Home'
import { Dialog } from './ui'
import { read, persist, checkpointOnExit } from './storage'
import { changes, empty } from './data'
import type { Data, Page, Props } from './model'
import { ProfileForm, SettingsPage, Notifications } from './Settings'
import { Noor, Assistant } from './Assistant'
const Grades = lazy(() => import('./GradesPage')),
  Calendar = lazy(() => import('./Calendar')),
  Life = lazy(() => import('./Life'))
export const pages: Record<Page, [string, LucideIcon]> = {
  home: ['Tableau de bord', LayoutDashboard],
  calendar: ['Emploi du temps', CalendarDays],
  tasks: ['Tâches', ListChecks],
  exams: ['Partiels', CalendarClock],
  grades: ['Notes & moyennes', GraduationCap],
  simulator: ['Simulateur', Calculator],
  attendance: ['Absences', UserRoundCheck],
  stats: ['Statistiques', ChartNoAxesCombined],
  assistant: ['Assistant', Sparkles],
  travel: ['Trajets', TrainFront],
  import: ['Imports', CloudDownload],
  notifications: ['Notifications', Bell],
  settings: ['Paramètres', Settings],
}
const ids = Object.keys(pages) as Page[]
const folders: Partial<Record<Page, string>> = {
  home: 'Mon espace',
  grades: 'Scolarité',
  assistant: 'Outils',
}
const actions: Partial<Record<Page, string>> = {
  calendar: 'Un cours',
  grades: 'Une note',
  tasks: 'Une tâche',
  exams: 'Un partiel',
  attendance: 'Une absence',
  travel: 'Un trajet',
}
const current = () => ids.find((p) => p === location.hash.slice(1)) || 'home'
function Palette({ data, go, add, close }: Props & { add: boolean; close: () => void }) {
  const [q, set] = useState('')
  const entries: [Page, string, string?][] = add
    ? (Object.entries(actions) as [Page, string][])
    : [
        ...ids.map((p) => [p, pages[p][0]] as [Page, string]),
        ...data.tasks.map((t) => ['tasks', t.title, t.id] as [Page, string, string]),
        ...data.grades.map(
          (g) => ['grades', g.subject + ' · ' + g.score + '/20', g.id] as [Page, string, string],
        ),
        ...data.lessons.map(
          (l) =>
            [
              l.type === 'Examen' ? 'exams' : 'calendar',
              (l.type === 'Examen' ? 'Partiel · ' : '') +
                l.subject + ' · ' + l.start.replace('T', ' ') + ' · ' + l.room + ' ' + l.teacher,
              l.id,
            ] as [Page, string, string],
        ),
        ...data.absences.map(
          (a) => ['attendance', a.subject + ' · ' + a.date, a.id] as [Page, string, string],
        ),
        ...data.routes.map((t) => ['travel', t.name, t.id] as [Page, string, string]),
      ]
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
  const results = entries.filter(([, s]) => norm(s).includes(norm(q.trim()))).slice(0, 40)
  function select([p, , id]: [Page, string, string?]) {
    go(p, add ? 'new' : id)
  }
  return (
    <Dialog title={add ? 'Ajouter' : 'Recherche rapide'} close={close}>
      {!add && (
        <input
          placeholder="Pages, cours, notes, tâches…"
          value={q}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results.length) select(results[0])
          }}
        />
      )}
      {results.map((r, i) => {
        const [p, s, id] = r,
          Icon = pages[p][1]
        return (
          <button key={i} className="ghost command" onClick={() => select(r)}>
            <Icon />
            <span className="grow">{s}</span>
            {id && <small>{pages[p][0]}</small>}
            <ChevronRight />
          </button>
        )
      })}
      {!results.length && <p>Aucun résultat</p>}
    </Dialog>
  )
}
function App({ initial }: { initial: Data }) {
  const [data, set] = useState(initial),
    latest = useRef(data),
    [page, nav] = useState<Page>(current),
    [editing, edit] = useState<string>(),
    [collapsed, collapse] = useState(false),
    [drawer, open] = useState(false),
    [dialog, show] = useState(''),
    [offline, off] = useState(!navigator.onLine),
    [error, fail] = useState(''),
    [toast, pop] = useState(''),
    [updating, update] = useState(false)
  const timer = useRef<number>(0),
    notified = useRef(0),
    pending = useRef(0)
  const flash = useCallback((msg: string) => {
    pop(msg)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => pop(''), 2700)
  }, [])
  const go = useCallback((p: Page, id?: string) => {
    if (location.hash !== '#' + p) history.pushState(null, '', '#' + p)
    nav(p)
    edit(id)
    show('')
    open(false)
    window.scrollTo(0, 0)
  }, [])
  const [saving, setSaving] = useState(false)
  const commit = useCallback((next: Data) => {
    setSaving(true)
    latest.current = next
    set(next)
    pending.current++
    return persist(next)
      .then(() => {
        fail('')
        return true
      })
      .catch((e) => {
        fail(
          e.message?.startsWith('Conflit')
            ? e.message
            : 'Enregistrement impossible. Exporte une sauvegarde dans les paramètres avant de recharger.',
        )
        return false
      })
      .finally(() => {
        if (!--pending.current) setSaving(false)
      })
  }, [])
  const save = useCallback((patch: Partial<Data>) => {
    const prev = latest.current,
      d = { ...prev, ...patch },
      alerts = changes(scheduled(prev), scheduled(d))
    if (alerts.length) {
      d.notices = [...alerts, ...d.notices].slice(0, 500)
      if (!d.frequency || Date.now() - notified.current >= d.frequency * 60000) {
        notified.current = Date.now()
        flash(alerts[0].title)
        if (d.native && 'Notification' in window && Notification.permission === 'granted') {
          navigator.serviceWorker
            ?.getRegistration()
            .then((r) =>
              r
                ? r.showNotification('IPSA Companion', { body: alerts[0].title, icon: '/app-192.png' })
                : void new Notification('IPSA Companion', { body: alerts[0].title }),
            )
            .catch(() => flash('Notification système indisponible'))
        }
      }
    }
    if (alerts.length || Object.keys(patch).length) return commit(d)
  }, [])
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!document.querySelector('dialog[open],.overlay')) show('search')
      }
      if (e.key === 'Escape') open(false)
    }
    const net = () => off(!navigator.onLine),
      route = () => go(current()),
      guard = (e: BeforeUnloadEvent) => {
        if (pending.current) {
          if (checkpointOnExit()) return
          e.preventDefault()
          e.returnValue = true
        }
      }
    window.addEventListener('pagehide', checkpointOnExit)
    window.addEventListener('keydown', key)
    window.addEventListener('popstate', route)
    window.addEventListener('online', net)
    window.addEventListener('offline', net)
    window.addEventListener('beforeunload', guard)
    const t = setInterval(() => save({}), 15000)
    if (import.meta.env.PROD && 'serviceWorker' in navigator)
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          if (reg.waiting) update(true)
          reg.onupdatefound = () => {
            const sw = reg.installing
            if (sw)
              sw.onstatechange = () => {
                if (sw.state === 'installed' && navigator.serviceWorker.controller) update(true)
              }
          }
        })
        .catch(() => flash('Cache hors ligne indisponible'))
    return () => {
      clearInterval(t)
      window.removeEventListener('pagehide', checkpointOnExit)
      window.removeEventListener('keydown', key)
      window.removeEventListener('popstate', route)
      window.removeEventListener('online', net)
      window.removeEventListener('offline', net)
      window.removeEventListener('beforeunload', guard)
    }
  }, [])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', data.dark)
  }, [data.dark])
  useEffect(() => {
    document.title = pages[page][0] + ' · IPSA Companion'
  }, [page])
  const props = {
    data: page === 'import' || page === 'settings' ? data : scheduled(data),
    save, go, page, editing, onClose: () => edit(undefined),
  }
  const start = () => show('setup')
  const [generation, bump] = useState(0)
  const replace = async (d: Data) => {
    const prev = latest.current
    bump((g) => g + 1)
    if (await commit(d)) {
      go('home')
      flash('Espace mis à jour')
    } else if (d === latest.current) {
      latest.current = prev
      set(prev)
      show('')
    }
  }
  function link(p: Page, short?: string) {
    const [name, Icon] = pages[p]
    return (
      <button key={p} aria-current={page === p ? 'page' : undefined} title={name} onClick={() => go(p)}>
        <Icon />
        <span>{short || name}</span>
        {p === 'tasks' && data.tasks.some((t) => t.status !== 'Terminé') && (
          <b>{data.tasks.filter((t) => t.status !== 'Terminé').length}</b>
        )}
      </button>
    )
  }
  const user = data.profile,
    avatar = (
      <button className="avatar" title="Profil" onClick={() => go('settings')}>
        {user.name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((s) => s[0])
          .join('')
          .toUpperCase() || 'IC'}
      </button>
    )
  let content: ReactNode
  switch (page) {
    case 'home':
      content = <Home {...props} add={() => show('add')} />
      break
    case 'grades':
    case 'stats':
    case 'simulator':
      content = <Grades {...props} />
      break
    case 'import':
    case 'calendar':
    case 'exams':
      content = <Calendar {...props} sourceLessons={data.lessons} />
      break
    case 'attendance':
    case 'travel':
    case 'tasks':
      content = <Life {...props} />
      break
    case 'notifications':
      content = <Notifications {...props} />
      break
    case 'assistant':
      content = <Assistant {...props} />
      break
    case 'settings':
      content = <SettingsPage {...props} start={start} replace={replace} flash={flash} />
      break
  }
  return (
    <div className={'shell ' + (collapsed ? 'collapsed ' : '') + (drawer ? 'drawer' : '')}>
      {drawer && <div className="veil" onClick={() => open(false)} />}
      <aside>
        <button className="brand ghost" onClick={() => go('home')}>
          <img src="/mark.svg" alt="" />
          <span>
            IPSA <strong>Companion</strong>
          </span>
        </button>
        <nav>
          {ids.slice(0, 11).map((p) => (
            <div key={p}>
              {folders[p] && <h4>{folders[p]}</h4>}
              {link(p)}
            </div>
          ))}
        </nav>
        <div className="sidefoot">
          {data.demo && (
            <button className="try" title="Créer mon espace" onClick={start}>
              <span>
                Mode démo<small>Créer mon espace</small>
              </span>
              <ArrowRight />
            </button>
          )}
          {link('settings')}
          <small>Projet étudiant indépendant</small>
        </div>
      </aside>
      <div className="workspace">
        <header aria-busy={saving}>
          {saving && (
            <progress
              aria-label="Enregistrement en cours"
              style={{ position: 'absolute', height: 3, width: '100%', bottom: 0, left: 0 }}
            />
          )}
          <button className="icon ghost desktop" title="Réduire le menu" onClick={() => collapse(!collapsed)}>
            <PanelLeft />
          </button>
          <button className="icon ghost phone" aria-label="Menu" onClick={() => open(true)}>
            <Menu />
          </button>
          <strong>{pages[page][0]}</strong>
          <div className="spacer" />
          {offline && <WifiOff aria-label="Hors ligne" />}
          {data.demo && (
            <button className="phone pill" onClick={start}>
              Démo
            </button>
          )}
          <button className="search" aria-label="Rechercher" onClick={() => show('search')}>
            <Search />
            <span>Rechercher…</span>
            <kbd>Ctrl K</kbd>
          </button>
          <button
            className="icon ghost theme"
            aria-label="Changer de thème"
            onClick={() => save({ dark: !data.dark })}
          >
            {data.dark ? <Sun /> : <Moon />}
          </button>
          <button className="icon ghost bell" title="Notifications" onClick={() => go('notifications')}>
            <Bell />
            {data.notices.some((n) => !n.read) && <i />}
          </button>
          {avatar}
        </header>
        <main>
          {error && (
            <p role="alert" className="warning">
              {error}
            </p>
          )}
          {updating && (
            <p>Mise à jour prête. Ferme toutes les fenêtres de Companion puis rouvre l’application.</p>
          )}
          {page !== 'home' && <h1 className="pagetitle">{pages[page][0]}</h1>}
          {!data.demo && location.origin === 'http://127.0.0.1:4174' && (
            <>
              <Portals key={'portals-' + generation} latest={latest} save={save} page={page} />
              <Edusign
                key={'edusign-' + generation}
                latest={latest}
                save={save}
                visible={page === 'import'}
              />
            </>
          )}
          <Suspense fallback={<p>Chargement…</p>}>{content}</Suspense>
          <Noor key={generation} {...props} flash={flash} />
        </main>
      </div>
      <nav className="dock">
        {link('home', 'Accueil')}
        {link('calendar', 'Agenda')}
        {link('grades', 'Notes')}
        {link('tasks')}
        <button onClick={() => open(true)}>
          <Menu />
          Plus
        </button>
      </nav>
      {dialog === 'setup' ? (
        <Dialog title="Créer mon espace" close={() => show('')}>
          <p>
            Le nouveau profil remplacera la démo et ses modifications sur cet appareil. Tu peux d’abord les
            exporter dans Paramètres.
          </p>
          <ProfileForm
            initial={empty().profile}
            submit={(profile) => replace({ ...empty(), profile, dark: data.dark })}
          />
        </Dialog>
      ) : (
        dialog && <Palette {...props} add={dialog === 'add'} close={() => show('')} />
      )}
      {toast && (
        <div role="status" className="toast">
          <Check />
          {toast}
        </div>
      )}
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
read()
  .then((initial) => root.render(<App initial={initial} />))
  .catch(() =>
    root.render(
      <p>Stockage local inaccessible. Vérifie que le navigateur autorise IndexedDB puis recharge la page.</p>,
    ),
  )
