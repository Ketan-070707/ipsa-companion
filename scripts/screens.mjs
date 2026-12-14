import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'chrome' })
const base = process.env.TEST_URL || 'http://127.0.0.1:4174'
await mkdir('.scratch', { recursive: true })
const errors = []
try {
  const context = await browser.newContext({
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  const dev = await context.newCDPSession(page)
  dev.on('Runtime.exceptionThrown', () => errors.push('Runtime exception'))
  dev.on('Log.entryAdded', ({ entry }) => {
    if (entry.level === 'error') errors.push('Log ' + entry.source)
  })
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 170)))
  page.on('console', (e) => {
    if (['warning', 'error'].includes(e.type())) errors.push(e.text().slice(0, 220))
  })
  await dev.send('Runtime.enable')
  await dev.send('Log.enable')
  await dev.send('Performance.enable')
  await page.addInitScript(() => {
    const RealDate = Date
    const fixed = new RealDate('2026-12-15T07:45:00+01:00').getTime()
    window.Date = class extends RealDate {
      constructor(...a) {
        if (!a.length) super(fixed)
        else super(...a)
      }
      static now() {
        return fixed
      }
    }
  })
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : width === 390 ? 844 : 700 })
    for (const p of process.argv.slice(2).length
      ? process.argv.slice(2)
      : [
          'home',
          'grades',
          'simulator',
          'stats',
          'calendar',
          'exams',
          'tasks',
          'import',
          'travel',
          'attendance',
          'notifications',
          'settings',
          'assistant',
        ]) {
      await page.goto(base + '/#' + p)
      await page
        .locator('main :is(.card,.dashboard)')
        .first()
        .waitFor({ timeout: 4000 })
        .catch(() => {})
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(300)
      const info = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.querySelector('main')?.innerText.slice(0, 35),
        performance.getEntriesByType('paint').map((e) => [e.name, Math.round(e.startTime)]),
      ])
      if (info[0] > width || !info[1]) errors.push([width, p, info])
      if (p === 'home') console.log(width, info)
      const target = '.scratch/' + p + width + '.png'
      await page.screenshot({ path: target })
      if (width === 1440)
        await sharp(target)
          .resize(900)
          .toFile('.scratch/' + p + '.png')
    }
  }
  console.log(
    (await dev.send('Performance.getMetrics')).metrics.filter((m) =>
      ['JSHeapUsedSize', 'Nodes', 'LayoutDuration'].includes(m.name),
    ),
  )
} finally {
  await browser.close()
  console.log(errors.slice(0, 18))
  if (errors.length) process.exitCode = 1
}
