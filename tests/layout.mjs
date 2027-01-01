// Measure the rendered silhouette, independently of the camera/annotation code.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { phaseOf } from '../src/treatment.js'
import { track } from '../src/timeline.js'

const output = '.work/layout-check'
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  if (!process.env.TEST_URL) await page.context().setOffline(true)
  await page.goto(
    process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href,
  )
  const $ = (selector) => page.locator(selector)
  const settle = () =>
    page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
  const click = async (selector) => {
    await $(selector).click()
    await settle()
  }
  const seek = async (ms) => {
    await $('#timeline').evaluate((el, ms) => {
      el.value = ms
      el.dispatchEvent(new Event('input'))
    }, ms)
    await settle()
  }
  const check = async (label, stage, dock) => {
    assert.deepEqual(await $('#views').boundingBox(), dock, 'The bottom toolbar should not move')
    assert.ok(await $('#mini').isVisible(), label)
    assert.equal(await $('#miniStage').textContent(), stage)
    assert.equal(await $('#noteTitle').textContent(), stage)
    const measure = await page.evaluate(() => {
      const bounds = (s) => document.querySelector(s).getBoundingClientRect()
      const note = bounds('#callout'),
        badge = bounds('#mini'),
        marker = bounds('#targetMark')
      const src = document.querySelector('#viewport canvas')
      const r = src.getBoundingClientRect()
      const paper = document.createElement('canvas')
      const w = (paper.width = src.clientWidth),
        h = (paper.height = src.clientHeight)
      const ctx = paper.getContext('2d')
      ctx.drawImage(src, 0, 0, w, h)
      const { data } = ctx.getImageData(0, 0, w, h)
      let x0 = w,
        x1 = 0,
        y0 = h
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 54) continue
        const x = (i >> 2) % w
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, Math.floor((i >> 2) / w))
      }
      return {
        gap: Math.round(note.left - (r.left + x1)),
        offset: Math.round(badge.left + badge.width / 2 - r.left - (x0 + x1) / 2),
        above: badge.top >= r.top && badge.bottom < y0 + r.top,
        attached: note.left > marker.right && !!document.querySelector('#leader').getAttribute('d'),
        readable:
          note.right < bounds('.right').left &&
          note.bottom < bounds('#views').top &&
          note.top > r.top,
      }
    })
    assert.ok(measure.gap >= 10 && measure.gap <= 42, label + ' gap ' + measure.gap)
    assert.ok(Math.abs(measure.offset) < 22 && measure.above, label + ' status above model')
    assert.ok(measure.attached && measure.readable, label + ' leader and card')
    await page.screenshot({ path: output + '/' + label + '.png' })
    return measure.gap
  }
  await $('#loading').waitFor({ state: 'hidden' })
  for (const [width, height] of [
    [1024, 665],
    [1280, 800],
    [1440, 900],
    [1920, 865],
    [2560, 1080],
  ]) {
    await page.setViewportSize({ width, height })
    await click('[data-module=""]')
    assert.ok(await $('#mini').isHidden())
    const dock = await $('#views').boundingBox()
    await click('[data-module=disease]')
    await seek(track('disease', 0, 3).timeAt(1.32))
    const decay = await check('decay-' + width, '表面缺损', dock)
    await click('#calloutToggle')
    assert.ok(await $('#callout').isHidden())
    assert.ok(await $('#mini').isVisible())
    await click('#compare')
    assert.equal(await $('#miniStage').textContent(), '健康对照')
    await click('#compare')
    await click('#calloutToggle')
    assert.equal(await $('#miniStage').textContent(), '表面缺损')
    if (width === 1920) {
      await page.mouse.move(width * 0.55, height * 0.52)
      await page.mouse.wheel(0, -120)
      await page.mouse.move(4, 4)
      await settle()
      await check('zoom-' + width, '表面缺损', dock)
      await page.mouse.move(950, 390)
      await page.mouse.down({ button: 'right' })
      await page.mouse.move(1490, 440, { steps: 5 })
      await page.mouse.up({ button: 'right' })
      await settle()
      const note = await $('#callout').boundingBox()
      const ring = await $('#targetMark').boundingBox()
      const badge = await $('#mini').boundingBox()
      assert.ok(ring.x > note.x + note.width + 140, 'note avoids a panned tooth')
      assert.ok(Math.abs(badge.x + badge.width / 2 - ring.x) < 24, 'the badge follows the pan')
      assert.ok(await $('#leader').getAttribute('d'))
      assert.equal(await $('#targetMark').getAttribute('opacity'), '1')
      await page.screenshot({ path: output + '/pan.png' })
    }
    await click('[data-module=procedure]')
    await click('[data-case="1"]')
    await seek(track('procedure', 1, 3).timeAt(phaseOf(1, 'wash') + 0.52))
    const wash = await check('canals-' + width, '冲洗根管', dock)
    assert.match(await $('#miniSpot').textContent(), /近舌 2\/3/)
    await click('#compare')
    assert.equal(await $('#miniStage').textContent(), '治疗前')
    await click('#compare')
    await click('#startPractice')
    assert.equal(await $('#miniStage').textContent(), '冲洗根管')
    assert.deepEqual(await $('#views').boundingBox(), dock)
    const card = await $('#callout').boundingBox()
    for (const handle of await $('.target').all()) {
      const rect = await handle.boundingBox()
      assert.ok(rect.x + rect.width < card.x, 'every practice handle remains accessible')
    }
    await click('#leaveWork')
    console.log(width + ' × ' + height, 'gap (CSS px)', { decay, wash })
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
