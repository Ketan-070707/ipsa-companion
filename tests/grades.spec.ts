import { test, expect, type Page } from '@playwright/test'

async function observe(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  const errors: string[] = []
  cdp.on('Runtime.exceptionThrown', (e) => errors.push(e.exceptionDetails.text))
  cdp.on('Log.entryAdded', (e) => {
    if (e.entry.level === 'error') errors.push(e.entry.source)
  })
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push('Console error at line ' + message.location().lineNumber)
    if (message.type() === 'warning' && message.text().includes('width(-1)'))
      errors.push('Invalid chart size')
  })
  await cdp.send('Runtime.enable')
  await cdp.send('Log.enable')
  return errors
}

async function fits(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(1)
  const overflowing = await page
    .locator('.g-page, .g-page .card, .g-page dialog[open]')
    .evaluateAll((nodes) => nodes.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.className))
  expect(overflowing).toEqual([])
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
  [320, 700],
]) {
  test('Bulletin, correction, simulation et suppression ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const errors = await observe(page)
    await page.goto('/#grades')
    const module = page.locator('.g-page')
    await expect(module.locator('.g-grades')).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('bulletin.png') })
    await fits(page)
    if (width < 640) {
      expect(
        await module.getByRole('button', { name: 'Ajouter une note' }).evaluate((el) => el.clientHeight + 2),
      ).toBeGreaterThanOrEqual(44)
    }
    await module.getByLabel('Semestre', { exact: true }).selectOption('S2')
    const matter = 'Mécanique appliquée et dynamique des objets déformables'
    for (const [score, weight] of [
      ['15', '3'],
      ['13', '2'],
      ['16', '1'],
    ]) {
      await module.getByRole('button', { name: 'Ajouter une note' }).click()
      const modal = page.getByRole('dialog')
      const input = modal.getByLabel('Matière', { exact: true })
      await expect(input).toBeFocused()
      await input.fill(matter)
      const save = modal.getByRole('button', { name: 'Enregistrer' })
      const scoreField = modal.getByLabel('Note sur 20')
      if (score === '15') {
        await scoreField.fill('20,1')
        await save.click()
        await expect(modal.getByRole('alert')).toContainText('entre 0 et 20')
        await scoreField.fill('14,5')
        await modal.getByLabel('Coefficient').fill('0')
        await save.click()
        await expect(modal.getByRole('alert')).toContainText('strictement positif')
        await fits(page)
      }
      await scoreField.fill(score + ',0')
      await modal.getByLabel('Coefficient').fill(weight)
      await save.click()
      await expect(modal).toHaveCount(0)
    }
    await expect(module.locator('.g-metrics').first()).toContainText('14,50')
    await fits(page)
    await module.getByRole('button', { name: 'Simulateur', exact: true }).click()
    await expect(module.locator('.g-big')).toContainText('14,57')
    await page.screenshot({ path: test.info().outputPath('simulation.png'), fullPage: true })
    await module.getByLabel('Note simulée / 20').fill('17,5')
    await expect(module.locator('.g-big')).toContainText('14,93')
    await module.getByLabel('Objectif / 20').fill('20')
    await expect(module.locator('.g-rank').last()).toContainText('Impossible')
    const slider = module.getByRole('slider')
    await slider.press('Home')
    await expect(module.locator('.g-big')).toContainText('12,43')
    await module.getByRole('button', { name: 'Ajouter une hypothèse' }).click()
    await expect(module.getByRole('slider')).toHaveCount(2)
    await module.getByRole('button', { name: 'Retirer l’hypothèse 2' }).click()
    await fits(page)
    await module.getByRole('button', { name: 'Configurer les règles' }).click()
    const rules = page.getByRole('dialog')
    await rules.getByLabel('Minimum semestriel').fill('13,5')
    await rules.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(module.locator('.g-validation')).toContainText('Objectif non atteint')
    await slider.press('End')
    await expect(module.locator('.g-validation')).toContainText('Objectif atteint')
    await module.getByRole('button', { name: 'Mes notes' }).click()
    await expect(module.locator('.g-metrics')).toContainText('14,50')
    await module
      .getByRole('button', { name: /Modifier la note de/ })
      .first()
      .click()
    page.once('dialog', (d) => d.accept())
    await page.getByRole('button', { name: 'Supprimer', exact: true }).click()
    await expect(module.locator('.g-grade:not(.g-header)')).toHaveCount(2)
    await fits(page)
    await page.reload()
    await module.getByLabel('Semestre', { exact: true }).selectOption('S2')
    await expect(module.locator('.g-grade:not(.g-header)')).toHaveCount(2)
    await page.goto('/#stats')
    await expect(module.getByText('Activité générale')).toBeVisible()
    await page.screenshot({ path: test.info().outputPath('statistiques.png') })
    await fits(page)
    expect(errors).toEqual([])
  })
}

test('Paramétrage des matières et règles importées', async ({ page }) => {
  const errors = await observe(page)
  await page.goto('/#grades')
  const module = page.locator('.g-page')
  await module.getByRole('button', { name: 'Matières et UE' }).click()
  await module.getByRole('button', { name: 'Modifier la matière Aérodynamique' }).click()
  const modal = page.getByRole('dialog')
  await modal.getByLabel('Poids dans l’UE').fill('3')
  await modal.getByLabel('ECTS de l’UE').fill('6')
  await modal.getByLabel('Évaluations restantes').fill('2')
  await modal.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(module.getByText(/Poids 3 · reste 2/)).toBeVisible()
  await module.getByRole('button', { name: 'Simulateur', exact: true }).click()
  await module.getByRole('button', { name: 'Configurer les règles' }).click()
  const file = modal.locator('input[type=file]')
  await file.setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(modal.getByRole('alert')).toBeVisible()
  const data = { semester: 'S1', source: 'Fictif', semesterMin: 10, resit: 'best', compensation: 'none' }
  await file.setInputFiles({
    name: 'rules.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  })
  await expect(modal.getByLabel('Minimum semestriel')).toHaveValue('10')
  await modal.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(module.locator('.g-validation')).toContainText('Fictif')
  await module.getByRole('combobox', { name: 'Épreuve', exact: true }).selectOption({ index: 1 })
  await expect(module.getByText('La meilleure note est retenue.')).toBeVisible()
  await module.getByRole('button', { name: 'Configurer les règles' }).click()
  await page.keyboard.press('Escape')
  await expect(modal).toHaveCount(0)
  expect(errors).toEqual([])
})
