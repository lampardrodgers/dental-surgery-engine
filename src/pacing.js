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

// Keep the presentation buffer and hit targets at display resolution.
// Only the ray pass changes density, once per continuous motion. A stable
// budget avoids reallocation on each camera cut or change of instrument.
export function motionDensity(w, h, dpr, compact) {
  const pixels = compact ? 760000 : 2250000
  const limit = compact ? 1.65 : 1.85
  return Math.min(dpr, limit, Math.max(1, Math.sqrt(pixels / (w * h))))
}
