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
import { advance, newAttempt, progress, treatments, treatmentEffect } from '../src/treatment.js'
import { demoFrame, lead, passTime } from '../src/timeline.js'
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
    for (const index of [0, 1]) {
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
  const fx = treatmentEffect(1, 2, [0.74, 0.11, 1, 0], 4)
  assert.deepEqual(fx.clean, [0.74, 0.11, 1, 0])
  assert.deepEqual(fx.fill, [0, 0, 0, 0])
  const filling = treatmentEffect(1, 5, [0.4, 0, 1], 3)
  assert.deepEqual(filling.fill, [0.4, 0, 1, 0])
  assert.deepEqual(filling.clean, [1, 1, 1, 0])
  const prep = treatmentEffect(0, 0, [0, 1, 0.25])
  assert.deepEqual(prep.cuts, [0, 1, 0.25])
  assert.equal(prep.resin, 0)
  const src = { ...initial(), tooth: 16, module: 'procedure' }
  const obj = JSON.parse(saveSession(src, 1, 0, 0.84, [], newAttempt(1, 4, 2)))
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
  assert.equal(readSession(JSON.stringify(o)).step, 9)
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
