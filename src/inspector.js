import { withinTap } from './gesture.js'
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
    dragged = false,
    reading = false,
    generation = 0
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
  function describe(id) {
    const empty = id < 0
    const line = panel.querySelector('.line')
    const description = panel.querySelector('p')
    line.hidden = input.hidden = empty
    input.disabled = empty || id !== s.pinned
    panel.classList.toggle('inspecting', !empty)
    if (empty) {
      if (!panel.hasAttribute('data-layer') && description.textContent) return
      delete panel.dataset.layer
      panel.style.removeProperty('--tone')
      line.querySelector('span').textContent = ''
      line.querySelector('output').textContent = ''
      input.setAttribute('aria-label', '透明度')
      slider(input, 0)
      description.textContent = '点选牙齿或图层，查看组织说明并调节透明度。'
      return
    }
    const [name, tone, desc] = layers[id]
    const percent = Math.round(100 - 100 * s.opacity[id])
    panel.dataset.layer = id
    panel.style.setProperty('--tone', tone)
    panel.querySelector('.line span').textContent = name + '透明度'
    panel.querySelector('output').textContent = percent + '%'
    input.setAttribute('aria-label', name + '透明度')
    slider(input, percent)
    description.textContent = desc
  }
  function mark() {
    const id = s.module ? -1 : hovered >= 0 ? hovered : s.pinned
    s.highlight = s.module ? hovered : s.opacity[id] > 0 ? id : -1
    $('#lesson').classList.toggle('pointing', !!s.module && hovered >= 7)
    $('#lesson').classList.toggle('instrument', !!s.module && hovered === instrumentID)
    s.reveal = s.module ? -1 : source === 'row' || source === 'label' ? hovered : s.pinned
    for (const [i, row] of entries.entries()) {
      row.classList.toggle('inspecting', id === i)
      row.querySelector('[data-pick]').setAttribute('aria-pressed', String(s.pinned === i))
    }
    for (const label of labels.querySelectorAll('[data-layer]')) {
      label.classList.toggle('inspecting', +label.dataset.layer === s.highlight)
    }
    describe(id)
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
    generation++
    pointer = null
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
    if (id < 0 || s.pinned === id) {
      clear(true)
      return
    }
    if (s.solo >= 0 && s.solo !== id) setSolo(s, s.solo)
    if (s.opacity[id] === 0) s.opacity[id] = previous[id] || 1
    s.pinned = id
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
    let left = x + w + 32 < innerWidth ? x + 20 : x - w - 20
    let top = y + h + 28 < innerHeight ? y + 17 : y - h - 17
    const anchor = labels.querySelector('g[data-layer="' + id + '"] text')
    if (!s.module && anchor && innerWidth > 1120 && s.explode === 0) {
      // Attach the explanation to the matching label, leaving the hovered
      // surface visible and the other labels readable.
      const box = anchor.getBoundingClientRect()
      const far = box.left > innerWidth * 0.5
      const min = $('.left').getBoundingClientRect().right + 10
      const max = $('.right').getBoundingClientRect().left - w - 10
      left = clamp(far ? box.left - 9 : box.right - w + 9, min, max)
      const gaps = [...labels.querySelectorAll('g text')]
        .filter((el) => el !== anchor)
        .map((el) => el.getBoundingClientRect())
      const options = [box.bottom + 8, box.top - h - 8]
      top =
        options.find(
          (t) =>
            t > 74 &&
            t + h < innerHeight - 70 &&
            gaps.every((g) => g.right < left || g.left > left + w || g.bottom < t || g.top > t + h),
        ) ?? top
    } else if (s.module) {
      const card = $('#callout')
      if (!card.hidden) {
        const b = card.getBoundingClientRect()
        if (left < b.right && left + w > b.left && top < b.bottom && top + h > b.top) {
          if (x > b.left - w - 18 && x > w + 28 && innerWidth > 940) left = x - w - 20
          else top = Math.min(y - 17, b.top - 9) - h
        }
      }
    }
    tip.style.transform =
      'translate3d(' +
      clamp(left, 9, innerWidth - w - 9) +
      'px,' +
      clamp(top, 9, innerHeight - h - 9) +
      'px,0)'
  }
  const hit = (e, defer = false) => {
    const bounds = canvas.getBoundingClientRect()
    return app().identify(e.clientX - bounds.left, e.clientY - bounds.top, defer)
  }
  function useHit(e, id) {
    preview(id, 'model')
    if (id >= 0) showTip(e.clientX, e.clientY, id)
  }
  async function readPlaying() {
    if (reading || !pointer || press || !allowed()) return
    const stamp = generation
    const point = pointer
    reading = true
    try {
      const id = await hit(point, true)
      if (stamp !== generation || !pointer || press || !allowed()) return
      if (pointer === point) useHit(point, id)
    } finally {
      reading = false
      if (stamp === generation && pointer && pointer !== point && !pending) readPlaying()
    }
  }
  canvas.addEventListener('pointermove', (e) => {
    if (press && !withinTap(press, e)) dragged = true
    if (e.buttons || e.pointerType === 'touch' || !allowed()) return
    pointer = e
    if (pending) return
    pending = requestAnimationFrame(() => {
      pending = 0
      if (!allowed() || press) return
      if (!pointer) return
      if (s.module && $('#lesson').classList.contains('playing')) readPlaying()
      else useHit(pointer, hit(pointer))
    })
  })
  canvas.addEventListener('pointerleave', (e) => {
    // Touch generates a leave immediately after a tap. Keep the picked
    // material legible until the next gesture or a change of step.
    if (e.pointerType === 'touch') return
    generation++
    pointer = null
    if (source === 'model') clear()
  })
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch' && e.target !== canvas && !tip.hidden) clear()
    },
    true,
  )
  canvas.addEventListener('pointerdown', (e) => {
    generation++
    pointer = null
    if (!allowed()) return
    cancelAnimationFrame(pending)
    pending = 0
    if (!e.isPrimary) {
      dragged = true
      return
    }
    if (e.button === 0 && !e.shiftKey) {
      press = e
      dragged = false
    }
    preview()
  })
  canvas.addEventListener('pointerup', (e) => {
    if (!press || press.pointerId !== e.pointerId) return
    const still = withinTap(press, e)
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
  const abort = (e) => {
    if (press?.pointerId === e.pointerId) press = null
  }
  canvas.addEventListener('pointercancel', abort)
  canvas.addEventListener('lostpointercapture', abort)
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
      generation++
      pointer = null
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
    // Inspecting one tissue should survive hiding a different one.
    clear(data.solo !== undefined || id === s.pinned)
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
    if (input.disabled || s.pinned < 0) return
    s.opacity[s.pinned] = 1 - input.value / 100
    s.solo = -1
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
    if ($('#lesson').classList.contains('playing')) {
      if (now - lastCheck < 100) return
      lastCheck = now
      readPlaying()
    } else useHit(pointer, hit(pointer))
  }
  return { clear, refresh, mark, afterDraw }
}
