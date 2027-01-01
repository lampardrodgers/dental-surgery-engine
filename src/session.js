import { demoFrame, track } from './timeline.js'
import { treatments, targetCount, phaseOf, firstLayer } from './treatment.js'
import { info, fdiCodes } from './dentition.js'
import { initial } from './state.js'
import { lessons } from './cases.js'

const keys = [
  'view',
  'yaw',
  'pitch',
  'zoom',
  'pan',
  'cut',
  'normal',
  'opacity',
  'explode',
  'tags',
  'face',
  'worn',
  'tooth',
  'pinned',
]
export function saveSession(state, caseIndex, step, brushRadius, edits, attempt = null) {
  return JSON.stringify(
    {
      format: 'dental-studio/4',
      module: state.module || '',
      caseIndex,
      step: attempt?.phase ?? step,
      attempt,
      brushRadius,
      controls: {
        ...Object.fromEntries(keys.map((k) => [k, state[k]])),
        // Older readers require an opacity editor index, even without a pin.
        selected: Math.max(0, state.pinned ?? -1),
      },
      edits,
    },
    null,
    2,
  )
}

// A saved integer in playback means the previous action has finished.
// In practice the same integer denotes the next task, possibly half done.
const legacyTools = [
  ['bur', 'spray', 'brush', 'prime', 'inject', 'lamp', 'polish'],
  ['bur', 'spoon', 'file', 'wash', 'dry', 'cone', 'inject', 'prepare', 'cement'],
  [],
  ['core', 'prepare', 'trial', 'cement'],
  ['scaler', 'buff', 'review'],
]
function migrateTreatment(index, step, exercise, check) {
  const old = legacyTools[index]
  check(Number.isFinite(step) && step >= 0 && step <= old.length)
  if (index === 2) return 0
  if (step === old.length) return treatments[index].tasks.length
  if (exercise) {
    check(index <= 1 && Number.isInteger(step))
    if (index === 0 && old[step] === 'inject') {
      const amount = exercise.values?.[0]
      check(
        Array.isArray(exercise.values) &&
          exercise.values.length === 1 &&
          Number.isFinite(amount) &&
          amount >= 0 &&
          amount < 1,
      )
      const first = amount < firstLayer
      exercise.values = [first ? amount / firstLayer : (amount - firstLayer) / (1 - firstLayer)]
      return phaseOf(0, first ? 'base' : 'inject')
    }
    return phaseOf(index, old[step])
  }
  if (!step) return 0
  if (Number.isInteger(step)) return phaseOf(index, old[step - 1]) + 1
  const k = Math.floor(step)
  if (index === 0 && old[k] === 'inject') {
    // Old files stored a clock fraction, including instrument travel.
    // Recover the amount, then find that level on the new two-pass curve.
    const { intervals } = track('procedure', 0, 1)
    const last = phaseOf(0, 'inject')
    const frame = (phase, t) => demoFrame(0, phase, 1, intervals[phase] * t)
    const amount = frame(last, step - k).value
    const phase = amount < firstLayer ? phaseOf(0, 'base') : last
    let lo = 0,
      hi = 1
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2
      if (frame(phase, mid).effect.resin < amount) lo = mid
      else hi = mid
    }
    return phase + hi
  }
  return phaseOf(index, old[k]) + (step - k)
}

export function readSession(text) {
  const raw = JSON.parse(text)
  function check(ok) {
    if (!ok) throw Error('无效或不兼容的演示文件')
  }
  const num = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
  const vector = (v, n, min, max) =>
    Array.isArray(v) && v.length === n && v.every((t) => num(t, min, max))
  check(
    ['dental-studio/1', 'dental-studio/2', 'dental-studio/3', 'dental-studio/4'].includes(
      raw?.format,
    ) && raw.controls,
  )
  const { module, caseIndex, edits, brushRadius } = raw
  check(['', 'procedure', 'disease'].includes(module))
  const s = raw.controls
  if (s.tooth === undefined) s.tooth = 37
  check(fdiCodes.includes(s.tooth))
  let step = raw.step
  if (module) {
    check(Number.isInteger(caseIndex) && !!lessons[module][caseIndex])
    if (['dental-studio/1', 'dental-studio/2'].includes(raw.format)) {
      check(Number.isInteger(step) && step >= 0)
      if (module === 'procedure') {
        // Old landmarks describe the result *after* a step. A partial
        // attempt instead refers to the next action and keeps its own values.
        if (raw.format === 'dental-studio/1' && caseIndex < 2) {
          check(!raw.attempt)
          step = [
            [0, 1, 3, 5],
            [0, 1, 3, 5, 7],
          ][caseIndex][step]
        }
        const landmarks = [
          [0, 1, 3, 5, 6, 7],
          [0, 1, 2, 3, 4, 6, 7, 9],
          [0],
          [0, 2, 3, 4],
          [0, 0.5, 1, 3],
        ]
        const active = [
          [0, 2, 4, 5, 6, 7],
          [0, 1, 2, 3, 5, 6, 8, 9],
        ]
        step = (raw.attempt ? active : landmarks)[caseIndex]?.[step]
      }
    }
    if (raw.format !== 'dental-studio/4' && module === 'procedure') {
      step = migrateTreatment(caseIndex, step, raw.attempt, check)
    }
    check(num(step, 0, lessons[module][caseIndex].stages.length - 1))
  }
  let attempt = null
  if (raw.attempt != null) {
    const { index, values } = raw.attempt
    const phase = step
    check(
      module === 'procedure' &&
        !!treatments[index] &&
        (raw.format === 'dental-studio/4' || index < 2) &&
        index === caseIndex &&
        raw.attempt.phase === raw.step &&
        Number.isInteger(phase),
    )
    const count = targetCount(treatments[index].tasks[phase], info(s.tooth).channels)
    check(vector(values, count, 0, 1) && (!count || values.some((v) => v < 1)))
    attempt = { index, phase, values }
  }
  check(num(brushRadius, 0.3, 1.8))
  check(
    Array.isArray(edits) &&
      edits.length <= 2000 &&
      edits.every(
        (e, i) =>
          Array.isArray(e) &&
          (e.length === 2 || (e.length === 3 && e[2] === true && i > 0)) &&
          vector(e[0], 3, -12, 12) &&
          num(e[1], 0.3, 1.8),
      ),
  )
  check(['whole', 'anatomy', 'xray', 'section', 'explode'].includes(s.view))
  check(
    num(s.yaw, -1e6, 1e6) &&
      num(s.pitch, -1.57, 1.57) &&
      num(s.zoom, 0.56, 5) &&
      vector(s.pan, 2, -100000, 100000),
  )
  check(vector(s.normal, 3, 0, 1) && ['100', '010', '001'].includes(s.normal.join('')))
  check(vector(s.opacity, 7, 0, 1) && num(s.explode, 0, 1) && num(s.cut, -10, 20))
  if (s.pinned === undefined) s.pinned = -1
  check(Number.isInteger(s.pinned) && num(s.pinned, -1, 6))
  if (s.selected !== undefined) check(Number.isInteger(s.selected) && num(s.selected, 0, 6))
  check([s.face, s.tags, s.worn].every((v) => typeof v === 'boolean'))
  const state = initial()
  for (const k of keys) state[k] = s[k]
  state.open = s.view === 'anatomy'
  return { state, module, caseIndex, step, brushRadius, edits, attempt }
}
