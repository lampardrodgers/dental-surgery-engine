import { canvasGesture, pinchFrame } from './gesture.js'
import { canalRow, connectStudio, stageLegend, statusLeader } from '../iOS/Renderer/bridge.js'
import { frameClock } from './pacing.js'
import { mobileControls } from './mobile.js'
import { inspector } from './inspector.js'
import { featureByName } from './features.js'
import { annotations, oralSplit } from './annotations.js'
import { makePlayer } from './player.js'
import { mix, canalPoint } from './sites.js'
import { createPractice } from './practice.js'
import { createAtlas } from './arch.js'
import { fdiCodes, info, glbUrl, modelKey, quadrants, landmarks } from './dentition.js'
import { clinic } from './clinic.js'
import { saveSession, readSession } from './session.js'
import { lessons, effectAt } from './cases.js'
import { camera, engine } from './engine.js'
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
  Ellipsis,
  MessageSquareText,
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
  Ellipsis,
  MessageSquareText,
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
const isIOS = import.meta.env.MODE === 'ios'
let studio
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
  gestureZoom,
  frame,
  timer,
  cam,
  busy = false
document.querySelectorAll('[data-icon]').forEach((el) => {
  el.prepend(createElement(icons[el.dataset.icon], { 'aria-hidden': 'true' }))
  if (el.title) el.setAttribute('aria-label', el.title)
})
const main = $('main')
const darkScheme = matchMedia('(prefers-color-scheme: dark)')
darkScheme.addEventListener?.('change', () => render())
let room,
  roomFailed = false,
  lights = true
function ensureRoom() {
  if (room || roomFailed) return room
  try {
    room = clinic($('#room'))
  } catch (error) {
    roomFailed = true
    console.warn('诊所背景未能初始化', error)
    main.classList.add('plain')
    $('#tour').disabled = true
  }
  return room
}
const showRoom = (active) => {
  if (!ensureRoom()) return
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
  if (!ensureRoom()) return
  lights = !lights
  room.toggleLight(lights)
  on('#roomLight', lights)
})
click('#roomReset', () => {
  if (ensureRoom()) room.reset()
})
click('#backToTooth', () => showRoom(false))
click('#plain', () => {
  main.classList.toggle('plain')
  showRoom(false)
  render()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && main.classList.contains('tour') && !dialog.open) showRoom(false)
})
function toast(text) {
  if (studio) return studio.notice(text)
  $('#toast').textContent = text
  $('#toast').classList.add('show')
  clearTimeout(timer)
  timer = setTimeout(() => $('#toast').classList.remove('show'), 2100)
}
let tagCache = {},
  oldLabels,
  splitLabels,
  snapTimer,
  anchorKey,
  snapped = new Map()
