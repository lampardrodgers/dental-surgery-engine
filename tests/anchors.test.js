import { fiberField } from '../src/volume.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fdiCodes, info } from '../src/dentition.js'
import { measureSites, canalPoint } from '../src/sites.js'
import { landmark } from '../src/anchors.js'
import { track, sampleLesson, lead, passTime } from '../src/timeline.js'
import { lessons } from '../src/cases.js'
import { treatments } from '../src/treatment.js'

test('Callouts follow each tooth, partial disease stage, instrument and mirrored canal', () => {
  let count = 0
  for (const base of fdiCodes.filter((c) => !info(c).mirror)) {
    const name = base === 37 ? 'pearl' : 'tooth-' + base
    const raw = gunzipSync(
      readFileSync(new URL('../public/models/' + name + '.bin.gz', import.meta.url)),
    )
    const volume = base === 37 ? raw : raw.subarray(0, 192 * 150 * 130 * 4)
    for (const code of [base, base + 10]) {
      const sites = measureSites(volume, code)
      const { channels } = info(code)
      for (const mode of ['disease', 'procedure']) {
        for (const [index, course] of lessons[mode].entries()) {
          if (course.manual) continue
          const line = track(mode, index, channels)
          for (let cursor = 0; cursor <= line.last; cursor += 0.5) {
            const sample = sampleLesson(mode, index, cursor, sites, line)
            for (const [view, compact, split] of [
              ['whole', false, 0],
              ['anatomy', false, 0],
              ['explode', true, 0.92],
              ['explode', false, 0.92],
            ]) {
              const point = landmark(sites, mode, index, sample, view, compact, split)
              const bound = split ? 34 : 12
              assert.ok(
                point.length === 3 && point.every((n) => Number.isFinite(n) && Math.abs(n) < bound),
                [code, mode, index, view, cursor, point].join(' '),
              )
            }
          }
        }
      }
      const line = track('procedure', 1, channels)
      for (const [phase, task] of treatments[1].tasks.entries()) {
        if (task.kind !== 'canals') continue
        for (const [slot, path] of sites.paths.entries()) {
          const t = line.marks[phase] + lead + passTime(task) * (slot + 0.55)
          const frame = sampleLesson('procedure', 1, line.positionAt(t), sites, line)
          const project = (contact) =>
            landmark(sites, 'procedure', 1, frame, 'xray', false, 0, contact)
          assert.equal(frame.slot, slot)
          assert.deepEqual(project(), canalPoint(path, task.tool === 'locate' ? 0.02 : frame.value))
          const contact = canalPoint(path, frame.value - 0.03)
          assert.deepEqual(project(contact), contact)
        }
      }
      count++
    }
  }
  assert.equal(count, 32)
})

test('Compact phone assets preserve the 37/47 canals, chamber and the CT specimen', () => {
  const tissue = 192 * 150 * 130 * 4
  for (const name of ['compact-pearl', 'compact-scan']) {
    const data = gunzipSync(
      readFileSync(new URL('../public/models/' + name + '.bin.gz', import.meta.url)),
    )
    assert.ok(fiberField(data, tissue).bundles.length > 0)
    const full = data.subarray(0, tissue)
    for (const code of [37, 47]) {
      const sites = measureSites(full, code)
      assert.ok(sites.top > 4)
      if (name.includes('scan')) continue
      for (const s of [sites.main, sites.side, sites.root]) {
        assert.ok(
          s.enamel < s.cavity && s.cavity < s.wall && s.wall < s.length,
          'Layer boundary ' + code,
        )
      }
      for (const line of sites.paths)
        for (const [x, y, z] of line.slice(0, 10)) {
          const off =
            ((Math.floor(109 - 10 * y) * 150 + Math.floor(75 + info(code).sign * 10 * x)) * 130 +
              Math.floor(65 - 10 * z)) *
            4
          assert.ok(full[off + 2] < 128, 'Open canal at ' + code + ' ' + [x, y, z])
        }
    }
  }
})
