import { chromium, expect } from '@playwright/test'
import path from 'node:path'
import { createServer } from 'node:http'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
let score = 12,
  scans = 0
const server = createServer((req, res) => {
  if (req.url !== '/') {
    res.writeHead(404)
    res.end()
    return
  }
  scans++
  res.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(`<meta charset="utf-8"><body><span></span><button aria-label="go_to_next_page">Next</button><cdk-virtual-scroll-viewport style="display:block;height:390px;overflow:auto"><table></table></cdk-virtual-scroll-viewport><script>
 const table=document.querySelector('table')
 const rows=location.hash.endsWith('/950')?[['Libellé Evaluation','Mes notes'],['Test','${score}']]:location.hash.endsWith('/250')?[["Statut d'absence","Durée"],['Test','1h']]:[["Type d'activité.Code",'Début','Fin','Unité pédagogique'],['PAR','10:00','12:00','Test']]
 const total=location.hash.endsWith('/1250')?177:location.hash.endsWith('/250')?18:8
 const render=(start=1)=>{
 const end=Math.min(start+99,total)
 document.querySelector('span').textContent='Résultats: '+start+'–'+end+' sur '+total
 table.innerHTML=''
 const count=Math.min(end-start+1,Math.floor(table.parentElement.clientHeight/40))
 const body=Array.from({length:count},(_,i)=>[String(start+i),...rows[1],String(start+i)])
 ;[['',...rows[0],'Index'],...body].forEach(r=>{const tr=table.insertRow();r.forEach(v=>tr.insertCell().textContent=v)})
 }
 document.querySelector('button').onclick=()=>render(101)
 window.addEventListener('resize',()=>render())
 setTimeout(()=>render(),250)
 </script></body>`)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const directory = path.resolve('.scratch/test-extension')
mkdirSync(directory, { recursive: true })
for (const f of ['worker.js', 'reader.js', 'bridge.js', 'manifest.json']) {
  const src = readFileSync('AurigaChrome/' + f, 'utf8')
  writeFileSync(
    path.join(directory, f),
    src.replaceAll(
      'https://auriga.ipsa.fr',
      f === 'manifest.json' ? 'http://127.0.0.1' : 'http://127.0.0.1:' + server.address().port,
    ),
  )
}
const context = await chromium.launchPersistentContext('', {
  channel: 'chromium',
  headless: true,
  serviceWorkers: 'allow',
  args: ['--disable-extensions-except=' + directory, '--load-extension=' + directory],
})
try {
  await context.route('**/*', async (r) => {
    const u = new URL(r.request().url())
    if (u.hostname !== '127.0.0.1') return r.abort()
    if (r.request().method() === 'POST') return r.fulfill({ json: { error: 'missing' } })
    return r.continue()
  })
  const page = await context.newPage()
  const dev = await context.newCDPSession(page)
  const errors = []
  dev.on('Runtime.exceptionThrown', () => errors.push('exception'))
  dev.on('Log.entryAdded', (e) => {
    if (e.entry.level === 'error') errors.push('log')
  })
  await dev.send('Runtime.enable')
  await dev.send('Log.enable')
  await page.setViewportSize({ width: Number(process.env.WIDTH || 1440), height: 844 })
  await page.goto('http://127.0.0.1:4174/#settings')
  await page.getByRole('main').getByRole('button', { name: 'Créer mon espace' }).click()
  await page.locator('dialog').getByLabel('Prénom ou pseudo').fill('Test')
  await page.locator('dialog').getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByText('Bonjour, Test')).toBeVisible()
  console.log(context.serviceWorkers().map((w) => new URL(w.url()).protocol))
  await page.goto('http://127.0.0.1:4174/#import')
  await page.getByText('Activer Auriga', { exact: true }).click({ timeout: 8000 })
  await expect(page.getByText(/Partiels · 177 lignes/)).toBeVisible({ timeout: 20000 })
  await page.getByText(/Notes · 8 lignes/).click()
  await expect(page.locator('details strong').getByText('12', { exact: true }).first()).toBeVisible()
  score = 14
  await page.getByText('Synchroniser maintenant').click()
  await expect(page.locator('details strong').getByText('14', { exact: true }).first()).toBeVisible({
    timeout: 20000,
  })
  await page.getByText('Suspendre Auriga').click()
  await expect(page.getByText('Activer Auriga', { exact: true })).toBeVisible()
  expect(errors).toEqual([])
  console.log('OK', scans)
} finally {
  server.close()
  await context.close()
}
