// Compare each partially updated frame pixel-for-pixel with a new render
// from the same state. Reversible changes to the label gutter invalidate
// the entire volume and exercise the production camera cache.
import { pickTooth } from '../tools/pick-tooth.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { track, lead, passTime } from '../src/timeline.js'
import { treatments } from '../src/treatment.js'
import { info } from '../src/dentition.js'
const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    viewport: { width: 1152, height: 776 },
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 250))
  })
  const url = process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href
  if (!process.env.TEST_URL) await page.context().setOffline(true)
  await page.goto(url)
  const $ = (s) => page.locator(s)
  await $('#loading').waitFor({ state: 'hidden' })
  const click = (s) => $(s).evaluate((e) => e.click())
  const check = async (label, from, to) => {
    const res = await page.evaluate(
      async ({ from, to }) => {
        const tick = () =>
          new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)))
        const el = document.querySelector('#timeline'),
          toggle = document.querySelector('#calloutToggle')
        const seek = async (n) => {
          el.value = String(n)
          el.dispatchEvent(new Event('input'))
          await tick()
        }
        await seek(from)
        await seek(to)
        const source = document.querySelector('#viewport canvas')
        const c = document.createElement('canvas')
        const w = (c.width = source.width),
          h = (c.height = source.height)
        const ctx = c.getContext('2d', { willReadFrequently: true })
        ctx.globalCompositeOperation = 'copy'
        const read = () => {
          ctx.drawImage(source, 0, 0)
          return new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer)
        }
        const before = read()
        toggle.click()
        await tick()
        toggle.click()
        await tick()
        const after = read()
        let differences = 0,
          x0 = w,
          y0 = h,
          x1 = 0,
          y1 = 0
        for (let i = 0; i < after.length; i++) {
          if (before[i] === after[i]) continue
          const x = i % w,
            y = Math.floor(i / w)
          x0 = Math.min(x, x0)
          x1 = Math.max(x, x1)
          y0 = Math.min(y, y0)
          y1 = Math.max(y, y1)
          differences++
        }
        return { differences, bounds: [x0, y0, x1, y1] }
      },
      { from, to },
    )
    if (res.differences) {
      errors.push([label, res])
      console.log(label, res)
    }
  }
  let n = 0
  for (const code of [37, 11, 16, 48]) {
    const channels = info(code).channels
    if (code !== 37) {
      await pickTooth(page, String(code))
      await $('#loading').waitFor({ state: 'hidden' })
    }
    await click('[data-module=disease]')
    for (const i of code === 37 ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 3, 4, 7]) {
      await click('[data-case="' + i + '"]')
      const line = track('disease', i, channels)
      await check(
        code + '-disease-' + i,
        line.timeAt(line.last - 0.91),
        line.timeAt(line.last - 0.05),
      )
      n++
      await check(code + '-reverse-' + i, line.total, line.timeAt(0.43))
      n++
    }
    await click('[data-module=procedure]')
    for (const index of code === 37 ? [0, 1, 3, 4, 5, 6] : [0, 1, 5, 6]) {
      await click('[data-case="' + index + '"]')
      const line = track('procedure', index, channels)
      if (index === 5 || index === 6) {
        const keyframes = index === 5 ? [0, 4.52, 5, 8, line.last] : [0, 4.62, 6, 9, 10, line.last]
        for (let k = 1; k < keyframes.length; k++) {
          const from = line.timeAt(keyframes[k - 1])
          const to = line.timeAt(keyframes[k])
          await check([code, index, 'forward', k].join('-'), from, to)
          await check([code, index, 'backward', k].join('-'), to, from)
          n += 2
        }
      }
      for (const [k, task] of treatments[index].tasks.entries()) {
        const slots = task.kind === 'canals' ? channels : 1
        if (task.tool === 'crown' || task.tool === 'trial' || task.tool === 'cement') continue
        for (let slot = 0; slot < slots; slot++) {
          const duration = passTime(task),
            start = line.marks[k] + lead + duration * slot
          const a = k % 2 ? 0.29 : 0.82,
            b = k % 2 ? 0.77 : 0.18
          await check(
            [code, index, task.tool, slot].join('-'),
            start + a * duration,
            start + b * duration,
          )
          n++
        }
      }
    }
    console.log('FDI', code, n, 'total comparisons,', errors.length, 'errors')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
