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
