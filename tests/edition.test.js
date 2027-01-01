import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fdiCodes, info } from '../src/dentition.js'
import { lessons, lessonsFor } from '../src/cases.js'
import { saveSession, readSession } from '../src/session.js'
import { initial } from '../src/state.js'
import { track, sampleLesson, lessonCamera, cueStart, equivalentStep } from '../src/timeline.js'
import {
  newAttempt,
  advance,
  phaseOf,
  plansFor,
  progress,
  treatmentEffect,
} from '../src/treatment.js'

const simple = plansFor('simple')
const original = [
  'bur spray brush prime inject lamp polish',
  'bur spoon file wash dry cone inject prepare crown',
  null,
  'core prepare trial cement',
  'scaler buff review',
  'loosen extract rinseSocket gauze healSocket',
  'expose osteotomy fixture healingCap integrate uncap abutment ceramic',
]
const cases = [0, 1, 3, 4, 5, 6]
const site = (code) => {
  const d = info(code)
  return { front: d.index < 4, profile: d, paths: d.paths }
}

test('Both editions keep stable case IDs, original tools and independent timelines', () => {
  assert.equal(lessonsFor('disease', 'simple'), lessons.disease)
  assert.equal(lessonsFor('procedure', 'simple')[2].manual, true)
  assert.equal(simple[2], null)
  for (const i of cases) {
    const full = track('procedure', i, 4)
    const short = track('procedure', i, 4, 'simple')
    assert.equal(short.plan.name, full.plan.name)
    assert.equal(short.plan.tasks.map((t) => t.tool).join(' '), original[i])
    assert.ok(short.total < full.total)
    assert.equal(lessonsFor('procedure', 'simple')[i].stages.length, short.last + 1)
    assert.equal(lessons.procedure[i].stages.length, full.last + 1)
    assert.equal(equivalentStep(i, 0, full, short), 0)
    assert.equal(equivalentStep(i, full.last, full, short), short.last)
    assert.equal(equivalentStep(i, short.last, short, full), full.last)
    for (const [from, to] of [
      [short, full],
      [full, short],
    ]) {
      let last = 0
      for (let n = 0; n <= from.last * 40; n++) {
        const pos = equivalentStep(i, n / 40, from, to)
        assert.ok(pos >= last - 1e-8 && pos <= to.last, [i, n, from.edition, pos, last].join('/'))
        last = pos
      }
    }
  }
})

test('All 32 teeth can hand off, save and finish all simplified exercises', () => {
  for (const tooth of fdiCodes) {
    const sites = site(tooth)
    const n = sites.paths.length
    for (const i of cases) {
      const line = track('procedure', i, n, 'simple')
      let work = newAttempt(i, n, 0, 'simple')
      for (const [k, task] of line.plan.tasks.entries()) {
        assert.ok(
          task.group && task.hint && task.device && task.result && task.material && task.title,
        )
        const pos = cueStart(i, k + 1, line)
        const ready = sampleLesson('procedure', i, pos, sites, line)
        assert.equal(ready.task, task)
        assert.deepEqual(ready.attempt, work)
        assert.equal(ready.section, k + 1)
        const shot = lessonCamera(i, pos, sites, line)
        assert.ok([shot.zoom, shot.pitch, shot.yaw, ...shot.pan].every(Number.isFinite))
        const entry = { ...initial(), module: 'procedure', tooth, edition: 'simple' }
        const file = readSession(saveSession(entry, i, pos, 0.9, []))
        assert.equal(file.step, pos)
        assert.equal(file.state.edition, 'simple')
        for (let slot = work.values.length - 1; slot >= 0; slot--) {
          const prior = progress(work)
          work = advance(work, slot, 0.45, n)
          assert.ok(progress(work) > prior)
          const restored = readSession(saveSession(entry, i, pos, 0.9, [], work))
          assert.deepEqual(restored.attempt, work)
          work = advance(restored.attempt, slot, 0.55, n)
        }
        assert.equal(work.phase, k + 1)
        const end = sampleLesson('procedure', i, k + 1, sites, line)
        assert.deepEqual(
          end.effect,
          treatmentEffect(
            i,
            k,
            ready.values.map(() => 1),
            n,
            'simple',
          ),
        )
      }
      assert.equal(progress(work), 1)
      assert.deepEqual(work.values, [])
    }
  }
})

