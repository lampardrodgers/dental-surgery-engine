import { clamp } from './state.js'
import {
  targetCount,
  plansFor,
  treatmentEffect,
  newAttempt,
  attemptAt,
  phaseOf,
  firstLayer,
} from './treatment.js'
import { diseaseAt, diseaseDurations, diseaseCue } from './pathology.js'
import { lessonsFor } from './cases.js'
import { canalNames, rootAngle, isSweep, sweepAngle } from './sites.js'

export const smooth = (t, min = 0, max = 1) => {
  const u = clamp((t - min) / (max - min), 0, 1)
  return u * u * (3 - 2 * u)
}
const lerp = (a, b, t) => a + (b - a) * t

// Reserved time for camera movement and bringing instruments in and out.
// Contact times stay fixed so older saved sessions keep their material amounts.
export const lead = 940
export const tail = 660
export const passTime = (task) => task.ms + 1250
export function track(module, index, channels, edition = 'full') {
  const plan = module === 'procedure' ? plansFor(edition)[index] : null
  const intervals =
    module === 'disease'
      ? diseaseDurations(index)
      : plan?.tasks.map((task) => lead + passTime(task) * targetCount(task, channels) + tail) || []
  const marks = [0]
  for (const duration of intervals) marks.push(marks.at(-1) + duration)
  const last = intervals.length,
    total = marks.at(-1)
  const timeAt = (cursor) => {
    const k = clamp(cursor, 0, last),
      n = Math.floor(k)
    return marks[n] + (k - n) * (intervals[n] || 0)
  }
  const positionAt = (time) => {
    if (time >= total) return last
    if (time <= 0) return 0
    const i = marks.findIndex((m) => m > time) - 1
    return i + (time - marks[i]) / intervals[i]
  }
  return { intervals, marks, last, total, timeAt, positionAt, edition, plan }
}

// Adjacent passes have just a fraction of a second for retraction.
// A short acceleration and braking ramp avoids a high peak speed during
// the long trip from the apex. Both tangents are zero at the handoff.
function exchange(t) {
  const k = 0.16
  const x = clamp(t, 0, 1)
  const d = Math.min(x, 1 - x)
  const v = (d < k ? (0.5 * d * d) / k : d - k * 0.5) / (1 - k)
  return x < 0.5 ? v : 1 - v
}

export function demoFrame(index, phase, channels, time, edition = 'full') {
  const plan = plansFor(edition)[index]
  const task = plan.tasks[phase]
  const n = targetCount(task, channels)
  const span = passTime(task),
    duration = lead + tail + n * span
  const clock = clamp((time - lead) / span, 0, n)
  const slot = Math.min(n - 1, Math.floor(clock))
  const local = clock - slot
  // A small linear component makes gradual changes visible even near the ends.
  const t = clamp((local - 0.155) / 0.69, 0, 1)
  const value = lerp(t, smooth(t), 0.38)
  const values = Array.from({ length: n }, (_, i) => (i < slot ? 1 : i > slot ? 0 : value))
  const attempt = values.every((x) => x >= 1)
    ? newAttempt(index, channels, phase + 1, edition)
    : attemptAt(index, phase, values, edition)
  // When the next task shares the same view, two empty camera holds used
  // to freeze the instrument for 1.6 s. Reuse that time for the exchange.
  const arrival = phase === 0 ? 360 : 95
  const departure = duration - (phase === plan.tasks.length - 1 ? tail : 95)
  const approach = slot === 0 ? smooth(time, arrival, lead + 0.155 * span) : exchange(local / 0.155)
  const withdraw =
    slot === n - 1
      ? smooth(time, duration - tail - 0.155 * span, departure)
      : exchange((local - 0.845) / 0.155)
  const visible = time > arrival && time < departure && task.kind !== 'observe'
  // On adjacent passes, the same tool lifts, travels across the opening and
  // returns to contact. It leaves the shot only when the instrument changes.
  const transfer = (slot > 0 && local < 0.155) || (slot < n - 1 && local > 0.845)
  const lateral = slot - (slot > 0 ? 0.5 * (1 - approach) : 0) + (slot < n - 1 ? 0.5 * withdraw : 0)
  const action = visible
    ? {
        task,
        index,
        slot,
        value,
        automatic: true,
        down: t > 0 && t < 1,
        approach,
        withdraw,
        local,
        transfer,
        lateral,
        opacity:
          smooth(time, arrival, arrival + 240) * (1 - smooth(time, departure - 240, departure)),
      }
    : null
  const effect = treatmentEffect(index, phase, values, channels, edition)
  return {
    effect,
    previousTask: plan.tasks[phase - 1],
    attempt,
    action,
    task,
    phase,
    slot,
    n,
    value,
    values,
    time,
    duration,
    done: time >= duration,
  }
}

