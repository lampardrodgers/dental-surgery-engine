// Picking, orbiting, and the free drill must agree on when a tap becomes a
// drag. Keep the original point until the threshold is crossed, so tiny touch
// samples cannot rotate the model, disable camera follow or start cutting.
export function withinTap(start, event) {
  return (
    start != null &&
    start.pointerId === event.pointerId &&
    Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) <=
      (start.pointerType === 'touch' ? 7 : 4)
  )
}

export function canvasGesture() {
  const points = new Map()
  let candidate = null
  let multiple = false
  return {
    get size() {
      return points.size
    },
    begin(e) {
      points.set(e.pointerId, e)
      multiple = points.size > 1
      candidate = !multiple && e.isPrimary && e.button === 0 && !e.shiftKey ? e : null
    },
    move(e) {
      const last = points.get(e.pointerId)
      if (!last || withinTap(candidate, e)) return null
      const dx = e.clientX - last.clientX
      const dy = e.clientY - last.clientY
      if (!dx && !dy) return null
      candidate = null
      points.set(e.pointerId, e)
      if (!multiple) return { dx, dy }
      // Lifting one finger after a pinch must not turn the remaining finger
      // into a rotation, a new selection, or a stroke.
      if (points.size !== 2) return null
      const [a, b] = points.values()
      const other = a.pointerId === e.pointerId ? b : a
      const distance = Math.hypot(last.clientX - other.clientX, last.clientY - other.clientY)
      const next = Math.hypot(e.clientX - other.clientX, e.clientY - other.clientY)
      if (distance < 1 || next < 1) return null
      return {
        dx,
        dy,
        pinch: {
          scale: next / distance,
          x: (last.clientX + other.clientX) / 2,
          y: (last.clientY + other.clientY) / 2,
        },
      }
    },
    end(e) {
      if (!points.delete(e.pointerId)) return false
      const tapped = e.type === 'pointerup' && withinTap(candidate, e)
      candidate = null
      if (!points.size) multiple = false
      return tapped
    },
  }
}

// The system may deliver the two fingers' moves as separate events. Combine
// both sides before clamping: at maximum zoom a pure pan would otherwise
// alternately overshoot the limit and slightly zoom out on every frame.
export function pinchFrame() {
  let batch = null
  return {
    add({ dx, dy, pinch }) {
      batch ??= { x: pinch.x, y: pinch.y, scale: 1, dx: 0, dy: 0 }
      batch.scale *= pinch.scale
      batch.dx += dx * 0.5
      batch.dy += dy * 0.5
    },
    apply(state, unit, bounds) {
      if (!batch) return
      const { x, y, scale, dx, dy } = batch
      batch = null
      const [left, right, top, bottom] = state.framePadding || [0, 0, 0, 0]
      const rect = bounds()
      const anchorX = x - rect.left - (rect.width + left - right) * 0.5
      const anchorY = y - rect.top - (rect.height + top - bottom) * 0.5
      const zoom = Math.min(5, Math.max(0.56, state.zoom * scale))
      const k = state.zoom / zoom
      state.pan[0] += (dx * k + anchorX * (k - 1)) / unit
      state.pan[1] += (dy * k + anchorY * (k - 1)) / unit
      state.zoom = zoom
    },
  }
}

// A two-finger pan/zoom preserves the direction of every orthographic ray.
// Draw a small margin around the current viewport so nearby finger samples
// can use those same rays (including their depth and tissue identity). Always
// crop from the original render, never from the previous displayed frame.
export function panWindow(previous, pose, w, h) {
  if (previous && previous.w === w && previous.h === h) {
    const { source } = previous
    const scale = source.unit / pose.unit
    if (
      scale >= 0.76 &&
      scale <= 1 &&
      source.compact === pose.compact &&
      source.right.equals(pose.right) &&
      source.up.equals(pose.up)
    ) {
      const delta = pose.center.clone().sub(source.center)
      const x = (1 - scale) / 2 + (delta.dot(source.right) * source.unit) / w
      const y = (1 - scale) / 2 + (delta.dot(source.up) * source.unit) / h
      if (x >= 0 && y >= 0 && x + scale <= 1 && y + scale <= 1)
        return { source, w, h, crop: [x, y, scale] }
    }
  }
  // Add 8% on each edge, retaining the same GPU allocation. Rebase once
  // the visible area would leave that margin or lose too much detail.
  const scale = 1 / 1.16
  const edge = (1 - scale) / 2
  // Project disease changes in the larger source image. Callout labels
  // and picking rays still belong to the live, uncropped camera.
  const source = {
    ...pose,
    unit: pose.unit * scale,
    project(point) {
      const [x, y] = pose.project(point)
      return [edge * w + scale * x, edge * h + scale * y]
    },
    ray(x, y) {
      return pose.ray((x - edge * w) / scale, (y - edge * h) / scale)
    },
  }
  return { source, w, h, crop: [edge, edge, scale] }
}

// Keep the label attached to its part. As the part moves off screen, fade
// the entire name before a partial word or an overlay button can cover it.
// Split labels use full-width CJK glyphs. No DOM measurement during a drag.
export function splitLabel(x, y, title, font, w, h, cornerTools = false) {
  const horizontal = Math.min(x, w - x) - (font * title.length) / 2 - 3
  const vertical = Math.min(y - font, h - y - 4) - 2
  // The iOS scene places 44 pt buttons with padding in the four corners.
  const clearance = cornerTools ? Math.max(horizontal - 56, vertical - 54) : Infinity
  const opacity = Math.max(0, Math.min(1, Math.min(horizontal, vertical, clearance) / 12))
  return {
    transform: `translate(${x.toFixed(2)} ${y.toFixed(2)})`,
    opacity: String(Math.round(opacity * 100) / 100),
  }
}
