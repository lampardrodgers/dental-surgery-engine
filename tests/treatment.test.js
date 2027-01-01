import { meshes } from '../src/arch.js'
import { crownShell } from '../src/crown.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fdiCodes, info } from '../src/dentition.js'
import { canalNames, measureSites } from '../src/sites.js'
import { initial } from '../src/state.js'
import { effectAt, lessons } from '../src/cases.js'
import {
  advance,
  newAttempt,
  progress,
  phaseOf,
  treatments,
  treatmentEffect,
} from '../src/treatment.js'
import { demoFrame, lead, passTime, track } from '../src/timeline.js'
import { readSession, saveSession } from '../src/session.js'
import { cutField } from '../src/edit.js'

test('Every entry is on the surface with dentine between the restorative cavity and pulp', () => {
  for (const code of fdiCodes.filter((n) => !info(n).mirror)) {
    const name = code === 37 ? 'pearl' : 'tooth-' + code
    const data = gunzipSync(
      readFileSync(new URL('../public/models/' + name + '.bin.gz', import.meta.url)),
    )
    for (const id of [code, code + 10]) {
      const { main, side, root, paths } = measureSites(data, id)
      assert.equal(paths.length, canalNames(id).length)
      for (const site of [main, side, root]) {
        assert.ok(site.enamel > 0 && site.cavity > site.enamel, id + ' enamel')
        assert.ok(site.wall > site.cavity && site.length > site.wall, id + ' wall')
        assert.ok(Math.abs(Math.hypot(...site.normal) - 1) < 1e-6)
      }
      assert.equal(main.normal[2] < 0, info(id).index < 4)
    }
  }
})
test('All 32 positions allow manual treatment to reach every playback state', () => {
  for (const tooth of fdiCodes)
    for (const index of [0, 1, 3, 4, 5, 6]) {
      const channels = info(tooth).channels
      const plan = treatments[index]
      let a = newAttempt(index, channels)
      for (let i = 0; i < plan.tasks.length; i++) {
        assert.equal(a.phase, i)
        const task = plan.tasks[i]
        assert.deepEqual(
          treatmentEffect(index, i, a.values, channels),
          effectAt('procedure', index, i, channels),
        )
        assert.equal(task.title, lessons.procedure[index].stages[i + 1][0])
        assert.equal(advance(a, -1, 1, channels), a)
        assert.equal(advance(a, 0, NaN, channels), a)
        const count = a.values.length
        for (let j = 0; j < count; j++) {
          const previous = progress(a)
          a = advance(a, j, 0.5, channels)
          assert.ok(progress(a) > previous)
          const preview = demoFrame(index, i, channels, lead + passTime(task) * (j + 0.5))
          for (let k = 0; k < count; k++)
            assert.ok(Math.abs(a.values[k] - preview.attempt.values[k]) < 1e-5)
          const state = { ...initial(), module: 'procedure', tooth }
          const restored = readSession(saveSession(state, index, 0, 0.9, [], a))
          assert.deepEqual(restored.attempt, a)
          a = advance(a, j, 0.5, channels)
        }
      }
      assert.equal(progress(a), 1)
      assert.equal(a.values.length, 0)
    }
})

test('Canal state and bur zones are isolated, then restore as independent data', () => {
  const fx = treatmentEffect(1, phaseOf(1, 'file'), [0.74, 0.11, 1, 0], 4)
  assert.deepEqual(fx.clean, [0.74, 0.11, 1, 0])
  assert.deepEqual(fx.fill, [0, 0, 0, 0])
  const filling = treatmentEffect(1, phaseOf(1, 'cone'), [0.4, 0, 1], 3)
  assert.deepEqual(filling.fill, [0.4, 0, 1, 0])
  assert.deepEqual(filling.clean, [1, 1, 1, 0])
  const prep = treatmentEffect(0, phaseOf(0, 'bur'), [0, 1, 0.25])
  assert.deepEqual(prep.cuts, [0, 1, 0.25])
  assert.equal(prep.resin, 0)
  const src = { ...initial(), tooth: 16, module: 'procedure' }
  const obj = JSON.parse(saveSession(src, 1, 0, 0.84, [], newAttempt(1, 4, phaseOf(1, 'file'))))
  obj.attempt.values = [1, 0.5, 0]
  assert.throws(() => readSession(JSON.stringify(obj)))
  obj.attempt.values = [0, 0, 0, 4]
  assert.throws(() => readSession(JSON.stringify(obj)))
  obj.controls.tooth = 99
  assert.throws(() => readSession(JSON.stringify(obj)))
})
test('Legacy treatment stage numbers are migrated without changing the intended result', () => {
  const o = JSON.parse(saveSession({ ...initial(), module: 'procedure' }, 1, 4, 0.84, []))
  o.format = 'dental-studio/1'
  delete o.controls.tooth
  assert.equal(readSession(JSON.stringify(o)).step, treatments[1].tasks.length)
  assert.equal(readSession(JSON.stringify(o)).state.tooth, 37)
})
test('A continuous freehand gesture undoes as one stroke after save and load', () => {
  const a = cutField()
  a.add([1, 4, 1], 0.6)
  const first = a.pixels.slice()
  a.add([1, 4, 2], 0.6)
  a.add([1, 4, 3], 0.6, true)
  assert.equal(a.count, 2)
  const b = cutField()
  b.restore(
    readSession(saveSession({ ...initial(), module: 'procedure' }, 2, 0, 0.6, a.history)).edits,
  )
  assert.equal(b.count, 2)
  b.undo()
  assert.deepEqual(b.pixels, first)
})

