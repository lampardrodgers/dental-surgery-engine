import { along, canalPoint, edgeSite, focus, isSweep, mix } from './sites.js'
import { clamp } from './state.js'
import { smooth } from './timeline.js'

// All locations are in model space. They follow the same tilted crown,
// curved root paths and lesion fronts as the volume shader.
function lesion(site, progress, outer) {
  const { point, normal, enamel, wall } = site
  const depth =
    0.015 +
    (enamel - 0.015) * smooth(progress, 0, 0.48) +
    Math.max(0, wall - enamel) * smooth(progress, 0.43, 1.07)
  return [along(point, normal, outer ? 0 : -depth * 0.8), depth < enamel ? 0 : 1]
}

function crack(data, t) {
  const rx = data.profile.radii[0]
  const y = data.top - 0.52 - Math.min(1, t) * Math.min(2.38, data.top - 5.41)
  // Intersect the crack plane with the front surface of this particular crown.
  let z = 0,
    x = 0
  for (let i = 0; i < 5; i++) {
    x = rx * 0.528 - 0.58 * (y - 7.5) - z * 0.19 - 0.068 * Math.sin(7 * y + 3 * z)
    z = data.frontAt(x, y)
  }
  const u = smooth(t, 1, 2)
  // After separation, follow the freshly exposed section.
  return mix([x, y, z], [rx * 0.528 - 0.58 * (data.top - 1.4 - 7.5), data.top - 1.4, 0], u)
}

function periodontium(data, t, section, outer) {
  const rx = data.profile.radii[0]
  const loss = Math.max(0, t - 2)
  const x = rx + 0.22
  const gum =
    2.18 + 0.22 * Math.cos(1.34 * x) + 0.39 * smooth(t, 1, 2) * (1 - smooth(t, 2, 3)) - loss * 1.17
  if (section === 2 && !outer) return [[x, 0.25 - 1.76 * loss - 0.24 * Math.cos(x) - 0.18, 0], 2]
  if (section === 3) {
    const y = clamp(gum + 0.62, 0.32, 1.91)
    const edge = data.surfaceAt(1.56, y)
    return [along(edge.point, edge.normal, outer ? 0 : -0.54), 2]
  }
  return [[x, gum - 0.44, outer ? data.profile.radii[1] * 0.32 : 0], 2]
}

