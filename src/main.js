import { inspector } from './inspector.js'
import { annotations } from './annotations.js'
import { demoFrame, treatments } from './treatment.js'
import { mix, canalPoint } from './sites.js'
import { createPractice } from './practice.js'
import { createAtlas } from './arch.js'
import { fdiCodes, info, glbUrl, modelKey, quadrants, landmarks } from './dentition.js'
import { clinic } from './clinic.js'
import { saveSession, readSession } from './session.js'
import { lessons, effectAt } from './cases.js'
import { engine } from './engine.js'
import { layers, orientation, view, initial, clamp } from './state.js'
import {
  createElement,
  Info,
  Scan,
  ArrowLeftRight,
  Hospital,
  Lightbulb,
  ImageOff,
  Camera,
  Download,
  ChevronDown,
  Layers,
  Smile,
  Tags,
  Plus,
  Minus,
  RotateCcw,
  Orbit,
  Maximize,
  MousePointer2,
  Mouse,
  Move,
  X,
  Eye,
  EyeOff,
  Box,
  Boxes,
  ScanLine,
  Blend,
  Slice,
  Focus,
  BookOpen,
  Activity,
  Drill,
} from 'lucide'
const icons = {
  Info,
  Scan,
  ArrowLeftRight,
  Hospital,
  Lightbulb,
  ImageOff,
  Camera,
  Download,
  ChevronDown,
  Layers,
  Smile,
  Tags,
  Plus,
  Minus,
  RotateCcw,
  Orbit,
  Maximize,
  MousePointer2,
  Mouse,
  Move,
  X,
  Eye,
  EyeOff,
  Box,
  Boxes,
  ScanLine,
  Blend,
  Slice,
  Focus,
  BookOpen,
  Activity,
  Drill,
}
const $ = (s) => document.querySelector(s)
const svg = (icon) => createElement(icons[icon], { 'aria-hidden': 'true' }).outerHTML
const click = (selector, fn) => ($(selector).onclick = fn)
const on = (selector, v) => $(selector).setAttribute('aria-pressed', String(v))
const canvas = $('#viewport canvas'),
  viewport = $('#viewport'),
  s = initial()
const model = $('#model')
for (const [zone, label] of quadrants.entries()) {
  if (!zone) continue
  const heading = document.createElement('optgroup')
  heading.label = label + '颌'
  for (const code of fdiCodes.filter((n) => Math.floor(n / 10) === zone)) {
    const tooth = info(code)
    const option = new Option(code + '  ' + tooth.name, modelKey({ tooth: code }))
    heading.append(option)
  }
  model.append(heading)
}
model.append(new Option('三根磨牙标本', 'scan'))
model.value = 'pearl'
const modes = [
  ['whole', '外观', 'Box'],
  ['anatomy', '解剖', 'Slice'],
  ['section', '剖切', 'ScanLine'],
  ['xray', '透视', 'Blend'],
  ['explode', '拆解', 'Boxes'],
]
let app,
  frame,
  timer,
  cam,
  busy = false
document.querySelectorAll('[data-icon]').forEach((el) => {
  el.prepend(createElement(icons[el.dataset.icon], { 'aria-hidden': 'true' }))
  if (el.title) el.setAttribute('aria-label', el.title)
})
const main = $('main')
let room,
  lights = true
const showRoom = (active) => {
  if (!room) return
  if (active) {
    inspection.clear()
    practice.halt()
    stop()
    s.rotate = false
    on('#orbit', false)
  }
  main.classList.toggle('tour', active)
  on('#tour', active)
  room.tour(active)
  $('#plain').innerHTML =
    svg(main.classList.contains('plain') ? 'Hospital' : 'ImageOff') +
    (main.classList.contains('plain') ? '用诊所背景' : '用白底')
  if (active) $('#backToTooth').focus()
}
click('#tour', () => showRoom(!main.classList.contains('tour')))
click('#roomLight', () => {
  lights = !lights
  room.toggleLight(lights)
  on('#roomLight', lights)
})
click('#roomReset', () => room.reset())
click('#backToTooth', () => showRoom(false))
click('#plain', () => {
  main.classList.toggle('plain')
  showRoom(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && main.classList.contains('tour') && !dialog.open) showRoom(false)
})
function toast(text) {
  $('#toast').textContent = text
  $('#toast').classList.add('show')
  clearTimeout(timer)
  timer = setTimeout(() => $('#toast').classList.remove('show'), 2100)
}
let tagCache = {},
  oldLabels,
  snapTimer,
  anchorKey,
  snapped = new Map()