test('All 16 crown forms are closed shells with a smooth margin', () => {
  const archive = gunzipSync(readFileSync(new URL('../public/models/arch.bin.gz', import.meta.url)))
  const models = meshes(archive)
  assert.equal(models.size, 16)
  for (const [id, g] of models) {
    const shell = crownShell(g)
    const p = shell.attributes.position
    shell.computeBoundingBox()
    assert.ok(Math.abs(shell.boundingBox.min.y - 2.18) < 0.0001)
    const ids = shell.index.array
    const edges = new Map()
    let rings = 0
    for (let k = 0; k < ids.length; k += 3) {
      for (let j = 0; j < 3; j++) {
        const a = ids[k + j],
          b = ids[k + ((j + 1) % 3)]
        assert.ok(a !== b && a < p.count && b < p.count)
        if (Math.abs(p.getY(a) - 2.18) < 0.0001 && Math.abs(p.getY(b) - 2.18) < 0.0001) rings++
        const key = Math.min(a, b) * p.count + Math.max(a, b)
        edges.set(key, (edges.get(key) || 0) + (a < b ? 1 : -1))
      }
    }
    assert.ok(rings > 80)
    assert.equal([...edges.values()].filter((n) => n !== 0).length, 0, 'FDI ' + id)
  }
})

test('Every clinical chapter has readable steps, distinct identifiers and non-operative checkpoints', () => {
  assert.deepEqual(
    treatments.map((plan) => plan?.tasks.length ?? 0),
    [15, 26, 0, 14, 9, 10, 14],
  )
  for (const plan of treatments.filter(Boolean)) {
    const seen = new Set()
    for (const task of plan.tasks) {
      assert.ok(
        task.group && task.hint && task.title && task.result && task.material && task.device,
      )
      assert.ok(!seen.has(task.tool), task.tool)
      seen.add(task.tool)
    }
    assert.ok(plan.tasks.some((task) => task.kind === 'observe'))
  }
})
test('First increment, trial cones, temporary crowns and subgingival deposits have separate states', () => {
  const done = (index, tool) => treatmentEffect(index, phaseOf(index, tool) + 1)
  const first = done(0, 'baseLight')
  assert.equal(first.resin, 0.48)
  assert.equal(first.baseCure, 1)
  assert.equal(first.cure, 0)
  assert.equal(done(0, 'lamp').resin, 1)
  assert.equal(done(0, 'lamp').cure, 1)
  assert.deepEqual(done(1, 'fit').fill, [0, 0, 0, 0])
  assert.deepEqual(done(1, 'verify').fill, [1, 1, 1, 1])
  for (const index of [1, 3]) {
    assert.equal(done(index, 'lab').temporary, 1)
    assert.equal(done(index, 'remove').crown, 0)
    assert.equal(done(index, 'trial').trial, 1)
    const cement = done(index, 'cement')
    assert.equal(cement.cement, 1)
    assert.equal(cement.trial, 0)
    assert.equal(cement.temporary, 0)
  }
  assert.deepEqual(done(4, 'scaler'), { gum: 2, calculus: 0, subgingival: 1, buff: 0 })
  assert.equal(done(4, 'debride').subgingival, 0)
  assert.equal(done(4, 'home').gum, 2)
  assert.equal(done(4, 'review').gum, 1)
})
test('Version 3 chooses the same tool and tooth, including unequal root work and a split filling', () => {
  const legacy = (index, step, values) => {
    const s = JSON.parse(
      saveSession({ ...initial(), module: 'procedure', tooth: 16 }, index, step, 1, []),
    )
    s.format = 'dental-studio/3'
    if (values) s.attempt = { index, phase: step, values }
    return readSession(JSON.stringify(s))
  }
  assert.equal(legacy(1, 3.25).step, phaseOf(1, 'wash') + 0.25)
  assert.deepEqual(legacy(1, 3, [1, 0.7, 0, 0.41]).attempt, {
    index: 1,
    phase: phaseOf(1, 'wash'),
    values: [1, 0.7, 0, 0.41],
  })
  const { intervals } = track('procedure', 0, 1)
  for (const t of [0.2, 0.365, 0.5, 0.59, 0.93]) {
    const old = phaseOf(0, 'inject')
    const expected = demoFrame(0, old, 1, t * intervals[old]).value
    const pos = legacy(0, 4 + t).step
    const phase = Math.floor(pos)
    const newValue = demoFrame(0, phase, 1, (pos - phase) * intervals[phase]).effect.resin
    assert.ok(Math.abs(newValue - expected) < 1e-7)
  }
  for (const v of [0, 0.24, 0.48, 0.92]) {
    const a = legacy(0, 4, [v]).attempt
    assert.ok(Math.abs(v - treatmentEffect(0, a.phase, a.values).resin) < 1e-10)
  }
  for (const [index, last] of [
    [0, 7],
    [1, 9],
    [3, 4],
    [4, 3],
  ]) {
    assert.equal(legacy(index, 0).step, 0)
    assert.equal(legacy(index, last).step, treatments[index].tasks.length)
    assert.throws(() => legacy(index, last + 0.1))
  }
  assert.equal(legacy(3, 3).step, phaseOf(3, 'trial') + 1)
  assert.equal(legacy(4, 1).step, phaseOf(4, 'scaler') + 1)
  assert.equal(legacy(0, 0, [0.1, 0, 1]).step, phaseOf(0, 'bur'))
  assert.throws(() => legacy(0, 4, [1.01]))
  assert.throws(() => legacy(1, 4, [0, 0.3]))
})
