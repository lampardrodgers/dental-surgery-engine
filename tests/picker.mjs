// Use the real modal and buttons, including a cold launch with the list saved.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { track } from '../src/timeline.js'

const url = process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href
const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  if (!process.env.TEST_URL) await page.context().setOffline(true)
  const $ = (selector) => page.locator(selector)
  const click = (selector) => $(selector).click()
  const model = () => $('#model').evaluate((button) => button.value)
  const open = () => click('#model')
  const map = '[data-picker=map]',
    list = '[data-picker=list]'
  const ready = () => $('#loading').waitFor({ state: 'hidden' })
  const layout = async (tab) => {
    assert.equal(await $(tab).getAttribute('aria-pressed'), 'true')
    await $(tab === map ? '#numbers .active' : '#toothQuery').waitFor()
  }
  await page.goto(url)
  await ready()
  assert.equal(await $('#archOpen').count(), 0)
  await open()
  await layout(map)
  assert.equal(await $('[data-number]').count(), 32)
  await click('[data-arch=upper]')
  await click('[data-number="16"]')
  await click(list)
  await layout(list)
  assert.equal(await $('[data-tooth="16"]').getAttribute('aria-current'), 'true')
  await click(map)
  assert.equal(await $('[data-arch=upper]').getAttribute('aria-pressed'), 'true')
  assert.equal(await $('#toothID').innerText(), '16')
  await click(list)
  const input = $('#toothQuery')
  await input.fill('智齿')
  assert.equal(await $('[data-tooth]:visible').count(), 4)
  await input.fill('不存在')
  assert.match(await $('#toothListNote').innerText(), /未找到/)
  await input.fill('第一磨牙')
  assert.equal(await $('[data-tooth]:visible').count(), 4)
  await input.fill('16')
  await click('[data-tooth="16"]')
  await ready()
  assert.equal(await model(), '16')
  await page.reload()
  await ready()
  await open()
  await layout(list)
  assert.equal(await $('[data-number]').count(), 0, 'A remembered list should not load the arch')
  assert.equal(await input.inputValue(), '')
  await click('[data-zone="4"]')
  assert.equal(await $('[data-tooth="48"]').isVisible(), true)
  await click('#atlasClose')
  assert.equal(await model(), 'pearl')
  await page.setViewportSize({ width: 1380, height: 875 })
  await click('[data-module=procedure]')
  await click('[data-case="1"]')
  const start = Math.round(track('procedure', 1, 3).timeAt(8.32))
  await $('#timeline').evaluate((bar, time) => {
    bar.value = time
    bar.dispatchEvent(new Event('input'))
  }, start)
  await click('#play')
  await page.waitForFunction(
    (time) => Number(document.querySelector('#timeline').value) > time,
    start,
  )
  await open()
  const time = await $('#timeline').inputValue()
  assert.equal(await $('#play').getAttribute('aria-pressed'), 'false')
  await click(map)
  await layout(map)
  await click('[data-fdi="16"]')
  await page.keyboard.press('Escape')
  assert.equal(await $('#timeline').inputValue(), time)
  assert.equal(await model(), 'pearl')
  for (const [tab, code] of [
    [map, '16'],
    [list, '11'],
  ]) {
    await open()
    await click(tab)
    await layout(tab)
    if (tab === map) {
      await click('[data-fdi="' + code + '"]')
      await click('#goTooth')
    } else {
      await input.fill(code)
      await click('[data-tooth="' + code + '"]')
    }
    await ready()
    assert.equal(await model(), code)
    assert.equal(await $('.cases .active').getAttribute('data-case'), '1')
    const progress = track('procedure', 1, code === '11' ? 1 : 4).positionAt(
      Number(await $('#timeline').inputValue()),
    )
    assert.equal(Math.floor(progress), 8)
    assert.equal(await $('#play').getAttribute('aria-pressed'), 'false')
  }
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await open()
    await click(map)
    await layout(map)
    for (const item of [list, map, '#goTooth', '#goAnatomy', '#atlasClose']) {
      const box = await $(item).boundingBox()
      assert.ok(
        box &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= width &&
          box.y + box.height <= height,
        width + ' ' + item,
      )
    }
    await click('#atlasClose')
  }
  await page.reload()
  await ready()
  await open()
  await layout(map)
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Private storage disabled')
      },
    })
  })
  await page.reload()
  await ready()
  await open()
  await click(list)
  await click('#atlasClose')
  await open()
  await layout(list)
  await input.fill('ct')
  await click('[data-tooth=scan]')
  await ready()
  assert.equal(await model(), 'scan')
  assert.deepEqual(errors, [])
  console.log('Map/list, storage, search, patient sides, cancel, lesson and CT passed')
} finally {
  await browser.close()
}
