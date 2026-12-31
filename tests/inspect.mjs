// Edge end-to-end checks: compare the rendered pixels and the DOM for the
// same on-screen point. No object IDs or coordinates are injected into the app.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
import { layers } from '../src/state.js'

const output = '.work/inspection'
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 160))
  })
  p.setDefaultTimeout(12000)
  if (!process.env.TEST_URL) await p.context().setOffline(true)
  await p.goto(
    process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href,
  )
  const $ = (s) => p.locator(s),
    click = (s) => $(s).click(),
    canvas = $('#viewport canvas')
  const settled = () => p.waitForTimeout(245)
  const frames = () =>
    p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
        ),
    )
  const size = () => canvas.evaluate((c) => [c.width, c.height])
  const remember = () =>
    canvas.evaluate((c) => {
      window.referencePixels = c.toDataURL()
    })
  const same = () => canvas.evaluate((c) => window.referencePixels === c.toDataURL())
  const shot = (name) => p.screenshot({ path: output + '/' + name + '.png' })
  const idle = async () => {
    await p.mouse.move(3, 3)
    await settled()
  }
  const point = async (selector) => {
    const r = await $(selector).boundingBox()
    assert.ok(r, selector + ' has a position')
    return [r.x + r.width / 2, r.y + r.height / 2]
  }
  const unselected = async () => {
    assert.equal(await $('#list .inspecting, #list .selected, #labels .inspecting').count(), 0)
    assert.equal(await $('#list [data-pick][aria-pressed=true]').count(), 0)
    assert.equal(await $('#details').getAttribute('data-layer'), null)
    assert.ok(await $('#details input').isHidden())
    assert.ok(await $('#details input').isDisabled())
    assert.ok(await $('#tissueTip').isHidden())
    assert.ok(
      await $('#list .row').evaluateAll((rows) =>
        rows.every((r) => getComputedStyle(r).backgroundColor === 'rgba(0, 0, 0, 0)'),
      ),
      'no stale tint on any tissue',
    )
  }
  await $('#loading').waitFor({ state: 'hidden' })
  await click('[data-view=anatomy]')
  await idle()
  await unselected()
  await shot('anatomy')
  const initial = await size()
  assert.equal(await $('#labels g').count(), 7)
  await remember()
  await canvas.evaluate((c) => {
    window.initialImage = window.referencePixels
    const paper = document.createElement('canvas')
    paper.width = c.width
    paper.height = c.height
    const ctx = paper.getContext('2d', { willReadFrequently: true })
    ctx.globalCompositeOperation = 'copy'
    const pixels = () => {
      ctx.drawImage(c, 0, 0)
      return new Uint32Array(ctx.getImageData(0, 0, c.width, c.height).data.buffer)
    }
    const original = pixels(),
      touched = new Uint8Array(original.length)
    window.outsideChanges = () => {
      let overlap = 0
      const selected = pixels()
      for (let i = 0; i < selected.length; i++) {
        if (original[i] === selected[i]) continue
        if (touched[i]) overlap++
        touched[i] = 1
      }
      return overlap
    }
  })
  for (const [i, [name]] of layers.entries()) {
    const tag = '#labels g[data-layer="' + i + '"]',
      row = '#list .row[data-layer="' + i + '"]'
    await p.mouse.move(...(await point(tag + ' circle')))
    await frames()
    const tip = await $('#tissueTip b').textContent()
    assert.equal(tip, name, 'hit on marker ' + i)
    assert.equal(await $('#tissueTip').isVisible(), true)
    assert.equal(await $('#details').getAttribute('data-layer'), String(i))
    assert.equal(await $(row + '.inspecting').count(), 1)
    assert.equal(await $(tag + '.inspecting').count(), 1)
    assert.equal(await same(), false, name + ' highlights geometry')
    assert.equal(
      await p.evaluate(() => window.outsideChanges()),
      0,
      name + ' must leave all other tissues unchanged',
    )
    if (i === 1) await shot('hover')
    await remember()
    await $(tag + ' text').hover()
    await frames()
    assert.equal(await $(row + '.inspecting').count(), 1)
    for (const el of ['[data-pick]', '[data-solo]', '[data-eye]']) {
      await $(row + ' ' + el).hover()
      assert.equal(await $(row + '.inspecting').count(), 1)
      assert.equal(
        await $(row + ' ' + el).evaluate((n) => getComputedStyle(n).backgroundColor),
        'rgba(0, 0, 0, 0)',
      )
    }
    await frames()
    assert.ok(await same(), name + ' should look the same under pointer and row hover')
    await canvas.evaluate((c) => {
      window.referencePixels = window.initialImage
    })
    await $(row + ' .tissue').click()
    await idle()
    assert.equal(await $(row + ' .tissue').getAttribute('aria-pressed'), 'true')
    assert.equal(await $(tag + '.inspecting').count(), 1)
    assert.equal(await same(), false, name + ' stays highlighted after selection')
    if (i === 6) await shot('pin')
    await p.keyboard.press('Escape')
    await frames()
    assert.ok(await same(), name + ' cleared without changing material/opacity')
  }
  console.log(
    'All seven surface hits, labels, full rows, descriptions and persistent selections passed',
  )
  await idle()
  await unselected()
  for (const selector of [
    '[data-pick="1"]',
    '#labels [data-layer="1"] text',
    '#labels [data-layer="1"] circle',
  ]) {
    const xy = await point(selector)
    await p.mouse.click(...xy)
    await frames()
    assert.equal(await $('[data-pick="1"]').getAttribute('aria-pressed'), 'true')
    await p.mouse.click(...xy)
    await settled()
    await unselected()
    assert.ok(await same(), selector + ' repeated click restores the original material')
  }
  await click('[data-pick="1"]')
  const adjust = (value) =>
    $('#details input').evaluate((el, v) => {
      el.value = v
      el.dispatchEvent(new Event('input'))
    }, value)
  await adjust(45)
  await $('[data-pick="3"]').hover()
  await idle()
  assert.equal(await $('#details output').textContent(), '45%')
  await p.keyboard.press('Escape')
  await settled()
  await unselected()
  await adjust(75)
  await click('[data-pick="1"]')
  assert.equal(await $('#details output').textContent(), '45%', 'deselect preserves opacity')
  await click('#all')
  await idle()
  await unselected()
  assert.ok(await same(), 'reset returns to the original view')
  console.log(
    'Empty selection after Escape, repeated tissue/label/model clicks and opacity reset passed',
  )
  const box = await canvas.boundingBox(),
    x = box.x + box.width / 2,
    y = box.y + box.height * 0.5
  for (const button of ['left', 'right']) {
    await p.mouse.move(x, y)
    await p.mouse.down({ button })
    await p.mouse.move(x + 40, y + 10, { steps: 3 })
    await frames()
    assert.deepEqual(await size(), initial, button + ' drag resolution')
    await remember()
    await p.mouse.up({ button })
    await settled()
    assert.deepEqual(await size(), initial)
    assert.ok(await same(), button + ' drag vs. release pixels')
  }
  for (const delta of [-140, 180]) {
    await p.mouse.wheel(0, delta)
    await frames()
    await remember()
    assert.deepEqual(await size(), initial)
    await settled()
    assert.ok(await same(), 'wheel vs. idle pixels')
  }
  await click('[data-view=whole]')
  await idle()
  await remember()
  await p.mouse.click(x, y)
  await idle()
  assert.equal(await $('[data-pick="0"]').getAttribute('aria-pressed'), 'true')
  assert.equal(await same(), false)
  await p.mouse.click(box.x + box.width * 0.25, box.y + 60)
  await idle()
  await unselected()
  assert.ok(await same(), 'tap blank space to clear')
  await click('[data-pick="6"]')
  await idle()
  await shot('reveal')
  assert.ok(!(await same()), 'nerve revealed through hard tissue')
  await click('#all')
  await idle()
  await unselected()
  assert.ok(await same(), 'show all restores whole tooth')
  assert.deepEqual(errors, [])
  console.log(
    'Stable resolution and identical pixels during rotation, panning, zooming, and clearing passed',
  )
} finally {
  await browser.close()
}