function updateLabels(refine = false) {
  clearTimeout(snapTimer)
  let text = ''
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  const label = (x, y, name, color, side, dx, dy) => {
    const end = x + side * dx,
      ty = y + dy
    if (end < 60 || end > w - 60 || ty < 23 || ty > h - 21) return
    const tx = end + side * 9
    text +=
      '<path d="M' +
      x +
      ' ' +
      y +
      'L' +
      (end - side * 31) +
      ' ' +
      ty +
      'H' +
      end +
      '" stroke="#7691ae" fill="none" stroke-width="1.15"/>' +
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="5" stroke="white" stroke-width="2" fill="' +
      color +
      '"/>' +
      '<text x="' +
      tx +
      '" y="' +
      (ty + 5) +
      '" text-anchor="' +
      (side > 0 ? 'start' : 'end') +
      '" fill="#374f71" stroke="#f6fbff" stroke-width="4" paint-order="stroke" font-size="14" font-weight="600">' +
      name +
      '</text>'
  }
  if (s.tags && s.module && s.view !== 'explode') {
    const items = annotations(s, app.sites)
    const compact = w < 720 || h < 390 || practice.active || s.action?.automatic || s.zoom > 1.3
    const anchored = !compact && items.every((item) => item.point)
    if (anchored) {
      const right = Math.min(w - 174, w * 0.5 + cam.unit * (app.sites.profile.radii[0] + 0.82) + 42)
      const points = items
        .map((item) => ({ ...item, xy: cam.project(item.point) }))
        .sort((a, b) => a.xy[1] - b.xy[1])
      let last = 28
      for (const [
        i,
        {
          name,
          tone,
          xy: [x, y],
        },
      ] of points.entries()) {
        const row = clamp(y, last + 35, h - 45 - 35 * (points.length - i - 1))
        if (x >= 0 && x <= w && y >= 0 && y <= h) label(x, y, name, tone, 1, right - x, row - y)
        last = row
      }
    } else {
      const row = h < 390 || w < 620
      for (const [i, { name, tone }] of items.entries()) {
        const x = row
          ? w * 0.5 +
            (i - (items.length - 1) / 2) * Math.min(96, w / items.length) -
            name.length * 5 -
            6
          : w - 166
        const y = row ? h - 17 : 60 + i * 30
        text +=
          '<rect x="' +
          (x - 9) +
          '" y="' +
          (y - 14) +
          '" width="' +
          (name.length * 12 + 32) +
          '" height="24" fill="#ffffff" fill-opacity=".91" rx="10"/><circle cx="' +
          x +
          '" cy="' +
          (y - 2) +
          '" r="4" fill="' +
          tone +
          '"/><text x="' +
          (x + 10) +
          '" y="' +
          (y + 2) +
          '" fill="#34547b" font-size="12">' +
          name +
          '</text>'
      }
    }
  } else if (w < 620 && s.tags && !cam.compact) {
    text = layers
      .flatMap(([n, c], i) => (s.opacity[i] ? [{ n, c }] : []))
      .map(({ n, c }, i) => {
        const x = w * (0.17 + 0.22 * (i % 4)),
          y = h - 31 + Math.floor(i / 4) * 19
        return (
          '<circle cx="' +
          (x - 10) +
          '" cy="' +
          (y - 4) +
          '" r="4" fill="' +
          c +
          '"/><text x="' +
          x +
          '" y="' +
          y +
          '" font-size="11" fill="#4a638b">' +
          n +
          '</text>'
        )
      })
      .join('')
  } else if (s.tags && s.explode > 0.45) {
    for (const [i, a] of [
      [0, -23.4],
      [1, -7.8],
      [3, 7.8],
      [2, 23.4],
    ]) {
      const [x, y] = cam.project(
        cam.compact
          ? [(i === 0 || i === 3 ? -8 : 8) * s.explode, (i < 2 ? 10 : -10) * s.explode - 9, 0]
          : [a * s.explode, -9, 0],
      )
      if (s.opacity[i])
        text +=
          '<text x="' +
          x +
          '" y="' +
          y +
          '" text-anchor="middle" font-size="13" fill="#536d93">' +
          (i === 3 && s.effect?.endo && s.effect.chamber >= 1 ? '髓腔与根管' : layers[i][0]) +
          '</text>'
    }
  } else if (s.tags) {
    const outer = s.view === 'whole'
    const pts = outer
      ? [
          [0, [4, 6, 3.8], -32],
          [2, [4, -3, 2.5], 16],
        ]
      : [
          [0, [3.45, 7.85, 1], -23],
          [1, [4.72, 4.5, 0], -4],
          [3, [1.6, 2.64, 1.8], 22],
          [2, [5.74, -2, 0], 20],
        ]
    if (
      !s.worn &&
      Math.abs(s.yaw) < 0.67 &&
      Math.abs(s.pitch) < 0.7 &&
      (s.open || s.cut > 12) &&
      s.zoom <= 1.4 &&
      Math.hypot(...s.pan) < 2 &&
      s.normal[2] === 1
    ) {
      const key = s.tooth + '-' + outer
      const endpoints = [
        ...(s.tooth === 37 ? pts : (tagCache[key] ??= landmarks(app.data, s.tooth, outer))),
      ]
      const leftLimit = Math.max(
        70,
        $('.left').getBoundingClientRect().right - canvas.getBoundingClientRect().left + 68,
      )
      const span = cam.unit * (info(s.tooth).radii[0] + 0.5) + 32
      const showFibers = !outer && w >= 775 && h > 395 && s.zoom <= 1.29 && s.opacity[3] < 1
      if (showFibers) {
        // Pick the frontmost canal on this side of the current tooth.
        const path = app.sites.paths.slice().sort((a, b) => b[4][2] - a[4][2])[0]
        for (let i = 0; i < 3; i++) endpoints.push([i + 4, canalPoint(path, 0.32 + i * 0.172), 0])
      }
      const layout = JSON.stringify([key, s.view, w, h, s.yaw, s.pitch, s.pan, s.zoom, s.opacity])
      if (anchorKey !== layout) {
        snapped.clear()
        anchorKey = layout
      }
      if (!refine && !snapped.size && !s.rotate && !pointers.size && s.reveal < 0) {
        snapTimer = setTimeout(() => updateLabels(true), 85)
      }
      for (const [i, pos, dy] of endpoints) {
        if (s.opacity[i] <= 0.01) continue
        const at = cam.project(pos)
        if (refine && s.reveal < 0) {
          snapped.set(i, app.locate(i, ...at, i > 3 ? cam.unit * 1.35 : cam.unit * 0.78))
        }
        const target = snapped.get(i)
        if (target === null && i >= 4 && s.highlight !== i) continue
        const [x0, y0] = target || at
        const left = i >= 4
        const targetX = left
          ? Math.max(leftLimit, w * 0.5 - span)
          : Math.min(w - 105, w * 0.5 + span)
        const y = left ? h * 0.5 + (i - 3.45) * Math.max(33, cam.unit * 1.58) : at[1] + dy
        if (left && x0 < targetX + 30) continue
        label(x0, y0, layers[i][0], layers[i][1], left ? -1 : 1, Math.abs(x0 - targetX), y - y0)
      }
    } else if (s.view !== 'explode') {
      const names = layers.filter((_, i) => s.opacity[i] > 0)
      text = names
        .map(
          ([n, c], i) =>
            '<circle cx="' +
            (w - 163) +
            '" cy="' +
            (120 + i * 27) +
            '" r="5" fill="' +
            c +
            '"/><text x="' +
            (w - 150) +
            '" y="' +
            (125 + i * 27) +
            '" fill="#516989" font-size="13">' +
            n +
            '</text>',
        )
        .join('')
    }
  }
  if (oldLabels !== text) {
    oldLabels = text
    const labels = $('#labels')
    labels.innerHTML = text
    if (!s.module) {
      for (const text of labels.querySelectorAll('text')) {
        const id = layers.findIndex(([name]) => name === text.textContent)
        if (id < 0) continue
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
        g.dataset.layer = id
        g.classList.toggle('inspecting', s.highlight === id)
        const elements = [text]
        let prev = text.previousElementSibling
        while (prev && ['circle', 'path'].includes(prev.tagName)) {
          elements.unshift(prev)
          prev = prev.previousElementSibling
        }
        labels.insertBefore(g, elements[0])
        g.append(...elements)
      }
    }
  }
}
function draw() {
  frame = 0
  if (!app) return
  practice.prepare()
  if (s.action?.automatic) s.action.overlay = s.view !== 'whole'
  cam = app.render(s)
  practice.position(cam)
  viewport.style.setProperty('--u', cam.unit + 'px')
  $('#sparkles').hidden = !(
    !s.module &&
    (s.reveal < 0 || s.reveal === 0 || s.reveal === 2) &&
    s.face &&
    !s.worn &&
    s.view === 'whole' &&
    Math.abs(s.yaw) < 1.2 &&
    s.zoom <= 1.2 &&
    s.opacity[0] > 0.6 &&
    s.solo < 0
  )
  $('#floor').hidden = s.zoom > 1.3 || s.explode > 0 || Math.abs(s.pan[0]) + Math.abs(s.pan[1]) > 1
  updateLabels()
}
function render() {
  if (!frame) frame = requestAnimationFrame(draw)
}
function slider(el, value) {
  el.value = value
  el.style.setProperty(
    '--value',
    ((value - Number(el.min)) / (Number(el.max) - Number(el.min))) * 100 + '%',
  )
}
const inspection = inspector({ s, canvas, app: () => app, render, svg, slider, switchView })
function setting() {
  const el = $('#setting')
  const explode = s.view === 'explode',
    cut = s.view === 'section'
  el.hidden = !(cut || explode)
  if (el.hidden) return
  const axes = [
    [0, 0, 1],
    [1, 0, 0],
    [0, 1, 0],
  ]
  el.innerHTML =
    '<div class="line">' +
    (cut
      ? '<div>' +
        ['正切', '侧切', '横切']
          .map((n, i) => '<button data-axis="' + i + '">' + n + '</button>')
          .join('') +
        '</div>'
      : '拆解间距') +
    '<output></output></div><input aria-label="' +
    (cut ? '切面位置' : '拆解间距') +
    '" type="range" min="' +
    (cut ? -100 : 0) +
    '" max="100">'
  const range = $('#setting input')
  const limit = () => (s.normal[1] ? 10 : s.normal[0] ? 7.5 : 6.5)
  const update = () => {
    const value = Math.round(cut ? (s.cut * 100) / limit() : s.explode * 100)
    slider(range, value)
    $('#setting output').textContent = value + '%'
    el.querySelectorAll('button').forEach((b, i) =>
      b.classList.toggle(
        'active',
        axes[i].every((a, j) => a === s.normal[j]),
      ),
    )
  }
  range.oninput = () => {
    if (cut) s.cut = (range.value * limit()) / 100
    else s.explode = range.value / 100
    update()
    render()
  }
  el.querySelectorAll('button').forEach(
    (b, i) =>
      (b.onclick = () => {
        s.normal = axes[i]
        s.cut = 0
        s.yaw = [-0.24, 1.36, -0.08][i]
        s.pitch = [0.19, 0.19, 1.37][i]
        update()
        render()
      }),
  )
  update()
}
function sync() {
  viewport.className = s.view
  on('#tags', s.tags)
  on('#orbit', s.rotate)
  on('#face', !s.module && s.face && !s.worn)
  $('#face').disabled = !!s.module || s.worn || s.view !== 'whole'
  document
    .querySelectorAll('[data-view]')
    .forEach((b) => b.classList.toggle('active', b.dataset.view === s.view))
  setting()
  inspection.refresh()
  render()
}
function switchView(name) {
  inspection.clear(!!s.module)
  endBrush()
  Object.assign(s, view(name), orientation(s.worn))
  if (name === 'explode') {
    s.yaw = -0.11
    s.pitch = 0.14
  }
  if (name === 'anatomy' && !s.worn) {
    s.yaw = -0.31
    s.pitch = 0.24
  }
  if (!s.worn && info(s.tooth).type === 14 && name === 'whole') s.yaw = -0.52 * info(s.tooth).sign
  if (!s.worn && info(s.tooth).type === 16 && name === 'whole') s.yaw = -0.36 * info(s.tooth).sign
  if (s.module && (name === 'whole' || name === 'anatomy')) {
    const disease = s.module === 'disease'
    const front = app.sites.front
    const idx = disease ? caseIndex : caseIndex === 4 ? 7 : caseIndex === 3 ? 1 : 0
    if (name === 'whole') {
      if ([0, 2, 6].includes(idx)) {
        s.yaw = front ? Math.PI - 0.16 : -0.23
        s.pitch = front ? 0.36 : 0.94
      } else if (idx === 3) {
        s.yaw = 1.28
        s.pitch = 0.23
      } else if (idx === 4) {
        s.yaw = -0.21 * app.sites.profile.sign
        s.pitch = 0.04
      } else if (idx === 5) {
        s.pitch = 0.86
        s.yaw = -0.38
      } else if (idx === 7) {
        s.pitch = 0.21
        s.yaw = -0.46
      } else {
        s.pitch = 0.51
        s.yaw = 0.31
      }
    } else {
      if (idx === 4 || (front && [0, 2, 6].includes(idx))) {
        s.yaw = 1.37
        s.pitch = 0.13
      }
      if (idx === 6 || idx === 7) {
        s.zoom = 0.91
        s.pitch = 0.07
        s.pan = [0, -0.51]
      }
      if (idx === 3) s.yaw = 0.22
    }
  }
  if (!s.module) s.tags = name === 'explode' || name === 'anatomy'
  s.rotate = false
  sync()
}
$('#views').innerHTML = modes
  .map(([key, name, icon]) => '<button data-view="' + key + '">' + svg(icon) + name + '</button>')
  .join('')
