import { landmark } from './anchors.js'
import { clamp } from './state.js'

const $ = (s) => document.querySelector(s)
const text = (el, value) => {
  if (el.textContent !== value) el.textContent = value
}
function attr(el, key, value) {
  if (el.getAttribute(key) !== String(value)) el.setAttribute(key, value)
}

// This overlay is projected through the very same camera used for the last
// completed draw, including the instrument contact from that draw.
export function callouts(s, render) {
  const viewport = $('#viewport'),
    card = $('#callout'),
    trace = $('#trace'),
    toggle = $('#calloutToggle')
  const title = $('#noteTitle'),
    copy = $('#noteCopy'),
    kit = $('#noteKit'),
    context = $('#noteContext'),
    count = $('#noteCount')
  const path = $('#leader'),
    target = $('#targetMark'),
    route = $('#activeRoute')
  let visible = true,
    frame = null
  toggle.onclick = () => {
    visible = !visible
    attr(toggle, 'aria-pressed', visible)
    render()
  }
  function close() {
    card.hidden = toggle.hidden = true
    trace.toggleAttribute('hidden', true)
    frame = null
    s.framePadding = null
  }
  function cue(mode, name, sample, phase, before, category) {
    const op = mode === 'procedure'
    const { task, spot, slot, n } = sample
    if (card.dataset.mode !== mode) card.dataset.mode = mode
    text(context, name + (spot ? ' · ' + spot + ' ' + (slot + 1) + '/' + n : ''))
    text(count, before ? (op ? '术前' : '健康') : phase)
    text(title, sample.title)
    text(copy, sample.description)
    const supplies = Boolean(op && task)
    if (supplies) {
      text($('#noteTool'), task.device)
      text($('#noteMaterial'), task.material)
      text($('#noteSupply'), category)
      text(
        $('#noteKind'),
        ['trial', 'crown', 'cement'].includes(task.tool)
          ? '修复体'
          : task.tool === 'review'
            ? '观察'
            : '器械',
      )
    }
    if (kit.hidden === supplies) kit.hidden = !supplies
  }
  function prepare(enabled) {
    if (!enabled) {
      if (frame || !toggle.hidden) close()
      return
    }
    if (toggle.hidden) toggle.hidden = false
    if (card.hidden !== !visible) card.hidden = !visible
    trace.toggleAttribute('hidden', !visible)
    frame = null
    s.framePadding = null
    if (!visible) return
    const rect = viewport.getBoundingClientRect()
    const { width: w, height: h } = rect
    const bottom = getComputedStyle(card).getPropertyValue('--below').trim() === '1'
    const wideMenu = !document.documentElement.classList.contains('handheld')
    const left = wideMenu
      ? Math.max(
          0,
          ($('main.working') ? $('#coach') : $('.left')).getBoundingClientRect().right -
            rect.left +
            12,
        )
      : 0
    const edge = $('.right').getBoundingClientRect()
    const right = edge.width ? Math.max(0, rect.right - edge.left + 14) : 12
    const cw = card.offsetWidth,
      ch = card.offsetHeight
    const tags = s.tags && s.view !== 'explode'
    let x, y, tagRow
    if (bottom) {
      // A stable lower band keeps the tooth motionless as paragraphs wrap.
      const reserve = parseFloat(getComputedStyle(card).getPropertyValue('--note-band'))
      x = (w - cw) / 2
      y = h - ch - 5
      const tagHeight = tags ? 32 : 0
      s.framePadding = [0, 0, 0, Math.min(h * 0.46, Math.max(reserve, ch + 10) + tagHeight)]
      tagRow = y - 19
    } else {
      x = w - right - cw
      y = tags ? Math.max(3, (h - ch - 166) * 0.34) : Math.max(6, (h - ch) * 0.37)
      s.framePadding = [left, right + cw + 10, 0, 0]
      tagRow = y + ch + 30
    }
    frame = { x, y, w, h, cw, ch, bottom, tagRow }
    const transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)'
    if (card.style.transform !== transform) card.style.transform = transform
  }
  function position(cam, data, mode, index, sample) {
    if (!frame || !sample) return
    const { x, y, w, h, cw, ch, bottom } = frame
    const point = landmark(data, mode, index, sample, s.view, cam.compact, s.explode, cam.contact)
    const [u, v] = cam.project(point)
    const off = u < 0 || u > w || v < 0 || v > h || (bottom ? v > y : u > x && v > y && v < y + ch)
    attr(target, 'opacity', off ? 0 : 1)
    attr(target, 'transform', 'translate(' + u.toFixed(2) + ' ' + v.toFixed(2) + ')')
    const radius = bottom ? 6 : 8
    let ex, ey, elbow
    if (bottom) {
      // Route the line outside of the root instead of drawing through
      // the pulp and neurovascular bundle all the way down the tooth.
      const side = u > w * 0.54 ? 1 : -1
      const reach = Math.min(
        cw * 0.5 - 21,
        Math.max(cw * 0.33, data.profile.radii[0] * cam.unit + 14),
      )
      ex = w * 0.5 + side * reach
      ey = y + 1
      elbow = [ex, Math.min(ey - 12, v + Math.min((ey - v) * 0.38, 46))]
    } else {
      ex = x + 1
      // Keep a visible angle between this leader and the numbered practice
      // controls fanning out from the same target.
      ey = y + clamp(ch * (sample.practice ? 0.16 : 0.28) + (v - y) * 0.09, 20, ch - 22)
      elbow = [ex - 20, ey]
    }
    const dx = elbow[0] - u,
      dy = elbow[1] - v
    const d = Math.max(1, Math.hypot(dx, dy))
    const start = [u + (dx / d) * radius, v + (dy / d) * radius]
    const bend = Math.min(13, Math.max(0, (d - radius) * 0.5))
    const lead = [elbow[0] - (dx / d) * bend, elbow[1] - (dy / d) * bend]
    const turn = bottom ? [ex, elbow[1] + bend] : [elbow[0] + bend, ey]
    const pt = (a) => a.map((p) => p.toFixed(1)).join(' ')
    attr(
      path,
      'd',
      off || d <= radius
        ? ''
        : 'M' + pt(start) + 'L' + pt(lead) + 'Q' + pt(elbow) + ' ' + pt(turn) + 'L' + pt([ex, ey]),
    )
    const active =
      !sample.practice && sample.task?.kind === 'canals' && sample.spot && s.view !== 'explode'
    const trail = active
      ? data.paths[sample.slot]
          .slice(2)
          .map((p) =>
            cam
              .project(p)
              .map((n) => n.toFixed(1))
              .join(','),
          )
          .join(' ')
      : ''
    attr(route, 'points', trail)
    if (card.classList.contains('tracking') !== s.highlight >= 7)
      card.classList.toggle('tracking', s.highlight >= 7)
  }
  return {
    close,
    cue,
    prepare,
    position,
    get frame() {
      return frame
    },
  }
}
