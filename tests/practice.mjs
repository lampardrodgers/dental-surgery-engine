// End-to-end exercise coverage in an offline Edge context. Use a real hold
// for each workflow and keyboard controls for the remaining repetitions.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdirSync, readFileSync } from 'node:fs'

const out = '.work/practice-check'
mkdirSync(out, { recursive: true })
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const errors = []
  const page = await b.newPage({ viewport: { width: 1320, height: 848 } })
  if (!process.env.TEST_URL) await page.context().setOffline(true)
  page.setDefaultTimeout(24000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(
    process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href,
  )
  const $ = (s) => page.locator(s)
  const shot = async (name) => {
    await page.waitForTimeout(280)
    await page.screenshot({ path: out + '/' + name + '.png' })
  }
  const click = (s) => $(s).click()
  const ready = () => $('#loading').waitFor({ state: 'hidden' })
  const change = async (code) => {
    await $('#model').selectOption(code)
    await ready()
  }
  const select = async (i) => {
    await click('[data-case="' + i + '"]')
    await click('#startPractice')
  }
  const key = async (i) => {
    const title = await $('#actionTitle').innerText()
    const slot = $('[data-slot="' + i + '"]')
    await slot.waitFor({ state: 'visible' })
    for (let k = 0; k < 4; k++) {
      if (
        (await $('#actionTitle').innerText()) !== title ||
        (await slot.getAttribute('class').then((c) => c.includes('done')))
      )
        break
      await slot.press('Enter')
    }
  }
  const finish = async (n) => {
    for (let step = 0; step < n; step++) {
      const todo = await $('.target:not(.done)').evaluateAll((nodes) =>
        nodes.map((x) => x.dataset.slot),
      )
      assert.ok(todo.length > 0, 'Missing target ' + step)
      for (const i of todo) await key(i)
    }
    assert.equal(await $('#actionTitle').innerText(), '练习完成')
    await page.waitForFunction(() => document.querySelector('#miniStage').innerText === '练习完成')
    assert.equal(await $('#workPercent').innerText(), '100%')
    await click('#recenter')
    assert.equal(await $('#actionTitle').innerText(), '治疗前')
    await page.waitForFunction(() => document.querySelector('#miniStage').innerText === '治疗前')
    await click('#recenter')
    await click('#leaveAction')
  }
  await ready()
  await click('[data-module=procedure]')
  await select(0)
  await shot('caries')
  assert.equal(await $('.target').count(), 3)
  const point = await $('#guide circle').first().boundingBox()
  await page.mouse.move(point.x + point.width / 2, point.y + point.height / 2)
  await page.mouse.down()
  await page.waitForFunction(() => document.querySelector('.target.done'))
  await page.mouse.up()
  await click('#stepUndo')
  assert.equal(await $('#workPercent').innerText(), '0%')
  await finish(7)
  await click('[data-case="1"]')
  await click('#play')
  await page.waitForFunction(() => document.querySelector('#mini')?.innerText.includes('打开髓室'))
  await click('#play')
  assert.equal(await $('#play').innerText(), '继续')
  assert.equal(await $('#topic').innerText(), '打开髓室')
  await click('#startPractice')
  await click('#restart')
  await key(0)
  await key(0)
  await shot('endo')
  assert.equal(await $('.target').count(), 3)
  await $('.target').last().hover()
  await page.mouse.down()
  await page.waitForFunction(() => document.querySelector('.target.done'))
  await page.mouse.up()
  await click('#download')
  const download = page.waitForEvent('download')
  await click('#saveCase')
  const path = await (await download).path()
  const raw = JSON.parse(readFileSync(path))
  assert.deepEqual(raw.attempt.values, [0, 0, 1])
  await click('#restart')
  await click('#download')
  await $('#importFile').setInputFiles(path)
  await $('.target.done').waitFor()
  assert.equal(await $('.target.done').getAttribute('data-slot'), '2')
  await finish(7)
  await shot('after')
  await change('16')
  await select(1)
  await key(0)
  await key(0)
  assert.equal(await $('.target').count(), 4)
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('mobile-4')
  await finish(7)
  await change('11')
  await select(1)
  await key(0)
  await key(0)
  assert.equal(await $('.target').count(), 1)
  await shot('mobile-incisor')
  await finish(7)
  await page.setViewportSize({ width: 844, height: 390 })
  await change('14')
  await select(1)
  await key(0)
  await key(0)
  assert.equal(await $('.target').count(), 2)
  await shot('landscape-premolar')
  await finish(7)
  await page.setViewportSize({ width: 390, height: 844 })
  await change('48')
  await select(0)
  await shot('mobile-wisdom')
  await finish(7)
  assert.deepEqual(errors, [])
  console.log(
    'Offline practice, mid-treatment restore, 1 / 2 / 3 / 4 canals, wisdom tooth and mobile checks passed',
  )
} finally {
  await b.close()
}