click('#views', (e) => {
  const mode = e.target.closest('button')?.dataset.view
  if (mode) {
    $('.left').classList.remove('expanded')
    switchView(mode)
  }
})
let atlas
const cutHistory = new Map()
async function loadTooth(key, mode) {
  const worn = key === 'scan'
  const code = worn || key === 'pearl' ? 37 : Number(key)
  if (!app || busy) return false
  busy = true
  $('#lesson').inert = true
  model.disabled = $('#archOpen').disabled = true
  $('#loading').hidden = false
  try {
    await app.swap(worn, code)
    if (s.tooth !== code || s.worn !== worn) {
      cutHistory.set(modelKey(s), app.cuts.history.slice())
      app.cuts.restore(cutHistory.get(key) || [])
    }
    inspection.clear(true)
    s.worn = worn
    s.tooth = code
    model.value = modelKey(s)
    switchView(mode || (worn ? 'anatomy' : 'whole'))
    return true
  } catch (error) {
    toast(error.message)
    model.value = modelKey(s)
    return false
  } finally {
    busy = false
    $('#lesson').inert = false
    model.disabled = false
    $('#archOpen').disabled = false
    $('#loading').hidden = true
  }
}
model.onchange = async () => {
  stop()
  const savedStep = step
  if ((await loadTooth(model.value)) && s.module) {
    changeCase(caseIndex)
    stage(savedStep)
  }
}
click('#atlasClose', () => $('#atlas').close())
click('#archOpen', async () => {
  if (busy || !app) return
  $('#archOpen').disabled = true
  try {
    atlas ??= await createAtlas((code, mode) => {
      $('#atlas').close()
      $('.left').classList.remove('expanded')
      loadTooth(modelKey({ tooth: code }), mode)
    })
    atlas(s.tooth)
  } catch (err) {
    toast(err.message)
    console.error(err)
  } finally {
    $('#archOpen').disabled = false
  }
})
click('#face', () => {
  s.face = !s.face
  on('#face', s.face)
  render()
})
click('#tags', () => {
  s.tags = !s.tags
  on('#tags', s.tags)
  render()
})
click('#reset', () => {
  if (s.module && (s.view === 'whole' || s.view === 'anatomy')) {
    switchView(s.view)
    return
  }
  Object.assign(s, orientation(s.worn))
  s.rotate = false
  on('#orbit', false)
  render()
})
click('#drawer', () => $('.left').classList.toggle('expanded'))
click('#full', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    toast('请使用浏览器的全屏模式')
  }
})
let last = 0
function spin(t) {
  if (!s.rotate) return
  s.yaw += Math.min(50, t - last) * 0.00041
  last = t
  render()
  requestAnimationFrame(spin)
}
click('#orbit', () => {
  inspection.clear()
  s.rotate = !s.rotate
  on('#orbit', s.rotate)
  if (s.rotate) requestAnimationFrame(spin)
})
function zoom(k) {
  if (!s.module) inspection.clear()
  s.zoom = clamp(s.zoom * k, 0.56, 5)
  render()
}
click('#zoomIn', () => zoom(1.2))
click('#zoomOut', () => zoom(1 / 1.2))
canvas.onwheel = (e) => {
  e.preventDefault()
  zoom(Math.exp(-e.deltaY * 0.0016))
}
canvas.oncontextmenu = (e) => e.preventDefault()
const pointers = new Map()
const gap = () => {
  const [a, b] = pointers.values()
  return Math.hypot(a.x - b.x, a.y - b.y)
}
canvas.onpointerdown = (e) => {
  $('.left').classList.remove('expanded')
  s.rotate = false
  on('#orbit', false)
  canvas.setPointerCapture(e.pointerId)
  if (dragBur && s.effect?.manual && e.button === 0 && !e.shiftKey && s.explode === 0) {
    if (!stroke) {
      stroke = { id: e.pointerId, added: false }
      applyBur(e)
    }
    return
  }
  pointers.set(e.pointerId, e)
}
canvas.onpointermove = (e) => {
  if (stroke?.id === e.pointerId) {
    applyBur(e)
    return
  }
  const prev = pointers.get(e.pointerId)
  if (!prev || !cam) return
  const pinch = pointers.size === 2
  const dist = pinch ? gap() : 0
  pointers.set(e.pointerId, e)
  const dx = e.x - prev.x,
    dy = e.y - prev.y
  if (pinch && dist > 0) zoom(gap() / dist)
  if (pinch || e.buttons !== 1 || e.shiftKey) {
    s.pan[0] += dx / cam.unit / (pinch ? 2 : 1)
    s.pan[1] += dy / cam.unit / (pinch ? 2 : 1)
  } else {
    s.yaw -= dx * 0.008
    s.pitch = clamp(s.pitch + dy * 0.008, -1.57, 1.57)
  }
  render()
}
canvas.onpointerup = canvas.onpointercancel = (e) => {
  if (stroke?.id === e.pointerId) endBrush()
  pointers.delete(e.pointerId)
  render()
}
canvas.onkeydown = (e) => {
  const k = e.key
  if (k === 'Home') $('#reset').click()
  if (k === '+' || k === '=') zoom(1.15)
  if (k === '-') zoom(1 / 1.15)
  if (k.startsWith('Arrow')) {
    s.yaw += (k === 'ArrowLeft' ? 1 : k === 'ArrowRight' ? -1 : 0) * 0.1
    s.pitch = clamp(s.pitch + (k === 'ArrowUp' ? -0.1 : k === 'ArrowDown' ? 0.1 : 0), -1.57, 1.57)
    render()
  }
}
const practice = createPractice({
  s,
  sites: () => app.sites,
  render,
  switchView,
  sync,
  stop,
  toast,
  icon: svg,
  exit: (index, n) => {
    changeCase(index)
    stage(n)
    if (innerWidth <= 940) $('.left').classList.add('expanded')
  },
})
const dialog = $('dialog')
function modal(html) {
  $('article').innerHTML = html
  dialog.showModal()
}
click('#close', () => dialog.close())
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
click('#about', () =>
  modal(
    '<h2>探索全口恒牙</h2><p>点「全口牙弓」选取牙位，或在下拉菜单直接切换。32 个牙位由 16 种原创牙型及各自的左右镜像组成。单牙统一牙冠朝上，内外结构为可视化教学示例，智齿等牙位存在多种变异。</p><p>点顶部的「诊所」可进入房间，拖动环视，滚轮或双指缩放。可以切换检查灯，或用白底查看牙齿。</p><p>拖动旋转，滚轮缩放，右键或按住 Shift 拖动平移。触屏可双指缩放、平移。选择图层名称调节透明度，点击瞄准图标可单独查看。将鼠标移到牙齿、标注或图层上查看组织，单击或轻触可固定高亮。再点一次、点空白处或按 Esc 解除。</p><p>「手术演示」选择龋齿修复或根管治疗，点「动手练习」。按住编号或对应光点，移开暂停。键盘可用 Tab 选点并按 Enter 推进。切换剖切或拆解可暂停检查，点「定位器械」继续。点「导出模型」可保存练习进度。</p><p>牙齿比例与颜色经过艺术处理。解剖视图使用沿根管的曲面开窗，剖切视图可查看真实平面截面。</p><p>三根标本改编自 Vera Haponava（2026）的显微 CT 样例。牙骨质、血管、神经为示意。尺寸未经临床标定。</p><a href="https://doi.org/10.7488/ds/8085" target="_blank" rel="noopener">原始资料 · CC BY 4.0</a>',
  ),
)
click('#download', () => {
  modal(
    '<h2>模型与演示</h2><div class="steps"><button class="primary" id="saveCase">保存当前演示</button><button id="loadCase">载入演示</button></div><input id="importFile" type="file" accept=".json" hidden><p>演示文件记录牙位、视角、图层、步骤、练习进度和自由去除历史，可在本工作台继续演示。</p><h3>彩色模型 · GLB</h3><p>以下是预制版本，可导入 Blender。不会写入当前演示效果。</p>' +
      (!s.worn && s.tooth !== 37
        ? '<a download href="' +
          glbUrl(s.tooth) +
          '">' +
          svg('Download') +
          s.tooth +
          ' ' +
          info(s.tooth).name +
          ' · 当前牙位</a>'
        : '') +
      [
        ['arches', '全口牙弓 · 32 颗外形与牙龈'],
        ['pearl', '37 左下第二磨牙 · 含独立笑脸'],
        ['cutaway', '彩色解剖剖面'],
        ['scan', '三根磨牙标本'],
      ]
        .map(
          ([key, n]) =>
            '<a download href="./models/' + key + '.glb">' + svg('Download') + n + '</a>',
        )
        .join('') +
      '<p>标本改编自 Vera Haponava (2026)，CC BY 4.0。再分发时请保留署名。</p>',
  )
  click('#saveCase', () => {
    if (!app || busy) return
    const body = saveSession(
      s,
      caseIndex,
      step,
      brushRadius,
      app.cuts.history,
      practice.attempt || playback?.attempt,
    )
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([body], { type: 'application/json' }))
    link.download = 'Dental-Studio-' + s.view + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10000)
    dialog.close()
  })
  click('#loadCase', () => $('#importFile').click())
  $('#importFile').onchange = async (e) => {
    const file = e.target.files[0]
    if (!file || !app || busy) return
    dialog.close()
    try {
      if (file.size > 1024 * 1024) throw Error('演示文件过大')
      const session = readSession(await file.text())
      const { state, module, edits } = session
      practice.close()
      stop()
      if (modelKey(state) !== modelKey(s)) {
        if (!(await loadTooth(modelKey(state)))) throw Error('模型载入失败')
      }
      app.cuts.restore(edits)
      brushRadius = session.brushRadius
      await enterModule(module)
      if (module) {
        changeCase(session.caseIndex)
        stage(session.step)
      }
      Object.assign(s, state)
      if (session.attempt) practice.begin(session.caseIndex, session.attempt)
      $('.left').classList.remove('expanded')
      sync()
      toast('已载入演示')
    } catch (err) {
      toast('无法载入，请选择牙齿实验室导出的演示文件')
    }
  }
})
click('#shot', () => {
  if (!app) return
  const touring = main.classList.contains('tour')
  if (touring) room.draw()
  else app.render(s, Math.min(3, 2600 / canvas.clientWidth))
  const source = touring ? $('#room') : canvas
  const out = document.createElement('canvas')
  out.width = source.width
  out.height = source.height
  const ctx = out.getContext('2d')
  ctx.fillStyle = '#f7fbff'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(source, 0, 0)
  const a = document.createElement('a')
  a.href = out.toDataURL()
  a.download = touring ? '牙医诊所.png' : '牙齿-' + s.view + '.png'
  a.click()
  render()
})
let caseIndex = 0,
  step = 0,
  playback,
  brushRadius = 0.9
