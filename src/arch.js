import { canvasGesture } from './gesture.js'
import * as T from 'three'
import { group, lighting, v } from './shapes.js'
import { fdiCodes, info, toothFeatures } from './dentition.js'
import { readVolume } from './volume.js'
import { clamp } from './state.js'
import layout from './arch-layout.json' with { type: 'json' }

// Each preview uses the same surface as its volume, reduced for drawing 32 at once.
export function meshes(data) {
  const geometries = new Map()
  const words = new Uint16Array(data.buffer, data.byteOffset, data.length / 2)
  let i = 0
  while (i < words.length) {
    const type = words[i++],
      points = words[i++],
      indices = words[i++]
    if (!points || !indices || indices % 3 || i + points * 3 + indices > words.length)
      throw Error('牙弓数据不完整')
    const p = new Int16Array(data.buffer, data.byteOffset + i * 2, points * 3)
    const geometry = new T.BufferGeometry()
    geometry.setAttribute(
      'position',
      new T.BufferAttribute(
        Float32Array.from(p, (x) => x / 2048),
        3,
      ),
    )
    i += points * 3
    geometry.setIndex(new T.BufferAttribute(words.slice(i, i + indices), 1))
    i += indices
    geometry.computeVertexNormals()
    geometries.set(type, geometry)
  }
  return geometries
}

// Rounded anterior curve with nearly straight posterior segments.
function track(length, { radius, front, bend }) {
  const a = Math.min(Math.abs(length) / radius, bend)
  const b = Math.max(0, Math.abs(length) - radius * a)
  const side = Math.sign(length)
  return {
    x: side * (radius * Math.sin(a) + b * Math.cos(a)),
    z: radius * (Math.cos(a) - 1) - b * Math.sin(a) + front,
    angle: side * a,
  }
}
function gingiva(profile) {
  const { end: total, seats } = profile
  const positions = [],
    faces = []
  const n = 268,
    sides = 56
  for (let i = 0; i <= n; i++) {
    const l = ((2 * i) / n - 1) * (total + 4.4)
    const { x, z, angle } = track(l, profile)
    const u = Math.abs(l)
    const posterior = clamp((u - 16) / 23, 0, 1)
    const fade = Math.sqrt(Math.max(0.0001, 1 - Math.max(0, (u - total + 1.2) / 5.6) ** 2))
    // The cervical margin follows the actual tooth centers. Scallop only
    // the rim. A broader, deeper rounded base encloses the curved apices.
    const nearest = seats.reduce((a, b) => (Math.abs(a.at - u) < Math.abs(b.at - u) ? a : b))
    const crown = Math.exp(-((u - nearest.at) ** 2) / 6.8)
    const papilla = 0.28 * (1 - crown) * (1 - posterior)
    const top =
      -4.95 - 0.72 * posterior - 0.57 * crown + papilla + 0.41 * Math.exp(-((u - 23) ** 2) / 17)
    const bottom = -20.04 + 1.19 * posterior
    const middle = (top + bottom) * 0.5
    const width = 4.45 + 2.35 * posterior
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * 2 * Math.PI
      const q = Math.cos(a)
      const f = q * width * fade
      const shape =
        j <= sides / 2
          ? Math.pow(Math.max(0, 1 - Math.abs(q) ** 3.2), 1 / 3.2)
          : -Math.pow(Math.max(0, 1 - q ** 4), 0.25)
      const h = middle + shape * (top - bottom) * 0.5 * fade
      positions.push(x + Math.sin(angle) * f, h, z + Math.cos(angle) * f)
      if (i < n) {
        const a = i * sides + j,
          b = i * sides + ((j + 1) % sides)
        faces.push(a, a + sides, b, b, a + sides, b + sides)
      }
    }
  }
  for (let j = 1; j < sides - 1; j++) {
    faces.push(0, j, j + 1, n * sides, n * sides + j + 1, n * sides + j)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}
