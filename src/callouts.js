import { landmark } from './anchors.js'
import { clamp } from './state.js'

const $ = (s) => document.querySelector(s)
const text = (el, value) => {
  if (el.textContent !== value) el.textContent = value
}
function attr(el, key, value) {
  if (el.getAttribute(key) !== String(value)) el.setAttribute(key, value)
}

// The measured silhouette covers the original tooth. Allow for additions
// outside it, including the gum, a detached cusp and separated layers.
function toothEdges(cam, data, s, center) {
  const [rx, rz] = data.profile.radii
  const { x, z } = cam.right
  const fx = s.effect || {}
  let [low, high] = cam.toothSpan
  if (fx.gum) {
    const gum = Math.hypot((rx + 0.85) * x, (rz + 0.97) * z)
    low = Math.min(low, -gum)
    high = Math.max(high, gum)
  }
  if (fx.fragment && fx.fracture > 1) {
    const t = fx.fracture - 1
    const shift = (2.79 * x + 0.69 * z) * t * t * (3 - 2 * t)
    low += Math.min(0, shift)
    high += Math.max(0, shift)
  }
  const split = s.explode * (cam.compact ? 8 : 23.4) * Math.abs(x)
  return [center + (low - split) * cam.unit, center + (high + split) * cam.unit]
}