function updateLabels(refine = false) {
  clearTimeout(snapTimer)
  let text = '',
    splitPositions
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
  // Fold labels back into a key before the separated parts overlap.
  // A narrow stage must never substitute the natural tooth tissue list.
  const key = s.view !== 'explode' || (s.effect?.oral && s.explode <= 0.45)
  if (isIOS && s.tags && key && (s.module || w < 620)) {
    const items = s.module
      ? annotations(s, app.sites)
      : layers.map(([name, tone], i) => ({ name, tone, hidden: !s.opacity[i] }))
    text = stageLegend(items, w, h, !!s.module)
  } else if (s.tags && s.module && key) {
    const items = annotations(s, app.sites)
    const note = player.noteFrame
    // While a tool or camera moves keep the key together. Projected
    // labels are useful once still, when we can confirm that their tip
    // belongs to the visible material (a nerve can hide the pulp).
    const compact =
      note?.strip ||
      w < 720 ||
      h < 390 ||
      s.zoom > 1.3 ||
      practice.active ||
      player.inMotion ||
      s.action?.automatic ||
      cameraMoving ||
      s.rotate
    let points
    if (!compact && items.every((item) => item.point)) {
      const layout = JSON.stringify([
        s.module,
        s.tooth,
        s.view,
        s.effect,
        s.yaw,
        s.pitch,
        s.pan,
        s.zoom,
        s.opacity,
        s.normal,
        s.cut,
        s.framePadding,
        w,
        h,
      ])
      if (anchorKey !== layout) {
        snapped.clear()
        anchorKey = layout
      }
      points = items.map((item) => {
        const id = featureByName(item.name, s.effect)
        if (!snapped.has(id))
          snapped.set(id, app.locate(id, ...cam.project(item.point), cam.unit * 1.4))
        return { ...item, xy: snapped.get(id) }
      })
    }
    if (points?.every((item) => item.xy)) {
      const side = note?.flipped ? -1 : 1
      const end = note
        ? note.x + (note.flipped ? note.cw - 30 : 30)
        : Math.min(w - 174, w * 0.5 + cam.unit * (app.sites.profile.radii[0] + 0.82) + 42)
      points.sort((a, b) => a.xy[1] - b.xy[1])
      let last = note ? note.tagRow - 35 : 28
      for (const [
        i,
        {
          name,
          tone,
          xy: [x, y],
        },
      ] of points.entries()) {
        const row = clamp(y, last + 35, h - 45 - 35 * (points.length - i - 1))
        if (x >= 0 && x <= w && y >= 0 && y <= h)
          label(x, y, name, tone, side, side * (end - x), row - y)
        last = row
      }
    } else {
      const row = note ? note.strip : h < 390 || w < 620
      // Reserve one centered row for swatches on small screens. Fit the
      // measured label lengths, including the five-part implant section.
      const legendWidth = items.reduce((sum, { name }) => sum + name.length * 12 + 36, 0)
      const scale = row ? Math.min(1, (w - 8) / legendWidth) : 1
      let start = (w / scale - legendWidth) * 0.5
      for (const [i, { name, tone }] of items.entries()) {
        const x = row ? start + 11 : note ? note.x + 18 : w - 166
        const y = note ? note.tagRow + (row ? 0 : i * 30) : row ? h - 17 : 60 + i * 30
        start += name.length * 12 + 36
        text +=
          '<g transform="translate(0 ' +
          y +
          ') scale(' +
          scale +
          ') translate(0 ' +
          -y +
          ')"><rect x="' +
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
          '</text></g>'
      }
    }
  } else if (w < 620 && s.tags && !cam.compact && !s.effect?.oral) {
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
    // Moving a part should not replace its SVG label, hit target or highlight.
    // Keep positions out of the markup key so a pan only moves existing text.
    splitPositions = []
    const oral = oralSplit(s.effect)
    const font = oral && w < 620 ? clamp(Math.floor(cam.unit * s.explode * 3.6), 10, 13) : 13
    for (const [i, a] of [
      [0, -23.4],
      [1, -7.8],
      [3, 7.8],
      [2, 23.4],
    ]) {
      if (!s.opacity[i]) continue
      if (oral && !oral[i]) continue
      const [title, baseline] = oral
        ? oral[i]
        : [i === 3 && s.effect?.endo && s.effect.chamber >= 1 ? '髓腔与根管' : layers[i][0], -9]
      const [x, bottom] = cam.project(
        cam.compact
          ? [
              (i === 0 || i === 3 ? -8 : 8) * s.explode,
              (i < 2 ? 10 : -10) * s.explode + baseline - (oral && i === 0 ? s.explode * 4 : 0),
              0,
            ]
          : [a * s.explode, baseline - (oral && i === 0 ? s.explode * 5 : 0), 0],
      )
      const y = bottom + (oral ? 6 : 0)
      const visible = x >= -60 && x <= w + 60 && y >= -18 && y <= h + 18
      splitPositions.push(
        visible ? `translate(${x.toFixed(2)} ${y.toFixed(2)})` : 'translate(-90 -24)',
      )
      text +=
        '<text text-anchor="middle" font-size="' + font + '" fill="#536d93">' + title + '</text>'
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
      if (cachedLeftLimit === null) {
        cachedLeftLimit = Math.max(
          70,
          $('.left').getBoundingClientRect().right - canvas.getBoundingClientRect().left + 68,
        )
      }
      const leftLimit = cachedLeftLimit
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
      if (
        !refine &&
        !snapped.size &&
        !s.rotate &&
        !cameraMoving &&
        !pointers.size &&
        s.reveal < 0
      ) {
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
    const nodes = labels.querySelectorAll('text')
    splitLabels = splitPositions ? nodes : null
    {
      for (const text of nodes) {
        const id = s.module
          ? featureByName(text.textContent, s.effect)
          : layers.findIndex(([name]) => name === text.textContent)
        if (id < 0) continue
        // Swatches already share a scaled SVG group on compact layouts.
        const grouped = text.parentNode !== labels
        const g = grouped
          ? text.parentNode
          : document.createElementNS('http://www.w3.org/2000/svg', 'g')
        g.dataset.layer = id
        g.classList.toggle('inspecting', s.highlight === id)
        if (grouped) continue
        const elements = [text]
        let prev = text.previousElementSibling
        while (prev && ['circle', 'path', 'rect'].includes(prev.tagName)) {
          elements.unshift(prev)
          prev = prev.previousElementSibling
        }
        labels.insertBefore(g, elements[0])
        g.append(...elements)
      }
    }
  }
  if (splitPositions?.length) {
    splitLabels.forEach((node, i) => {
      if (node.getAttribute('transform') !== splitPositions[i])
        node.setAttribute('transform', splitPositions[i])
    })
  }
}
function stageGutter(w, h) {
  return w < 620 && s.view !== 'explode' ? clamp(68 - h * 0.08, 12, 44) : 0
}

// While the drawer tracks a finger, composite the existing tooth at the
// next orthographic scale. Resize the GPU buffers once the drawer settles.
// A new camera, material, or pick can still request a full frame at any time.
let presentedSize,
  pendingResize,
  cachedLeftLimit = null
function resizeStage() {
  cachedLeftLimit = null
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (
    !isIOS ||
    !app ||
    !cam ||
    !h ||
    w !== presentedSize?.w ||
    w >= 620 ||
    s.module ||
    s.rotate ||
    s.explode ||
    pointers.size ||
    main.classList.contains('tour')
  ) {
    render()
    return
  }
  const gutter = stageGutter(w, h)
  const next = camera({ ...s, framePadding: [0, 0, 0, gutter] }, w, h)
  const scale = next.unit / cam.unit
  const dy = (presentedSize.bottom * scale - gutter) * 0.5
  canvas.style.transform = `translateY(${dy}px) scale(${scale},${(scale * presentedSize.h) / h})`
  if (s.tags) updateLabels()
  clearTimeout(pendingResize)
  pendingResize = setTimeout(render, 90)
}
function draw() {
  frame = 0
  if (!app) return
  flushPinch()
  const exercise = practice.prepare()
  player.prepare(exercise, s.effect?.manual ? app.cuts.history.at(-1)?.[0] : null)
  if (isIOS) {
    clearTimeout(pendingResize)
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!s.module) s.framePadding = [0, 0, 0, stageGutter(w, h)]
    presentedSize = { w, h, bottom: s.framePadding?.[3] || 0 }
    if (canvas.style.transform) canvas.style.removeProperty('transform')
  }
  if (s.action?.automatic) s.action.overlay = s.view !== 'whole'
  s.darkBacking =
    isIOS && s.view === 'xray' && !main.classList.contains('plain') && darkScheme.matches
  const moving =
    player.inMotion ||
    !!(s.action?.down && !s.action.automatic) ||
    (motionPreviewEnabled() && (cameraMoving || s.rotate))
  cam = app.render(s, 0, moving, moving && pointers.size === 2)
  gestureZoom = s.zoom
  inspection.afterDraw()
  player.position(cam)
  practice.position(cam, player.noteFrame)
  const hideSparkles = !(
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
  const sparkles = $('#sparkles')
  if (sparkles.hidden !== hideSparkles) sparkles.hidden = hideSparkles
  if (!hideSparkles) {
    const uVal = cam.unit.toFixed(2) + 'px'
    if (viewport.style.getPropertyValue('--u') !== uVal) viewport.style.setProperty('--u', uVal)
  }
  const hideFloor =
    !!player.noteFrame ||
    s.zoom > 1.3 ||
    s.explode > 0 ||
    Math.abs(s.pan[0]) + Math.abs(s.pan[1]) > 1
  const floor = $('#floor')
  if (floor.hidden !== hideFloor) floor.hidden = hideFloor
  updateLabels()
  studio?.update()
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
    else {
      trackMotion()
      s.explode = range.value / 100
    }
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
  finishMotion()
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
    const idx = disease ? caseIndex : [4, 5, 6].includes(caseIndex) ? 7 : caseIndex === 3 ? 1 : 0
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
  if (s.module === 'procedure' && [5, 6].includes(caseIndex) && name !== 'explode') {
    // Allow space for the alveolar ridge below the tooth.
    s.zoom = 0.89
    s.pan = [0, -0.64]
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
    player.manualCamera()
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
async function selectModel(key) {
  stop()
  const savedStep = player.cursor
  if ((await loadTooth(key)) && s.module) {
    changeCase(caseIndex)
    stage(savedStep)
  }
}
model.onchange = () => selectModel(model.value)
click('#atlasClose', () => $('#atlas').close())
async function openAtlas() {
  if (busy || !app) return
  stop()
  $('#archOpen').disabled = true
  try {
    atlas ??= await createAtlas(
      async (code, mode) => {
        $('#atlas').close()
        $('.left').classList.remove('expanded')
        if (s.module) await enterModule('')
        await loadTooth(modelKey({ tooth: code }), mode)
      },
      (arch) => studio?.arch(arch),
    )
    atlas(s.tooth)
  } catch (err) {
    toast(err.message)
    console.error(err)
  } finally {
    $('#archOpen').disabled = false
  }
}
click('#archOpen', openAtlas)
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
  player.manualCamera()
  if (s.module && (s.view === 'whole' || s.view === 'anatomy')) {
    switchView(s.view)
    return
  }
  Object.assign(s, orientation(s.worn))
  s.rotate = false
  on('#orbit', false)
  render()
})
const mobile = isIOS ? { refresh() {} } : mobileControls(render)
click('#full', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    toast('请使用浏览器的全屏模式')
  }
})
const spinDue = frameClock()
let last = 0
function spin(t) {
  if (!s.rotate) return
  if (!spinDue(t)) {
    requestAnimationFrame(spin)
    return
  }
  s.yaw += Math.min(50, t - last) * 0.00041
  last = t
  render()
  requestAnimationFrame(spin)
}
click('#orbit', () => {
  player.manualCamera()
  inspection.clear()
  s.rotate = !s.rotate
  on('#orbit', s.rotate)
  if (s.rotate) {
    last = performance.now()
    requestAnimationFrame(spin)
  }
})
// A brief pause with fingers still down should also restore the sharp image.
// Camera gestures never change the model data, canvas size or capture quality.
let cameraMoving = false,
  settleCamera
