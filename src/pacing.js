// Motion follows elapsed time. A 120/144/160 Hz display should not submit
// the same volume workload two or three times per 60 Hz animation frame.
export function frameClock(rate = 60) {
  let next = -Infinity
  const period = 1000 / rate
  return (now) => {
    if (now + 0.65 < next) return false
    next = (now - next >= period ? now : next) + period
    return true
  }
}

// The next animation frame measures display cadence independently of how
// often the touch controller reports a position. Never wait on the GPU or
// schedule another draw just to collect a sample.
export function gestureLoad(now = () => performance.now(), next = requestAnimationFrame) {
  let level = 0,
    late = 0,
    last = -Infinity,
    lastMiss = -Infinity
  return () => {
    const start = now()
    // Restore quality only between gestures. Do not alternate resolutions
    // while a finger is still moving or after one isolated scheduling delay.
    if (start - last > 200 && start - lastMiss > 5000) level = 0
    last = start
    next(() => {
      const end = now()
      if (end - start < 24 || end - start > 250) return
      late = end - lastMiss < 280 ? late + 1 : 1
      lastMiss = end
      if (late >= 2) {
        level = Math.min(2, level + 1)
        late = 0
      }
    })
    return level
  }
}

// Reframing uses an overscanned orthographic projection shared by many
// frames. Turning needs new rays at every angle. Under sustained pressure
// step down to the previous motion budget, never below one ray per CSS px.
export function motionDensity(w, h, dpr, compact, reframe = false, pressure = 0) {
  if (reframe && !pressure) return dpr
  const light = pressure > (reframe ? 1 : 0)
  // iPad also uses the compact volume. A fixed phone budget would leave
  // a full-screen tablet at just one sample per point even when idle GPU
  // time is available. Scale to 1.4x on large views with a hard ceiling.
  const area = w * h
  const budget = compact ? Math.min(2_400_000, Math.max(1_300_000, area * 1.4 ** 2)) : 3_100_000
  const pixels = light ? (compact ? 760_000 : 2_250_000) : budget
  const limit = light ? (compact ? 1.65 : 1.85) : compact ? 2.2 : 2
  return Math.min(dpr, limit, Math.max(1, Math.sqrt(pixels / area)))
}