export function buildArches(scene, geometry) {
  const root = group(scene)
  const anchors = new Map()
  const material = (color, roughness = 0.36) =>
    new T.MeshStandardMaterial({ color, roughness, side: T.DoubleSide })
  const ivory = material(0xfffafa)
  const glow = material(0xffcf6e),
    selected = material(0x52caff),
    pink = material(0xf787a3, 0.54)
  const all = [],
    arches = []
  for (const upper of [true, false]) {
    const jaw = group(root)
    jaw.name = upper ? 'UpperArch' : 'LowerArch'
    const profile = upper ? layout.upper : layout.lower
    for (let j = 1; j <= 8; j++) {
      const { at, y, scale } = profile.seats[j - 1]
      for (const side of [-1, 1]) {
        const code = (upper ? (side === 1 ? 20 : 10) : side === 1 ? 30 : 40) + j
        const form = info(code)
        const tooth = new T.Mesh(geometry.get(form.type), ivory)
        const { x, z, angle } = track(side * at, profile)
        tooth.position.set(x, y, z)
        tooth.rotation.y = angle
        tooth.scale.set((upper ? -1 : 1) * form.sign * scale[0], scale[1], scale[2])
        tooth.name = 'FDI_' + code
        jaw.add(tooth)
        tooth.userData.code = code
        all.push(tooth)
        anchors.set(code, v(x + Math.sin(angle) * 10.65, -6.5, z + Math.cos(angle) * 10.65))
      }
    }
    const gums = new T.Mesh(gingiva(profile), pink)
    gums.name = upper ? 'Gingiva_Upper' : 'Gingiva_Lower'
    jaw.add(gums)
    arches.push({ jaw, upper, gums })
  }

  return { root, anchors, all, arches, ivory, selected, glow }
}
export function pose(jaw, upper, a, both) {
  jaw.rotation.set((upper ? -1 : 1) * a, 0, 0)
  jaw.scale.y = upper ? -1 : 1
  // The fitted seats set clearance at zero. Place the hinge behind the
  // last molars so opening cannot close the back of the arch.
  jaw.position.y = both ? (upper ? 1 : -1) * 30.5 * Math.sin(a) : 0
}
const $ = (s) => document.querySelector(s)
const dialog = () => $('#atlas')
export async function createAtlas(openTooth, onChange = () => {}) {
  const geometry = meshes(await readVolume('arch'))
  const canvas = $('#dentition')
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  const scene = new T.Scene()
  lighting(scene)
  const lens = new T.OrthographicCamera(-50, 50, 50, -50, 0.1, 500)
  lens.position.set(0, 0, 205)
  const { root, anchors, all, arches, ivory, selected, glow } = buildArches(scene, geometry)
  let current = 37,
    hover = null,
    mode = 'both',
    zoom = 1,
    xAngle = 0,
    yAngle = 0,
    showNumbers = true,
    showGums = true
  const marks = new Map()
  for (const [code, anchor] of anchors) {
    const form = info(code)
    const label = document.createElement('button')
    label.textContent = code
    label.dataset.number = code
    label.title = form.name
    label.setAttribute('aria-label', code + ' ' + form.name)
    label.onclick = () => select(code)
    $('#numbers').append(label)
    marks.set(code, { label, anchor, code })
  }
  const scratch = new T.Vector3()
  let labelWidth = 0,
    previousWidth,
    previousHeight
  let drawing = false
  function draw() {
    drawing = false
    if (!dialog().open) return
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    if (width < 1 || height < 1) return
    const ratio = Math.min(
      3,
      Math.max(1, devicePixelRatio),
      Math.max(1, Math.sqrt(8000000 / (width * height))),
    )
    const bw = Math.round(width * ratio),
      bh = Math.round(height * ratio)
    if (canvas.width !== bw || canvas.height !== bh) {
      renderer.setSize(bw, bh, false)
    }
    if (!labelWidth || canvas.width !== previousWidth || canvas.height !== previousHeight) {
      labelWidth = parseFloat(getComputedStyle(marks.get(11).label).width) || 24
      previousWidth = canvas.width
      previousHeight = canvas.height
    }
    const a = mode === 'both' ? (Number($('#jawAngle').value) * Math.PI) / 180 : Math.PI * 0.5
    const extent = mode === 'both' ? 8 + 136 * Math.sin(a) + 40 * Math.cos(a) : 82
    const unit = Math.min(height / (extent + 2), width / 96) * zoom
    lens.left = -width / (2 * unit)
    lens.right = -lens.left
    lens.top = height / (2 * unit)
    lens.bottom = -lens.top
    lens.updateProjectionMatrix()
    root.rotation.set(xAngle, yAngle, 0, 'YXZ')
    for (const { jaw, upper, gums } of arches) {
      jaw.visible = mode === 'both' || upper === (mode === 'upper')
      gums.visible = showGums
      // Rotate the upper arch without changing its facial direction or patient side.
      pose(jaw, upper, a, mode === 'both')
    }
    for (const obj of all) {
      const n = obj.userData.code
      obj.material = current === n ? selected : hover === n ? glow : ivory
    }
    renderer.render(scene, lens)
    onChange({ current, mode, showNumbers, showGums, angle: Number($('#jawAngle').value) })
    // At closure the rear teeth project almost onto each other. Spread
    // adjacent numbers a short distance, then give the selected and near
    // teeth priority where there is no space left for another label.
    const placed = []
    for (const obj of all) {
      const mark = marks.get(obj.userData.code)
      const pos = scratch.copy(mark.anchor).applyMatrix4(obj.parent.matrixWorld).project(lens)
      const visible =
        showNumbers && obj.parent.visible && Math.abs(pos.x) < 1 && Math.abs(pos.y) < 1
      if (!visible) {
        mark.label.hidden = true
        continue
      }
      mark.x = mark.px = (pos.x + 1) * width * 0.5
      mark.y = mark.py = (1 - pos.y) * height * 0.5
      mark.order = mark.code === current ? -2 : pos.z
      placed.push(mark)
    }
    const pad = labelWidth * 0.5 + 2
    const d = 2 * pad
    for (let pass = 0; pass < 18; pass++) {
      let overlaps = false
      for (let i = 0; i < placed.length; i++) {
        const a = placed[i]
        for (let j = 0; j < i; j++) {
          const b = placed[j]
          const dx = a.x - b.x,
            dy = a.y - b.y
          if (Math.abs(dx) >= d || Math.abs(dy) >= d) continue
          overlaps = true
          const axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
          const delta = a[axis] - b[axis] || 0.0001
          const initial = axis === 'x' ? a.px - b.px : a.py - b.py
          const move = (Math.sign(initial || delta) * d - delta) * 0.5
          a[axis] += move
          b[axis] -= move
        }
        a.x = clamp(a.x, Math.max(pad, a.px - 1.25 * d), Math.min(width - pad, a.px + 1.25 * d))
        a.y = clamp(a.y, Math.max(pad, a.py - d), Math.min(height - pad, a.py + d))
      }
      if (!overlaps) break
    }
    const visible = []
    for (const mark of placed.sort((a, b) => a.order - b.order)) {
      const { label, code, x, y } = mark
      const hide = visible.some(
        (b) => Math.abs(x - b.x) < labelWidth + 1 && Math.abs(y - b.y) < labelWidth,
      )
      if (label.hidden !== hide) label.hidden = hide
      if (hide) continue
      visible.push(mark)
      const left = x.toFixed(2) + 'px',
        top = y.toFixed(2) + 'px'
      if (label.style.left !== left) label.style.left = left
      if (label.style.top !== top) label.style.top = top
      label.classList.toggle('active', current === code)
    }
  }
  function update() {
    if (!drawing) {
      drawing = true
      requestAnimationFrame(draw)
    }
  }
  function select(code) {
    const d = info(code)
    marks.get(current).label.removeAttribute('aria-current')
    current = code
    marks.get(current).label.setAttribute('aria-current', 'true')
    $('#toothID').textContent = d.code
    $('#toothName').textContent = d.name
    $('#toothDetail').textContent = d.description
    $('#toothSpec').textContent = toothFeatures(d).join('　·　')
    $('#toothNote').textContent =
      d.index === 8
        ? '智齿个体差异大，此处仅展示一种形态。'
        : '用患者自身左右标记。牙根和根管为代表性示例。'
    document
      .querySelectorAll('[data-fdi]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.fdi === String(code)))
    update()
  }
  function reset() {
    zoom = 1
    xAngle = yAngle = 0
    update()
  }
  function setMode(next) {
    if (next !== 'both' && (next === 'upper') !== current < 30) {
      const q = Math.floor(current / 10)
      select((5 - q) * 10 + (current % 10))
    }
    mode = next
    $('#jawRange').hidden = mode !== 'both'
    document
      .querySelectorAll('[data-arch]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.arch === mode))
    reset()
  }
  for (const button of document.querySelectorAll('[data-arch]'))
    button.onclick = () => setMode(button.dataset.arch)
  $('#jawAngle').oninput = update
  $('#gum').onclick = () => {
    $('#gum').setAttribute('aria-pressed', (showGums = !showGums))
    update()
  }
  $('#ids').onclick = () => {
    $('#ids').setAttribute('aria-pressed', (showNumbers = !showNumbers))
    update()
  }
  $('#archReset').onclick = () => {
    $('#jawAngle').value = '40'
    reset()
  }
  const ray = new T.Raycaster()
  function hit(e) {
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      {
        x: ((e.clientX - rect.x) / rect.width) * 2 - 1,
        y: 1 - ((e.clientY - rect.y) / rect.height) * 2,
      },
      lens,
    )
    return ray.intersectObjects(
      all.filter((m) => m.parent.visible),
      false,
    )[0]?.object.userData.code
  }
  const pointers = canvasGesture()
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.begin(e)
  }
  canvas.onpointermove = (e) => {
    if (pointers.size) {
      const motion = pointers.move(e)
      if (!motion) return
      const { dx, dy, pinch } = motion
      if (pinch) zoom = clamp(zoom * pinch.scale, 0.57, 2.95)
      else {
        yAngle += dx * 0.009
        xAngle = clamp(xAngle + dy * 0.009, -1.48, 1.48)
      }
      update()
    } else if (e.pointerType !== 'touch') {
      const over = hit(e)
      if (over !== hover) {
        hover = over
        canvas.style.cursor = hover ? 'pointer' : 'grab'
        update()
      }
    }
  }
  canvas.onpointerleave = () => {
    hover = null
    update()
  }
  canvas.onpointercancel = canvas.onlostpointercapture = (e) => pointers.end(e)
  canvas.onpointerup = (e) => {
    if (!pointers.end(e)) return
    const code = hit(e)
    if (code) select(code)
  }
  canvas.ondblclick = (e) => {
    const n = hit(e)
    if (n) {
      select(n)
      openTooth(n, 'whole')
    }
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom = clamp(zoom * Math.exp(-0.0015 * e.deltaY), 0.57, 2.95)
    update()
  }
  $('#goTooth').onclick = () => openTooth(current, 'whole')
  $('#goAnatomy').onclick = () => openTooth(current, 'anatomy')
  for (const [i, zone] of [1, 2, 4, 3].entries()) {
    const row = document.createElement('div')
    for (const n of fdiCodes.filter((n) => Math.floor(n / 10) === zone)) {
      const b = document.createElement('button')
      b.textContent = n
      b.dataset.fdi = n
      b.title = info(n).name
      b.setAttribute('aria-label', n + ' ' + info(n).name)
      b.onclick = () => {
        const target = n < 30 ? 'upper' : 'lower'
        if (mode !== 'both' && mode !== target) setMode(target)
        select(n)
      }
      if (i % 2) row.append(b)
      else row.prepend(b)
    }
    $('#dentalChart').append(row)
  }
  new ResizeObserver(update).observe(canvas)
  return (code) => {
    if (!dialog().open) dialog().showModal()
    select(code)
    setMode('both')
  }
}