function motionPreviewEnabled() {
  return (
    !!s.module || (isIOS && (s.view === 'anatomy' || s.view === 'explode' || s.view === 'xray'))
  )
}
function finishMotion() {
  if (!cameraMoving) return
  cameraMoving = false
  clearTimeout(settleCamera)
  render()
}
function trackMotion() {
  if (!motionPreviewEnabled()) return
  cameraMoving = true
  clearTimeout(settleCamera)
  settleCamera = setTimeout(finishMotion, 125)
}
function zoom(k) {
  trackMotion()
  player.manualCamera()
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
const pointers = canvasGesture()
const pinch = pinchFrame()
const canvasBounds = () => canvas.getBoundingClientRect()
function flushPinch() {
  if (cam) pinch.apply(s, (cam.unit * s.zoom) / (gestureZoom || s.zoom), canvasBounds)
}
canvas.onpointerdown = (e) => {
  if (s.rotate) render()
  s.rotate = false
  on('#orbit', false)
  canvas.setPointerCapture(e.pointerId)
  pointers.begin(e)
  if (pointers.size > 1) {
    endBrush()
    return
  }
  if (
    dragBur &&
    s.effect?.manual &&
    e.isPrimary &&
    e.button === 0 &&
    !e.shiftKey &&
    s.explode === 0
  ) {
    // Hold the first touch until it is a tap or a real stroke. A second
    // finger arriving for a pinch should not leave a hole in the tooth.
    stroke = { id: e.pointerId, added: false, origin: { offsetX: e.offsetX, offsetY: e.offsetY } }
  }
}
canvas.onpointermove = (e) => {
  const motion = pointers.move(e)
  if (!motion || !cam) return
  if (stroke?.id === e.pointerId) {
    if (stroke.origin) {
      const origin = stroke.origin
      stroke.origin = null
      applyBur(origin)
    }
    if (stroke) applyBur(e)
    return
  }
  player.manualCamera()
  trackMotion()
  const { dx, dy } = motion
  if (motion.pinch) {
    pinch.add(motion)
  } else if (e.buttons !== 1 || e.shiftKey) {
    s.pan[0] += dx / cam.unit
    s.pan[1] += dy / cam.unit
  } else {
    s.yaw -= dx * 0.008
    s.pitch = clamp(s.pitch + dy * 0.008, -1.57, 1.57)
  }
  render()
}
canvas.onpointerup = canvas.onpointercancel = (e) => {
  flushPinch()
  const tapped = pointers.end(e)
  finishMotion()
  if (stroke?.id === e.pointerId) {
    if (tapped && stroke.origin) applyBur(stroke.origin)
    endBrush()
  } else if (tapped && !dragBur && s.effect?.manual && app) {
    drillOnce(e)
  }
  render()
}
canvas.onkeydown = (e) => {
  const k = e.key
  if (k === 'Home') $('#reset').click()
  if (k === '+' || k === '=') zoom(1.15)
  if (k === '-') zoom(1 / 1.15)
  if (k.startsWith('Arrow')) {
    player.manualCamera()
    s.yaw += (k === 'ArrowLeft' ? 1 : k === 'ArrowRight' ? -1 : 0) * 0.1
    s.pitch = clamp(s.pitch + (k === 'ArrowUp' ? -0.1 : k === 'ArrowDown' ? 0.1 : 0), -1.57, 1.57)
    render()
  }
}
const player = makePlayer({
  s,
  statusLeader: isIOS ? statusLeader : null,
  sites: () => app.sites,
  render,
  slider,
  svg,
  begin: (i, attempt) => practice.begin(i, attempt, true),
})
const practice = createPractice({
  s,
  canalRow: isIOS ? canalRow : null,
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
    mobile.refresh()
  },
})
const dialog = $('dialog')
function modal(html) {
  player.pause()
  practice.halt()
  $('article').innerHTML = html
  dialog.showModal()
}
click('#close', () => dialog.close())
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
click('#about', () => {
  const touch = document.documentElement.classList.contains('handheld')
  const controls = touch
    ? '<p>在顶部选牙号或打开牙弓。单指拖动旋转，双指可同时缩放和平移。轻点组织固定高亮，再点一次或点空白处解除。</p>' +
      '<p>竖屏从底部上滑展开图层，或轻点「步骤」查看全部病例、操作进度和对比。横屏在侧栏选择。点右上角「…」可进入诊所、保存图片或导出模型。</p>'
    : '<p>在左上角打开全口牙弓或直接选牙。拖动旋转，滚轮缩放，右键或按住 Shift 拖动平移。触屏支持双指缩放和平移。</p>' +
      '<p>指向牙齿、标注或组织行查看位置。单击固定高亮，再点一次、点空白处或按 Esc 解除。点「诊所」可环视房间、开关检查灯或切换白底。</p>'
  modal(
    '<h2>探索全口恒牙</h2>' +
      controls +
      '<p>选择图层名称调节透明度，点瞄准图标单独查看。解剖视图沿根管开窗，剖切视图可查看平面截面。</p>' +
      '<p>手术演示可切换简化版和完整版。切换后会暂停并尽量对齐当前操作，直接切回可回到原位置。两版练习在本次使用中各自保留进度，导出时保存当前版本。</p>' +
      '<p>拖动演示进度条查看任意时刻，点「目录」跳至步骤开头，点数字看本步结果。橙色圆环指向病变，青绿色圆环跟随治疗位置。点对话框按钮可收起说明，标签按钮可切换组织和材料标注。</p>' +
      '<p>手动旋转、平移或缩放可接管镜头。点进度条旁的准星恢复跟随。六套治疗示例都可中途接手练习。拔牙后可以观察牙槽窝愈合。种植牙从已愈合的缺牙区开始，切到拆解视图可分别查看牙冠、基台、种植体与牙槽骨。操作时按住编号或光点，松手暂停。遇到观察步骤，查看模型和说明后点「确认并继续」。点「定位器械」回到操作视角。「导出模型」可保存进度。</p>' +
      (touch
        ? ''
        : '<p>键盘可用空格控制播放，聚焦进度条后用方向键微调，按住 Shift 加大步长。练习中按 Tab 选点，按 Enter 分次推进。</p>') +
      '<p>16 种原创牙型与镜像覆盖 32 个恒牙牙位，单牙统一牙冠朝上。比例和颜色经过艺术处理，智齿等存在多种变异。为便于观察，演示简化了速度与流程，仅供教学，不用于诊疗。</p>' +
      '<p>三根标本改编自 Vera Haponava（2026）的显微 CT 样例。牙骨质、血管、神经为示意。尺寸未经临床标定。</p><a href="https://doi.org/10.7488/ds/8085" target="_blank" rel="noopener">原始资料 · CC BY 4.0</a>',
  )
})
function currentSession() {
  return saveSession(s, caseIndex, player.cursor, brushRadius, app.cuts.history, practice.attempt)
}
async function restoreSession(text) {
  const session = readSession(text)
  const { state, module, edits } = session
  if (state.worn && module) throw Error('显微 CT 标本仅支持结构探索')
  practice.close()
  stop()
  if (modelKey(state) !== modelKey(s)) {
    if (!(await loadTooth(modelKey(state)))) throw Error('模型载入失败')
  }
  app.cuts.restore(edits)
  brushRadius = session.brushRadius
  player.restoreEdition(state.edition)
  await enterModule(module)
  if (module) {
    changeCase(session.caseIndex)
    stage(session.step)
    player.manualCamera()
  }
  Object.assign(s, state)
  if (session.attempt) practice.begin(session.caseIndex, session.attempt)
  $('.left').classList.remove('expanded')
  sync()
}
click('#download', () => {
  modal(
    '<h2>模型与演示</h2><div class="steps"><button class="primary" id="saveCase">保存当前演示</button><button id="loadCase">载入演示</button></div><input id="importFile" type="file" accept=".json" hidden><p>演示文件记录牙位、视角、图层、时间轴位置、练习进度和自由去除历史，可在本工作台继续演示。</p><h3>彩色模型 · GLB</h3><p>以下是预制版本，可导入 Blender。不会写入当前演示效果。</p>' +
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
    const body = currentSession()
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
      await restoreSession(await file.text())
      toast('已载入演示')
    } catch (err) {
      toast('无法载入，请选择牙齿实验室导出的演示文件')
    }
  }
})
function captureImage() {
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
  const data = out.toDataURL()
  render()
  return data
}
click('#shot', () => {
  if (!app) return
  const touring = main.classList.contains('tour')
  const a = document.createElement('a')
  a.href = captureImage()
  a.download = touring ? '牙医诊所.png' : '牙齿-' + s.view + '.png'
  a.click()
})
let caseIndex = 0,
  brushRadius = 0.9
