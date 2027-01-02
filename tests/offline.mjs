import { pickTooth } from '../tools/pick-tooth.mjs'
import { phaseOf } from '../src/treatment.js'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'
const dir = '.work/ui-check'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href)
  const $ = (s) => page.locator(s)
  const click = (s) => $(s).click()
  const capture = async (name) => {
    await page.waitForTimeout(320)
    await page.screenshot({ path: dir + '/' + name + '.png' })
  }
  const view = (mode) => click('[data-view="' + mode + '"]')
  const tab = (mod) => click('[data-module="' + mod + '"]')
  const ready = () => $('#loading').waitFor({ state: 'hidden' })
  await ready()
  const brand = await page.evaluate(async () => {
    const image = document.querySelector('.brand img')
    const home = document.querySelector('link[rel="apple-touch-icon"]')
    const tab = new Image()
    tab.src = document.querySelector('link[rel="icon"]').href
    await Promise.all([image.decode(), tab.decode()])
    return [image.naturalWidth, image.naturalHeight, image.src === home.href,
      image.src.startsWith('data:image/png'), tab.src.startsWith('data:image/svg+xml')]
  })
  assert.deepEqual(brand, [180, 180, true, true, true])
  await capture('whole')
  await click('#tour')
  await click('#roomLight')
  await capture('room')
  await click('#roomLight')
  await click('#plain')
  await $('#viewport canvas').waitFor()
  await click('#tour')
  await click('#plain')
  await click('#model')
  await $('#numbers .active').waitFor()
  assert.equal(await $('[data-fdi]').count(), 32)
  assert.equal(await $('[data-number]:visible').count(), 32)
  await click('[data-fdi="18"]')
  await click('[data-arch="upper"]')
  await click('#gum')
  await capture('wisdom')
  await click('#goAnatomy')
  await ready()
  assert.equal(await $('#model').evaluate((el) => el.value), '18')
  await capture('wisdom-anatomy')
  await click('#model')
  await click('[data-number="31"]')
  await click('#goTooth')
  await ready()
  assert.equal(await $('#model').evaluate((el) => el.value), '31')
  await capture('incisor')
  await pickTooth(page, 'pearl')
  await ready()
  await click('#face')
  await capture('plain')
  await click('#face')
  for (const name of ['anatomy', 'section', 'xray', 'explode']) {
    await view(name)
    await capture(name)
    if (name === 'section') {
      await click('[data-axis="1"]')
      await $('#setting input').press('ArrowRight')
      assert.equal(await $('#setting output').innerText(), '1%')
      await click('[data-axis="2"]')
      await capture('axial')
    }
  }
  await view('whole')
  for (let i = 0; i < 7; i++) {
    await click('[data-solo="' + i + '"]')
    assert.equal(await $('.row:not(.off)').count(), 1)
    await click('[data-solo="' + i + '"]')
    assert.equal(await $('.row:not(.off)').count(), 7)
  }
  await click('[data-eye="0"]')
  assert.equal(await $('.row.off').count(), 1)
  await click('#all')
  await tab('disease')
  const point = (i) => click('[data-point="' + i + '"]')
  await page.waitForFunction(() => Number(document.querySelector('#timeline').value) > 0)
  await click('#play')
  await point(4)
  assert.equal(await $('#count').innerText(), '100%')
  await capture('decay')
  await click('[data-case="1"]')
  await point(2)
  await capture('fracture')
  await click('[data-case="2"]')
  await point(2)
  await capture('inflammation')
  for (const [i, name] of [
    'interproximal',
    'root-caries',
    'wear',
    'periapical',
    'periodontitis',
  ].entries()) {
    await click('[data-case="' + (i + 3) + '"]')
    await point(i === 0 ? 4 : 3)
    await capture(name)
    await click('#compare')
    assert.equal(await $('#compare').getAttribute('aria-pressed'), 'true')
    await click('#compare')
  }
  await tab('procedure')
  for (const [index, names] of [
    [
      0,
      {
        bur: 'remove',
        spray: 'rinse',
        brush: 'bond',
        prime: 'adhesive',
        base: 'first-layer',
        baseLight: 'first-cure',
        inject: 'fill',
        lamp: 'cure',
        follow: 'restored',
      },
    ],
    [
      1,
      {
        bur: 'access',
        spoon: 'pulp',
        file: 'clear',
        wash: 'irrigate',
        dry: 'dry',
        cone: 'seal',
        inject: 'closed',
        prepare: 'prepare',
        temporary: 'temporary',
        remove: 'uncovered',
        follow: 'repaired',
      },
    ],
  ]) {
    if (index) await click('[data-case="1"]')
    for (const [tool, name] of Object.entries(names)) {
      await point(phaseOf(index, tool) + 1)
      await capture(name)
    }
  }
  await click('#tags')
  await page.waitForFunction(() =>
    document.getElementById('labels').textContent.includes('根管充填'),
  )
  assert.doesNotMatch(await $('#labels').textContent(), /牙髓/)
  await capture('result-labels')
  await click('#compare')
  await page.waitForFunction(() =>
    document.getElementById('labels').textContent.includes('受累牙髓'),
  )
  await click('#compare')
  await click('[data-case="3"]')
  await point(phaseOf(3, 'trial') + 1)
  await capture('crown')
  await click('[data-case="4"]')
  await capture('scaling')
  await click('[data-case="2"]')
  const canvas = $('#viewport canvas'),
    box = await canvas.boundingBox()
  const snapshot = async () => {
    await page.waitForTimeout(240)
    return canvas.evaluate((c) => c.toDataURL())
  }
  const before = await snapshot()
  const drill = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await drill()
  await drill()
  await click('#undo')
  assert.equal(await $('#count').innerText(), '1 次')
  const after = await snapshot()
  assert.ok(before !== after, 'brush should change the rendered model')
  await click('#download')
  const download = page.waitForEvent('download')
  await click('#saveCase')
  const file = await (await download).path()
  assert.equal(JSON.parse(readFileSync(file)).edits.length, 1)
  await click('#clear')
  assert.ok(before === (await snapshot()), 'clearing should restore original pixels')
  await tab('')
  await click('#download')
  await $('#importFile').setInputFiles(file)
  await page.waitForFunction(() => document.getElementById('count')?.textContent === '1 次')
  assert.ok(after === (await snapshot()), 'import should reproduce the edited view')
  await capture('drill')
  await click('#clear')
  await click('#dragBur')
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x - 56, y + 23)
  await page.mouse.down()
  await page.mouse.move(x + 60, y - 37, { steps: 8 })
  await page.mouse.up()
  await capture('freehand')
  assert.equal(await $('#count').innerText(), '1 次')
  await click('#undo')
  assert.equal(await snapshot(), before, 'Undo should remove one complete stroke')
  await tab('')
  await pickTooth(page, 'scan')
  await ready()
  await capture('scan')
  await pickTooth(page, 'pearl')
  await ready()
  await page.setViewportSize({ width: 390, height: 844 })
  await capture('mobile')
  await click('#model')
  await click('[data-picker=map]')
  await $('#numbers .active').waitFor()
  await capture('mobile-arches')
  await click('#atlasClose')
  await view('explode')
  await capture('mobile-explode')
  await view('anatomy')
  await capture('mobile-anatomy')
  await click('#drawer')
  await click('[data-solo="3"]')
  await view('section')
  await capture('mobile-section')
  await tab('procedure')
  await capture('mobile-case')
  assert.deepEqual(errors, [])
  console.log('Offline Edge checks passed')
} finally {
  await browser.close()
}
