import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { info, fdiCodes } from '../src/dentition.js'
import { camera } from '../src/camera.js'
import { corePoint, edgeSite, measureSites } from '../src/sites.js'
import { cavityPoint, debridement, scanPoint } from '../src/procedure-motion.js'
import { jawContact, neckY, releasePoint } from '../src/oral-motion.js'
import { canalRoute } from '../src/canal-motion.js'
import { instruments } from '../src/instruments.js'
import { track, lead, tail, passTime, sampleLesson, lessonCamera } from '../src/timeline.js'
import { landmark } from '../src/anchors.js'
import { motionDensity } from '../src/pacing.js'

const read = (name) =>
  gunzipSync(readFileSync(new URL('../public/models/' + name + '.bin.gz', import.meta.url)))
function* teeth() {
  for (const code of fdiCodes.filter((n) => !info(n).mirror)) {
    const name = code === 37 ? 'compact-pearl' : 'tooth-' + code
    const data = read(name).subarray(0, 192 * 150 * 130 * 4)
    yield measureSites(data, code)
    yield measureSites(data, code + 10)
  }
  const high = read('pearl')
  yield measureSites(high, 37)
  yield measureSites(high, 47)
}

test('Tools meet the rendered surface, prepared crown, fracture and both root margins', () => {
  for (const s of teeth()) {
    const label = 'FDI ' + s.profile.code
    for (const side of [-1, 1]) {
      const x = jawContact(s, side)
      assert.equal(Math.sign(x), side)
      assert.ok(Math.abs(s.distance(x, neckY, 0)) < 0.003, label + ' forceps')
    }
    for (let i = 0; i <= 80; i++) {
      const t = i / 80
      assert.ok(
        Math.abs(s.distance(...releasePoint(s, t).point)) < 0.003,
        label + ' gingival margin',
      )
      const point = cavityPoint(s, { task: { tool: 'polish' }, value: t })
      assert.ok(Math.abs(s.distance(...point)) < 0.003, label + ' polish')
      assert.ok(Math.abs(s.distance(...scanPoint(s, t)) + 0.68) < 0.002, label + ' scan')
      const p = corePoint(s, t)
      const [x, y, z] = p
      const fissure =
        x -
        s.profile.radii[0] * 0.528 +
        0.58 * (y - 7.5) +
        0.19 * z +
        0.068 * Math.sin(7 * y + 3 * z)
      assert.ok(fissure > 0 && s.distance(...p) < 0, label + ' core')
      for (const [tool, inset] of [
        ['prepare', 0.34],
        ['margin', 0],
        ['scaler', -0.16],
        ['probe', -0.025],
        ['buff', -0.025],
      ]) {
        const { point } = edgeSite(s, tool, t)
        assert.ok(Math.abs(s.distance(...point) + inset) < 0.002, label + ' ' + tool)
      }
      if (t <= 0.36 || t >= 0.64) {
        const { point } = debridement(s, t)
        assert.ok(Math.abs(s.distance(...point) - 0.14) < 0.001, label + ' subgingival')
        assert.equal(Math.sign(point[0]), t <= 0.36 ? 1 : -1)
      }
    }
  }
})

test('Flexible tools travel inside the access opening and the actual pulp volume', () => {
  for (const sites of teeth()) {
    const { main: site } = sites
    for (const slot of sites.paths.keys()) {
      const { route } = canalRoute(sites, slot)
      for (let i = 0; i <= 160; i++) {
        const p = route.getPointAt(i / 160).toArray()
        if (sites.distance(...p) > 0) continue
        const delta = site.point.map((x, k) => x - p[k])
        const depth = delta.reduce((s, x, k) => s + x * site.normal[k], 0)
        const radial = Math.hypot(...delta.map((x, k) => x - depth * site.normal[k]))
        // Rounded access wall in effects.glsl
        const a = radial - 1.19 * site.radius,
          b = depth - site.length,
          c = 0.48 * site.radius
        const opening = Math.max(a, b) + Math.max(0, c - Math.abs(a - b)) ** 2 / (4 * c)
        assert.ok(
          Math.min(sites.distance(...p, 2), opening) < -0.09,
          'FDI ' + sites.profile.code + ' slot ' + slot + ' sample ' + i,
        )
      }
    }
  }
})

