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
