// Exercise the actual WebGL surface, not the text overlay or the DOM slider.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { track, lead, passTime } from '../src/timeline.js'
import { phaseOf, treatments } from '../src/treatment.js'
const wash = phaseOf(1, 'wash')
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const errors = []
  const p = await b.newPage({
    viewport: { width: 1280, height: 802 },
    reducedMotion: 'no-preference',
  })
  p.setDefaultTimeout(18000)
  p.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 340))
  })
  p.on('pageerror', (e) => errors.push(e.message))
  if (!process.env.TEST_URL) await p.context().setOffline(true)
  await p.goto(
    process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href,
  )
  const $ = (s) => p.locator(s)
  const click = (s) => $(s).click()
  const mounted = () => $('#loading').waitFor({ state: 'hidden' })
  const caseAt = (i) => click('[data-case="' + i + '"]')
  const step = (i) => click('[data-point="' + i + '"]')
  const playing = async () => (await $('#play').getAttribute('aria-pressed')) === 'true'
  const position = async () => Number(await $('#timeline').inputValue())
  const seek = (ms) =>
    $('#timeline').evaluate(async (el, ms) => {
      el.value = String(ms)
      el.dispatchEvent(new Event('input', { bubbles: true }))
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)))
    }, ms)
  const cue = async (task) => {
    const [active, title, content, mark, device, material] = await p.evaluate(() => {
      const $ = (s) => document.querySelector(s)
      return [
        !$('#callout').hidden && getComputedStyle($('#trace')).display !== 'none',
        $('#topic').textContent === $('#noteTitle').textContent,
        $('#description').textContent === $('#noteCopy').textContent,
        $('#leader').getAttribute('d') && $('#targetMark').getAttribute('transform'),
        $('#noteTool').textContent,
        $('#noteMaterial').textContent,
      ]
    })
    assert.ok(active && title && content, 'Live caption must match the current teaching cue')
    assert.match(mark || '', /^translate\([-\d.]+ [-\d.]+\)$/, 'A leader must connect to the model')
    if (task) {
      assert.equal(device, task.device)
      assert.equal(material, task.material)
    }
    return mark
  }
  const snapshot = () =>
    $('#viewport canvas').evaluate((c) => {
      const target = document.createElement('canvas')
      target.width = c.width
      target.height = c.height
      const context = target.getContext('2d')
      context.drawImage(c, 0, 0)
      const data = context.getImageData(0, 0, c.width, c.height).data
      const before = window.pixels
      window.pixels = data
      let delta = 0,
        opaque = 0
      for (let j = 0; j < data.length; j += 4) {
        if (data[j + 3] > 90) opaque++
        if (
          before &&
          Math.max(...[0, 1, 2, 3].map((k) => Math.abs(data[j + k] - before[j + k]))) >= 5
        )
          delta++
      }
      return { opaque, delta }
    })
  await mounted()
  await click('[data-module=disease]')
  await p.waitForFunction(() => Number(document.querySelector('#timeline').value) > 350)
  assert.ok(await playing())
  await click('#play')
  const paused = await position()
  await p.waitForTimeout(180)
  assert.equal(await position(), paused)
  await $('#rate').selectOption('2')
  await click('#play')
  await p.waitForFunction(
    (last) => Number(document.querySelector('#timeline').value) > last + 500,
    paused,
  )
  await click('#play')
  await step(1)
  await click('#back')
  await p.waitForFunction(() => document.querySelector('#timeline').value === '0')
  assert.equal(await playing(), false)
  await click('#next')
  await p.waitForFunction(
    () => document.querySelector('#play').getAttribute('aria-pressed') === 'false',
  )
  assert.equal(await position(), track('disease', 0, 3).marks[1])
  for (let i = 0; i < 8; i++) {
    await caseAt(i)
    const line = track('disease', i, 3)
    const deltas = []
    for (let k = 0; k < line.last; k++) {
      for (const f of [0.25, 0.5, 0.75]) {
        await seek(line.timeAt(k + f))
        assert.equal(await playing(), false)
        const { opaque, delta } = await snapshot()
        await cue()
        assert.ok(opaque > 22000, 'Model visible')
        if (!k && f === 0.25) continue
        assert.ok(delta > 5, 'No visible change for ' + i + ' at ' + (k + f) + ' (' + delta + ')')
        deltas.push(delta)
      }
    }
    const at = await position()
    await click('#compare')
    assert.equal(await $('#compare').getAttribute('aria-pressed'), 'true')
    await click('#compare')
    assert.equal(await position(), at)
    await seek(at)
    assert.equal((await snapshot()).delta, 0, 'Compare must restore identical geometry')
    console.log('Disease', i, 'min pixels changed', Math.min(...deltas))
  }
  await click('[data-module=procedure]')
  for (const index of [0, 1, 3, 4, 5, 6]) {
    await caseAt(index)
    const line = track('procedure', index, 3)
    assert.equal(await playing(), false)
    for (const [phase, task] of treatments[index].tasks.entries()) {
      const start = line.marks[phase] + lead,
        dt = passTime(task)
      for (const fraction of [0.29, 0.5, 0.71]) {
        await seek(start + dt * fraction)
        const { delta, opaque } = await snapshot()
        assert.ok(opaque > 3000)
        assert.ok(delta > 12, task.tool + ' movement ' + fraction)
        await cue(task)
        assert.equal(await $('#topic').textContent(), task.title)
        assert.equal(await $('#device').textContent(), task.device)
        assert.equal(await $('#material').textContent(), task.material)
        assert.equal(await $('#description').textContent(), task.result)
      }
    }
    await seek(line.total - 450)
    await click('#play')
    await p.waitForFunction(() => document.querySelector('#play').textContent === '重播')
    assert.equal(await position(), line.total)
    console.log('Procedure', index, 'complete')
  }
  await caseAt(1)
  const line = track('procedure', 1, 3)
  const pos = line.marks[wash] + lead + passTime(treatments[1].tasks[wash]) * 1.5
  await seek(pos)
  assert.match(await $('#channels').innerText(), /近舌/)
  assert.equal(await $('#follow').getAttribute('aria-pressed'), 'true')
  const originalMark = await cue()
  await click('#zoomIn')
  await p.waitForTimeout(90)
  assert.notEqual(await cue(), originalMark, 'Anchor follows user zoom')
  assert.equal(await $('#follow').getAttribute('aria-pressed'), 'false')
  await click('#follow')
  assert.equal(await $('#follow').getAttribute('aria-pressed'), 'true')
  await seek(pos)
  await snapshot()
  const save = async () => {
    await click('#download')
    const pending = p.waitForEvent('download')
    await click('#saveCase')
    return (await pending).path()
  }
  const file = await save()
  const raw = JSON.parse(readFileSync(file))
  assert.equal(raw.format, 'dental-studio/4')
  assert.ok(raw.step > wash && raw.step < wash + 1)
  await caseAt(0)
  await click('#download')
  await $('#importFile').setInputFiles(file)
  await p.waitForFunction((ms) => Number(document.querySelector('#timeline')?.value) === ms, pos)
  await p.waitForTimeout(120)
  assert.equal(
    (await snapshot()).delta,
    0,
    'Paused session must restore instrument, camera and material',
  )
  assert.equal(await playing(), false)
  await click('#startPractice')
  assert.equal(await $('#actionTitle').innerText(), '冲洗根管')
  const savedPractice = JSON.parse(readFileSync(await save()))
  const amounts = savedPractice.attempt.values
  assert.deepEqual(
    amounts.map((x) => Math.round(x * 100)),
    [100, 50, 0],
  )
  await click('#leaveWork')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await click('[data-module=disease]')
  assert.equal(await playing(), false)
  await click('#next')
  assert.equal(await position(), track('disease', 0, 3).marks[1])
  assert.deepEqual(errors, [])
  console.log('Timeline, scrubbing, continuous mesh changes, controls, session and handoff passed')
} finally {
  await b.close()
}
