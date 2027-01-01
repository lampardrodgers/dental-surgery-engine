import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lessons, effectAt } from '../src/cases.js'
import { info, fdiCodes } from '../src/dentition.js'
import { diseaseAt, diseaseCue } from '../src/pathology.js'
import {
  cueStart,
  lead,
  passTime,
  track,
  demoFrame,
  lessonCamera,
  sampleLesson,
} from '../src/timeline.js'
import { phaseOf, treatments, targetCount } from '../src/treatment.js'
import { initial } from '../src/state.js'
import { saveSession, readSession } from '../src/session.js'

test('All pathology parameters move continuously and monotonically between explicit landmarks', () => {
  for (const [i, lesson] of lessons.disease.entries()) {
    const line = track('disease', i, 1)
    assert.equal(line.last, lesson.stages.length - 1)
    for (let j = 0; j <= line.last; j++) {
      const a = effectAt('disease', i, j)
      const here = diseaseAt(i, j)
      if (i === 1) delete here.fragment
      assert.deepEqual(here, a)
      assert.equal(diseaseCue(i, j)[0], lesson.stages[j][0])
      if (j === line.last) continue
      const b = effectAt('disease', i, j + 1)
      const seen = new Set()
      let prev = a
      for (let k = 1; k <= 100; k++) {
        const x = j + k / 100
        const next = diseaseAt(i, x)
        assert.ok(Math.abs(line.positionAt(line.timeAt(x)) - x) < 1e-9)
        for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
          if (typeof a[field] === 'boolean') continue
          const range = (b[field] || 0) - (a[field] || 0)
          const delta = (next[field] || 0) - (prev[field] || 0)
          assert.ok(delta * range >= 0)
          assert.ok(Math.abs(delta) <= Math.abs(range) * 0.021 + 1e-9)
        }
        seen.add(JSON.stringify(next))
        prev = next
      }
      assert.equal(seen.size, 100, lesson.name + ' ' + j)
    }
  }
})
test('All FDI procedures preserve camera position and material amounts across handoffs', () => {
  for (const code of fdiCodes) {
    const d = info(code),
      sites = { front: d.index < 4, profile: d, paths: d.paths }
    for (const index of [0, 1, 3, 4, 5, 6]) {
      const line = track('procedure', index, d.channels)
      const plan = treatments[index]
      assert.equal(line.last, plan.tasks.length)
      for (const [k, task] of plan.tasks.entries()) {
        assert.ok(task.device && task.material && task.result)
        const poised = sampleLesson('procedure', index, cueStart(index, k + 1, line), sites, line)
        assert.equal(poised.task, task)
        assert.equal(poised.attempt.phase, k)
        assert.ok(poised.values.every((x) => !x))
        const starting = sampleLesson('procedure', index, k, sites, line)
        const done = sampleLesson('procedure', index, k + 1, sites, line)
        assert.deepEqual(starting.effect, demoFrame(index, k, d.channels, 0).effect)
        assert.deepEqual(done.effect, demoFrame(index, k, d.channels, line.intervals[k]).effect)
        const n = targetCount(task, d.channels)
        assert.equal(done.task.title, task.title)
        for (let j = 0; j < n; j++) {
          const time = lead + passTime(task) * (j + 0.5)
          const cursor = line.positionAt(line.marks[k] + time)
          const sample = sampleLesson('procedure', index, cursor, sites, line)
          assert.equal(sample.slot, j)
          assert.ok(Math.abs(sample.value - 0.5) < 1e-8)
          assert.equal(sample.task.group.length > 0, true)
          if (task.kind === 'observe') assert.equal(sample.action, null)
          else assert.ok(sample.action.down && sample.action.task === task)
          if (
            [
              'mirror',
              'dam',
              'locate',
              'measure',
              'glide',
              'fit',
              'scan',
              'margin',
              'bite',
              'implantScan',
              'rinseSocket',
              'probe',
            ].includes(task.tool) ||
            (task.kind === 'observe' && !['review', 'integrate', 'healSocket'].includes(task.tool))
          ) {
            assert.deepEqual(sample.effect, starting.effect)
            assert.deepEqual(sample.effect, done.effect)
          } else {
            assert.notDeepEqual(sample.effect, starting.effect)
            assert.notDeepEqual(sample.effect, done.effect)
          }
          if (j > 0) {
            const cut = lead + passTime(task) * j
            const m = demoFrame(index, k, d.channels, cut - 0.01)
            const n = demoFrame(index, k, d.channels, cut + 0.01)
            assert.deepEqual(m.effect, n.effect)
            assert.equal(m.action.opacity, 1)
            assert.ok(Math.abs(m.action.lateral - n.action.lateral) < 0.001)
          }
        }
        if (k > 0) {
          const a = lessonCamera(index, k - 1e-8, sites, line)
          const b = lessonCamera(index, k + 1e-8, sites, line)
          assert.ok(Math.abs(Math.sin(a.yaw) - Math.sin(b.yaw)) < 1e-6)
          assert.ok(Math.abs(Math.cos(a.yaw) - Math.cos(b.yaw)) < 1e-6)
          assert.ok(Math.abs(a.cut - b.cut) < 1e-6)
          assert.ok(Math.abs(a.zoom - b.zoom) < 1e-6)
        }
      }
    }
  }
})
test('Sessions round-trip continuous time and migrate active steps separately from completed ones', () => {
  for (const module of ['procedure', 'disease']) {
    const s = { ...initial(), module, tooth: 16 }
    const saved = saveSession(s, 1, 1.824534125, 1, [])
    assert.equal(readSession(saved).step, 1.824534125)
    const bad = JSON.parse(saved)
    for (const x of [-0.01, null, '1', lessons[module][1].stages.length]) {
      bad.step = x
      assert.throws(() => readSession(JSON.stringify(bad)))
    }
  }
  const data = JSON.parse(
    saveSession({ ...initial(), module: 'procedure', tooth: 16 }, 1, 4, 1, []),
  )
  data.format = 'dental-studio/2'
  assert.equal(readSession(JSON.stringify(data)).step, phaseOf(1, 'wash') + 1)
  data.attempt = { index: 1, phase: 4, values: [0.325, 0, 1, 0.2] }
  assert.deepEqual(readSession(JSON.stringify(data)).attempt, {
    ...data.attempt,
    phase: phaseOf(1, 'cone'),
  })
  data.caseIndex = 0
  data.step = 1
  data.attempt = { index: 0, phase: 1, values: [0.6] }
  assert.deepEqual(readSession(JSON.stringify(data)).attempt, {
    ...data.attempt,
    phase: phaseOf(0, 'brush'),
  })
  data.attempt.phase = 0
  assert.throws(() => readSession(JSON.stringify(data)))
})

test('Root instruments move through the exchange without advancing treatment during entry or withdrawal', () => {
  const line = track('procedure', 1, 3)
  for (let k = phaseOf(1, 'bur'); k < phaseOf(1, 'cone'); k++) {
    const duration = line.intervals[k]
    const a = demoFrame(1, k, 3, duration - 415),
      b = demoFrame(1, k, 3, duration - 145)
    assert.ok(a.action.withdraw < b.action.withdraw && b.action.withdraw < 1)
    assert.deepEqual(a.effect, b.effect)
    const c = demoFrame(1, k + 1, 3, 145),
      d = demoFrame(1, k + 1, 3, 415)
    assert.ok(c.action.approach > 0 && c.action.approach < d.action.approach)
    assert.deepEqual(b.effect, c.effect)
    assert.deepEqual(c.effect, d.effect)
    assert.equal(a.action.down, false)
    assert.equal(d.action.down, false)
  }
})
