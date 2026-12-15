const app = 'http://127.0.0.1:4174'
const school = 'https://auriga.ipsa.fr/#/mainContent/menuEntry/'
const local = chrome.storage.local,
  session = chrome.storage.session
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let active = false,
  generation = 0,
  owned
async function state(status) {
  await session.set({ status })
  await chrome.action.setBadgeText({
    text: { running: '…', login: '!', failed: '?', ready: 'OK' }[status] || '',
  })
  await chrome.action.setTitle({
    title: status === 'login' ? 'Reconnecte-toi à Auriga' : 'Auriga · Ouvrir Companion',
  })
}
async function scan() {
  if (active) return
  active = true
  const heartbeat = setInterval(() => chrome.runtime.getPlatformInfo(), 20000)
  const token = generation
  try {
    if (!(await local.get('enabled')).enabled) return
    await state('running')
    const snapshot = {}
    for (const [key, id] of Object.entries({ grades: 950, attendance: 250, exams: 1250 })) {
      if (token !== generation) return
      const url = school + id
      const tab = await chrome.tabs.create({ url, active: false })
      owned = tab.id
      try {
        let answer
        for (let i = 0; i < 25 && !answer; i++) {
          await sleep(1000)
          if (token !== generation) return
          const current = await chrome.tabs.get(tab.id)
          if (current.active) {
            owned = undefined
            throw Error()
          }
          if (current.status === 'complete')
            answer = await chrome.tabs.sendMessage(tab.id, { url, key }).catch(() => undefined)
        }
        if (!answer?.rows) {
          if (token === generation) await state(answer ? 'failed' : 'login')
          return
        }
        snapshot[key] = answer.rows
      } finally {
        if (owned === tab.id) {
          owned = undefined
          const current = await chrome.tabs.get(tab.id).catch(() => null)
          if (current && !current.active) await chrome.tabs.remove(tab.id).catch(() => {})
        }
      }
    }
    if (token !== generation) return
    await session.set({ snapshot, date: new Date().toISOString() })
    await state('ready')
  } catch {
    if (token === generation) await state('failed')
  } finally {
    clearInterval(heartbeat)
    active = false
  }
}
async function start() {
  if (!(await local.get('enabled')).enabled) return
  await chrome.alarms.create('auriga', { periodInMinutes: 15 })
  await scan()
}
chrome.runtime.onStartup.addListener(start)
chrome.runtime.onInstalled.addListener(start)
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'auriga') void scan()
})
chrome.action.onClicked.addListener(async () =>
  chrome.tabs.create({
    url: (await session.get('status')).status === 'login' ? 'https://auriga.ipsa.fr/' : app + '/#import',
  }),
)
async function command({ cmd, since }) {
  if (cmd === 'enable') {
    await local.set({ enabled: true })
    void start()
  }
  if (cmd === 'sync') void scan()
  if (cmd === 'pause') {
    generation++
    await local.set({ enabled: false })
    await chrome.alarms.clear('auriga')
    await session.clear()
    await state('paused')
  }
  const { enabled } = await local.get('enabled')
  const { status, date } = await session.get(['status', 'date'])
  const result = { enabled: !!enabled, status: active && enabled ? 'running' : status, date }
  if (enabled && date && date !== since) result.snapshot = (await session.get('snapshot')).snapshot
  return result
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (
    msg.cmd === 'layout' &&
    sender.id === chrome.runtime.id &&
    sender.frameId === 0 &&
    sender.tab?.id === owned &&
    sender.url?.startsWith(school.split('#')[0])
  ) {
    reply({ expand: true })
    return
  }
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.url?.startsWith(app + '/')) return
  command(msg).then(reply, () => reply({ status: 'failed' }))
  return true
})
