import { Vector3 } from 'three'

const vec = (...a) => new Vector3(...a)
export function camera({ yaw, pitch, zoom, pan, explode, worn, framePadding }, width, height) {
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
  const compact = explode > 0 && availableWidth / availableHeight < 1.25
  const unit =
    Math.min(
      availableHeight / ((worn ? 22.8 : 21.35) + explode * (compact ? 22 : 3)),
      availableWidth / (17 + explode * (compact ? 17 : 51)),
    ) * zoom
  const center = vec(0, worn ? 0.77 : 1.46, 0)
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
