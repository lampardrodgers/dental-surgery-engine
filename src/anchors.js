import {
  along,
  canalPoint,
  corePoint,
  edgeSite,
  focus,
  fracturePoint,
  isSweep,
  mix,
} from './sites.js'
import { oralPoint } from './oral-motion.js'
import { clamp } from './state.js'
import { canalRest, debridement, mirrorPoint, scanPoint } from './procedure-motion.js'
import { smooth, lead } from './timeline.js'

// All locations are in model space. They follow the same tilted crown,
// curved root paths and lesion fronts as the volume shader.
function lesion(site, progress, outer) {
  const { point, normal, enamel, wall } = site
  const depth =
    0.015 +
    (enamel - 0.015) * smooth(progress, 0, 0.48) +
    Math.max(0, wall - enamel) * smooth(progress, 0.43, 1.07)
  return [
    along(point, normal, outer ? 0 : -depth * 0.8),
    [0, 1, smooth(depth, enamel - 0.11, enamel + 0.11)],
  ]
}

function periodontium(data, t, outer) {
  const rx = data.profile.radii[0]
  const loss = Math.max(0, t - 2)
  const x = rx + 0.22
  const gum =
    2.18 + 0.22 * Math.cos(1.34 * x) + 0.39 * smooth(t, 1, 2) * (1 - smooth(t, 2, 3)) - loss * 1.17
  const margin = [x, gum - 0.44, outer ? data.profile.radii[1] * 0.32 : 0]
  const bone = [x, 0.25 - 1.76 * loss - 0.24 * Math.cos(x) - 0.18, 0]
  const point = outer ? margin : mix(margin, bone, smooth(t, 2, 2.38))
  if (t <= 3) return [point, 2]
  const edge = data.surfaceAt(1.56, clamp(gum + 0.62, 0.32, 1.91))
  return [mix(point, along(edge.point, edge.normal, outer ? 0 : -0.54), smooth(t, 3, 3.44)), 2]
}

function lesionPoint(data, index, sample, outer) {
  const { effect: fx } = sample
  const site = focus(data, fx)
  const main = data.paths[0]
  switch (index) {
    case 1:
      return [fracturePoint(data, fx.fracture || 0), 0]
    case 2: {
      const y = 5.7 - 13 * (fx.flare || 0)
      const u = clamp((main[0][1] - y) / (main[0][1] - main.at(-1)[1]), 0, 0.95)
      return [canalPoint(main, u), 3]
    }
    case 5: {
      const [x, , z] = data.highest
      const t = fx.wear || 0
      const y = data.roof + 0.015 + t * (Math.min(6.46, data.roof - 2.25) - data.roof - 0.015)
      return [
        [x, y - 0.082 * x - 0.05 * z, z],
        [0, 1, smooth(t, 0.58, 0.7)],
      ]
    }
    case 6: {
      // Start at the normal apex, trace back up the canal, then follow
      // inflammation down. Necrosis replaces the flare after stage one.
      const t = fx.apical ? 1 : fx.flare || 0
      const travel = smooth(t, 0, 0.3) * (1 - smooth(t, 0.9, 1))
      const p = canalPoint(main, 1 - (1 - t) * travel)
      return [along(p, [0, 1, 0], 0.26 * (1 - travel)), [2, 3, travel]]
    }
    case 7:
      return periodontium(data, fx.gum, outer)
    default:
      return lesion(site, fx.decay || 0, outer)
  }
}
// A completed step has a single unambiguous resting point, whether
// reached by playing, stepping, scrubbing backwards or restoring a session.
// Avoid testing the current view here: a cut can open during a handoff.
function restingPoint(data, index, task) {
  const site = data.main
  const tool = task?.tool
  if (tool === 'ceramic') return [[0, data.top - 1.32, 0], 0]
  if (index === 5 || index === 6) return oralPoint(data, index, tool)
  if (!task) {
    if (index === 3) return [mirrorPoint(data, index), 1]
    if (index === 4) return [edgeSite(data, 'scaler', 0.21).point, 2]
    return [site.point, 0]
  }
  if (task.kind === 'canals') return [canalRest(data, tool), 3]
  if (isSweep(tool)) return [edgeSite(data, tool, 1).point, tool === 'prepare' ? 1 : 2]
  switch (tool) {
    case 'debride':
      return [debridement(data, 1).point, 2]
    case 'mirror':
      return [mirrorPoint(data, index), index === 3 ? 1 : 0]
    case 'dam':
      return [data.surfaceAt(0, 2.4).point, 2]
    case 'bite':
      return [data.summit, 0]
    case 'core':
      return [corePoint(data, 0.65), 1]
    case 'scan':
    case 'register':
    case 'remove':
      return [scanPoint(data, 0.55), 1]
    case 'verify':
      return [canalPoint(data.paths[0], 0.79), 3]
    case 'exam':
      return [data.apex, 2]
    case 'lab':
    case 'temporary':
    case 'trial':
      return [data.surfaceAt(0.8, 3.45).point, 0]
    case 'crown':
    case 'cement':
      return [
        data.surfaceAt(
          index === 1 && data.front ? Math.PI : Math.PI / 2,
          4.82,
          tool === 'cement' ? 0.56 : 0.32,
        ).point,
        0,
      ]
    case 'spoon':
      return [along(site.point, site.normal, -site.length), 3]
    case 'bur':
    case 'brush':
    case 'spray':
    case 'prime':
    case 'air':
      return [along(site.point, site.normal, -0.8 * (index === 1 ? site.length : site.cavity)), 1]
    case 'base':
    case 'baseLight':
      return [along(site.point, site.normal, -0.32 * site.cavity), 1]
    case 'follow':
      if (index === 1) return [along(data.apex, [0, 1, 0], 0.26), 2]
      if (index === 3) return [data.surfaceAt(Math.PI / 2, 3.45, 0.28).point, 0]
      break
  }
  if (index === 4) return [edgeSite(data, 'scaler', 0.19).point, 2]
  if (index === 3) return [mirrorPoint(data, index), 1]
  return [site.point, 0]
}

