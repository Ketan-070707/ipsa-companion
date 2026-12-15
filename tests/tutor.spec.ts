import { test, expect } from '@playwright/test'
for (const width of [390, 1440]) {
  test('Révisions en ligne ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const dev = await page.context().newCDPSession(page)
    const errors: string[] = []
    dev.on('Runtime.exceptionThrown', (e) => errors.push(e.exceptionDetails.text))
    dev.on('Log.entryAdded', (e) => {
      if (e.entry.level === 'error') errors.push(e.entry.text)
    })
    await dev.send('Runtime.enable')
    await dev.send('Log.enable')
    await page.route('**/tutor', async (r) => {
      expect(r.request().postDataJSON()).toEqual({ question: 'Portance' })
      await r.fulfill({ json: { text: 'Groq · Exemple synthétique' } })
    })
    await page.goto('/#assistant')
    await page.getByLabel('Question de révision').fill('Portance')
    await page.getByRole('button', { name: 'Envoyer en ligne' }).click()
    await expect(page.getByText('Groq · Exemple synthétique')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(errors).toEqual([])
  })
}
