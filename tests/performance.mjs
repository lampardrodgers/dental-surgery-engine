// A local playback benchmark. Count actual WebGL draws and measure the
// scissored pixel area without readPixels, gl.finish or synchronous GPU
// queries in the measured loop. Timings are not a device utilisation meter.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { track, lead, tail, passTime } from '../src/timeline.js'
import { lessons } from '../src/cases.js'
import { phaseOf, treatments } from '../src/treatment.js'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const url = process.env.TEST_URL || pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href
const browser = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
  })
  if (!url.startsWith('http')) await page.context().setOffline(true)
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 240))
  })
  page.on('pageerror', (e) => errors.push(e.message))
  // Distinguish the two-output tissue pass (colour + picking) from the
  // single-output MSAA composition quad. Both use indexed rectangles.
  // Track allocation before loading the app, without a synchronous GL read.
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype
    const bind = proto.bindFramebuffer,
      draw = proto.drawBuffers
    const target = new WeakMap(),
      volumes = new WeakSet()
    proto.bindFramebuffer = function (kind, buffer) {
      if (kind !== this.READ_FRAMEBUFFER) target.set(this, buffer)
      return bind.call(this, kind, buffer)
    }
    proto.drawBuffers = function (attachments) {
      const buffer = target.get(this)
      if (buffer) {
        if (attachments[1] === this.COLOR_ATTACHMENT1) volumes.add(buffer)
        else volumes.delete(buffer)
      }
      return draw.call(this, attachments)
    }
    window.isVolumeBuffer = (gl) => volumes.has(target.get(gl))
  })
  await page.goto(url)
  await page.waitForSelector('#loading', { state: 'hidden' })
  const device = await page.evaluate((timeGpu) => {
    const gl = document.querySelector('#viewport canvas').getContext('webgl2')
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const stats = (window.motionStats = { record: false, frames: [], area: 0 })
    // Optional and asynchronous. Measure the commands for this tooth
    // canvas only, independent of whole-device utilisation counters.
    const timer = timeGpu && gl.getExtension('EXT_disjoint_timer_query_webgl2')
    let pending = null,
      inside = false
    const queries = []
    stats.finishGpu = async () => {
      if (!timer || !queries.length) return {}
      const end = performance.now() + 2500
      while (
        !gl.getQueryParameter(queries.at(-1), gl.QUERY_RESULT_AVAILABLE) &&
        performance.now() < end
      )
        await new Promise((resolve) => requestAnimationFrame(resolve))
      const invalid = gl.getParameter(timer.GPU_DISJOINT_EXT)
      const results = []
      for (const query of queries) {
        if (!invalid && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
          const nanos = gl.getQueryParameter(query, gl.QUERY_RESULT)
          if (nanos > 0) results.push(nanos / 1e6)
        }
        gl.deleteQuery(query)
      }
      queries.length = 0
      results.sort((a, b) => a - b)
      const at = (p) => Math.round(results[Math.floor(results.length * p)] * 100) / 100
      return results.length
        ? { gpuSamples: results.length, gpuMedianMs: at(0.5), gpuP95ms: at(0.95) }
        : { gpuSamples: 0 }
    }
    let viewport = gl.getParameter(gl.VIEWPORT),
      clip = gl.isEnabled(gl.SCISSOR_TEST),
      rect = gl.getParameter(gl.SCISSOR_BOX)
    const wrap = (name, fn) => {
      const original = gl[name].bind(gl)
      gl[name] = (...args) => {
        fn(...args)
        return original(...args)
      }
    }
    wrap('viewport', (...box) => {
      viewport = box
    })
    wrap('enable', (kind) => {
      if (kind === gl.SCISSOR_TEST) clip = true
    })
    wrap('disable', (kind) => {
      if (kind === gl.SCISSOR_TEST) clip = false
    })
    wrap('scissor', (...args) => {
      rect = args
    })
    const clock = window.requestAnimationFrame.bind(window)
    let frame = 0
    window.requestAnimationFrame = (fn) =>
      clock((t) => {
        frame = t
        inside = true
        try {
          fn(t)
        } finally {
          inside = false
          if (pending) {
            gl.endQuery(timer.TIME_ELAPSED_EXT)
            queries.push(pending)
            pending = null
          }
        }
      })
    wrap('drawElements', (mode, count) => {
      if (!stats.record) return
      if (stats.frames.at(-1) !== frame) {
        stats.frames.push(frame)
        if (stats.timeline) stats.cursors.push(+stats.timeline.value)
        if (timer && stats.sample && inside && stats.frames.length % 3 === 1) {
          pending = gl.createQuery()
          gl.beginQuery(timer.TIME_ELAPSED_EXT, pending)
        }
      }
      // Only count the ray-marched quad, not every cylinder and drop
      // in an instrument pass. Motion may use a smaller viewport.
      if (count === 6 && window.isVolumeBuffer(gl))
        stats.area += clip ? rect[2] * rect[3] : viewport[2] * viewport[3]
    })
    return {
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown',
      size: [gl.canvas.width, gl.canvas.height],
      timer: !!timer,
    }
  }, process.argv.includes('--gpu'))
  console.log(JSON.stringify(device))
  const click = (sel) => page.locator(sel).click()
  const bench = async (label, phase, index = 0, transition = false) => {
    const disease = index === null
    const line = track(disease ? 'disease' : 'procedure', disease ? 3 : index, 3)
    const task = disease ? null : treatments[index].tasks[phase]
    const start = line.marks[phase] + (transition ? 0 : task ? lead + 0.155 * passTime(task) : 90)
    const end = line.marks[phase] + (transition ? lead : task ? lead + 0.8 * passTime(task) : 2050)
    const stats = await page.evaluate(
      async ({ start, end }) => {
        const el = document.querySelector('#timeline')
        const s = window.motionStats
        const tick = () => new Promise((res) => requestAnimationFrame(res))
        el.value = String(start)
        el.dispatchEvent(new Event('input'))
        await tick()
        await tick()
        await tick()
        s.record = true
        s.sample = true
        s.frames = []
        s.area = 0
        const button = document.querySelector('#play')
        button.click()
        const deadline = performance.now() + 20000
        while (+el.value < end && performance.now() < deadline) await tick()
        if (+el.value < end) throw Error('Playback stopped during measurement')
        button.click()
        await tick()
        s.record = false
        s.sample = false
        const gpu = await s.finishGpu()
        const a = s.frames
          .slice(1)
          .map((t, i) => t - s.frames[i])
          .sort((a, b) => a - b)
        const rnd = (x) => Math.round(100 * x) / 100
        const n = s.frames.length
        return {
          n,
          ...gpu,
          fps: rnd((1000 * (n - 1)) / (s.frames[n - 1] - s.frames[0])),
          p95ms: rnd(a[Math.floor(a.length * 0.95)]),
          megapixels: rnd(s.area / n / 1e6),
        }
      },
      { start, end },
    )
    assert.ok(stats.n > 1, 'No rendered frames')
    console.log(label, JSON.stringify(stats))
  }
  const courses = process.argv.includes('--courses')
  const diseases = process.argv.includes('--diseases')
  if (diseases) {
    await click('[data-module=disease]')
  } else if (process.argv.includes('--oral')) {
    await click('[data-module=procedure]')
    for (const index of [5, 6]) {
      await click('[data-case="' + index + '"]')
      for (const [k, task] of treatments[index].tasks.entries())
        if (task.kind !== 'observe') await bench(task.tool, k, index)
    }
  } else if (!courses) {
    await click('[data-module=disease]')
    await click('[data-case="3"]')
    await bench('caries', 3, null)
    await click('[data-module=procedure]')
    await bench('rinse', phaseOf(0, 'spray'), 0)
    await click('[data-case="1"]')
    for (let k = 0; k < treatments[1].tasks.length; k++) {
      if ([phaseOf(1, 'locate'), phaseOf(1, 'inject')].includes(k))
        await bench('transition' + k, k, 1, true)
      await bench(treatments[1].tasks[k].tool, k, 1)
    }
  } else await click('[data-module=procedure]')
  const indices = diseases
    ? lessons.disease.map((_, i) => i)
    : courses
      ? [0, 1, 3, 4, 5, 6]
      : process.argv.includes('--full')
        ? [1]
        : []
  for (const index of indices) {
    if (courses || diseases) await click('[data-case="' + index + '"]')
    const line = track(diseases ? 'disease' : 'procedure', index, 3)
    const title = diseases ? lessons.disease[index].name : line.plan.name
    // During observation the volume can legitimately be cached for a
    // second or longer. Measure consecutive instrument draws separately.
    const passes = diseases
      ? []
      : line.plan.tasks.flatMap((task, i) =>
          task.kind === 'observe'
            ? []
            : [[line.marks[i] + lead, line.marks[i + 1] - tail, task.tool]],
        )
    const total = await page.evaluate(
      async ({ ms, passes }) => {
        const el = document.querySelector('#timeline')
        el.value = 0
        el.dispatchEvent(new Event('input'))
        const tick = () => new Promise((res) => requestAnimationFrame(res))
        await tick()
        await tick()
        const s = window.motionStats
        s.frames = []
        s.timeline = el
        s.cursors = []
        s.area = 0
        s.record = true
        const start = performance.now()
        const play = document.querySelector('#play')
        play.click()
        const updates = []
        let previous = -1
        while (+el.value < Math.round(ms) && performance.now() - start < ms + 18000) {
          const t = await tick()
          if (previous !== +el.value) {
            updates.push(t)
            previous = +el.value
          }
        }
        if (+el.value < Math.round(ms)) throw Error('Incomplete lesson playback')
        await tick()
        s.record = false
        s.timeline = null
        let maxActiveGap = 0,
          slowestTool = ''
        for (const [from, to, tool] of passes) {
          let previousDraw
          for (let i = 0; i < s.frames.length; i++) {
            const t = s.cursors[i]
            if (t < from || t > to) continue
            if (previousDraw !== undefined && s.frames[i] - previousDraw > maxActiveGap) {
              maxActiveGap = s.frames[i] - previousDraw
              slowestTool = tool
            }
            previousDraw = s.frames[i]
          }
          if (previousDraw === undefined) throw Error('Instrument never drawn: ' + tool)
        }
        const maxDrawGap = Math.max(...s.frames.slice(1).map((t, i) => t - s.frames[i]))
        const dt = updates
          .slice(1)
          .map((n, i) => n - updates[i])
          .sort((a, b) => a - b)
        const round = (x) => Math.round(x * 100) / 100
        return {
          frames: s.frames.length,
          timelineUpdates: updates.length,
          maxDrawGapMs: round(maxDrawGap),
          maxActiveGapMs: round(maxActiveGap),
          slowestTool,
          duration: round((performance.now() - start) / 1000),
          timelineFps: round((1000 * dt.length) / (updates.at(-1) - updates[0])),
          p95ms: round(dt[Math.floor(dt.length * 0.95)]),
          p99ms: round(dt[Math.floor(dt.length * 0.99)]),
          maxMs: round(dt.at(-1)),
          over50ms: dt.filter((t) => t > 50).length,
          megapixels: round(s.area / s.frames.length / 1e6),
        }
      },
      { ms: line.total, passes },
    )
    console.log('Uninterrupted ' + title, JSON.stringify(total))
    assert.ok(total.megapixels > 0, 'No tissue pass measured during playback')
    assert.ok(total.frames > 1)
    assert.ok(total.timelineUpdates > 1)
  }
  await page.waitForTimeout(280)
  const idle = await page.evaluate(async () => {
    const s = window.motionStats
    s.record = true
    s.frames = []
    for (let i = 0; i < 60; i++) await new Promise((res) => requestAnimationFrame(res))
    s.record = false
    return s.frames.length
  })
  console.log('Paused frames drawn in 60 refresh intervals', idle)
  assert.equal(idle, 0)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
