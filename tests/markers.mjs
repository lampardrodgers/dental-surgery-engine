// Verify the actual projected targets across different teeth and views.
// A callout ring should always overlap rendered anatomy or the active device
// while running a lesson with its default framing.
import { pickTooth } from '../tools/pick-tooth.mjs'
import { chromium } from 'playwright'
import { track, lead, passTime } from '../src/timeline.js'
import { targetCount } from '../src/treatment.js'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { fdiCodes, info } from '../src/dentition.js'
const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
const errors = []
const oralOnly = process.argv.includes('--oral')
const detailed = process.argv.includes('--dense')
const edition = process.argv.includes('--simple') ? 'simple' : 'full'
try {
  const p = await browser.newPage({
    ...(process.argv.includes('--phone')
      ? {
          viewport: { width: 390, height: 844 },
          deviceScaleFactor: 2,
          isMobile: true,
          hasTouch: true,
        }
      : { viewport: { width: 1250, height: 820 } }),
    reducedMotion: 'reduce',
  })
  if (!process.env.TEST_URL) await p.context().setOffline(true)
  await p.addInitScript(
    (edition) => localStorage.setItem('dental-studio.procedure.edition', edition),
    edition,
  )
  await p.goto(
    process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href,
  )
  p.on('pageerror', (e) => errors.push(e.message))
  const $ = (s) => p.locator(s)
  const click = (s) => $(s).evaluate((e) => e.click())
  await $('#loading').waitFor({ state: 'hidden' })
  let n = 0
  const codes = process.argv.includes('--all')
    ? [37, ...fdiCodes.filter((n) => n !== 37)]
    : [37, 11, 16, 48, 23, 15, 42, 28, 34]
  for (const code of codes) {
    if (code !== 37) {
      await pickTooth(p, String(code))
      await $('#loading').waitFor({ state: 'hidden' })
    }
    for (const mod of oralOnly || edition === 'simple' ? ['procedure'] : ['disease', 'procedure']) {
      await click('[data-module=' + mod + ']')
      for (const i of oralOnly
        ? [5, 6]
        : mod === 'disease'
          ? [0, 1, 2, 3, 4, 5, 6, 7]
          : [0, 1, 3, 4, 5, 6]) {
        await click('[data-case="' + i + '"]')
        const line = track(mod, i, info(code).channels, edition),
          frames = []
        assert.equal(Number(await $('#timeline').getAttribute('max')), line.total)
        for (let k = 0; k < line.last; k++) {
          const task = line.plan?.tasks[k]
          if (!task) frames.push([k + 0.38, line.timeAt(k + 0.38)], [k + 1, line.timeAt(k + 1)])
          else {
            const count = targetCount(task, info(code).channels)
            for (let j = 0; j < count; j++)
              frames.push([task.tool + '_' + j, line.marks[k] + lead + passTime(task) * (j + 0.54)])
            if (i === 5 || i === 6) {
              // Sample the lift, air gap, alignment, contact and withdrawal.
              // A single midpoint misses handoffs on narrow incisors.
              const handoff = ['extract', 'fixture', 'uncap', 'abutment', 'ceramic'].includes(
                task.tool,
              )
              const count = detailed ? 32 : handoff ? 9 : 1
              for (let j = 1; j < count; j++)
                frames.push([task.tool + '@' + j + '/' + count, line.timeAt(k + j / count)])
            }
            frames.push([task.tool + '_done', line.timeAt(k + 1)])
          }
        }
        const problems = await p.evaluate(async (frames) => {
          const c = document.querySelector('#viewport canvas'),
            can = document.createElement('canvas'),
            bad = []
          const r = c.getBoundingClientRect(),
            xScale = c.width / r.width,
            yScale = c.height / r.height
          const ctx = can.getContext('2d', { willReadFrequently: true })
          const el = document.querySelector('#timeline'),
            mark = document.querySelector('#targetMark')
          const rad = Math.ceil(xScale * 5)
          for (const [name, t] of frames) {
            el.value = t
            el.dispatchEvent(new Event('input'))
            await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)))
            const { e: x, f: y } = mark.transform.baseVal.getItem(0).matrix
            const [u, v] = [Math.round(x * xScale), Math.round(y * yScale)]
            ctx.globalCompositeOperation = 'copy'
            ctx.drawImage(c, u - rad, v - rad, 2 * rad, 2 * rad, 0, 0, 2 * rad, 2 * rad)
            const data = ctx.getImageData(0, 0, 2 * rad, 2 * rad).data
            let occupied = 0
            for (let j = 3; j < data.length; j += 4) if (data[j] > 9) occupied++
            if (mark.getAttribute('opacity') !== '1' || !occupied)
              bad.push({ name, x: Math.round(x), y: Math.round(y), occupied })
          }
          return bad
        }, frames)
        n += frames.length
        if (problems.length) {
          console.log(code, mod, i, JSON.stringify(problems))
          errors.push({ code, mod, i, problems })
        }
      }
    }
    console.log(code, n + ' checks, errors', errors.length)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
