import { chromium } from '@playwright/test'
import { copyFile } from 'node:fs/promises'
const b = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' })
const size = { width: 1440, height: 900 }
const c = await b.newContext({
  locale: 'fr-FR',
  timezoneId: 'Europe/Paris',
  viewport: size,
  recordVideo: { dir: '.scratch', size },
})
const p = await c.newPage()
const video = p.video()
const pause = (n = 1600) => p.waitForTimeout(n)
const nav = async (s) => {
  await p.locator('aside').getByTitle(s, { exact: true }).click()
  await pause()
}
try {
  await p.clock.setFixedTime(new Date('2026-12-15T07:45:00+01:00'))
  await p.goto('http://127.0.0.1:4174/')
  await p.getByText('Bonjour, Alex').waitFor()
  await p.evaluate(() => document.fonts.ready)
  await pause(2100)
  await p.locator('.taskline button[aria-pressed]').first().click()
  await pause(750)
  await nav('Emploi du temps')
  await p.locator('.cal-tabs').getByText('Mois').click()
  await pause()
  await nav('Notes & moyennes')
  await nav('Simulateur')
  const slider = p.getByRole('slider').first()
  await slider.focus()
  for (let i = 0; i < 9; i++) {
    await p.keyboard.press('PageDown')
    await pause(90)
  }
  await pause(550)
  await p.getByText('Optimiste', { exact: true }).click()
  await pause()
  await nav('Tâches')
  await p.getByText('Kanban', { exact: true }).click()
  await pause()
  await p.getByLabel('Changer de thème').click()
  await nav('Tableau de bord')
  await p.screenshot({ path: 'docs/dark.png' })
  await pause()
  await c.close()
  await copyFile(await video.path(), 'docs/demo.webm')
} finally {
  await b.close()
}
