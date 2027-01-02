// Check the actual WebGL buffers and tool coverage during playback. A sharp
// final still alone would not catch a low-resolution motion preview.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { track } from '../src/timeline.js'

const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
const url = process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href
try {
  for (const [width, height, dpr] of [
    [402, 874, 3],
    [1280, 820, 2],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: dpr,
      hasTouch: width < 600,
    })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    if (!process.env.TEST_URL) await page.context().setOffline(true)
    await page.goto(url)
    await page.locator('#loading').waitFor({ state: 'hidden' })
    await page.locator('[data-module=procedure]').click()
    for (const [index, position] of [
      [0, 3.45],
      [0, 4.4],
      [1, 8.42],
      [3, 2.44],
      [4, 3.43],
      [5, 4.5],
      [6, 4.45],
    ]) {
      const line = track('procedure', index, 3)
      const label = width + ' ' + line.plan.tasks[Math.floor(position)].tool
      const result = await page.evaluate(
        async ([index, time]) => {
          const $ = (selector) => document.querySelector(selector)
          const tick = () => new Promise((done) => requestAnimationFrame(done))
          $('[data-case="' + index + '"]').click()
          const bar = $('#timeline')
          const play = $('#play')
          bar.value = String(time)
          bar.dispatchEvent(new Event('input'))
          for (let i = 0; i < 5; i++) await tick()
          const canvas = $('#viewport canvas')
          const gl = canvas.getContext('webgl2')
          const width = canvas.width,
            height = canvas.height
          const reference = canvas.toDataURL()
          const draw = gl.drawElements
          let samples = 0,
            draws = 0,
            native = true
          gl.drawElements = function (kind, n, ...args) {
            const [, , w, h] = gl.getParameter(gl.VIEWPORT)
            native &&= width === w && height === h
            if (n > 6) {
              samples ||= gl.getParameter(gl.SAMPLES)
              draws++
            }
            return draw.call(gl, kind, n, ...args)
          }
          try {
            const start = bar.value
            play.click()
            // The first presentation uses exactly the pre-play cursor.
            await tick()
            const match = canvas.toDataURL() === reference
            for (let i = 0; i < 8; i++) await tick()
            const advanced = bar.value !== start && canvas.toDataURL() !== reference
            play.click()
            await tick()
            return { match, advanced, native, samples, draws }
          } finally {
            gl.drawElements = draw
          }
        },
        [index, Math.round(line.timeAt(position))],
      )
      assert.ok(
        result.match && result.advanced && result.native && result.samples >= 4 && result.draws > 0,
        label + ' ' + JSON.stringify(result),
      )
      console.log(label, 'native pixels, identical first frame,', result.samples + 'x MSAA')
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