const active = () => lessons[s.module]?.[caseIndex]
const caseName = (lesson) => (app.sites.front && lesson.front ? lesson.front : lesson.name)
function stop() {
  player.pause()
}
function stage(n) {
  player.seek(n)
}
function changeCase(n) {
  player.close()
  caseIndex = n
  const course = active()
  const manual = course.manual
  dragBur = false
  const procedure = s.module === 'procedure'
  switchView(
    manual || (!procedure && [1, 5].includes(n)) || (procedure && n >= 3) ? 'whole' : 'anatomy',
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
      : '')
  $('#lesson').classList.toggle('timeline', !manual)
  $('#lesson').classList.toggle('playing', false)
  player.bind(n, caseName(course), true)
  $('#lesson')
    .querySelectorAll('[data-case]')
    .forEach((b) => (b.onclick = () => changeCase(Number(b.dataset.case))))
  mobile.refresh(true)
  if (manual) {
    click('#dragBur', () => {
      dragBur = !dragBur
      on('#dragBur', dragBur)
      $('#dragBur').textContent = dragBur ? '关闭连续牙钻' : '连续牙钻'
      $('#description').textContent = dragBur
        ? '按住牙体拖动牙钻，抬起后可整笔撤销。关闭工具后可旋转观察。'
        : course.stages[0][1]
      render()
    })
    const radius = $('#radius')
    const update = () => {
      slider(radius, brushRadius * 10)
      $('#size').textContent = brushRadius.toFixed(1) + ' 单位'
    }
    radius.oninput = () => {
      brushRadius = radius.value / 10
      update()
      render()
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
    $('#topic').textContent = course.stages[0][0]
    $('#description').textContent = course.stages[0][1]
    s.effect = effectAt(s.module, caseIndex, 0)
    strokeStatus()
  }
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
  player.close()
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
  if (mod) changeCase(0)
  else switchView(s.worn ? 'anatomy' : 'whole')
  mobile.refresh()
}
click('#modules', (e) => {
  const b = e.target.closest('button')
  if (b) enterModule(b.dataset.module)
})
let stroke = null,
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
  flushPinch()
  pointers.end(e)
  if (!pointers.size) finishMotion()
  if (stroke?.id === e.pointerId) endBrush()
})
function drillOnce(e) {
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
}

new ResizeObserver(resizeStage).observe(viewport)
$('#model').disabled = true
sync()
engine(canvas, render, isIOS)
  .then((instance) => {
    app = instance
    $('#archOpen').disabled = false
    draw()
    $('#loading').hidden = true
    $('#model').disabled = false
    if (isIOS) {
      studio = connectStudio({
        s,
        app,
        player,
        practice,
        captureImage,
        currentSession,
        restoreSession,
        openAtlas,
        selectModel,
        switchView,
        enterModule,
        changeCase,
        showRoom,
        render,
        endBrush,
        get settings() {
          return { caseIndex, brushRadius, dragBur, lights, clinic: !roomFailed, busy }
        },
      })
    }
    requestAnimationFrame(() => {
      ensureRoom()
      if (roomFailed) studio?.update(true)
    })
  })
  .catch((e) => {
    if (isIOS) window.webkit.messageHandlers.studio.postMessage({ type: 'error', value: e.message })
    $('#loading').textContent = e.message
    console.error(e)
  })
