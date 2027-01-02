import { pickTooth } from '../tools/pick-tooth.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync } from 'node:fs'
import { track, lead, passTime } from '../src/timeline.js'
import { phaseOf, treatments } from '../src/treatment.js'
const wash = phaseOf(1, 'wash')

const output = '.work/phone'
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const url = process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href
  if (!process.env.TEST_URL) await page.context().setOffline(true)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 240))
  })
  page.setDefaultTimeout(15000)
  const requests = []
  page.on('request', (r) => {
    if (r.url().endsWith('.bin.gz')) requests.push(r.url().split('/').at(-1))
  })
  await page.goto(url)
  const $ = (sel) => page.locator(sel)
  const tap = (sel) => $(sel).tap()
  const settle = () =>
    page.evaluate(
      () =>
        new Promise((res) =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(res))),
        ),
    )
  const shot = async (name) => {
    await settle()
    await page.screenshot({ path: output + '/' + name + '.png' })
  }
  const rect = (s) => $(s).boundingBox()
  const seek = async (ms) => {
    await $('#timeline').evaluate((e, v) => {
      e.value = v
      e.dispatchEvent(new Event('input'))
    }, ms)
    await settle()
  }
  const client = await page.context().newCDPSession(page)
  const touch = async (type, points) => {
    await client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    })
    await settle()
  }
  const swipe = async (from, to) => {
    await touch('touchStart', from)
    for (let i = 1; i <= 6; i++) {
      await touch(
        'touchMove',
        from.map((p, j) => p.map((x, k) => x + ((to[j][k] - x) * i) / 6)),
      )
    }
    await touch('touchEnd', [])
  }
  const modelBox = () =>
    $('#viewport canvas').evaluate((source) => {
      const c = document.createElement('canvas'),
        w = (c.width = source.width),
        h = (c.height = source.height)
      const ctx = c.getContext('2d')
      ctx.drawImage(source, 0, 0)
      const buf = ctx.getImageData(0, 0, w, h).data
      let minX = w,
        minY = h,
        maxX = 0,
        maxY = 0
      for (let y = 0; y < h; y++)
        for (let x = 0, i = y * w * 4 + 3; x < w; x++, i += 4) {
          if (buf[i] < 20) continue
          minX = Math.min(minX, x)
          maxX = Math.max(maxX, x)
          minY = Math.min(minY, y)
          maxY = Math.max(maxY, y)
        }
      return {
        x: (minX + maxX) / 2,
        y: (minY + maxY) / 2,
        w: maxX - minX,
        h: maxY - minY,
        buffer: [w, h],
      }
    })
  await $('#loading').waitFor({ state: 'hidden' })
  if (url.startsWith('http')) assert.deepEqual(requests, ['compact-pearl.bin.gz'])
  await shot('home')
  await tap('#moreActions')
  await tap('#tour')
  await tap('#backToTooth')
  await tap('#model')
  await $('#numbers .active').waitFor()
  assert.equal(await $('[data-fdi]').count(), 32)
  await shot('arches')
  await tap('#atlasClose')
  await tap('[data-view=anatomy]')
  await settle()
  const original = await modelBox()
  const center = await rect('#viewport canvas')
  const touchX = center.x + center.width / 2
  const touchY = center.y + center.height / 2
  await swipe([[touchX, touchY]], [[touchX + 3, touchY + 3]])
  assert.equal(
    await $('#list [data-pick][aria-pressed=true]').count(),
    1,
    'A slight wobble is a tap',
  )
  await page.touchscreen.tap(touchX, touchY)
  await settle()
  assert.deepEqual(await modelBox(), original, 'Inspecting the tooth never nudges it')
  assert.equal(await $('#list [data-pick][aria-pressed=true]').count(), 0)
  await swipe(
    [
      [149, 396],
      [241, 396],
    ],
    [
      [133, 421],
      [249, 421],
    ],
  )
  const zoomed = await modelBox()
  assert.ok(zoomed.h > original.h * 1.17, 'Pinch magnifies the model')
  assert.ok(zoomed.y > original.y + 22, 'Two-finger panning moves the model')
  assert.deepEqual(zoomed.buffer, original.buffer)
  assert.equal(
    await $('#list [data-pick][aria-pressed=true]').count(),
    0,
    'Pinch must not pin an organ',
  )
  await tap('#reset')
  const handle = await rect('#drawer')
  await swipe([[180, handle.y + 20]], [[180, handle.y - 40]])
  assert.equal(await $('#drawer').getAttribute('aria-expanded'), 'true')
  await settle()
  const layerScene = await rect('#viewport canvas')
  const layerRow = await rect('[data-pick="3"]')
  await tap('[data-pick="3"]')
  await page.waitForTimeout(180)
  assert.deepEqual(
    await rect('#viewport canvas'),
    layerScene,
    'Opacity editor must not resize the scene',
  )
  assert.deepEqual(await rect('[data-pick="3"]'), layerRow, 'Layer picks stay under the finger')
  await shot('layers')
  assert.equal(await $('#details').getAttribute('data-layer'), '3')
  await tap('[data-pick="3"]')
  await settle()
  assert.equal(await $('#details').getAttribute('data-layer'), null)
  assert.equal(await $('#list .inspecting, #list .selected, #labels .inspecting').count(), 0)
  assert.ok(await $('#details input').isHidden())
  assert.deepEqual(await rect('#viewport canvas'), layerScene)
  await tap('[data-pick="2"]')
  await tap('[data-eye="5"]')
  assert.equal(
    await $('#details').getAttribute('data-layer'),
    '2',
    'Keep inspecting the selected tissue',
  )
  assert.equal(await $('[data-eye="5"]').getAttribute('data-visible'), 'false')
  await tap('#all')
  await tap('[data-view=section]')
  await tap('[data-axis="2"]')
  await shot('section')
  await tap('[data-module=disease]')
  await seek(12900)
  await shot('decay')
  await tap('#drawer')
  await tap('[data-case="7"]')
  await tap('[data-point="3"]')
  await tap('#drawer')
  await shot('gum')
  const spotOnGum = await rect('#targetMark')
  await page.touchscreen.tap(spotOnGum.x + spotOnGum.width / 2, spotOnGum.y + spotOnGum.height / 2)
  await settle()
  assert.ok(await $('#tissueTip').isVisible(), 'A touch tooltip must outlive the tap')
  await tap('#calloutToggle')
  assert.ok(!(await $('#tissueTip').isVisible()))
  assert.ok(await $('#mini').isVisible())
  assert.equal(await $('#miniStage').innerText(), '根面暴露')
  await tap('#calloutToggle')
  assert.equal(await $('#noteTitle').innerText(), '根面暴露')
  assert.equal(
    await $('#noteCopy').innerText(),
    '骨支持进一步减少，示例同时显示退缩的牙龈和暴露根面。',
  )
  await tap('[data-module=procedure]')
  await tap('[data-case="1"]')
  await tap('#next')
  assert.equal(await $('#topic').innerText(), treatments[1].tasks[0].title)
  await tap('#back')
  assert.equal(await $('#timeline').inputValue(), '0')
  await tap('#play')
  await page.waitForFunction(() => Number(document.querySelector('#timeline').value) > 290)
  await tap('#play')
  const line = track('procedure', 1, 3)
  const stage = line.marks[wash] + lead + passTime(treatments[1].tasks[wash]) * 1.57
  await seek(stage)
  assert.match(await $('#noteContext').innerText(), /近舌/)
  assert.match(await $('#noteMaterial').innerText(), /次氯酸钠/)
  await shot('wash')
  const old = await $('#targetMark').getAttribute('transform')
  await swipe([[189, 359]], [[158, 400]])
  assert.equal(await $('#follow').getAttribute('aria-pressed'), 'false')
  assert.notEqual(await $('#targetMark').getAttribute('transform'), old)
  await tap('#follow')
  await settle()
  assert.equal(await $('#targetMark').getAttribute('transform'), old)
  await tap('#calloutToggle')
  await settle()
  assert.equal(await $('#callout').isVisible(), false)
  await tap('#calloutToggle')
  await settle()
  assert.equal(await $('#callout').isVisible(), true)
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [430, 932],
    [768, 1024],
    [568, 320],
    [667, 375],
    [844, 390],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await settle()
    const result = await page.evaluate(() => {
      const bounds = (s) => document.querySelector(s).getBoundingClientRect()
      const card = bounds('#callout'),
        status = bounds('#mini'),
        model = bounds('#viewport'),
        handle = bounds('#targetMark'),
        dock = bounds('#views')
      const content = document.querySelector('#callout')
      const practice = document.querySelector('#startPractice')
      const inside = (r) =>
        r.left >= -0.5 &&
        r.right <= innerWidth + 0.5 &&
        r.top >= -0.5 &&
        r.bottom <= innerHeight + 0.5 &&
        r.height > 0
      return {
        stepInView:
          !bounds('#chapters').width ||
          (bounds('#chapters [aria-current]').left >= bounds('.chapterMenu').right - 0.5 &&
            bounds('#chapters [aria-current]').right <= bounds('#chapters').right + 0.5),
        practiceFits:
          inside(bounds('#startPractice')) &&
          practice.clientWidth >= 40 &&
          practice.scrollWidth <= practice.clientWidth + 1,
        status:
          inside(status) &&
          status.top >= model.top &&
          (status.bottom <= card.top || status.right <= card.left) &&
          document.querySelector('#miniStage').innerText === '冲洗根管',
        isReadable: inside(card) && content.scrollHeight <= content.clientHeight + 1,
        visible: inside(model) && inside(handle) && inside(dock),
        connected: !!document.querySelector('#leader').getAttribute('d'),
        clear: handle.right < card.left || handle.bottom < card.top,
        transport: ['#timeline', '#play', '#rate'].every((s) => inside(bounds(s))),
        fits: document.documentElement.scrollWidth <= innerWidth,
      }
    })
    for (const [k, ok] of Object.entries(result)) assert.ok(ok, k + ' at ' + width + ' x ' + height)
    assert.equal(+(await $('#timeline').inputValue()), Math.round(stage))
    await shot('screen-' + width)
  }
  await tap('#startPractice')
  await settle()
  assert.equal(await $('.target').count(), 3)
  assert.equal(await $('#miniStage').innerText(), '冲洗根管')
  await shot('exercise')
  const spot = await rect('.target[data-slot="1"]')
  await touch('touchStart', [[spot.x + spot.width / 2, spot.y + spot.height / 2]])
  await $('.target[data-slot="1"].done').waitFor()
  await touch('touchEnd', [])
  await tap('#leaveWork')
  await settle()
  await tap('[data-case="2"]')
  await tap('#dragBur')
  const surface = await rect('#viewport canvas')
  const x = surface.x + surface.width / 2
  const y = surface.y + surface.height / 2
  await swipe(
    [
      [x - 20, y],
      [x + 20, y],
    ],
    [
      [x - 28, y],
      [x + 28, y],
    ],
  )
  assert.ok(await $('#undo').isDisabled(), 'Pinching cannot leave a drill mark')
  await page.touchscreen.tap(x, y)
  assert.equal(await $('#count').innerText(), '1 次')
  await tap('#undo')
  assert.ok(await $('#undo').isDisabled())
  await tap('[data-module=""]')
  await pickTooth(page, 'scan')
  await $('#loading').waitFor({ state: 'hidden' })
  await settle()
  assert.ok((await modelBox()).h > 260, 'CT volume must render on a phone')
  await pickTooth(page, '16')
  await $('#loading').waitFor({ state: 'hidden' })
  await tap('[data-module=procedure]')
  await tap('[data-case="1"]')
  const four = track('procedure', 1, 4)
  await seek(four.marks[wash] + lead + passTime(treatments[1].tasks[wash]) * 3.5)
  assert.match(await $('#noteContext').innerText(), /4\/4/)
  await tap('#play')
  await tap('#model')
  await $('#atlas').waitFor()
  assert.equal(await $('#play').getAttribute('aria-pressed'), 'false')
  await tap('#atlasClose')
  await tap('#moreActions')
  await tap('#about')
  assert.match(await $('article').innerText(), /双指|步骤/)
  await tap('#close')
  assert.deepEqual(errors, [])
  console.log(
    'Touch gestures, mobile timeline, captions, orientation, arch and hands-on control passed',
  )
} finally {
  await browser.close()
}
