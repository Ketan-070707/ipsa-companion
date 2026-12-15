// Read only the visible school tables in the extension's own tab.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
// Size the temporary table before the virtual list measures its viewport.
// Hidden tabs may defer animation frames and never render after scrolling.
let style
function expand() {
  if (style || !document.documentElement) return
  style = document.createElement('style')
  style.textContent =
    'cdk-virtual-scroll-viewport {height:4800px !important;min-height:4800px !important;max-height:none !important;flex-shrink:0 !important}'
  document.documentElement.append(style)
}
chrome.runtime
  .sendMessage({ cmd: 'layout' })
  .then((result) => {
    if (result?.expand) expand()
  })
  .catch(() => {})
async function collect(key) {
  expand()
  window.dispatchEvent(new Event('resize'))
  const target = location.href
  const deadline = Date.now() + 90000
  const rows = []
  let header,
    total,
    first = 1
  while (Date.now() < deadline && location.href === target) {
    const match = document.body.innerText.match(/Résultats\s*:\s*(\d+)\s*[–—-]\s*(\d+)\s*sur\s*(\d+)/i)
    const viewport = document.querySelector('cdk-virtual-scroll-viewport')
    const table = viewport?.querySelector('table')
    if (!match || +match[1] !== first || !table?.rows.length) {
      await wait(300)
      continue
    }
    const end = +match[2]
    total ??= +match[3]
    if (total !== +match[3] || total > 3000 || end > total || end < first) throw Error()
    const cells = (r) => Array.from(r.cells, (c) => c.innerText.trim())
    const h = cells(table.rows[0])
    if (!h.includes({ grades: 'Mes notes', attendance: "Statut d'absence", exams: 'Début' }[key])) {
      await wait(300)
      continue
    }
    if (header && JSON.stringify(header) !== JSON.stringify(h)) throw Error()
    header = h
    const page = new Map()
    viewport.scrollTop = 0
    while (Date.now() < deadline && location.href === target) {
      await wait(180)
      for (const row of Array.from(table.rows).slice(1)) {
        const r = cells(row)
        if (!/^\d+$/.test(r[0]) || r.length !== header.length) continue
        const n = Number(r[0])
        if (page.has(n) && JSON.stringify(page.get(n)) !== JSON.stringify(r)) throw Error()
        page.set(n, r)
      }
      if (page.size === end - first + 1) break
      if (viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 1) {
        viewport.scrollTop = 0
      } else viewport.scrollTop += Math.max(40, Math.floor(viewport.clientHeight * 0.55))
    }
    const sorted = [...page.keys()].sort((a, b) => a - b)
    if (
      sorted.length !== end - first + 1 ||
      ![1, first].includes(sorted[0]) ||
      sorted.some((n, i) => n !== sorted[0] + i)
    )
      throw Error()
    rows.push(...sorted.map((n) => page.get(n)))
    if (end === total) {
      if (rows.length !== total || location.href !== target) throw Error()
      return [header, ...rows].map((r) => r.filter((_, i) => header[i]))
    }
    const next = document.querySelector(
      'button[aria-label="go_to_next_page"],button[title="go_to_next_page"]',
    )
    if (!next || next.disabled) throw Error()
    first = end + 1
    next.click()
    await wait(500)
  }
  throw Error()
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || msg.url !== location.href || !msg.key) return
  collect(msg.key).then(
    (rows) => reply({ rows }),
    () => reply({ error: true }),
  )
  return true
})
