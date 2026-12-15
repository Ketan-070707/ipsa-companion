import { test, expect } from '@playwright/test'
test.use({ serviceWorkers: 'block' })
for (const width of [320, 390, 1440]) {
  test('Portails · ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const dev = await page.context().newCDPSession(page)
    const errors: string[] = []
    dev.on('Runtime.exceptionThrown', (e) => errors.push(e.exceptionDetails.text))
    dev.on('Log.entryAdded', (e) => {
      if (e.entry.level === 'error') errors.push(e.entry.text)
    })
    await dev.send('Runtime.enable')
    await dev.send('Log.enable')

    await page.route('**/edusign', (r) => r.fulfill({ json: { error: 'missing' } }))
    await page.route('**/moodle', (r) =>
      r.fulfill({
        json: {
          ics: 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:test\r\nSUMMARY:Projet fictif\r\nDTSTART:20270101T120000Z\r\nEND:VEVENT\r\nEND:VCALENDAR',
        },
      }),
    )
    await page.goto('/#settings')
    await page.getByRole('main').getByRole('button', { name: 'Créer mon espace' }).click()
    await page.locator('dialog').getByLabel('Prénom ou pseudo').fill('Camille')
    await page.locator('dialog').getByRole('button', { name: 'Enregistrer' }).click()
    await expect(page.getByText('Bonjour, Camille')).toBeVisible()
    await page.goto('/#import')

    await page.getByText('Activer Moodle').click()
    await expect(page.getByText(/1 événements Moodle/)).toBeVisible()
    const field = page.getByLabel('Tableau Auriga')
    await field.fill('invalide')
    await expect(page.getByText(/Tableau non reconnu/)).toBeVisible()
    await field.fill('Libellé Evaluation\tMes notes\nTest inventé\t13,5')
    await page.getByText(/Remplacer la copie/).click()
    await expect(field).toHaveValue('')
    await expect(page.locator('summary').filter({ hasText: /Notes · 1 lignes/ })).toBeVisible()
    await field.fill("\tDate & heure de début\tStatut d'absence\t\n01\t01/01/2027 10:00\tTest\t")
    await page.getByText(/Remplacer la copie · Absences/).click()
    await expect(field).toHaveValue('')
    await field.fill(
      [
        "Unité pédagogique\tSalle\tDurée\tType d'activité.Code\tDébut\tFin",
        ...Array.from(
          { length: 177 },
          (_, i) => 'Cours ' + i + '\tA\t1h\tPAR\t01/01/2027 10:00\t01/01/2027 11:00',
        ),
      ].join('\n'),
    )
    await page.getByText(/Remplacer la copie · Partiels/).click()
    await expect(field).toHaveValue('')
    await page.reload()
    await expect(page.getByText(/Absences · 1 lignes/)).toBeVisible()
    await page.getByText(/Partiels · 177 lignes/).click()
    await page.getByRole('button', { name: 'Suivant', exact: true }).click()
    await expect(page.getByText('11–20 sur 177')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await expect(page.getByText(/1 événements Moodle/)).toBeVisible()
    await page.goto('/#grades')
    await expect(page.getByText('Test inventé')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    expect(errors).toEqual([])
  })
}