function lesionPoint(data, index, sample, outer) {
  const { effect: fx, section } = sample
  const site = focus(data, fx)
  const main = data.paths[0]
  switch (index) {
    case 1:
      return [crack(data, fx.fracture || 0), 0]
    case 2: {
      const y = 5.7 - 13 * (fx.flare || 0)
      const u = clamp((main[0][1] - y) / (main[0][1] - main.at(-1)[1]), 0, 0.95)
      return [canalPoint(main, u), 3]
    }
    case 5: {
      const [x, , z] = data.highest
      const t = fx.wear || 0
      const y = data.roof + 0.015 + t * (Math.min(6.46, data.roof - 2.25) - data.roof - 0.015)
      return [[x, y - 0.082 * x - 0.05 * z, z], t > 0.64 ? 1 : 0]
    }
    case 6:
      return fx.apical || section === 0
        ? [along(data.apex, [0, 1, 0], 0.26), 2]
        : [canalPoint(main, clamp(fx.flare || 0, 0, 1)), 3]
    case 7:
      return periodontium(data, fx.gum, section, outer)
    default:
      return lesion(site, fx.decay || 0, outer)
  }
}
function operationPoint(data, index, sample, outer, contact) {
  const { task, slot, action, effect: fx } = sample
  const value = sample.value ?? 1
  const site = focus(data, fx)
  if (index === 2) return [sample.point || data.highest, 0]
  if (sample.practice && !action?.down && sample.point)
    return [sample.point, task.kind === 'canals' ? 3 : 1]
  if (!task) {
    if (index === 3) return [crack(data, 2), 1]
    if (index === 4) return [edgeSite(data, 'scaler', 0.21).point, 2]
    return lesion(site, fx.decay || 0, outer)
  }
  if (task.tool === 'debride')
    return [contact || data.surfaceAt(value < 0.5 ? 1.23 : -1.23, 1.94).point, 2]
  if (task.tool === 'dam') return [contact || data.surfaceAt(0, 2.4).point, 2]
  if (task.tool === 'bite') return [contact || data.highest, 0]
  if (task.tool === 'scan' || task.tool === 'register' || (task.tool === 'remove' && !action)) {
    // The original cusp is no longer part of the prepared tooth.
    const edge = data.surfaceAt(-0.24, data.top - 2.1)
    return [contact || along(edge.point, edge.normal, -0.93), 1]
  }
  if (task.tool === 'mirror' && contact) return [contact, 0]
  if (task.kind === 'observe') {
    if (index === 4) return [edgeSite(data, 'scaler', 0.19).point, 2]
    if (task.tool === 'verify') return [canalPoint(data.paths[0], 0.79), 3]
    if (task.tool === 'exam' || (index === 1 && task.tool === 'follow')) return [data.apex, 2]
    if (task.tool === 'lab' || (index === 3 && task.tool === 'follow'))
      return [data.surfaceAt(outer ? 0.8 : Math.PI * 0.5, 3.45).point, 0]
    if (index === 3) return [crack(data, 2), 1]
    if (fx.decay) return lesion(site, fx.decay, outer)
    return [site.point, 0]
  }
  if (task.kind === 'canals') {
    const channel = data.paths[sample.n ? slot : data.paths.length - 1]
    const point = canalPoint(channel, task.tool === 'locate' ? 0.02 : sample.n ? value : 0.64)
    return [action?.down && contact ? contact : point, 3]
  }
  if (isSweep(task.tool))
    return [
      action && contact ? contact : edgeSite(data, task.tool, value).point,
      task.tool === 'prepare' ? 1 : 2,
    ]
  if (['trial', 'temporary', 'remove', 'cement', 'crown'].includes(task.tool)) {
    if (outer || value < 0.74) return [contact || data.highest, 0]
    // A cross-section can completely remove the highest cusp. Once seated,
    // point to the porcelain at the cut, or the thin luting line beneath it.
    const angle = index === 1 && data.front ? Math.PI : Math.PI / 2
    const edge = data.surfaceAt(angle, 4.82)
    const seat = along(edge.point, edge.normal, task.tool === 'cement' ? -0.56 : -0.42)
    return [mix(contact || data.highest, seat, smooth(value, 0.74, 0.98)), 0]
  }
  if (task.tool === 'core') return [contact || crack(data, 2), 1]
  if (contact && action?.down && task.tool !== 'spray')
    return [contact, task.tool === 'spoon' ? 3 : 1]
  if (task.tool === 'spoon') return [along(site.point, site.normal, -site.length), 3]
  const depth = index === 1 ? site.length : site.cavity
  const reach = task.tool === 'bur' ? value : 1 - (fx.resin || 0)
  return [along(site.point, site.normal, outer ? 0 : -0.8 * depth * reach), reach > 0.45 ? 1 : 0]
}

export function landmark(data, mode, index, sample, view, compact, split, contact) {
  const outer = view === 'whole'
  const [point, layer] =
    mode === 'disease'
      ? lesionPoint(data, index, sample, outer)
      : operationPoint(data, index, sample, outer, contact)
  if (!split) return point
  // These offsets mirror offset(id) in tooth.glsl.
  const offset = compact
    ? [
        [-8, 6, 0],
        [8, 10, 0],
        [8, -10, 0],
        [-8, -10, 0],
      ]
    : [
        [-23.4, -5, 0],
        [-7.8, 0, 0],
        [23.4, 0, 0],
        [7.8, 0, 0],
      ]
  return along(point, offset[layer], split)
}
