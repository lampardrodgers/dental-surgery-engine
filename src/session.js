import { fdiCodes } from './dentition.js'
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
  'selected',
]
export function saveSession(state, caseIndex, step, brushRadius, edits) {
  return JSON.stringify(
    {
      format: 'dental-studio/1',
      module: state.module || '',
      caseIndex,
      step,
      brushRadius,
      controls: Object.fromEntries(keys.map((k) => [k, state[k]])),
      edits,
    },
    null,
    2,
  )
}

export function readSession(text) {
  const raw = JSON.parse(text)
  function check(ok) {
    if (!ok) throw Error('无效或不兼容的演示文件')
  }
  const num = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
  const vector = (v, n, min, max) =>
    Array.isArray(v) && v.length === n && v.every((t) => num(t, min, max))
  check(raw?.format === 'dental-studio/1' && raw.controls)
  const { module, caseIndex, step, edits, brushRadius } = raw
  check(['', 'procedure', 'disease'].includes(module))
  const s = raw.controls
  if (s.tooth === undefined) s.tooth = 37
  check(fdiCodes.includes(s.tooth))
  if (module) {
    check(
      !s.worn &&
        Number.isInteger(caseIndex) &&
        Number.isInteger(step) &&
        lessons[module][caseIndex]?.stages[step],
    )
  }
  check(num(brushRadius, 0.3, 1.8))
  check(
    Array.isArray(edits) &&
      edits.length <= 2000 &&
      edits.every((e) => Array.isArray(e) && vector(e[0], 3, -12, 12) && num(e[1], 0.3, 1.8)),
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
  check(Number.isInteger(s.selected) && num(s.selected, 0, 6))
  check([s.face, s.tags, s.worn].every((v) => typeof v === 'boolean'))
  const state = initial()
  for (const k of keys) state[k] = s[k]
  state.open = s.view === 'anatomy'
  return { state, module, caseIndex, step, brushRadius, edits }
}
