import { pickTooth } from './pick-tooth.mjs'
import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdirSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs'
import { track } from '../src/timeline.js'
import { diseaseCue } from '../src/pathology.js'
import { phaseOf, treatments } from '../src/treatment.js'
mkdirSync('.work', { recursive: true })
const b = await chromium.launch({ channel: 'msedge', args: ['--enable-unsafe-swiftshader'] })
const rate = 24
const quick = process.argv.includes('--quick')
const output = quick ? '.work/short.mp4' : '.work/Dental-Studio-demo.mp4'
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const chapters = [],
  captions = []
const capture = output + '.capture.mp4'
let endFrame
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
    capture,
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
  const label = (title) => {
    console.log((i / rate).toFixed(2), title)
    chapters.push({ frame: i, title })
  }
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
  // Keep the clock moving at the browser's real rate. With no wall-clock
  // dependency, a slow renderer can still export every sampled frame.
  const advanceFrame = async (ms) => {
    if (ms > 32) await p.clock.fastForward(ms - 16)
    await tick(ms > 32 ? 16 : ms)
  }
  const exercise = async (index) => {
    const [tool, title] = {
      0: ['bur', '修复练习 · 分区去龋'],
      1: ['wash', '根管练习 · 逐管冲洗'],
      3: ['trial', '牙冠练习 · 试戴修复冠'],
      4: ['scaler', '洁治练习 · 龈上洁治'],
      5: ['extract', '拔牙练习 · 拔出牙齿'],
      6: ['fixture', '种植练习 · 植入种植体'],
    }[index]
    const phase = phaseOf(index, tool)
    label(title)
    await click('[data-case="' + index + '"]')
    await click('[data-point="' + phase + '"]')
    await click('#startPractice')
    await hold(0.65)
    const task = treatments[index].tasks[phase]
    const count = await $('.target').count()
    if (!count) throw Error('Exercise has no target')
    for (let k = 0; k < count; k++) {
      const selector = '[data-slot="' + k + '"]'
      const r = await box(selector)
      await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
      await tick(34)
      await send(2)
      await p.mouse.down()
      const ms = quick ? 145 : 49
      for (let n = 0; n < Math.ceil(task.ms / ms) + 8; n++) {
        await advanceFrame(ms)
        await send(1)
        if (
          (await $('#actionTitle').innerText()) !== task.title ||
          (await $(selector + '.done').count())
        )
          break
      }
      await p.mouse.up()
    }
    if ((await $('#actionTitle').innerText()) === task.title)
      throw Error('No transition at ' + task.title)
    await hold(0.66)
    await p.mouse.move(3, 3)
    await click('#leaveWork')
  }
  const choose = async (index) => {
    await click('[data-case="' + index + '"]')
    await click('[data-point="0"]')
  }
  const run = async (module, index) => {
    const speed = module === 'disease' ? 2 : 1
    await $('#rate').selectOption(String(speed))
    const max = Number(await $('#timeline').getAttribute('max'))
    await hold(0.45)
    const line = track(module, index, 3)
    if (max !== line.total) throw Error('Unexpected demonstration length')
    for (let j = 0; j < line.last; j++) {
      const start = (1000 * i) / rate
      const align = (ms) =>
        Math.max(start, start + (ms / speed - 96) * (quick ? 1000 / (127 * rate) : 1))
      const task = module === 'procedure' ? treatments[index].tasks[j] : null
      const [what, why] = task
        ? [task.title + '  ·  ' + task.device + '  ·  ' + task.material, task.result]
        : diseaseCue(index, j + 0.5)
      captions.push({
        start: align(line.marks[j]),
        end: align(line.marks[j + 1]),
        text: what + '\n' + why,
      })
    }
    await click('#play')
    let elapsed = 0
    for (let n = 1; elapsed < max / speed + 70; n++) {
      const time = quick ? n * 127 : Math.round((n * 1000) / rate)
      await advanceFrame(time - elapsed)
      elapsed = time
      await send(1)
    }
    if ((await $('#play').getAttribute('aria-pressed')) === 'true')
      throw Error('Clock did not finish')
    await hold(0.68)
  }
  const disease = async (index, name) => {
    label(name)
    await choose(index)
    await run('disease', index)
    if (index === 0) {
      await click('#tags')
      await hold(0.39)
      const spot = await box('#labels g[data-layer="7"] circle')
      await p.mouse.move(spot.x + spot.width / 2, spot.y + spot.height / 2)
      await hold(1.19)
      await p.mouse.move(3, 3)
      await click('#compare')
      await hold(0.76)
      await click('#compare')
      await hold(0.84)
    }
  }
  const operation = async (index) => {
    label(treatments[index].name)
    await choose(index)
    await run('procedure', index)
    await click('#tags')
    await hold(1.25)
    await exercise(index)
  }
  label('牙齿实验室 · 三维诊所')
  await hold(1.25)
  await drag('#viewport canvas', -90, 55, 1.18)
  await hold(0.53)
  await click('#tour')
  await hold(0.72)
  await drag('#room', -72, 23, 0.83)
  await hold(0.42)
  await click('#backToTooth')
  label('恒牙牙弓与智齿')
  await click('#model')
  await p.waitForSelector('[data-fdi]')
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
  await click('#model')
  await click('[data-picker=list]')
  await click('[data-zone="1"]')
  await hold(1.2)
  await click('#atlasClose')
  for (const code of ['11', '13', '14', '16', '48']) {
    await pickTooth(p, code)
    await p.waitForSelector('#loading', { state: 'hidden' })
    await hold(0.78)
    if (code === '16') {
      await click('[data-view=xray]')
      await hold(0.93)
    }
  }
  label('组织联动与分层拆解')
  await pickTooth(p, 'pearl')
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
  await click('[data-module=disease]')
  for (const [index, name] of [
    [0, '窝沟龋 · 进展与对照'],
    [3, '邻面龋'],
    [4, '根面龋'],
    [2, '牙髓炎'],
    [6, '根尖周炎'],
    [1, '牙尖折裂'],
    [5, '牙体磨损'],
    [7, '牙周病'],
  ])
    await disease(index, name)
  await click('[data-module=procedure]')
  for (const index of [0, 1, 3, 4, 5, 6]) await operation(index)
  await click('[data-module=""]')
  await p.mouse.move(3, 3)
  await hold(1.12)
  endFrame = i
  console.log((i / rate).toFixed(2), 'End')
} finally {
  enc.stdin.end()
  await b.close()
  const [status] = await done
  if (status !== 0) throw Error('FFmpeg exited with status ' + status)
}
const metadata = output + '.ffmetadata'
const stamp = (frame) => Math.round((frame * 1000) / rate)
const body = chapters
  .map(({ frame, title }, i) =>
    [
      '[CHAPTER]',
      'TIMEBASE=1/1000',
      'START=' + stamp(frame),
      'END=' + stamp(chapters[i + 1]?.frame ?? endFrame),
      'title=' + title,
    ].join('\n'),
  )
  .join('\n')
writeFileSync(metadata, ';FFMETADATA1\ntitle=牙齿实验室 · V' + version + '\n' + body + '\n')
const subtitle = output + '.srt'
const clock = (ms) => new Date(Math.round(ms)).toISOString().slice(11, 23).replace('.', ',')
writeFileSync(
  subtitle,
  captions
    .map(
      ({ start, end, text }, k) =>
        k + 1 + '\n' + clock(start) + ' --> ' + clock(end) + '\n' + text + '\n',
    )
    .join('\n'),
)
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-i',
  capture,
  '-f',
  'ffmetadata',
  '-i',
  metadata,
  '-f',
  'srt',
  '-i',
  subtitle,
  '-map',
  '0:v',
  '-map',
  '2:s',
  '-map_metadata',
  '1',
  '-map_chapters',
  '1',
  '-c',
  'copy',
  '-c:s',
  'mov_text',
  '-metadata:s:s:0',
  'language=zho',
  '-disposition:s:0',
  '0',
  '-movflags',
  '+faststart',
  output,
])
unlinkSync(capture)
