import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
import { treatments } from '../src/treatment.js'
mkdirSync('.work', { recursive: true })
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
const rate = 24
const quick = process.argv.includes('--quick')
const output = quick ? '.work/short.mp4' : '.work/Dental-Studio-demo.mp4'
const enc = spawn(
  'ffmpeg',
  [
    '-v',
    'error',
    '-y',
    '-f',
    'image2pipe',
    '-framerate',
    String(rate),
    '-vcodec',
    'mjpeg',
    '-i',
    'pipe:0',
    '-an',
    '-pix_fmt',
    'yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-crf',
    '16',
    '-movflags',
    '+faststart',
    output,
  ],
  { stdio: ['pipe', 'ignore', 'inherit'] },
)
const done = once(enc, 'close')
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 400))
  })
  p.on('pageerror', console.log)
  p.setDefaultTimeout(20000)
  await p.context().setOffline(true)
  const time = new Date(2026, 11, 31, 10, 0, 0)
  await p.clock.install({ time })
  await p.goto(pathToFileURL(resolve('dist/offline/Dental-Studio.html')).href)
  await p.waitForSelector('#loading', { state: 'hidden' })
  await p.clock.pauseAt(new Date(time.getTime() + 180000))
  const $ = (s) => p.locator(s)
  const box = (s) => $(s).boundingBox()
  const tick = async (dt = 62) => {
    await p.clock.runFor(dt)
  }
  const click = async (s) => {
    await $(s).evaluate((o) => o.click())
    await tick(96)
  }
  let i = 0
  const send = async (n) => {
    const data = await p.screenshot({ type: 'jpeg', quality: 95 })
    for (let j = 0; j < n; j++) {
      if (!enc.stdin.write(data)) await once(enc.stdin, 'drain')
      i++
    }
  }
  const hold = async (t = 0.8) => {
    await tick(230)
    await send(Math.round(rate * t))
  }
  const label = (t) => console.log(Math.round((i / rate) * 10) / 10, t)
  const drag = async (s, dx, dy, secs = 1) => {
    const rc = await box(s)
    const x = rc.x + rc.width / 2,
      y = rc.y + rc.height * 0.45
    await p.mouse.move(x, y)
    await p.mouse.down()
    const frames = quick ? 4 : Math.round(rate * secs)
    for (let j = 1; j <= frames; j++) {
      const k = 0.5 - 0.5 * Math.cos((j / frames) * Math.PI)
      await p.mouse.move(x + dx * k, y + dy * k)
      await tick()
      await send(1)
    }
    await p.mouse.up()
  }
  const exercise = async (index) => {
    await click('[data-case="' + index + '"]')
    await hold(0.6)
    await click('#startPractice')
    const tasks = treatments[index].tasks
    for (const [j, task] of tasks.entries()) {
      label(await $('#actionTitle').innerText())
      await hold(0.26)
      const count = await $('.target').count()
      for (let k = 0; k < count; k++) {
        const selector = '[data-slot="' + k + '"]'
        const r = await box(selector)
        await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
        await tick(34)
        await send(2)
        await p.mouse.down()
        const step = quick ? 240 : 52
        const enough = Math.ceil(task.ms / step) + 3
        for (let n = 0; n < enough; n++) {
          await tick(step)
          await send(1)
          if (
            (await $('#actionTitle').innerText()) !== task.title ||
            (await $(selector)
              .getAttribute('class')
              .then((v) => v.includes('done')))
          )
            break
        }
        await p.mouse.up()
      }
      if ((await $('#actionTitle').innerText()) === task.title)
        throw Error('No transition at ' + task.title)
    }
    await hold(0.86)
    await click('#recenter')
    await hold(0.88)
    await click('#recenter')
    await hold(0.95)
    await click('#leaveAction')
    await click('#tags')
    await hold(1.4)
  }
  label('Studio')
  await hold(1.25)
  await drag('#viewport canvas', -90, 55, 1.18)
  await hold(0.53)
  await click('#tour')
  await hold(0.72)
  await drag('#room', -72, 23, 0.83)
  await hold(0.42)
  await click('#backToTooth')
  await click('#archOpen')
  await p.waitForFunction(() => document.getElementById('atlas').open, null, { polling: 25 })
  await tick(200)
  await hold(1.14)
  await click('[data-arch="upper"]')
  await click('[data-fdi="18"]')
  await hold(0.94)
  await click('#gum')
  await drag('#dentition', 25, 79, 0.92)
  await hold(0.61)
  await click('#goTooth')
  await p.waitForSelector('#loading', { state: 'hidden' })
  await hold(0.87)
  await click('[data-view=anatomy]')
  await hold(1.01)
  for (const code of ['11', '13', '14', '16', '48']) {
    await p.selectOption('#model', code)
    await p.waitForSelector('#loading', { state: 'hidden' })
    await hold(0.78)
    if (code === '16') {
      await click('[data-view=xray]')
      await hold(0.93)
    }
  }
  await p.selectOption('#model', 'pearl')
  await p.waitForSelector('#loading', { state: 'hidden' })
  await click('[data-view=anatomy]')
  await hold(1.06)
  const dentin = await box('#labels g[data-layer="1"] circle')
  await p.mouse.move(dentin.x + dentin.width / 2, dentin.y + dentin.height / 2)
  await hold(1.39)
  await click('[data-pick="6"]')
  await p.mouse.move(2, 2)
  await hold(1.29)
  await click('#all')
  await click('[data-view=explode]')
  await hold(1.02)
  label('Caries')
  await click('[data-module=disease]')
  await click('#back')
  await click('#back')
  await click('#back')
  await click('#tags')
  await hold(0.84)
  for (let j = 0; j < 4; j++) {
    await click('#next')
    await hold(0.84)
  }
  await click('[data-view=whole]')
  await hold(0.83)
  await click('[data-module=procedure]')
  await exercise(0)
  await exercise(1)
  await click('[data-view=whole]')
  await hold(0.83)
  await click('[data-module=""]')
  await p.mouse.move(3, 3)
  await hold(1.52)
  label('End')
} finally {
  enc.stdin.end()
  await b.close()
  const [status] = await done
  if (status !== 0) throw Error('FFmpeg exited with status ' + status)
}
