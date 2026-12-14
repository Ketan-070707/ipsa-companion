import { test, expect } from '@playwright/test'
test('récupération du dernier état de l’onglet sans écraser une révision plus récente', async ({ page }) => {
  const violations: string[] = []
  await page.exposeFunction('reportDirective', (name: string) => violations.push(name))
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) => {
      void (
        window as Window & typeof globalThis & { reportDirective: (name: string) => Promise<void> }
      ).reportDirective(e.effectiveDirective)
    }),
  )
  const sample = (await import('../frontend/data')).demo()
  await page.goto('/mark.svg')
  const stage = (name: string) =>
    page.evaluate((data) => sessionStorage.setItem('companion-pending', JSON.stringify({ rev: 0, data })), {
      ...sample,
      profile: { ...sample.profile, name },
    })
  await stage('Révision')
  await page.goto('/')
  await expect(page.getByText('Bonjour, Révision')).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem('companion-pending'))).toBeNull()
  await stage('Périmé')
  await page.reload()
  await expect(page.getByText('Bonjour, Révision')).toBeVisible()
  expect(violations).toEqual([])
})
for (const [width, height] of [
  [1440, 900],
  [390, 844],
  [320, 700],
]) {
  test('Accueil, recherche, réglages et profil ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.getByText('Bonjour, Alex')).toBeVisible()
    await expect(page.locator('.avg strong')).toHaveText('14,67')
    await page.getByRole('button', { name: 'Personnaliser' }).click()
    await page.getByTitle('Masquer').first().click()
    await page.getByTitle('Pleine largeur').nth(1).click()
    await page.getByTitle('Monter').nth(1).click()
    await page.keyboard.press('Escape')
    await expect(page.locator('.widget.next')).toHaveCount(0)
    await page.reload()
    await expect(page.locator('.widget.average.wide')).toBeVisible()
    await page.keyboard.press('Control+k')
    await page.locator('dialog input').fill('parametres')
    await page.keyboard.press('Enter')
    await page.getByRole('main').getByRole('button', { name: 'Créer mon espace' }).click()
    await page.locator('dialog').getByLabel('Prénom ou pseudo').fill('Camille')
    await page.locator('dialog').getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Bonjour, Camille')).toBeVisible()
    await expect(page.locator('.avg strong')).toHaveText('—')
    await page.reload()
    await expect(page.getByText('Bonjour, Camille')).toBeVisible()
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
    await page.getByRole('button', { name: 'Une note', exact: true }).click()
    await expect(page.getByLabel('Note sur 20')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.goto('/#settings')
    await page.getByRole('button', { name: 'Mode sombre' }).click()
    await expect(page.locator('html')).toHaveClass('dark')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}
test('sauvegarde, données invalides, effacement puis restauration', async ({ page }) => {
  await page.goto('/#settings')
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exporter' }).click()
  const file = await (await dl).path()
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByRole('alert')).toBeVisible()
  page.once('dialog', (d) => d.accept('EFFACER'))
  await page.getByRole('button', { name: 'Effacer mes données' }).click()
  await expect(page.locator('.avg strong')).toHaveText('—')
  await page.goto('/#settings')
  page.once('dialog', (d) => d.accept())
  await page.locator('input[type=file]').setInputFiles(file)
  await expect(page.locator('.avg strong')).toHaveText('14,67')
})
test('hors ligne, cache public, reconnexion et migration v1', async ({ page, context }) => {
  await page.goto('/mark.svg')
  const sample = (await import('../frontend/data')).demo()
  sample.profile.name = 'Migration'
  await page.evaluate(
    (data) =>
      new Promise<void>((ok, fail) => {
        const req = indexedDB.open('ipsa-companion', 10)
        req.onupgradeneeded = () =>
          req.result.createObjectStore('workspace', { keyPath: 'id' }).add({ id: 1, data })
        req.onsuccess = () => {
          req.result.close()
          ok()
        }
        req.onerror = fail
      }),
    sample,
  )
  await page.goto('/')
  await expect(page.getByText('Bonjour, Migration')).toBeVisible()
  await expect(page.locator('.avg strong')).toHaveText('14,67')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.locator('.taskline button[aria-pressed]').first().click()
  await expect(page.locator('.taskline button[aria-pressed=true]')).toHaveCount(1)
  await page.waitForTimeout(300)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.taskline button[aria-pressed=true]')).toHaveCount(1)
  await page.goto('/#grades')
  await expect(page.locator('.g-grades')).toBeVisible()
  const urls = await page.evaluate(async () => {
    const keys = await caches.keys()
    return (await (await caches.open(keys[0])).keys()).map((k) => new URL(k.url).pathname)
  })
  expect(urls.length).toBeGreaterThan(10)
  expect(
    urls.every((u) => u.startsWith('/assets/') || /^\/[\w.-]+\.(html|webmanifest|png|svg)$/.test(u)),
  ).toBeTruthy()
  await context.setOffline(false)
  await page.reload()
  await expect(page.locator('.g-grades')).toBeVisible()
})
test('assistant local, Ollama inaccessible et notifications', async ({ page }) => {
  await page.goto('/#assistant')
  await page.getByRole('button', { name: 'Quels cours demain ?' }).click()
  await expect(page.getByRole('status')).toContainText('08:30')
  await page.route('**/intent', (r) => r.abort())
  await page.getByRole('button', { name: 'Détecter Ollama' }).click()
  await expect(page.getByRole('status')).toContainText('indisponible')
  await page.goto('/#notifications')
  await page.getByText('Tout marquer comme lu').click()
  await expect(page.locator('.bell i')).toHaveCount(0)
})
test('Noor activé volontairement, droit restreint puis révoqué', async ({ page, request }) => {
  await page.goto('/#settings')
  await page.getByLabel('Prochain cours').check()
  await page.getByRole('button', { name: 'Autoriser Noor' }).click()
  await expect(page.getByText(/Session active/)).toBeVisible()
  const headers = { Authorization: 'Bearer ' + (await page.getByLabel('Jeton Noor').inputValue()) }
  expect((await request.get('/noor/next', { headers })).status()).toBe(200)
  expect((await request.get('/noor/tasks', { headers })).status()).toBe(403)
  await page.getByRole('button', { name: 'Révoquer' }).click()
  await expect.poll(async () => (await request.get('/noor/next', { headers })).status()).toBe(401)
})