test('Switching at a filling preserves the amount across a single pass and the split cure', () => {
  const full = track('procedure', 0, 1)
  const short = track('procedure', 0, 1, 'simple')
  const sites = site(11)
  for (const [from, to] of [
    [full, short],
    [short, full],
  ]) {
    const first = phaseOf(0, from === full ? 'base' : 'inject', from.edition)
    const last = phaseOf(0, 'inject', from.edition) + 1
    for (let n = first * 25; n <= last * 25; n++) {
      const k = n / 25
      const before = sampleLesson('procedure', 0, k, sites, from)
      const after = sampleLesson('procedure', 0, equivalentStep(0, k, from, to), sites, to)
      assert.ok(Math.abs(before.effect.resin - after.effect.resin) < 1e-7)
    }
  }
  const resin = treatmentEffect(0, 5, [0.4], 1, 'simple')
  assert.equal(resin.resin, 1)
  assert.equal(resin.cure, 0.4)
  assert.equal(resin.baseCure, resin.cure)
  const crown = treatmentEffect(1, 8, [0.52], 3, 'simple')
  assert.equal(crown.crown, 0.52)
  assert.equal(crown.trial, 0)
  assert.equal(crown.temporary, 0)
  assert.equal(treatmentEffect(4, 3, [], 1, 'simple').subgingival, 0)
})

test('Match a partial canal by tool and channel rather than by step number', () => {
  const full = track('procedure', 1, 4)
  const short = track('procedure', 1, 4, 'simple')
  const sites = site(16)
  for (const k of [9.23, 9.41, 9.65, 9.8]) {
    const mapped = equivalentStep(1, k, full, short)
    assert.equal(mapped, k - 6)
    const a = sampleLesson('procedure', 1, k, sites, full)
    const b = sampleLesson('procedure', 1, mapped, sites, short)
    assert.equal(b.title, '冲洗根管')
    assert.deepEqual(b.values, a.values)
    assert.equal(b.spot, a.spot)
  }
})

test('Short files cannot silently open as full procedures or accept another edition’s values', () => {
  const entry = { ...initial(), module: 'procedure', tooth: 16, edition: 'simple' }
  const raw = JSON.parse(saveSession(entry, 1, 0, 1, [], newAttempt(1, 4, 3, 'simple')))
  const read = (changes) => readSession(JSON.stringify({ ...raw, ...changes }))
  assert.equal(raw.format, 'dental-studio/5')
  assert.throws(() => read({ edition: 'unknown' }))
  assert.throws(() => read({ edition: 'full' }))
  assert.throws(() => read({ format: 'dental-studio/4' }))
  assert.throws(() => read({ step: 10, attempt: null }))
  assert.throws(() => read({ attempt: { ...raw.attempt, values: [0] } }))
  assert.equal(read({ step: 9, attempt: null }).step, 9)
  assert.equal(
    readSession(saveSession({ ...entry, edition: 'full' }, 1, 21, 1, [])).state.edition,
    'full',
  )
})

test('The preferred edition never changes the disease, structure or freehand format', () => {
  for (const [module, index] of [
    ['', 0],
    ['disease', 1],
    ['procedure', 2],
  ]) {
    const text = saveSession({ ...initial(), module, edition: 'simple' }, index, 0, 1, [])
    assert.equal(JSON.parse(text).format, 'dental-studio/4')
    const restored = readSession(text)
    assert.equal(restored.state.edition, 'simple')
    assert.equal(restored.module, module)
    assert.equal(restored.step, 0)
  }
})
