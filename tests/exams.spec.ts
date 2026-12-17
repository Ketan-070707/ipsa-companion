import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test.use({ serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' })
for (const width of [1440, 390, 320]) {
  test('Partiels Auriga · planning, préparation, changement de salle et ICS · ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 700 : width === 390 ? 844 : 900 })
    const dev = await page.context().newCDPSession(page)
    const errors: string[] = []
    dev.on('Runtime.exceptionThrown', () => errors.push('Exception Chrome'))
    dev.on('Log.entryAdded', ({ entry }) => {
      if (entry.level === 'error') errors.push(entry.source)
    })
    await dev.send('Runtime.enable')
    await dev.send('Log.enable')
    await page.route(/\/(edusign|moodle|tutor)$/, (r) => r.fulfill({ json: { error: 'missing' } }))
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const noOverflow = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.goto('/#settings')
    await page.getByRole('main').getByRole('button', { name: 'Créer mon espace' }).click()
    const editor = page.getByRole('dialog')
    await editor.getByLabel('Prénom ou pseudo').fill('Camille')
    await editor.getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Bonjour, Camille')).toBeVisible()
    const replace = async (room: string) => {
      await page.goto('/#import')
      const field = page.getByLabel('Tableau Auriga')
      await field.fill(
        [
          "Unité pédagogique\tSalle\tDurée\tType d'activité.Code\tDébut\tFin",
          'Aérodynamique\t' + room + '\t1h30\tPAR\t04/03/2099 11:15\t12:45',
          'Vibrations\tA02\t1h\tPAR\t07/04/2099 9:00\t10:00',
          'Propulsion\tA12\t2h\tPAR\t10:00\t12:00',
          'Algèbre\tA05\t1h\tPAR\t05/05/2002 08:15\t09:15',
        ].join('\n'),
      )
      await page.getByText(/Remplacer la copie · Partiels/).click()
      await expect(field).toHaveValue('')
      await page.goto('/#exams')
    }
    await replace('B101')
    await expect(page.locator('.exam-row')).toHaveCount(2)
    await expect(page.locator('.exam-warning')).toContainText('1 ligne Auriga')
    await page.getByRole('button', { name: /Historique/ }).click()
    await expect(page.locator('.exam-row')).toContainText('Algèbre')
    await page.getByRole('button', { name: /À venir/ }).click()
    await page.getByLabel('Rechercher un partiel').fill('aero')
    await expect(page.locator('.exam-row')).toHaveCount(1)
    await noOverflow()
    await page.locator('.exam-row').click()
    await button('Planifier mes révisions').click()
    await expect(editor.getByLabel('Date', { exact: true })).toHaveCount(0)
    await expect(editor.getByRole('button', { name: 'Supprimer' })).toHaveCount(0)
    await editor.getByLabel('Chapitres').fill('Voilures\nTurbulences')
    await editor.getByLabel('Coefficient').fill('2,5')
    await editor.getByRole('button', { name: 'Enregistrer' }).click()
    const check = page.getByRole('checkbox', { name: 'Voilures' })
    await check.check()
    await expect(page.locator('.exam-prep b')).toHaveText('50 %')
    await replace('H301')
    await page.reload()
    await expect(check).toBeChecked()
    await expect(page.locator('.exam-location')).toContainText('H301')
    await expect(page.locator('.exam-hero')).toContainText('Coeff. 2,5')
    if (width === 390) {
      await page.evaluate(() => document.documentElement.classList.add('dark'))
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a instanceof CSSTransition)
            .map((a) => a.finished),
        ),
      )
    }
    await noOverflow()
    await page.screenshot({ path: test.info().outputPath('exam.png'), fullPage: true })
    await button('Voir dans le planning').click()
    await expect(page).toHaveURL(/#calendar$/)
    const row = page.locator('.cal-lesson.is-exam')
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('H301')
    await expect(row).toBeInViewport()
    await expect(page.getByLabel('Aller à la date')).toHaveValue('2099-03-04')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await noOverflow()
    await page.screenshot({ path: test.info().outputPath('exam-day.png') })
    await button('Semaine').click()
    await expect(page.locator('.cal-date.has-exam')).toHaveCount(1)
    await expect(page.locator(width === 1440 ? '.cal-block.is-exam' : '.cal-lesson.is-exam')).toContainText(
      'Partiel',
    )
    await button('Mois').click()
    await expect(
      page.locator('.cal-month button.has-exam').filter({ hasText: 'Aérodynamique' }),
    ).toBeVisible()
    await noOverflow()
    await button('Liste').click()
    await expect(row).toHaveCount(2)
    await page.getByLabel('Rechercher un cours').fill('partiel')
    await expect(row).toHaveCount(3)
    const download = page.waitForEvent('download')
    await button('ICS').click()
    const ics = await readFile(await (await download).path(), 'utf8')
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3)
    expect(ics).toContain('LOCATION:H301')
    expect(ics).not.toContain('Propulsion')
    await button('Semaine').click()
    await button('Aujourd’hui').click()
    const jump = page.locator('.cal-next')
    await expect(jump).toContainText('Aérodynamique')
    await jump.click()
    await expect(page.getByLabel('Aller à la date')).toHaveValue('2099-03-04')
    await expect(row).toHaveCount(1)
    await page.keyboard.press('Control+k')
    await page.locator('dialog input').fill('Vibrations')
    await page.keyboard.press('Enter')
    await expect(page.locator('.exam-hero h2')).toHaveText('Vibrations')
    await expect(editor).toHaveCount(0)
    expect(errors).toEqual([])
  })
}
test('Un partiel manuel suit le changement de date et l’annulation', async ({ page }) => {
  await page.goto('/#exams')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Ajouter un partiel').click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('Matière').fill('Optimisation')
  await editor.getByLabel('Date', { exact: true }).fill('2099-12-01')
  await button('Enregistrer').click()
  await button('Voir dans le planning').click()
  const row = page.locator('.cal-lesson.is-exam')
  await expect(row).toContainText('Optimisation')
  await row.click()
  await editor.getByLabel('Date', { exact: true }).fill('2099-12-08')
  await button('Enregistrer').click()
  await expect(page.getByLabel('Aller à la date')).toHaveValue('2099-12-08')
  await page.getByLabel('Aller à la date').fill('2099-12-01')
  await expect(row).toHaveCount(0)
  await page.getByLabel('Rechercher un cours').fill('Optimisation')
  await row.click()
  await editor.getByLabel('Partiel annulé').check()
  await button('Enregistrer').click()
  await expect(row).toContainText('Annulé')
  await page.locator('.cal-modes').getByRole('button', { name: 'Partiels' }).click()
  await expect(page.locator('.exam-row[aria-pressed=true]')).toContainText('Annulé')
})