// Jump to a ready instrument rather than an already-completed action.
// The first contact still starts at zero when entering practice from here.
export function cueStart(index, section, line) {
  if (!section) return 0
  const task = line.plan.tasks[section - 1]
  return section - 1 + (lead + 0.14 * passTime(task)) / line.intervals[section - 1]
}

// Match the *operation*, not the relative length of the two programmes.
// Integer cursors mean completed steps. For a full-only checkpoint keep
// the last common result instead of skipping forward to an untreated step.
export function equivalentStep(index, cursor, from, to) {
  if (from.edition === to.edition || !cursor) return cursor
  if (cursor >= from.last) return to.last
  const k = Math.ceil(cursor) - 1
  const tool = from.plan.tasks[k].tool
  if (index === 0 && ['base', 'baseLight', 'inject'].includes(tool)) {
    // The single pass fills the entire cavity. Preserve its level when
    // switching to or from two passes, including the intervening light cure.
    const time = from.intervals[k] * (cursor - k)
    const amount = demoFrame(0, k, 1, time, from.edition).effect.resin
    const first = to.edition === 'full' && amount < firstLayer
    const phase = phaseOf(0, first ? 'base' : 'inject', to.edition)
    if (amount <= 0) return cueStart(0, phase + 1, to)
    if (amount >= 1) return phase + 1
    let lo = 0,
      hi = 1
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2
      const frame = demoFrame(0, phase, 1, to.intervals[phase] * mid, to.edition)
      if (frame.effect.resin < amount) lo = mid
      else hi = mid
    }
    return phase + hi
  }
  for (let i = k; i >= 0; --i) {
    const id = from.plan.tasks[i].tool
    const match =
      index === 1 && id === 'crown' ? 'cement' : index === 1 && id === 'cement' ? 'crown' : id
    const phase = to.plan.tasks.findIndex((task) => task.tool === match)
    if (phase >= 0) return phase + (i === k ? cursor - k : 1)
  }
  return 0
}

export function sampleLesson(module, index, position, sites, line) {
  const channels = sites.paths.length
  const course = lessonsFor(module, line.edition)[index]
  const last = course.stages.length - 1
  const pos = clamp(position, 0, last)
  const k = Math.floor(pos),
    fraction = pos - k
  const section = pos === 0 ? 0 : Math.ceil(pos)
  if (module === 'disease') {
    const [title, description] = diseaseCue(index, pos)
    return {
      effect: diseaseAt(index, pos),
      title,
      description,
      phase: k,
      section,
      action: null,
      slot: 0,
    }
  }
  if (!fraction) {
    const [title, description] = course.stages[k]
    const task = line.plan?.tasks[k - 1]
    return {
      effect: treatmentEffect(index, k, [], channels, line.edition),
      title,
      description,
      section: k,
      phase: k,
      task,
      slot: 0,
      action: null,
    }
  }
  const frame = demoFrame(index, k, channels, fraction * line.intervals[k], line.edition)
  const task = frame.task
  const spot =
    task.kind === 'canals'
      ? canalNames(sites.profile.code)[frame.slot]
      : task.kind === 'zones'
        ? ['左区', '中区', '右区'][frame.slot]
        : ''
  return { ...frame, section, title: task.title, description: task.result, spot }
}