const active = () => lessons[s.module]?.[caseIndex]
const caseName = (lesson) => (app.sites.front && lesson.front ? lesson.front : lesson.name)
function compare() {
  const before = $('#compare')
  const isBefore = before.getAttribute('aria-pressed') === 'true'
  stop()
  if (isBefore) {
    stage(step)
    return
  }
  on('#compare', true)
  s.effect = effectAt(s.module, caseIndex, 0, app.sites.paths.length)
  $('#mini').textContent =
    caseName(active()) + ' · ' + (s.module === 'disease' ? '健康对照' : '治疗前')
  $('#compare span').textContent = '返回当前阶段'
  $('#topic').textContent = active().stages[0][0]
  $('#description').textContent = active().stages[0][1]
  render()
}
function stop() {
  if (playback) {
    if (playback.attempt) {
      const [title, desc] = active().stages[step]
      $('#topic').textContent = title
      $('#description').textContent = desc
    }
    clearInterval(playback.interval)
    cancelAnimationFrame(playback.frame)
    if (playback.attempt || s.action?.automatic) {
      s.action = null
      s.effect = effectAt(s.module, caseIndex, step, app.sites.paths.length)
      render()
    }
  }
  playback = null
  if ($('#play')) $('#play').textContent = '播放'
}
function togglePlayback() {
  const button = $('#play')
  if (playback) {
    if (playback.interval) {
      stop()
      return
    }
    playback.paused = !playback.paused
    button.textContent = playback.paused ? '继续' : '暂停'
    if (!playback.paused) {
      playback.last = performance.now()
      playback.frame = requestAnimationFrame(animateTreatment)
    } else {
      cancelAnimationFrame(playback.frame)
      render()
    }
    return
  }
  if (step === active().stages.length - 1) stage(0)
  else stage(step)
  button.textContent = '暂停'
  if (s.module === 'procedure' && caseIndex < 2) {
    playback = { last: performance.now(), phase: -1, elapsed: 0 }
    playback.frame = requestAnimationFrame(animateTreatment)
  } else playback = { interval: setInterval(() => stage(step + 1), 2100) }
}
function animateTreatment(time) {
  const p = playback
  if (!p || p.paused) return
  const task = treatments[caseIndex].tasks[step]
  const channels = app.sites.paths.length
  if (p.phase !== step) {
    p.phase = step
    p.elapsed = -370
    if (s.view !== 'section' && s.view !== 'explode') {
      if (task.kind === 'canals') {
        switchView('xray')
        s.yaw = channels === 1 ? -0.2 : 0.86
        s.pitch = 0.11
      } else switchView(task.tool === 'crown' ? 'whole' : 'anatomy')
      s.zoom = task.tool === 'crown' ? 0.765 : 0.835
      s.pan = [0, 1.74]
    }
  }
  p.elapsed += Math.min(200, Math.max(0, time - p.last))
  p.last = time
  if (p.elapsed >= 0) {
    const frame = demoFrame(caseIndex, step, channels, p.elapsed)
    if (frame.done) {
      p.attempt = null
      s.action = null
      stage(step + 1)
      if (!playback) return
    } else {
      if (!p.attempt) {
        $('#topic').textContent = task.title
        $('#description').textContent = task.result
      }
      s.effect = frame.effect
      p.attempt = frame.attempt
      s.action = s.view === 'explode' ? null : frame.action
      $('#mini').textContent =
        task.title + '　' + (frame.action.slot + 1) + ' / ' + frame.attempt.values.length
      render()
    }
  }
  if (playback === p) p.frame = requestAnimationFrame(animateTreatment)
}
function stage(n) {
  const course = active()
  step = n
  const [title, desc] = course.stages[n]
  s.effect = effectAt(s.module, caseIndex, n, app.sites.paths.length)
  if ($('#compare')) {
    on('#compare', false)
    $('#compare').disabled = n === 0
    $('#compare span').textContent = s.module === 'disease' ? '对比健康牙' : '对比治疗前'
  }
  const count = course.stages.length
  $('#topic').textContent = title
  $('#description').textContent = desc
  if (!course.manual) {
    $('#count').textContent = n + 1 + ' / ' + count
    $('#back').disabled = n === 0
    $('#next').disabled = n === count - 1
    slider($('#timeline'), n)
    if (n === count - 1) stop()
  }
  $('#mini').textContent = course.manual
    ? '点击牙体去除 · 拖动旋转'
    : caseName(course) + '　' + (n + 1) + ' / ' + count + '　' + title
  render()
}
function changeCase(n) {
  stop()
  caseIndex = n
  const course = active()
  const manual = course.manual
  dragBur = false
  const procedure = s.module === 'procedure'
  switchView(
    manual || (!procedure && [1, 4, 5].includes(n)) || (procedure && n >= 3) ? 'whole' : 'anatomy',
  )
  if (manual) {
    s.pitch = 1.04
    s.yaw = -0.16
  }
  s.tags = false
  on('#tags', false)
  $('#lesson').innerHTML =
    '<div class="head"><span>' +
    svg(procedure ? 'Drill' : 'Activity') +
    (procedure ? '手术演示' : '病变演示') +
    '</span></div><div class="cases ' +
    (procedure ? 'operation' : 'condition') +
    '">' +
    lessons[s.module]
      .map(
        (item, i) =>
          '<button class="' +
          (caseIndex === i ? 'active' : '') +
          '" data-case="' +
          i +
          '">' +
          caseName(item) +
          '</button>',
      )
      .join('') +
    '</div><div class="line"><strong id="topic"></strong><output id="count"></output></div><p id="description"></p>' +
    (manual
      ? '<button id="dragBur" aria-pressed="false">连续牙钻</button><div class="line"><label for="radius">去除半径</label><output id="size"></output></div><input type="range" id="radius" min="3" max="18"><div class="steps"><button id="undo">撤销</button><button id="clear">清空</button></div>'
      : '<input type="range" aria-label="演示进度" id="timeline" min="0" max="' +
        (course.stages.length - 1) +
        '"><div class="steps"><button id="back">上一步</button><button class="primary" id="play">播放</button><button id="next">下一步</button></div>') +
    (!manual ? '<button id="compare">' + svg('ArrowLeftRight') + '<span></span></button>' : '') +
    '<small>仅展示形态变化，未模拟临床操作参数。</small>'
  if (!manual) click('#compare', compare)
  if (procedure && n < 2) {
    const start = document.createElement('button')
    start.id = 'startPractice'
    start.className = 'primary'
    start.innerHTML = svg('Drill') + '动手练习'
    start.onclick = () => practice.begin(n, playback?.attempt)
    $('#compare').after(start)
  }
  $('#lesson')
    .querySelectorAll('[data-case]')
    .forEach((b) => (b.onclick = () => changeCase(Number(b.dataset.case))))
  if (manual) {
    click('#dragBur', () => {
      dragBur = !dragBur
      on('#dragBur', dragBur)
      $('#dragBur').textContent = dragBur ? '关闭连续牙钻' : '连续牙钻'
      $('#description').textContent = dragBur
        ? '按住牙体拖动牙钻，抬起后可整笔撤销。关闭工具后可旋转观察。'
        : course.stages[0][1]
      $('#mini').textContent = dragBur ? '按住牙体拖动牙钻' : '点击牙体去除 · 拖动旋转'
    })
    const radius = $('#radius')
    const update = () => {
      slider(radius, brushRadius * 10)
      $('#size').textContent = brushRadius.toFixed(1) + ' 单位'
    }
    radius.oninput = () => {
      brushRadius = radius.value / 10
      update()
    }
    click('#undo', () => {
      app.cuts.undo()
      strokeStatus()
    })
    click('#clear', () => {
      app.cuts.clear()
      strokeStatus()
    })
    update()
  } else {
    $('#timeline').oninput = (e) => {
      stop()
      stage(Number(e.target.value))
    }
    click('#back', () => {
      stop()
      stage(step - 1)
    })
    click('#next', () => {
      stop()
      stage(step + 1)
    })
    click('#play', togglePlayback)
  }
  stage(manual || procedure ? 0 : Math.min(3, course.stages.length - 1))
  if (manual) strokeStatus()
}
function strokeStatus() {
  const n = app.cuts.count
  $('#count').textContent = n + ' 次'
  $('#undo').disabled = $('#clear').disabled = !n
  render()
}
const modules = [
  ['', '结构探索', 'BookOpen'],
  ['disease', '病变演示', 'Activity'],
  ['procedure', '手术演示', 'Drill'],
]
$('#modules').innerHTML = modules
  .map(
    ([mod, title, icon]) =>
      '<button data-module="' +
      mod +
      '" class="' +
      (mod ? '' : 'active') +
      '">' +
      svg(icon) +
      title +
      '</button>',
  )
  .join('')
