import { Vector3 } from 'three'

const vec = (...a) => new Vector3(...a)
export function camera(
  { yaw, pitch, zoom, pan, explode, worn, framePadding, effect },
  width,
  height,
) {
  const forward = vec(
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  )
  const right = vec(Math.cos(yaw), 0, -Math.sin(yaw))
  const up = vec().crossVectors(forward, right)
  const [l, r, t, b] = framePadding || [0, 0, 0, 0]
  const availableWidth = Math.max(1, width - l - r),
    availableHeight = Math.max(1, height - t - b)
  // The implant and ridge fill the bottom row. Choose the larger layout
  // for this set and center the extended bone and its labels vertically.
  const oral = !!effect?.oral
  const compact = explode > 0 && availableWidth / availableHeight < (oral ? 1.62 : 1.25)
  const unit =
    Math.min(
      availableHeight / ((worn ? 22.8 : 21.35) + explode * (compact ? 22 : 3)),
      availableWidth / (17 + explode * (compact ? 17 : 51)),
    ) * zoom
  const drop = oral && compact ? 2.6 * explode : 0
  const center = vec(0, worn ? 0.77 : 1.46 - drop, 0)
    .addScaledVector(right, -pan[0] + (r - l) / 2 / unit)
    .addScaledVector(up, pan[1] + (t - b) / 2 / unit)
  const project = (p) => {
    const v = vec(...p).sub(center)
    return [width / 2 + v.dot(right) * unit, height / 2 - v.dot(up) * unit]
  }
  const ray = (x, y) => [
    center
      .clone()
      .addScaledVector(right, (x - width / 2) / unit)
      .addScaledVector(up, (height / 2 - y) / unit)
      .addScaledVector(forward, 35),
    forward.clone().negate(),
  ]
  return { compact, forward, right, up, unit, center, project, ray }
}
