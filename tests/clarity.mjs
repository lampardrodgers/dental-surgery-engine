// Check the actual WebGL buffers and tool coverage during playback. A sharp
// final still alone would not catch a low-resolution motion preview.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { track } from '../src/timeline.js'
import { checkStudyMotion } from './study-motion.mjs'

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
    await checkStudyMotion(page, width)
    await page.locator('[data-module=disease]').click()
    for (const [index, pos] of [2.52, 1.61, 1.45, 2.81, 2.18, 1.67, 2.49, 2.44].entries()) {
      const result = await page.evaluate(
        async ([index, time]) => {
          const $ = (selector) => document.querySelector(selector)
          const tick = () => new Promise((done) => requestAnimationFrame(done))
          $('[data-case="' + index + '"]').click()
          const bar = $('#timeline')
          const seek = async (ms) => {
            bar.value = ms
            bar.dispatchEvent(new Event('input'))
            await tick()
          }
          await seek(time)
          for (let i = 0; i < 4; ++i) await tick()
          const canvas = $('#viewport canvas')
          const { width, height } = canvas
          const reference = canvas.toDataURL()
          const gl = canvas.getContext('webgl2')
          const original = gl.viewport
          const capture = bar.setPointerCapture
          let native = true
          gl.viewport = function (x, y, w, h) {
            native &&= w === width && h === height
            return original.call(this, x, y, w, h)
          }
          try {
            bar.setPointerCapture = () => {}
            bar.dispatchEvent(new PointerEvent('pointerdown'))
            await seek(time - 250)
            await seek(time)
            const scrub = canvas.toDataURL() === reference
            bar.dispatchEvent(new PointerEvent('lostpointercapture'))
            await tick()
            $('#play').click()
            await tick()
            const first = canvas.toDataURL() === reference
            for (let i = 0; i < 12; i++) await tick()
            $('#play').click()
            await tick()
            const advanced = Number(bar.value) > time && canvas.toDataURL() !== reference
            return { native, scrub, first, advanced }
          } finally {
            gl.viewport = original
            bar.setPointerCapture = capture
          }
        },
        [index, Math.round(track('disease', index, 3).timeAt(pos))],
      )
      assert.deepEqual(
        result,
        { native: true, scrub: true, first: true, advanced: true },
        'disease ' + index,
      )
      console.log(width, 'disease', index, 'native playback, identical scrub and play frames')
    }
    await checkStudyMotion(page, width, true)
    if (width === 1280) {
      await checkMagnifiedPlayback(page)
      await page.setViewportSize({ width, height })
    }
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

// Hold the animation clock for one refresh, so the moving image and the
// paused reference have exactly the same (fractional) timeline position.
async function checkMagnifiedPlayback(page) {
  await page.setViewportSize({ width: 1920, height: 1080 })
  for (const [index, position, view] of [
    [2, 1.32, 'xray'],
    [4, 2.26, 'xray'],
    [7, 2.61, 'xray'],
    [2, 1.32, 'anatomy'],
    [7, 2.61, 'anatomy'],
    [1, 1.55, 'explode'],
  ]) {
    const result = await page.evaluate(
      async ([index, time, view]) => {
        const $ = (selector) => document.querySelector(selector)
        const next = window.requestAnimationFrame
        const tick = () => new Promise((resolve) => next.call(window, resolve))
        $('[data-case="' + index + '"]').click()
        await tick()
        const bar = $('#timeline')
        const seek = (value) => {
          bar.value = value
          bar.dispatchEvent(new Event('input'))
        }
        seek(time)
        $('[data-view="' + view + '"]').click()
        await tick()
        const canvas = $('#viewport canvas')
        canvas.dispatchEvent(
          new WheelEvent('wheel', { deltaY: -Math.log(4) / 0.0016, cancelable: true }),
        )
        await new Promise((resolve) => setTimeout(resolve, 220))
        await tick()
        const g = canvas.getContext('webgl2')
        const { width, height } = canvas
        const read = () => {
          const pixels = new Uint8Array(width * height * 4)
          g.readPixels(0, 0, width, height, g.RGBA, g.UNSIGNED_BYTE, pixels)
          return pixels
        }
        const { drawElements } = g
        let probes = 0,
          full = 0,
          held = false,
          now
        g.drawElements = function (...args) {
          if (g.getParameter(g.DRAW_BUFFER1) === g.COLOR_ATTACHMENT1) {
            const [, , w, h] = g.getParameter(g.VIEWPORT)
            if (w === width && h === height) full++
            else probes++
          }
          return drawElements.apply(this, args)
        }
        window.requestAnimationFrame = (fn) =>
          next.call(window, (t) => {
            if (!held) now = t
            fn(now)
          })
        try {
          $('#play').click()
          for (let i = 0; i < 20; ++i) await tick()
          held = true
          await tick()
          const active = read()
          const used = probes
          full = probes = 0
          $('#play').click()
          await tick()
          const paused = read()
          const restored = full > 0
          // A round trip to the healthy view forces a fresh volume, without
          // rounding the playhead back to the slider's integer milliseconds.
          $('#compare').click()
          await tick()
          const changed = read().some((x, i) => x !== paused[i])
          $('#compare').click()
          await tick()
          const reference = read()
          const exact = reference.every((x, i) => x === paused[i])
          let error = 0
          for (let i = 0; i < active.length; i++) error += Math.abs(reference[i] - active[i])
          seek(time - 1200)
          await tick()
          return {
            used,
            restored,
            exact,
            changed,
            error: error / active.length,
            extra: probes,
            gl: g.getError(),
          }
        } finally {
          window.requestAnimationFrame = next
          g.drawElements = drawElements
        }
      },
      [index, Math.round(track('disease', index, 3).timeAt(position)), view],
    )
    const label = '4x ' + view + ' case ' + index + ' ' + JSON.stringify(result)
    console.log(label)
    assert.ok(
      result.used > 0 && result.restored && result.changed && result.exact && result.error < 0.1,
      label,
    )
    assert.equal(result.extra, 0)
    assert.equal(result.gl, 0)
  }
}
