import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

async function observe(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  const errors: string[] = []
  cdp.on('Runtime.exceptionThrown', () => errors.push('Unhandled exception'))
  cdp.on('Log.entryAdded', ({ entry }) => {
    if (entry.level === 'error' && entry.source === 'security') errors.push(entry.text.slice(0, 130))
    if (entry.level === 'error')
      errors.push(
        'Browser error from ' + entry.source + ' ' + (entry.text.match(/net::\w+|\d{3} \(/)?.[0] ?? ''),
      )
  })
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push('Console error')
  })
  await cdp.send('Runtime.enable')
  await cdp.send('Log.enable')
  return errors
}

for (const width of [1440, 390, 320]) {
  test('Cours · création, heure invalide, modification, suppression · ' + width, async ({ page }) => {
    const errors = await observe(page)
    await page.setViewportSize({ width, height: width === 1440 ? 900 : width === 390 ? 844 : 700 })
    await page.goto('/#calendar')
    await expect(page.locator('.cal-week')).toBeVisible()
    await expect(page.locator(width === 1440 ? '.cal-block' : '.cal-lesson').first()).toBeInViewport()
    await page.screenshot({ path: test.info().outputPath('planning.png'), fullPage: true })
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const noOverflow = async () =>
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(1)
    await button('Ajouter un cours').click()
    const editor = page.getByRole('dialog')
    await editor.getByLabel('Matière').fill('Conception de trains d’atterrissage et maintenance')
    await editor.getByLabel('Salle').fill('F21')
    await editor.getByLabel('Fin', { exact: true }).fill('08:00')
    await button('Enregistrer').click()
    await expect(page.getByRole('alert')).toContainText('La fin doit suivre')
    await editor.getByLabel('Fin', { exact: true }).fill('10:45')
    expect(await editor.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    await button('Enregistrer').click()
    await noOverflow()
    await button('Mois').click()
    await page.screenshot({ path: test.info().outputPath('mois.png') })
    await noOverflow()
    await button('Jour').click()
    await noOverflow()
    await page.getByLabel('Rechercher un cours').fill('atterrissage')
    const row = page.locator('.cal-lesson').filter({ hasText: 'atterrissage' })
    await expect(row).toContainText('F21')
    await row.click()
    await editor.getByLabel('Salle').fill('F22')
    await button('Enregistrer').click()
    await page.reload()
    await page.getByLabel('Rechercher un cours').fill('atterrissage')
    await expect(row).toContainText('F22')
    await row.click()
    await button('Supprimer').click()
    await button('Supprimer').click()
    await expect(row).toHaveCount(0)
    await noOverflow()
    expect(errors).toEqual([])
  })
}

test('Import · valider les lignes, revoir les doublons, approuver une modification et exporter', async ({
  page,
}) => {
  const errors = await observe(page)
  await page.goto('/#import')
  await expect(page.locator('.cal-drop')).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('import.png') })
  const file = page.locator('.cal-drop input[type=file]')
  const submit = page.getByRole('button', { name: 'Confirmer l’import' })
  await file.setInputFiles('examples/notes.csv')
  await expect(page.getByText('Ajouts · 3')).toBeVisible()
  await submit.click()
  await file.setInputFiles('examples/notes.csv')
  await expect(page.getByText('Doublons · 3')).toBeVisible()
  await file.setInputFiles('examples/absences.csv')
  await expect(page.getByText('Ajouts · 2')).toBeVisible()
  await submit.click()
  await file.setInputFiles('examples/planning.ics')
  await expect(page.getByText('Ajouts · 2')).toBeVisible()
  await submit.click()
  const changed = readFileSync('examples/planning.ics', 'utf8').replace('B12', 'A102')
  await file.setInputFiles({ name: 'change.ics', mimeType: 'text/calendar', buffer: Buffer.from(changed) })
  await expect(page.locator('.cal-preview')).toContainText('Salle B12 → A102')
  await expect(submit).toBeDisabled()
  await page.getByRole('checkbox').check()
  await submit.click()
  await page.getByRole('button', { name: 'Voir le planning' }).click()
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'ICS', exact: true }).click()
  expect((await downloading).suggestedFilename()).toBe('planning.ics')
  expect(errors).toEqual([])
})

test('Partiel · coefficient décimal et checklist conservés', async ({ page }) => {
  const errors = await observe(page)
  await page.goto('/#exams')
  await expect(page.locator('.cal-exams')).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('partiels.png') })
  await page.getByRole('button', { name: 'Ajouter un partiel' }).click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('Matière').fill('Fluides')
  await editor.getByLabel('Date', { exact: true }).fill('2099-12-19')
  await editor.getByLabel('Coefficient').fill('1,5')
  await editor.getByLabel('Chapitres').fill('Euler\nStokes')
  await editor.getByLabel('Séance').fill('2099-12-15T18:00')
  await page.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.getByText('Planning de révision')).toBeVisible()
  const check = page.getByRole('checkbox', { name: 'Euler' })
  await check.check()
  await page.reload()
  await expect(check).toBeChecked()
  expect(errors).toEqual([])
})

test('PDF textuel · extrait et confirme des données après relecture', async ({ page }) => {
  const errors = await observe(page)
  const source = await page.context().newPage()
  await source.setContent(
    '<div style="font:12px monospace">id;matiere;semestre;ue;date;type;note;bareme;coefficient<br>p1;Propulsion;S1;Simulation;2026-10-12;TD;14;20;2</div>',
  )
  const buffer = await source.pdf({ format: 'A4' })
  await source.close()
  await page.goto('/#import')
  await page
    .locator('.cal-drop input[type=file]')
    .setInputFiles({ name: 'exemple.pdf', mimeType: 'application/pdf', buffer })
  await expect(page.getByLabel('Texte local du relevé')).toHaveValue(/Propulsion/)
  await page.getByRole('button', { name: 'Prévisualiser' }).click()
  await expect(page.locator('.cal-preview')).toContainText('14/20')
  await page.getByRole('button', { name: 'Confirmer l’import' }).click()
  await expect(page.getByText('1 modification enregistrée.')).toBeVisible()
  expect(errors).toEqual([])
})
