// Sweep nearly tangent views across the vessel bounds. Any empty row
// surrounded by opaque structure is a hole in the rendered section.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 })
  const url = process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href
  if (!url.startsWith('http')) await p.context().setOffline(true)
  await p.goto(url)
  await p.waitForSelector('#loading', { state: 'hidden' })
  const click = (s) => p.locator(s).click()
  const canvas = p.locator('#viewport canvas')
  const frame = () =>
    p.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))))
  await click('[data-module=disease]')
  await click('[data-case="3"]')
  await click('[data-point="4"]')
  await frame()
  const rc = await canvas.boundingBox()
  const x = rc.x + rc.width * 0.5,
    y = rc.y + rc.height * 0.48
  const sample = () =>
    canvas.evaluate((c) => {
      const t = document.createElement('canvas'),
        w = (t.width = c.width),
        h = (t.height = c.height)
      const ctx = t.getContext('2d')
      ctx.drawImage(c, 0, 0)
      const buf = ctx.getImageData(0, 0, w, h).data
      let maxRow = 0,
        maxCol = 0,
        line = 0,
        col = 0
      for (let y = 6; y < h - 6; y++) {
        let row = 0
        for (let x = 6, i = 4 * (y * w + 6) + 3; x < w - 6; x++, i += 4) {
          if (buf[i] > 30) continue
          if (buf[i - w * 24] > 215 && buf[i + w * 24] > 215) row++
        }
        if (row > maxRow) {
          maxRow = row
          line = y
        }
      }
      for (let x = 6; x < w - 6; x++) {
        let n = 0
        for (let y = 6, i = 4 * (6 * w + x) + 3; y < h - 6; y++, i += 4 * w) {
          if (buf[i] < 30 && buf[i - 24] > 215 && buf[i + 24] > 215) n++
        }
        if (n > maxCol) {
          maxCol = n
          col = x
        }
      }
      return { maxRow, maxCol, line, col }
    })
  const results = []
  const deltas = [
    [0, -30],
    [16, -30.25],
    [29, -29.8],
    [27.5, -30],
    [28, -29.55],
    [27.5, 0],
    [27.5, -14],
    [27.5, -47],
    [26.75, -36],
  ]
  const sweep = async () => {
    await p.mouse.move(x, y)
    await p.mouse.down()
    for (const [dx, dy] of deltas) {
      await p.mouse.move(x + dx, y + dy)
      await frame()
      const res = await sample()
      results.push(res)
      if (process.env.SURFACE_SNAP && results.length === 1)
        await p.screenshot({ path: process.env.SURFACE_SNAP })
    }
    await p.mouse.up()
  }
  await sweep()
  // Repeat with the lesion changing throughout the drag, at a different
  // zoom level. A paused screenshot alone cannot rule out an invalidation bug.
  await click('#reset')
  await click('[data-point="2"]')
  await click('#play')
  const at = () => p.locator('#timeline').evaluate((el) => +el.value)
  const start = await at()
  await p.mouse.move(x, y)
  await p.mouse.wheel(0, -152)
  await frame()
  await sweep()
  assert.ok((await at()) > start + 50, 'Playback must keep advancing during the drag')
  console.log(results.map((r) => [r.maxRow, r.maxCol]))
  assert.ok(
    results.every((r) => Math.max(r.maxCol, r.maxRow) < 56),
    'Long transparent cut through the tooth',
  )
} finally {
  await b.close()
}
