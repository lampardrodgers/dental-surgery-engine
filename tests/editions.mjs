// Browser-level coverage for both the desktop radios and the touch picker.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { plansFor, phaseOf } from '../src/treatment.js'
import { track, lead, passTime } from '../src/timeline.js'

const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 850 },
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  if (!process.env.TEST_URL) await page.context().setOffline(true)
  page.setDefaultTimeout(10000)
  await page.goto(
    process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href,
  )
  const $ = (s) => page.locator(s)
  const click = (s) => $(s).click()
  const ready = () => $('#loading').waitFor({ state: 'hidden' })
  const choose = (id) => click('.editionTabs input[value=' + id + ']')
  const work = (id) => $('#coach .editionMenu select').selectOption(id)
  const time = async () => Number(await $('#timeline').inputValue())
  const save = async () => {
    await click('#download')
    const pending = page.waitForEvent('download')
    await click('#saveCase')
    return (await pending).path()
  }
  const importFile = async (file) => {
    await click('#download')
    await $('#importFile').setInputFiles(file)
  }
  const checkInk = async (count) => {
    const options = $('#lesson .cases button')
    assert.equal(await options.count(), count)
    assert.deepEqual(
      await options.evaluateAll((buttons) => [
        ...new Set(buttons.map((b) => getComputedStyle(b).color)),
      ]),
      ['rgb(0, 0, 0)'],
    )
  }
  await ready()
  await click('[data-module=disease]')
  await checkInk(8)
  await click('[data-module=procedure]')
  await checkInk(7)
  assert.equal(await $('[data-case="5"]').innerText(), '拔牙')
  assert.equal(await $('[data-case="6"]').innerText(), '种植牙')
  assert.equal(await $('.editionTabs input:checked').inputValue(), 'full')
  await click('[data-case="1"]')
  const full = track('procedure', 1, 3)
  const short = track('procedure', 1, 3, 'simple')
  const phase = phaseOf(1, 'wash')
  const offset = lead + passTime(full.plan.tasks[phase]) * 1.5
  await $('#timeline').evaluate((el, v) => {
    el.value = v
    el.dispatchEvent(new Event('input'))
  }, full.marks[phase] + offset)
  const before = await time()
  await $('#rate').selectOption('1.5')
  await click('#follow')
  const canvas = await $('#viewport canvas').boundingBox()
  await choose('simple')
  assert.equal(await time(), short.marks[3] + offset)
  assert.equal(await $('#count').innerText(), '4 / 9')
  assert.equal(await $('#topic').innerText(), '冲洗根管')
  assert.equal(await $('#rate').inputValue(), '1.5')
  assert.equal(await $('#follow').getAttribute('aria-pressed'), 'false')
  assert.deepEqual(await $('#viewport canvas').boundingBox(), canvas)
  await choose('full')
  assert.equal(await time(), before)
  await choose('simple')
  const playback = await save()
  const serialized = JSON.parse(readFileSync(playback))
  assert.equal(serialized.edition, 'simple')
  assert.equal(serialized.format, 'dental-studio/5')
  await choose('full')
  await importFile(playback)
  await page.waitForFunction(() => document.querySelector('#count').textContent === '4 / 9')
  assert.equal(await time(), short.marks[3] + offset)
  await click('#startPractice')
  const savePractice = await save()
  const partial = JSON.parse(readFileSync(savePractice)).attempt
  assert.deepEqual(
    partial.values.map((v) => Math.round(100 * v)),
    [100, 50, 0],
  )
  await work('full')
  assert.equal(await $('#workPercent').innerText(), '0%')
  await click('#confirmStep')
  await work('simple')
  assert.equal(await $('#actionTitle').innerText(), '冲洗根管')
  assert.deepEqual(JSON.parse(readFileSync(await save())).attempt, partial)
  await work('full')
  assert.equal(await $('#actionTitle').innerText(), full.plan.tasks[1].title)
  await click('#stepUndo')
  assert.equal(await $('#workPercent').innerText(), '0%')
  await importFile(savePractice)
  await page.waitForFunction(
    () => document.querySelector('#actionTitle')?.textContent === '冲洗根管',
  )
  await click('#leaveWork')
  await click('#startPractice')
  assert.deepEqual(JSON.parse(readFileSync(await save())).attempt, partial)
  await click('#restart')
  await click('#leaveWork')

  for (const [index, plan] of plansFor('simple').entries()) {
    await click('[data-case="' + index + '"]')
    if (!plan) {
      assert.equal(await $('.editionTabs').count(), 0)
      assert.ok(await $('#dragBur').isVisible())
      continue
    }
    assert.equal(await $('#chapterJump option').count(), plan.tasks.length + 1)
    assert.equal(
      await $('#timeline').getAttribute('max'),
      String(track('procedure', index, 3, 'simple').total),
    )
    for (const [k, task] of plan.tasks.entries()) {
      await $('#chapterJump').selectOption(String(k + 1))
      assert.equal(await $('#topic').innerText(), task.title)
      assert.equal(await $('#description').textContent(), task.result)
    }
    await $('#chapterJump').selectOption('0')
    await click('#startPractice')
    for (const task of plan.tasks) {
      assert.equal(await $('#actionTitle').innerText(), task.title)
      if (task.kind === 'observe') await click('#confirmStep')
      else {
        const marks = await $('#spots .target').all()
        assert.ok(marks.length)
        for (const mark of marks) {
          assert.ok(await mark.isVisible())
          await mark.evaluate((el) => {
            for (let j = 0; j < 4; j++) el.click()
          })
        }
      }
    }
    assert.equal(await $('#workPercent').innerText(), '100%')
    await click('#leaveWork')
    assert.equal(await $('#timeline').inputValue(), await $('#timeline').getAttribute('max'))
  }

  await page.reload()
  await ready()
  await click('[data-module=procedure]')
  assert.equal(await $('.editionTabs input:checked').inputValue(), 'simple')
  await click('#play')
  await choose('full')
  assert.equal(await $('#play').getAttribute('aria-pressed'), 'false')
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [667, 375],
    [844, 390],
    [768, 1024],
  ]) {
    await page.setViewportSize({ width, height })
    const menu = $('#lesson .editionMenu select')
    await menu.waitFor({ state: 'visible' })
    await checkInk(7)
    await menu.selectOption('simple')
    assert.equal(await $('#chapterJump option').count(), 8)
    for (const sel of [
      '.editionMenu',
      '#rate',
      '#timeline',
      '#follow',
      '#play',
      '#startPractice',
    ]) {
      const frame = await $('#lesson ' + sel).boundingBox()
      assert.ok(
        frame && frame.width > 18 && frame.x >= 0 && frame.x + frame.width <= width + 1,
        sel + '/' + width,
      )
    }
    assert.ok(
      await $('#lesson').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      'overflow ' + width,
    )
    await click('#startPractice')
    const label = $('#coach .editionMenu span')
    assert.ok(await label.isVisible())
    assert.equal(await label.innerText(), '简化版')
    await work('full')
    assert.equal(await label.innerText(), '完整版')
    await click('#leaveWork')
    assert.equal(await menu.inputValue(), 'full')
  }
  await click('[data-module=disease]')
  await checkInk(8)
  assert.equal(await $('.editionTabs,.editionMenu').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Both editions, playback, save, handoff, all 36 simplified steps and five touch layouts passed',
  )
} finally {
  await browser.close()
}
