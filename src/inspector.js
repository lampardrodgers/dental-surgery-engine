import { describeFeature, instrumentID } from './features.js'
import { layers, clamp, setSolo } from './state.js'

const $ = (s) => document.querySelector(s)

// Hover is temporary. A selection is explicit and survives leaving the canvas.
// Neither changes saved opacity nor switches the user to a different view.
export function inspector({ s, canvas, app, render, svg, slider, switchView }) {
  const list = $('#list'),
    labels = $('#labels'),
    tip = $('#tissueTip'),
    panel = $('#details')
  const previous = s.opacity.slice()
  let hovered = -1,
    source = '',
    pointer = 0,
    pending = 0,
    press = null,
    dragged = false
  const allowed = () =>
    app() &&
    !(s.module && (s.effect?.manual || $('main.working'))) &&
    !s.rotate &&
    !document.querySelector('main.tour, dialog[open], #loading:not([hidden])')
  const entries = layers.map(([name, tone], i) => {
    const row = document.createElement('div')
    row.className = 'row'
    row.dataset.layer = i
    row.style.setProperty('--tone', tone)
    row.innerHTML =
      '<button class="tissue" data-pick="' +
      i +
      '"><i></i>' +
      name +
      '</button>' +
      '<button title="单独查看' +
      name +
      '" data-solo="' +
      i +
      '">' +
      svg('Focus') +
      '</button>' +
      '<button data-eye="' +
      i +
      '"></button>'
    list.append(row)
    return row
  })
  panel.innerHTML =
    '<div class="line"><span></span><output></output></div><input aria-label="透明度" type="range" min="0" max="100"><p></p>'
  const input = panel.querySelector('input')
  function describe() {
    const id = !s.module && hovered >= 0 ? hovered : s.selected
    const [name, tone, desc] = layers[id]
    const percent = Math.round(100 - 100 * s.opacity[id])
    panel.dataset.layer = id
    panel.style.setProperty('--tone', tone)
    panel.classList.toggle('inspecting', s.highlight >= 0)
    panel.querySelector('.line span').textContent = name + '透明度'
    panel.querySelector('output').textContent = percent + '%'
    input.setAttribute('aria-label', name + '透明度')
    slider(input, percent)
    panel.querySelector('p').textContent = desc
  }
  function mark() {
    const id = s.module ? -1 : hovered >= 0 ? hovered : s.pinned
    s.highlight = s.module ? hovered : s.opacity[id] > 0 ? id : -1
    $('#lesson').classList.toggle('pointing', !!s.module && hovered >= 7)
    $('#lesson').classList.toggle('instrument', !!s.module && hovered === instrumentID)
    s.reveal = s.module ? -1 : source === 'row' || source === 'label' ? hovered : s.pinned
    for (const [i, row] of entries.entries()) {
      row.classList.toggle('inspecting', id === i)
      row.classList.toggle('selected', id < 0 && s.selected === i)
      row.querySelector('[data-pick]').setAttribute('aria-pressed', String(s.pinned === i))
    }
    for (const label of labels.querySelectorAll('[data-layer]')) {
      label.classList.toggle('inspecting', +label.dataset.layer === s.highlight)
    }
    describe()
  }
  function refresh() {
    entries.forEach((row, i) => {
      const eye = row.querySelector('[data-eye]'),
        solo = row.querySelector('[data-solo]')
      const visible = !!s.opacity[i]
      row.classList.toggle('off', !visible)
      if (eye.dataset.visible !== String(visible)) {
        eye.dataset.visible = visible
        eye.innerHTML = svg(visible ? 'Eye' : 'EyeOff')
        eye.title = (visible ? '隐藏' : '显示') + layers[i][0]
        eye.setAttribute('aria-label', eye.title)
      }
      solo.setAttribute('aria-pressed', String(s.solo === i))
      solo.setAttribute('aria-label', solo.title)
    })
    mark()
  }
  function preview(id = -1, from = '') {
    if (id < 0) from = ''
    if (from !== 'model') tip.hidden = true
    if (id === hovered && from === source) return
    hovered = id
    source = from
    mark()
    render()
  }
  function clear(resetPin = false) {
    cancelAnimationFrame(pending)
    pending = 0
    if (resetPin) s.pinned = -1
    tip.hidden = true
    hovered = -1
    source = ''
    mark()
    render()
  }
  function select(id) {
    if (id < 0) {
      clear(true)
      return
    }
    if (s.solo >= 0 && s.solo !== id) setSolo(s, s.solo)
    if (s.opacity[id] === 0) s.opacity[id] = previous[id] || 1
    s.pinned = s.pinned === id ? -1 : id
    s.selected = id
    if (s.pinned === -1) {
      hovered = -1
      source = ''
      tip.hidden = true
    }
    refresh()
    render()
  }
  function showTip(x, y, id) {
    const task = s.action?.task
    const spec =
      id === instrumentID
        ? task
          ? [task.device, '#26b9dc', task.title + ' · ' + task.material + '。' + task.result]
          : null
        : describeFeature(id, s.effect)
    if (!spec) {
      tip.hidden = true
      return
    }
    const [name, tone, info] = spec
    if (
      tip.dataset.layer !== String(id) ||
      tip.querySelector('b').textContent !== name ||
      tip.querySelector('span').textContent !== info
    ) {
      tip.style.setProperty('--tone', tone)
      tip.dataset.layer = id
      tip.querySelector('b').textContent = name
      tip.querySelector('span').textContent = info
    }
    tip.hidden = false
    const w = tip.offsetWidth,
      h = tip.offsetHeight
    const left = x + w + 32 < innerWidth ? x + 20 : x - w - 20
    const top = y + h + 28 < innerHeight ? y + 17 : y - h - 17
    tip.style.transform =
      'translate3d(' +
      clamp(left, 9, innerWidth - w - 9) +
      'px,' +
      clamp(top, 9, innerHeight - h - 9) +
      'px,0)'
  }
  const hit = (e) => {
    const bounds = canvas.getBoundingClientRect()
    return app().identify(e.clientX - bounds.left, e.clientY - bounds.top)
  }
  canvas.addEventListener('pointermove', (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) dragged = true
    if (e.buttons || e.pointerType === 'touch' || !allowed()) return
    pointer = e
    if (pending) return
    pending = requestAnimationFrame(() => {
      pending = 0
      if (!allowed() || press) return
      const id = hit(pointer)
      preview(id, 'model')
      if (id >= 0) showTip(pointer.clientX, pointer.clientY, id)
    })
  })
  canvas.addEventListener('pointerleave', () => {
    if (source === 'model') clear()
  })
  canvas.addEventListener('pointerdown', (e) => {
    if (!allowed()) return
    cancelAnimationFrame(pending)
    pending = 0
    if (!e.isPrimary) {
      dragged = true
      return
    }
    if (e.button === 0 && !e.shiftKey) {
      press = { x: e.clientX, y: e.clientY, id: e.pointerId }
      dragged = false
    }
    preview()
  })
  canvas.addEventListener('pointerup', (e) => {
    if (!press || press.id !== e.pointerId) return
    const still = Math.hypot(e.clientX - press.x, e.clientY - press.y) <= 4
    press = null
    if (!dragged && still && allowed()) {
      const id = hit(e)
      if (s.module) {
        pointer = e
        preview(id, 'model')
        if (id >= 0) showTip(e.clientX, e.clientY, id)
        return
      }
      select(id)
      if (e.pointerType === 'touch' && id >= 0 && s.pinned >= 0) showTip(e.clientX, e.clientY, id)
    }
  })
  canvas.addEventListener('pointercancel', () => {
    press = null
  })
  canvas.addEventListener(
    'wheel',
    () => {
      if (source === 'model') clear()
    },
    { passive: true },
  )
  function hook(el, from) {
    function focus(e) {
      const item = e.target.closest('[data-layer]')
      if (!item || (s.module && !allowed()) || e.pointerType === 'touch') return
      cancelAnimationFrame(pending)
      pending = 0
      preview(+item.dataset.layer, from)
      if (s.module && from === 'label') showTip(e.clientX, e.clientY, +item.dataset.layer)
    }
    el.addEventListener('pointerover', focus)
    el.addEventListener('pointerleave', () => {
      if (source === from) preview()
    })
    el.addEventListener('focusin', (e) => {
      if (e.target.matches(':focus-visible')) focus(e)
    })
    el.addEventListener('focusout', (e) => {
      if (!el.contains(e.relatedTarget) && source === from) preview()
    })
  }
  hook(list, 'row')
  hook(labels, 'label')
  labels.addEventListener('click', (e) => {
    const layer = e.target.closest('[data-layer]')
    if (!layer) return
    if (!s.module) select(+layer.dataset.layer)
    else if (allowed()) {
      const id = +layer.dataset.layer
      preview(id, 'label')
      showTip(e.clientX, e.clientY, id)
    }
  })
  list.addEventListener('click', (e) => {
    const row = e.target.closest('[data-layer]')
    if (!row) return
    const id = +row.dataset.layer
    const data = e.target.closest('button')?.dataset || {}
    if (data.eye === undefined && data.solo === undefined) {
      select(id)
      return
    }
    s.selected = id
    s.pinned = -1
    if (data.eye !== undefined) {
      s.solo = -1
      if (s.opacity[id] > 0) {
        previous[id] = s.opacity[id]
        s.opacity[id] = 0
      } else s.opacity[id] = previous[id] || 1
    } else {
      if (s.explode > 0) switchView('whole')
      setSolo(s, id)
    }
    refresh()
    render()
  })
  input.oninput = () => {
    s.opacity[s.selected] = 1 - input.value / 100
    s.solo = -1
    if (!s.opacity[s.selected]) s.pinned = -1
    refresh()
    render()
  }
  $('#all').onclick = () => {
    s.opacity = [1, 1, 1, 0.78, 1, 1, 1]
    s.solo = -1
    clear(true)
    refresh()
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('dialog[open]') && !$('main.tour')) clear(true)
  })
  window.addEventListener('blur', () => {
    press = null
    clear()
  })
  // A rolling demonstration can change the material under a stationary
  // pointer. Only recheck an active hit; never read back on the idle path.
  let lastCheck = 0
  function afterDraw() {
    if (!s.module || hovered < 0) return
    if (!allowed()) {
      clear()
      return
    }
    if (source !== 'model' || !pointer || pending || press) return
    const now = performance.now()
    if (now - lastCheck < 100 && $('#lesson').classList.contains('playing')) return
    lastCheck = now
    const id = hit(pointer)
    if (id !== hovered) preview(id, 'model')
    if (id >= 0) showTip(pointer.clientX, pointer.clientY, id)
  }
  return { clear, refresh, mark, afterDraw }
}
