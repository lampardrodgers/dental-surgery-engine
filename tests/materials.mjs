// Verify that a displayed clinical marker actually hits the named WebGL material.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { track, lead, passTime } from '../src/timeline.js'
import { phaseOf, treatments } from '../src/treatment.js'
const wash = phaseOf(1, 'wash')
const out = '.work/material-check'
mkdirSync(out, { recursive: true })
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  p.setDefaultTimeout(15000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 330))
  })
  if (!process.env.TEST_URL) await p.context().setOffline(true)
  await p.goto(
    process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href,
  )
  const $ = (s) => p.locator(s),
    click = (s) => $(s).click()
  const frame = async () =>
    await p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        ),
    )
  await $('#loading').waitFor({ state: 'hidden' })
  const shot = async (name) => p.screenshot({ path: out + '/' + name + '.png' })
  const seek = async (ms) => {
    await $('#timeline').evaluate((el, x) => {
      el.value = x
      el.dispatchEvent(new Event('input'))
    }, ms)
    await frame()
  }
  const point = async (name, expected) => {
    const items = $('#labels g')
    const n = await items.count()
    assert.deepEqual(await items.allTextContents(), expected)
    for (let i = 0; i < n; i++) {
      const item = items.nth(i)
      const c = await item.locator('circle').boundingBox()
      const a = await item.textContent()
      const id = await item.getAttribute('data-layer')
      await p.mouse.move(c.x + c.width * 0.5, c.y + c.height * 0.5)
      await frame()
      const tip = (await $('#tissueTip').isVisible()) ? await $('#tissueTip b').innerText() : '--'
      assert.equal(tip, a, 'Hit ' + name + ' ' + i)
      assert.equal(await $('#tissueTip').getAttribute('data-layer'), id)
      assert.equal(await $('#labels g.inspecting').count(), 1)
      await item.locator('text').hover()
      assert.equal(await $('#labels g.inspecting').getAttribute('data-layer'), id)
      if (!i) await shot(name)
      await p.mouse.move(1, 1)
      await frame()
    }
  }
  await click('[data-module=disease]')
  await click('[data-point="4"]')
  await click('#tags')
  await frame()
  await point('picklesion', ['龋损', '牙髓'])
  await click('[data-module=procedure]')
  await click('[data-point="' + treatments[0].tasks.length + '"]')
  await click('#tags')
  await frame()
  await point('pickfilling', ['树脂充填', '牙髓'])
  await click('[data-case="1"]')
  await click('#tags')
  for (const tool of ['file', 'wash', 'dry', 'cone', 'follow']) {
    const step = phaseOf(1, tool) + 1
    await click('[data-point="' + step + '"]')
    await frame()
    await point(
      'pickendo' + step,
      tool === 'follow'
        ? ['修复冠', '封闭材料', '根管充填']
        : [
            '开髓通道',
            { file: '空根管', wash: '根管冲洗液', dry: '空根管', cone: '根管充填' }[tool],
          ],
    )
  }
  await click('#tags')
  await seek(
    track('procedure', 1, 3).marks[wash] + lead + passTime(treatments[1].tasks[wash]) * 1.5,
  )
  const xy = await $('#viewport canvas').evaluate((c) => {
    const canvas = document.createElement('canvas')
    const w = (canvas.width = c.width),
      h = (canvas.height = c.height)
    const context = canvas.getContext('2d')
    context.drawImage(c, 0, 0)
    const data = context.getImageData(0, 0, w, h).data
    const r = c.getBoundingClientRect()
    for (let y = 0; y < h * 0.24; y += 3)
      for (let x = (w * 0.28) | 0; x < w * 0.78; x += 3) {
        const i = (x + y * w) * 4
        if (data[i + 3] === 255 && data[i + 2] > 175 && data[i] < 90 && data[i + 1] < 160)
          return [r.x + (x / w) * r.width, r.y + (y / h) * r.height]
      }
  })
  assert.ok(xy)
  await p.mouse.move(...xy)
  await frame()
  assert.ok(await $('#tissueTip').isVisible(), 'The first visible instrument pixel is pickable')
  assert.equal(await $('#tissueTip b').textContent(), treatments[1].tasks[wash].device)
  assert.match(await $('#tissueTip span').textContent(), /次氯酸钠/)
  assert.equal(await $('#lesson.instrument').count(), 1)
  await shot('toolhover')
  // Body IDs must change with the actual replacement parts, including
  // when an earlier phase is restored by scrubbing back from the crown.
  const hitTarget = async (name) => {
    const r = await $('#targetMark').boundingBox()
    assert.ok(r, name)
    await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
    await frame()
    assert.ok(await $('#tissueTip').isVisible(), name)
    assert.equal(await $('#tissueTip b').innerText(), name)
    await p.mouse.move(2, 2)
  }
  await click('[data-case="5"]')
  const extraction = track('procedure', 5, 3)
  await seek(extraction.timeAt(9))
  await hitTarget('血凝块')
  await seek(extraction.timeAt(10))
  await hitTarget('牙龈')
  await click('[data-case="6"]')
  const implant = track('procedure', 6, 3)
  await click('#tags')
  const legends = async (names) => {
    await frame()
    const labels = $('#labels g[data-layer]')
    assert.deepEqual(await labels.allTextContents(), names)
    const controls = await $('#setting').boundingBox()
    const bounds = await $('#viewport').boundingBox()
    for (const item of await labels.all()) {
      const r = await item.boundingBox()
      assert.ok(
        r.x >= bounds.x - 1 && r.x + r.width <= bounds.x + bounds.width + 1,
        await item.textContent(),
      )
      if (controls)
        assert.ok(
          r.y + r.height <= controls.y || r.x > controls.x + controls.width,
          await item.textContent(),
        )
    }
  }
  await seek(implant.total)
  const final = ['牙龈', '种植牙冠', '修复基台', '种植体', '牙槽骨']
  await legends(final)
  await hitTarget('修复基台')
  await click('[data-view=explode]')
  await legends(['种植牙冠', '修复基台', '种植体', '牙槽骨'])
  await click('[data-view=anatomy]')
  await seek(implant.timeAt(8))
  await legends(['牙龈', '愈合基台', '种植体', '牙槽骨'])
  await hitTarget('种植体')
  await seek(implant.timeAt(9))
  await legends(['牙龈', '种植体', '牙槽骨'])
  await seek(implant.timeAt(10))
  await legends(['牙龈', '修复基台', '种植体', '牙槽骨'])
  await seek(implant.total)
  await legends(final)
  await p.setViewportSize({ width: 320, height: 656 })
  await legends(final)
  await click('[data-view=explode]')
  await legends(['种植牙冠', '修复基台', '种植体', '牙槽骨'])
  await $('#setting input').evaluate((el) => {
    el.value = '25'
    el.dispatchEvent(new Event('input'))
  })
  await legends(final)
  assert.deepEqual(errors, [])
  console.log('Clinical hover, linked labels, materials, tools and descriptions passed')
} finally {
  await b.close()
}