async function enterModule(mod) {
  if (!app || busy) return
  practice.close()
  if (s.worn && mod) {
    if (!(await loadTooth('pearl'))) return
    toast('本演示使用 37 左下第二磨牙')
  }
  if (main.classList.contains('tour')) showRoom(false)
  stop()
  inspection.clear(true)
  s.module = mod
  $('#tags').title = mod ? '切换演示标注' : '切换结构标注'
  $('#tags').setAttribute('aria-label', $('#tags').title)
  s.effect = {}
  model.disabled = false
  model.querySelector('[value=scan]').disabled = !!mod
  $('#layers').hidden = !!mod
  $('#lesson').hidden = !mod
  $('#mini').hidden = !mod
  $('.left').classList.remove('expanded')
  $('#drawer').setAttribute('aria-label', mod ? '演示控制' : '组织图层')
  $('#modules')
    .querySelectorAll('button')
    .forEach((b) => b.classList.toggle('active', b.dataset.module === mod))
  if (mod) {
    changeCase(0)
    if (innerWidth <= 940) $('.left').classList.add('expanded')
  } else switchView(s.worn ? 'anatomy' : 'whole')
}
click('#modules', (e) => {
  const b = e.target.closest('button')
  if (b) enterModule(b.dataset.module)
})
let startPointer = null,
  stroke = null,
  dragBur = false
