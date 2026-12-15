import { test, expect } from '@playwright/test'
test.use({ serviceWorkers: 'block' })
for (const width of [320, 390, 1440]) {
  test('FDP · ' + width, async ({ page }) => {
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

    const field = page.getByLabel('Tableau Auriga')
    const gradesTable =
      "Année\tMatière\tLibellé Evaluation\tType d'examen\tMes notes\tMaximum\tMoyenne\tMinimum\tDate du contrôle\nA2\tMa211\tMa211 A\tDS\t10\t19\t12\t4\t10/10/2026\nA2\tMa211\tMa211 B\tTP\t16\t19\t12\t4\t11/10/2026\nA2\tMa212\tMa212 C\tDS\t14\t19\t12\t4\t12/10/2026"
    await field.fill(gradesTable.replace('11/10/2026', '31/11/2026'))
    await page.getByText(/Remplacer la copie/).click()
    await expect(field).toHaveValue('')
    await page.goto('/#grades')
    await page.getByLabel('Semestre', { exact: true }).first().selectOption('S1')
    await page.getByText(/Associer les notes Auriga/).click()
    await page.getByText('Valider les coefficients et calculer').click()
    await expect(page.getByText('Date invalide à la ligne 2. Corrige le tableau importé.')).toBeVisible()
    await page.goto('/#import')
    await field.fill(gradesTable)
    await page.getByText(/Remplacer la copie/).click()
    await expect(field).toHaveValue('')
    await page.goto('/#grades')
    await page.getByLabel('Semestre', { exact: true }).first().selectOption('S1')
    await page.getByText(/Associer les notes Auriga/).click()
    for (const [i, w] of ['2', '1', '2'].entries())
      await expect(page.getByLabel('Coefficient Auriga ' + (i + 1))).toHaveValue(w)
    await page.getByText('Valider les coefficients et calculer').click()
    await expect(page.locator('.fdp b')).toContainText('12,92')
    await expect(page.locator('.subjectLine').first()).toContainText('54 %')
    await expect(page.locator('.fdp')).toContainText('12,00')
    const check = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await check()
    await page.goto('/#simulator')
    await page.getByLabel('Semestre', { exact: true }).first().selectOption('S1')
    await expect(page.getByText('Moyenne simulée').first()).toBeVisible()
    await check()
    let sent = ''
    await page.route('**/tutor', (r) => {
      sent = r.request().postDataJSON().question
      return r.fulfill({ json: { text: 'Exemple test' } })
    })
    await page.goto('/#assistant')
    await page.getByText(/Mes supports Moodle/).click()
    const doc = await page.context().newPage()
    await doc.setContent('<p>Thermodynamique exercice chaleur isobare</p>')
    const buffer = await doc.pdf()
    await doc.close()
    await page
      .getByLabel('Supports Moodle', { exact: true })
      .setInputFiles({ name: 'Cours.pdf', mimeType: 'application/pdf', buffer })
    await expect(page.getByText(/1 PDF indexés/)).toBeVisible()
    await page.getByLabel('Question de révision').fill('chaleur')
    await expect(page.locator('.courseHit')).toContainText('isobare')
    expect(sent).toBe('')
    await page.getByLabel(/Autoriser le partage/).check()
    await page.getByText('Répondre avec Moodle').click()
    await expect(page.getByText(/Passage fourni/)).toBeVisible()
    expect(sent).toContain('isobare')
    await check()
    expect(errors).toEqual([])
  })
}