function operationPoint(data, index, sample, contact) {
  const { task, slot, action, practice } = sample
  if (index === 2) return [sample.point || data.highest, 0]
  if (practice && (index === 5 || index === 6))
    return oralPoint(data, index, task?.tool, sample.value)
  if (practice && !action?.down && sample.point)
    return [sample.point, task.kind === 'canals' ? 3 : 1]
  if (!task || !sample.n) return restingPoint(data, index, task)
  const oral = index === 5 || index === 6
  const layer =
    task.kind === 'canals' || task.tool === 'spoon'
      ? 3
      : ['debride', 'dam', 'scaler', 'buff', 'probe'].includes(task.tool)
        ? 2
        : ['temporary', 'remove', 'trial', 'crown', 'cement', 'bite', 'mirror', 'polish'].includes(
              task.tool,
            )
          ? 0
          : 1
  const prior = () => restingPoint(data, index, sample.previousTask)
  const completed = () => restingPoint(data, index, task)
  const interpolate = (a, b, u) => [mix(a[0], b[0], u), [a[1], b[1], u]]
  if (!practice && task.kind === 'observe') {
    if (sample.time >= lead) return completed()
    return interpolate(prior(), completed(), smooth(sample.time, 0, lead))
  }
  if (!action) return sample.time <= lead ? prior() : completed()
  const current = () => {
    if (oral) return oralPoint(data, index, task.tool, sample.value)
    if (contact) return [contact, layer]
    // Split/section study suppresses the physical tool. Keep a marker
    // in the appropriate layer even if the kit is not being drawn.
    if (task.kind === 'canals') {
      const point = canalPoint(data.paths[slot], task.tool === 'locate' ? 0.02 : sample.value)
      if (action.transfer) {
        const close = action.approach * (1 - action.withdraw)
        return [mix(data.paths[0][0], point, close), 3]
      }
      return [point, 3]
    }
    if (isSweep(task.tool)) return [edgeSite(data, task.tool, sample.value).point, layer]
    if (task.tool === 'core') return [corePoint(data, sample.value), 1]
    return completed()
  }
  if (practice || action.down || action.transfer) return current()
  if (action.approach < 1) return interpolate(prior(), current(), action.approach)
  if (action.withdraw > 0) return interpolate(current(), completed(), action.withdraw)
  return current()
}

export function landmark(data, mode, index, sample, view, compact, split, contact) {
  const outer = view === 'whole'
  const [point, layer] =
    mode === 'disease'
      ? lesionPoint(data, index, sample, outer)
      : operationPoint(data, index, sample, contact)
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
  // A handoff can cross exploded layers. Blend their displacement along
  // with the contact so the guide never teleports by a whole tooth width.
  const shiftFor = (i) => (Array.isArray(i) ? mix(shiftFor(i[0]), shiftFor(i[1]), i[2]) : offset[i])
  const shift = shiftFor(layer)
  return along(point, shift, split)
}
