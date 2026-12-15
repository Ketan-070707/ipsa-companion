import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
for (const width of [390, 1440]) {
  test('Edusign · ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const dev = await page.context().newCDPSession(page)
    const errors: string[] = []
    dev.on('Runtime.exceptionThrown', (e) => errors.push(e.exceptionDetails.text))
    dev.on('Log.entryAdded', (e) => {
      if (e.entry.level === 'error') errors.push(e.entry.text)
    })
    await dev.send('Runtime.enable')
    await dev.send('Log.enable')
    let calls = 0
    const original = readFileSync('examples/planning.ics', 'utf8').replaceAll(
      '@companion.local',
      '@edusign.app',
    )
    const ics = original.replace('B12', 'A102').replaceAll('@edusign.app', 'new@edusign.app')
    await page.route('**/edusign', async (r) => {
      calls++
      await r.fulfill({ json: { ics } })
    })
    await page.goto('/#settings')
    await page.getByRole('main').getByRole('button', { name: 'Créer mon espace' }).click()
    await page.locator('dialog').getByLabel('Prénom ou pseudo').fill('Camille')
    await page.locator('dialog').getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Bonjour, Camille')).toBeVisible()
    await page.goto('/#import')
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles({ name: 'demo.ics', mimeType: 'text/calendar', buffer: Buffer.from(original) })
    await page.getByRole('button', { name: /Confirmer l.import/ }).click()
    await expect(page.getByText(/2 modifications enregistrées/)).toBeVisible()
    await page.reload()
    await expect(page.getByText(/Vérifié le .*1 changement/)).toBeVisible()
    await page.getByText('Actualiser maintenant').click()
    await expect(page.getByText(/Calendrier à jour/)).toBeVisible()
    await page.getByText('Mettre en pause').click()
    expect(calls).toBe(2)
    const before = calls
    await page.reload()
    await expect(page.getByText('Reprendre', { exact: true })).toBeVisible()
    expect(calls).toBe(before)
    await page.getByText('Reprendre', { exact: true }).click()
    await expect(page.getByText(/Calendrier à jour/)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(errors).toEqual([])
  })
}