// This overlay is projected through the very same camera used for the last
// completed draw, including the instrument contact from that draw.
export function callouts(s, render, statusLeader) {
  const viewport = $('#viewport'),
    card = $('#callout'),
    status = $('#mini'),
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
    badgeBounds = null,
    frame = null,
    layoutDirty = true,
    metrics = null
  const invalidateLayout = () => {
    layoutDirty = true
  }
  const layoutObserver = new ResizeObserver(invalidateLayout)
  for (const el of [viewport, card, status, $('.left'), $('.right'), $('#coach'), $('#setting')])
    if (el) layoutObserver.observe(el)
  window.addEventListener('resize', invalidateLayout)
  toggle.onclick = () => {
    visible = !visible
    layoutDirty = true
    attr(toggle, 'aria-pressed', visible)
    render()
  }
  function close() {
    card.hidden = toggle.hidden = true
    trace.toggleAttribute('hidden', true)
    frame = null
    badgeBounds = null
    layoutDirty = true
    s.framePadding = null
    status.style.removeProperty('left')
    status.style.removeProperty('max-width')
  }
  function cue(mode, name, sample, phase, before, category) {
    const op = mode === 'procedure'
    const { task, spot, slot, n } = sample
    if (card.dataset.mode !== mode) {
      card.dataset.mode = mode
      layoutDirty = true
    }
    const nextCtx = name + (spot ? ' · ' + spot + ' ' + (slot + 1) + '/' + n : '')
    const nextCount = before ? (op ? '术前' : '健康') : phase
    if (
      context.textContent !== nextCtx ||
      count.textContent !== nextCount ||
      title.textContent !== sample.title ||
      copy.textContent !== sample.description
    )
      layoutDirty = true
    text(context, nextCtx)
    text(count, nextCount)
    text(title, sample.title)
    text(copy, sample.description)
    const supplies = Boolean(op && task)
    if (supplies) {
      text($('#noteTool'), task.device)
      text($('#noteMaterial'), task.material)
      text($('#noteSupply'), category)
      text(
        $('#noteKind'),
        ['trial', 'temporary', 'remove', 'cement'].includes(task.tool)
          ? '修复体'
          : task.kind === 'observe'
            ? '观察'
            : '器械',
      )
    }
    if (kit.hidden === supplies) {
      kit.hidden = !supplies
      layoutDirty = true
    }
  }
  function measure(working) {
    const rect = viewport.getBoundingClientRect()
    const w = rect.width,
      h = rect.height
    if (statusLeader) {
      metrics = { w, h, statusHalf: status.offsetWidth / 2, working }
      layoutDirty = false
      return
    }
    const wideMenu = !document.documentElement.classList.contains('handheld')
    const cardStyle = getComputedStyle(card)
    const bottom = cardStyle.getPropertyValue('--below').trim() === '1'
    const reserve = bottom ? parseFloat(cardStyle.getPropertyValue('--note-band')) : 0
    const left = wideMenu
      ? Math.max(
          0,
          (working ? $('#coach') : $('.left')).getBoundingClientRect().right - rect.left + 12,
        )
      : 0
    const edge = $('.right').getBoundingClientRect()
    const right = edge.width ? Math.max(0, rect.right - edge.left + 14) : 12
    // On desktop the split and section sliders float above the canvas.
    // Reserve their actual overlap, including when notes are switched off.
    const controls = wideMenu && $('#setting')?.getBoundingClientRect()
    const overlay = controls?.height ? Math.max(0, rect.bottom - controls.top + 12) : 0
    metrics = {
      overlay,
      w,
      h,
      wideMenu,
      bottom,
      reserve,
      left,
      right,
      cw: visible ? card.offsetWidth : 0,
      ch: visible ? card.offsetHeight : 0,
      statusHalf: status.offsetWidth / 2,
      working,
    }
    layoutDirty = false
  }
  function prepare(enabled) {
    if (!enabled) {
      if (frame || !toggle.hidden) close()
      return
    }
    if (toggle.hidden) toggle.hidden = false
    if (card.hidden !== !visible) {
      card.hidden = !visible
      layoutDirty = true
    }
    trace.toggleAttribute('hidden', !visible)
    frame = null
    const working = !!$('main.working')
    if (layoutDirty || !metrics || metrics.working !== working) measure(working)
    const { w, h } = metrics
    if (statusLeader) {
      // The full explanation lives outside this canvas. Keep the compact
      // stage title centred between the native controls, even while panning.
      badgeBounds = [w / 2, w / 2]
      const oralParts = s.view === 'explode' && s.effect?.oral
      s.framePadding = [0, 0, 36, oralParts ? 16 : w < 440 ? 34 : 24]
      if (visible) {
        frame = { x: 0, y: h, w, h, cw: w, ch: 0, bottom: true, strip: true, tagRow: h - 16 }
      }
      return
    }
    const { wideMenu, bottom, reserve, left, right, cw, ch } = metrics
    const top = wideMenu ? 46 : bottom ? 32 : 26
    badgeBounds = bottom ? [48, w - 48] : [left, w - right]
    if (!visible || bottom) {
      const mw = badgeBounds[1] - badgeBounds[0] + 'px'
      if (status.style.maxWidth !== mw) status.style.maxWidth = mw
    }
    // Keep the right-hand part clear of the floating reset button.
    const inset = bottom && s.view === 'explode' && s.effect?.oral ? Math.min(52, right) : 0
    if (!visible) {
      s.framePadding = [0, inset, top, metrics.overlay]
      return
    }
    const tags = s.tags && (s.view !== 'explode' || !!s.effect?.oral)
    if (bottom) {
      // A stable lower band keeps the tooth motionless as paragraphs wrap.
      const x = (w - cw) / 2
      const y = h - Math.max(reserve - 10, ch) - 5
      const tagHeight = tags ? 32 : 0
      s.framePadding = [0, inset, top, Math.min(h * 0.46, Math.max(reserve, ch + 10) + tagHeight)]
      frame = { x, y, w, h, cw, ch, bottom, strip: true, tagRow: y - 19 }
    } else {
      // Keep the normal exploration centre whenever the model and notes fit.
      // Use the rail only as a limit, never as the preferred anchor.
      const gap = wideMenu ? 24 : 13
      const maxX = w - right - cw
      const space = Math.max(1, maxX - gap - left)
      const reach = s.effect?.fragment ? 0.49 : s.module === 'procedure' ? 0.42 : 0.36
      const strip = tags && h < 420
      const footer = metrics.overlay + (strip ? 32 : 0)
      const half = Math.min(space / 2, (h - top - footer) * reach)
      const center = s.explode ? left + space / 2 : clamp(w / 2, left + half, left + space - half)
      s.framePadding = [center - space / 2, w - center - space / 2, top, footer]
      const mw = Math.min(space, 2 * (center - left)) + 'px'
      if (status.style.maxWidth !== mw) status.style.maxWidth = mw
      frame = { w, h, cw, ch, bottom, left, maxX, gap, tags, strip, top }
    }
  }
  function position(cam, data, mode, index, sample) {
    if (!sample || !badgeBounds) return
    const center = cam.project([0, 0, 0])[0]
    const halfBadge = metrics ? metrics.statusHalf : status.offsetWidth / 2
    const badgeX = statusLeader
      ? badgeBounds[0]
      : clamp(center, badgeBounds[0] + halfBadge, badgeBounds[1] - halfBadge)
    const nextLeft = badgeX.toFixed(1) + 'px'
    if (status.style.left !== nextLeft) status.style.left = nextLeft
    if (!frame) return
    const { w, h, cw, ch, bottom } = frame
    const point = landmark(data, mode, index, sample, s.view, cam.compact, s.explode, cam.contact)
    const [u, v] = cam.project(point)
    if (!bottom) {
      const { left, maxX, gap, tags, strip, top } = frame
      const [lo, hi] = toothEdges(cam, data, s, center)
      const following = mode === 'procedure' && sample.following
      const handles = sample.practice && sample.task.kind === 'canals' ? 40 : 0
      // Prefer the right side. After a deliberate pan or magnification,
      // use the other side if it alone can keep the tooth unobstructed.
      const opposite = Math.min(lo - gap, u - 36) - cw
      frame.flipped = !following && !sample.practice && hi > maxX && opposite >= left
      frame.x = frame.flipped
        ? Math.min(opposite, maxX)
        : clamp(Math.max(hi + gap + handles, u + 36), left, maxX)
      // Disease notes follow the lesion. Keep text still during individual
      // instrument strokes so that the reader can follow the full sentence.
      let desired = (h - ch) * 0.39
      if (mode === 'disease') desired = v - ch * 0.32
      else if (following) desired = h * (data.front ? 0.23 : 0.31)
      const margin = strip ? 32 : tags ? 166 : h < 420 ? 5 : 50
      const maxY = Math.max(4, h - ch - margin)
      const minY =
        frame.x < badgeX + halfBadge + 6 && frame.x + cw > badgeX - halfBadge - 6 ? top + 6 : 4
      frame.y = clamp(desired, Math.min(minY, maxY), maxY)
      // When panning carries a marker to the right rail, move the note
      // above or below it instead of letting the card hide the marker.
      if (
        !following &&
        !frame.flipped &&
        u > frame.x - 18 &&
        v > frame.y - 24 &&
        v < frame.y + ch + 24
      ) {
        const above = v - ch - 36
        const below = v + 36
        if (above >= minY && (below > maxY || v > frame.y + ch / 2)) frame.y = above
        else if (below <= maxY) frame.y = below
      }
      frame.tagRow = strip ? h - metrics.overlay - 13 : frame.y + ch + 30
    }
    const { x, y } = frame
    const transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)'
    if (card.style.transform !== transform) card.style.transform = transform
    const off =
      u < 0 ||
      u > w ||
      v < 0 ||
      v > h ||
      (bottom ? v > y : u > x && u < x + cw && v > y && v < y + ch)
    attr(target, 'opacity', off ? 0 : 1)
    attr(target, 'transform', 'translate(' + u.toFixed(2) + ' ' + v.toFixed(2) + ')')
    const radius = bottom ? 6 : 8
    let ex, ey, elbow
    if (bottom) {
      // Route the line outside of the root instead of drawing through
      // the pulp and neurovascular bundle all the way down the tooth.
      // Choose a stable lane on the left of the tooth, away from the
      // handle. A moving tool crossing the midline must not swap rails.
      const reach = Math.min(
        cw * 0.5 - 21,
        Math.max(cw * 0.33, data.profile.radii[0] * cam.unit + 14),
      )
      // On a parts diagram the middle gap is the clear lane. Keep the
      // leader in it even when the selected part is on the other side.
      const parts = s.effect?.oral && s.view === 'explode'
      ex = parts ? clamp(center, x + 21, x + cw - 21) : w * 0.5 - reach
      ey = y + 1
      elbow = [ex, parts ? v : Math.min(ey - 12, v + Math.min((ey - v) * 0.38, 46))]
    } else if (!sample.following && !frame.flipped && u > x - 18 && (v < y || v > y + ch)) {
      ex = clamp(u, x + 22, x + cw - 22)
      ey = v < y ? y + 1 : y + ch - 1
      elbow = [ex, ey + clamp((v - ey) * 0.42, -20, 20)]
    } else {
      const side = frame.flipped ? -1 : 1
      ex = frame.flipped ? x + cw - 1 : x + 1
      // Keep a visible angle between this leader and the numbered practice
      // controls fanning out from the same target.
      const inset = sample.following ? 42 : ch * (sample.practice ? 0.16 : 0.28)
      ey = y + clamp(inset + (v - y) * 0.09, 20, ch - 22)
      // A short leader still needs to clear the marker's outer ring.
      elbow = [ex - side * clamp(Math.abs(ex - u) * 0.42, 0, 20), ey]
    }
    const dx = elbow[0] - u,
      dy = elbow[1] - v
    const d = Math.max(1, Math.hypot(dx, dy))
    const start = [u + (dx / d) * radius, v + (dy / d) * radius]
    const bend = Math.min(13, Math.max(0, (d - radius) * 0.5))
    const lead = [elbow[0] - (dx / d) * bend, elbow[1] - (dy / d) * bend]
    const turn = [
      elbow[0] + Math.sign(ex - elbow[0]) * bend,
      elbow[1] + Math.sign(ey - elbow[1]) * bend,
    ]
    const pt = (a) => a.map((p) => p.toFixed(1)).join(' ')
    attr(
      path,
      'd',
      off || d <= radius
        ? ''
        : statusLeader
          ? statusLeader({
              u,
              v,
              badgeX,
              halfBadge,
              sample,
              radius,
              width: w,
              span: cam.unit * data.profile.radii[0],
            })
          : 'M' +
            pt(start) +
            'L' +
            pt(lead) +
            'Q' +
            pt(elbow) +
            ' ' +
            pt(turn) +
            'L' +
            pt([ex, ey]),
    )
    const active =
      !sample.practice && sample.task?.kind === 'canals' && sample.spot && s.view !== 'explode'
    // Both paths are fully transparent at the instant the channel
    // changes. Keep a finished guide from jumping to the next root.
    const arm = active ? sample.action : null
    const intensity = arm ? arm.approach * (1 - arm.withdraw) : 0
    const trail =
      intensity > 0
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
    const opacity = (0.84 * intensity).toFixed(3)
    if (route.style.opacity !== opacity) route.style.opacity = opacity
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