function endBrush() {
  if (!stroke) return
  stroke = null
  s.action = null
  render()
}
function applyBur(e) {
  if (!cam || !app || !s.effect?.manual || s.explode) return
  const { offsetX: x, offsetY: y } = e
  if (Math.hypot(x - stroke.x, y - stroke.y) < Math.max(3, brushRadius * cam.unit * 0.42)) return
  stroke.x = x
  stroke.y = y
  if (app.cuts.history.length >= 2000) {
    toast('已达到 2000 个采样点上限')
    endBrush()
    return
  }
  const point = app.pick(x, y)
  if (point) {
    const from = stroke.last
    const distance = from ? Math.hypot(...point.map((n, i) => n - from[i])) : 0
    const count =
      distance < brushRadius * 3.25 ? Math.max(1, Math.ceil(distance / (brushRadius * 0.57))) : 1
    for (let i = 1; i <= count && app.cuts.history.length < 2000; i++) {
      app.cuts.add(i === count ? point : mix(from, point, i / count), brushRadius, stroke.added)
      stroke.added = true
    }
    stroke.last = point
    s.action = {
      task: { tool: 'bur' },
      free: point,
      value: app.cuts.history.length * 0.019,
      overlay: true,
      down: true,
    }
  } else {
    stroke.last = null
    s.action = null
  }
  strokeStatus()
}
canvas.addEventListener('lostpointercapture', (e) => {
  if (stroke?.id === e.pointerId) endBrush()
})
canvas.addEventListener('pointerdown', (e) => {
  startPointer = e.isPrimary && e.button === 0 ? [e.x, e.y] : null
})
canvas.addEventListener('pointerup', (e) => {
  if (
    dragBur ||
    !s.effect?.manual ||
    !startPointer ||
    !app ||
    Math.hypot(e.x - startPointer[0], e.y - startPointer[1]) > 5
  )
    return
  if (s.explode > 0) {
    toast('请切回外观或剖切视图后去除')
    return
  }
  const pos = app.pick(e.offsetX, e.offsetY)
  if (app.cuts.history.length >= 2000) {
    toast('已达到单次演示的 2000 次上限')
    render()
    return
  }
  if (pos) {
    app.cuts.add(pos, brushRadius)
    strokeStatus()
  } else {
    toast('请点击牙齿表面')
    render()
  }
  startPointer = null
})

new ResizeObserver(() => render()).observe(viewport)
$('#model').disabled = true
sync()
engine(canvas, render)
  .then((instance) => {
    app = instance
    $('#archOpen').disabled = false
    try {
      room = clinic($('#room'))
    } catch (error) {
      console.warn('诊所背景未能初始化', error)
      main.classList.add('plain')
      $('#tour').disabled = true
    }
    draw()
    $('#loading').hidden = true
    $('#model').disabled = false
  })
  .catch((e) => {
    $('#loading').textContent = e.message
    console.error(e)
  })
