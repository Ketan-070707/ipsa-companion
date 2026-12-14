import { test, expect, type Page } from '@playwright/test'

async function monitor(page: Page) {
  const session = await page.context().newCDPSession(page)
  const errors: string[] = []
  session.on('Runtime.exceptionThrown', ({ exceptionDetails }) => errors.push(exceptionDetails.text))
  session.on('Log.entryAdded', ({ entry }) => {
    if (entry.level === 'error') errors.push(entry.source)
  })
  session.on('Runtime.consoleAPICalled', (event) => {
    if (event.type === 'error') errors.push('Console error')
  })
  await session.send('Runtime.enable')
  await session.send('Log.enable')
  return errors
}

async function fits(page: Page) {
  const overflow = await page.evaluate(() => {
    const surfaces = [document.documentElement, ...document.querySelectorAll('.lf, .lf-dialog')]
    return surfaces.map((el) => el.scrollWidth - el.clientWidth)
  })
  expect(Math.max(...overflow)).toBeLessThanOrEqual(1)
}

async function remove(page: Page) {
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Supprimer', exact: true }).click()
  await dialog.getByRole('button', { name: 'Confirmer la suppression' }).click()
  await expect(dialog).toHaveCount(0)
  await fits(page)
}

for (const [width, height] of [
  [390, 844],
  [320, 700],
  [1440, 900],
]) {
  test('Vie étudiante · ' + width + ' px', async ({ page }) => {
    test.setTimeout(60_000)
    page.setDefaultTimeout(7500)
    await page.setViewportSize({ width, height })
    const errors = await monitor(page)
    const dialog = page.getByRole('dialog')
    const save = dialog.getByRole('button', { name: 'Enregistrer' })
    const button = (name: string) => page.locator('.lf').getByRole('button', { name, exact: true })
    const title = 'Projet de groupe ' + 'X'.repeat(90)
    await page.goto('/#tasks')
    await button('Nouvelle tâche').click()
    await expect(dialog.getByLabel('Titre')).toBeFocused()
    await dialog.getByLabel('Titre').fill(title)
    await dialog.getByLabel('Matière').fill('Optique')
    await dialog.getByLabel('Sous-tâches').fill('Calculer')
    await dialog.getByLabel('Sous-tâches').press('Enter')
    await dialog.getByRole('checkbox', { name: 'Calculer' }).check()
    const files = dialog.locator('input[type=file]')
    await files.setInputFiles({ name: 'interdit.html', mimeType: 'text/html', buffer: Buffer.from('test') })
    await expect(dialog.getByRole('alert')).toBeVisible()
    await files.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('test') })
    await expect(dialog.getByText('notes.txt')).toBeVisible()
    await fits(page)
    await save.click()
    const row = page.locator('.lf-task').filter({ hasText: title })
    await expect(row.getByText('1/1')).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('list.png'), fullPage: true })
    await fits(page)
    await button('Kanban').click()
    await row.getByRole('combobox').selectOption({ label: 'En cours' })
    await expect(row.getByRole('combobox')).toHaveValue('En cours')
    await page.screenshot({ path: test.info().outputPath('board.png'), fullPage: true })
    await fits(page)
    await button('Calendrier').click()
    await expect(row).toBeVisible()
    await fits(page)
    await page.reload()
    await expect(row.getByRole('combobox')).toHaveValue('En cours')
    await row.getByText(title).click()
    await expect(dialog.getByText('notes.txt')).toBeVisible()
    await remove(page)
    await expect(row).toHaveCount(0)

    await page.goto('/#attendance')
    const hours = page.getByLabel('Heures manquées', { exact: true })
    await hours.fill('0')
    await button('Appliquer').click()
    await expect(hours).toHaveAttribute('aria-invalid', 'true')
    await hours.fill('1,5')
    await button('Appliquer').click()
    await expect(hours).toHaveAttribute('aria-invalid', 'false')
    await button('Ajouter une absence').click()
    await dialog.getByLabel('Matière').fill('Optique')
    await dialog.getByLabel('Durée (min)').fill('35')
    await dialog.getByLabel('Statut').selectOption({ label: 'Retard' })
    await fits(page)
    await save.click()
    await expect(page.getByText('Seuil dépassé de 35 min')).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('presence.png'), fullPage: true })
    await fits(page)
    const pending = page.waitForEvent('download')
    await button('Exporter la sélection').click()
    expect((await pending).suggestedFilename()).toMatch(/\.csv$/)
    await button('Modifier le relevé de Optique').click()
    await remove(page)
    await expect(page.getByText('Seuil dépassé de 35 min')).toHaveCount(0)

    await page.goto('/#travel')
    await button('Nouveau trajet').click()
    await expect(dialog).toBeVisible()
    await dialog.getByLabel('Nom du trajet').fill('Gare vers campus')
    await dialog.getByLabel('Étapes').fill('TER puis RER')
    await dialog.getByLabel('Durée totale (min)').fill('75')
    await dialog.getByLabel('Marge (min)').fill('10')
    await dialog.getByLabel('Rappel 10 min').check()
    await fits(page)
    await save.click()
    await expect(page.locator('.lf-departure .lf-value')).toHaveText(/^\d{2}:\d{2}$/)
    await fits(page)
    await button('Modifier Gare vers campus').click()
    await remove(page)
    expect(errors).toEqual([])
  })
}