test('Tool tips and guide rings meet continuously at every exchange in either edition', async () => {
  const kit = instruments(
    () => {},
    async () => read('arch'),
  )
  // Use real meshes and lens math without requiring a GPU in the Node suite.
  const renderer = { render() {}, clearDepth() {} }
  for (const sites of teeth()) {
    await kit.prepareCrown(sites)
    for (const edition of ['simple', 'full'])
      for (const index of [0, 1, 3, 4, 5, 6]) {
        const line = track('procedure', index, sites.paths.length, edition)
        const at = (time) => {
          const pos = line.positionAt(time)
          const sample = sampleLesson('procedure', index, pos, sites, line)
          const pose = lessonCamera(index, pos, sites, line)
          const cam = camera({ ...pose, explode: 0, framePadding: [0, 0, 36, 34] }, 402, 800)
          const tip = kit.draw(renderer, null, cam, sites, sample.action)
          const point = landmark(
            sites,
            'procedure',
            index,
            sample,
            pose.cut < 9.9 ? 'anatomy' : 'whole',
            false,
            0,
            tip,
          )
          return cam.project(point)
        }
        for (const [k, task] of line.plan.tasks.entries()) {
          const start = line.marks[k],
            end = line.marks[k + 1],
            span = passTime(task)
          const checks = [start, start + 95, start + 360, end - tail, end - 95, end]
          for (let phase = start + lead; phase < end - tail; phase += span)
            for (const t of [0, 0.155, 0.845, 1]) checks.push(phase + t * span)
          for (const time of checks) {
            const [x, y] = at(time)
            for (const delta of [-0.04, 0.04]) {
              const [a, b] = at(time + delta)
              assert.ok(
                Math.hypot(x - a, y - b) < 0.25,
                [sites.profile.code, edition, index, task.tool, time, delta, x - a, y - b].join(
                  ' ',
                ),
              )
            }
          }
        }
      }
  }
})

test('Motion budgets are stable for a view, independent of treatment and zoom', () => {
  for (const [w, h] of [
    [402, 800],
    [874, 402],
    [1024, 1366],
    [1920, 1080],
  ]) {
    for (const compact of [true, false]) {
      const dpr = motionDensity(w, h, 3, compact)
      assert.ok(dpr >= 1 && dpr <= 1.85)
      assert.ok(w * h * dpr ** 2 <= Math.max(w * h, compact ? 760000 : 2250000) + 1)
      assert.equal(motionDensity(w, h, 1, compact), 1)
    }
  }
})

test('Disease guides remain on the fissure and move continuously across stages and layers', () => {
  for (const s of teeth()) {
    for (let index = 0; index < 8; index++) {
      const line = track('disease', index, s.paths.length)
      for (const view of ['anatomy', 'whole', 'explode']) {
        let previous
        for (let n = 0; n <= line.last * 120; n++) {
          const pos = n / 120
          const frame = sampleLesson('disease', index, pos, s, line)
          const point = landmark(
            s,
            'disease',
            index,
            frame,
            view,
            false,
            view === 'explode' ? 1 : 0,
          )
          const label = [s.profile.code, index, view, pos].join(' ')
          if (previous) {
            const jump = Math.hypot(...point.map((x, i) => x - previous[i]))
            assert.ok(jump < (view === 'explode' ? 1.45 : 0.46), label + ' jump ' + jump)
          }
          if (index === 1 && view === 'whole') {
            const [x, y, z] = point
            const fissure =
              x -
              s.profile.radii[0] * 0.528 +
              0.58 * (y - 7.5) +
              0.19 * z +
              0.068 * Math.sin(7 * y + 3 * z)
            assert.ok(Math.abs(fissure) < 0.004, label + ' crack')
            if (pos <= 1) assert.ok(Math.abs(s.distance(...point)) < 0.018, label + ' surface')
            if (pos === 2) assert.ok(s.distance(...point) < 0, label + ' section')
          }
          previous = point
        }
      }
    }
  }
})