// Camera directions are expressed in tooth space. Crossing from an open
// section to a translucent inspection moves the cut plane through the crown
// and interpolates opacity instead of abruptly switching to a different shot.
export function shot(view, yaw, pitch, zoom = 1, x = 0, y = 0) {
  const xray = view === 'xray'
  return {
    yaw,
    pitch,
    zoom,
    pan: [x, y],
    cut: view === 'anatomy' ? 0 : 10,
    opacity: xray ? [0.27, 0.23, 0.24, 0.58, 1, 1, 1] : [1, 1, 1, 0.78, 1, 1, 1],
  }
}
export function blendShot(a, b, t) {
  const blend = (x, y) => lerp(x, y, t)
  // Reveal the canals after pulling back, and close the window before
  // pushing in. The section and the lighting both change continuously.
  const opening = b.opacity[0] < a.opacity[0]
  const dissolve =
    a.opacity[0] === b.opacity[0] ? t : opening ? smooth(t, 0.32, 0.98) : smooth(t, 0.02, 0.68)
  const diff = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))
  return {
    yaw: a.yaw + t * diff,
    pitch: blend(a.pitch, b.pitch),
    zoom: blend(a.zoom, b.zoom),
    pan: a.pan.map((x, i) => blend(x, b.pan[i])),
    cut: lerp(a.cut, b.cut, dissolve),
    opacity: a.opacity.map((x, i) => lerp(x, b.opacity[i], dissolve)),
  }
}
function primary(index, sites) {
  if (index === 5) return shot('anatomy', -0.22, 0.14, 0.9, 0, -0.78)
  if (index === 6) return shot('whole', -0.31, 0.53, 0.89, 0, -3.8)
  if (index === 3) return shot('whole', 0.41, 0.41, 0.94)
  if (index === 4) return shot('whole', -0.32, 0.15, 0.93)
  return shot('anatomy', sites.front ? 1.37 : -0.31, sites.front ? 0.13 : 0.24)
}
export function taskShot(index, phase, sites, edition = 'full') {
  const task = plansFor(edition)[index]?.tasks[phase]
  if (!task) return primary(index, sites)
  const { tool, kind } = task
  if (index === 5) {
    if (tool === 'release' || tool === 'comfort') return shot('whole', -0.16, 0.42, 0.89, 0, -0.3)
    if (tool === 'extract') return shot('anatomy', -0.16, 0.1, 0.63, 0, 4.3)
    if (
      tool === 'inspectSocket' ||
      tool === 'rinseSocket' ||
      tool === 'gauze' ||
      tool === 'aftercare'
    )
      return shot('whole', -0.23, 0.94, 0.91, 0, -2.01)
    if (tool === 'healSocket') return shot('anatomy', -0.13, 0.22, 0.9, 0, -3.21)
    return primary(index, sites)
  }
  if (index === 6) {
    if (tool === 'expose' || tool === 'comfort') return shot('whole', -0.27, 0.83, 0.95, 0, -1.5)
    if (tool === 'fixture') return shot('anatomy', -0.14, 0.1, 0.82, 0, 0.55)
    if (tool === 'implantScan' || tool === 'woundCheck')
      return shot('whole', -0.34, 0.5, 0.92, 0, -1.27)
    if (tool === 'ceramic') return shot('anatomy', -0.18, 0.15, 0.74, 0, 1.8)
    if (tool === 'bite') return shot('whole', -0.28, 0.35, 0.85, 0, 1.3)
    if (tool === 'implantReview') return shot('anatomy', -0.23, 0.12, 0.93, 0, -0.4)
    return shot(
      'anatomy',
      -0.16,
      0.16,
      0.92,
      0,
      tool === 'integrate' || tool === 'implantPlan' ? -3.06 : -0.78,
    )
  }
  if (tool === 'debride') {
    const zoom = Math.min(1.11, 7.8 / (sites.profile.radii[0] + 2.3))
    return shot('anatomy', 0.06, 0.13, zoom, 0, 0.78)
  }
  if (tool === 'mirror' || tool === 'hygiene' || tool === 'home' || tool === 'maintenance')
    return primary(index, sites)
  if (tool === 'comfort') return shot('whole', 0.19, 0.195, 0.98, 0, 0.5)
  if (tool === 'dam') return shot('whole', -0.26, 0.55, 0.92, 0, 2.12)
  if (tool === 'scan' || tool === 'register') return shot('whole', -0.33, 0.56, 0.99, 0, 2.76)
  if (tool === 'lab') return shot('whole', 0.21, 0.22, 1.04, 0, 1.78)
  if (tool === 'bite') return shot('whole', -0.14, 0.31, 0.97, 0, 2.36)
  if (tool === 'follow') return primary(index, sites)
  if (kind === 'canals' || tool === 'verify' || tool === 'exam')
    return shot('xray', rootAngle(sites.paths), 0.128, 0.826, 0, 1.56)
  if (['temporary', 'remove', 'trial', 'crown'].includes(tool))
    return shot('whole', -0.31, 0.175, 0.738, 0, 2.6)
  if (tool === 'cement') return shot('whole', -0.31, 0.175, 0.738, 0, 2.6)
  if (isSweep(tool))
    return shot('whole', sweepAngle(0) + 0.64, tool === 'prepare' ? 0.39 : 0.21, 1.01, 0, 1.78)
  if (tool === 'core') return shot('whole', 0.55, 0.53, 1.03, 0, 2.28)
  if (index === 4) return shot('whole', -0.06, 0.14, tool === 'review' ? 0.98 : 1.08, 0, 0.64)
  if (tool === 'polish' || tool === 'lamp')
    return sites.front
      ? shot('whole', Math.PI - 0.12, 0.44, 1.29, 0, 2.22)
      : shot('whole', -0.21, 0.84, 1.23, 0, 2.82)
  if (tool === 'spoon') return shot('anatomy', sites.front ? 1.39 : -0.13, 0.21, 1.12, 0, 2.62)
  return shot(
    'anatomy',
    sites.front ? 1.4 : -0.184,
    0.216,
    sites.front ? 1.34 : 1.19,
    0,
    sites.front ? 3.67 : 3.32,
  )
}
export function lessonCamera(index, pos, sites, line) {
  const count = line.last
  const phase = Math.min(Math.floor(pos), count - 1)
  const duration = line.intervals[phase],
    ms = (pos - phase) * duration
  const current = taskShot(index, phase, sites, line.edition)
  const sealed = shot('anatomy', -0.28, 0.16, 0.96)
  const socket = shot('anatomy', -0.17, 0.32, 0.89, 0, -3.22)
  const previous = line.plan.tasks[phase - 1]?.tool
  const prior =
    previous === 'cement'
      ? sealed
      : previous === 'extract'
        ? socket
        : taskShot(index, phase - 1, sites, line.edition)
  const task = line.plan.tasks[phase]
  if (task.tool === 'extract' && ms >= lead) {
    // Frame the roots as they leave, then settle on the empty socket.
    // The next shot starts here even after a backward seek.
    return blendShot(current, socket, smooth(ms, lead + 0.61 * passTime(task), duration - 95))
  }
  if (task.tool === 'cement') {
    const { value } = demoFrame(index, phase, sites.paths.length, ms, line.edition)
    return blendShot(current, sealed, smooth(value, 0.63, 0.99))
  }
  if (isSweep(task.tool)) {
    const { value } = demoFrame(index, phase, sites.paths.length, ms, line.edition)
    current.yaw = sweepAngle(value) + 0.64
  }
  // Inspection is a short change of vantage, never a cut or an injection.
  if (task.kind === 'observe' && ms > lead && ms < duration - tail) {
    const angle = Math.sin((Math.PI * (ms - lead)) / (duration - lead - tail)) ** 2
    current.zoom *= 1 + 0.065 * angle
    current.yaw += 0.12 * angle
  }
  if (ms < lead) return blendShot(prior, current, smooth(ms, 0, lead))
  if (phase === count - 1 && ms > duration - tail) {
    const end =
      index === 5
        ? shot('whole', -0.23, 0.7, 0.86, 0, -3.5)
        : index === 6
          ? shot('anatomy', -0.23, 0.12, 0.93, 0, -0.4)
          : index === 4
            ? primary(index, sites)
            : shot('anatomy', sites.front && index !== 3 ? 1.36 : -0.28, 0.16, 0.96)
    return blendShot(current, end, smooth(ms, duration - tail, duration))
  }
  return current
}
