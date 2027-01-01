import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { fiberField, planeBytes, tissueAt } from '../src/volume.js'
import { initial, setSolo, view } from '../src/state.js'

const file = (name) => readFileSync(new URL('../public/models/' + name, import.meta.url))
test('All GLB exports carry the seven colored anatomical meshes', () => {
  for (const name of ['pearl', 'cutaway', 'scan']) {
    const bytes = file(name + '.glb')
    const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)))
    assert.equal(bytes.readUInt32LE(8), bytes.length)
    const colors = new Set()
    for (const layer of ['Enamel', 'Dentin', 'Cementum', 'PulpSpace', 'Artery', 'Vein', 'Nerve']) {
      const mesh = json.meshes.find((m) => m.name === layer)
      const material = json.materials[mesh.primitives[0].material]
      colors.add(material.pbrMetallicRoughness.baseColorFactor.slice(0, 3).join())
    }
    assert.equal(colors.size, 7)
    assert.equal(
      json.nodes.some((n) => n.name.startsWith('Smile_')),
      name === 'pearl',
    )
  }
})
test('Three continuous canals feed the illustrated crown, with four distinct pulp horns', () => {
  const data = gunzipSync(file('pearl.bin.gz'))
  assert.equal(data.length, 384 * planeBytes)
  for (let y = -7.12; y < 2; y += 0.05) {
    const t = Math.min(1, Math.max(0, (2.2 - y) / 9.6))
    const x = 2.52 + 1.65 * t + 0.22 * Math.sin(t * 4.7)
    const z = 1.28 - 0.72 * ((2.35 - y) / 9.9) ** 2
    const mesial = -2.52 + 0.39 * t - 1.09 * Math.sin(Math.PI * t)
    for (const xyz of [
      [x, y, 0],
      [mesial, y, z],
      [mesial, y, -z],
    ])
      assert.equal(tissueAt(data, xyz), 3, xyz.join())
  }
  for (const x of [-2.4, 2.4])
    for (const z of [-1.6, 1.6]) assert.equal(tissueAt(data, [x, 4.8, z]), 3)
  assert.equal(tissueAt(data, [0, 4.8, 0]), 1)
  assert.equal(tissueAt(data, [3, 8.6, 2]), 0)
  assert.equal(tissueAt(data, [0, -5, 0]), -1)
})
test('Scan and fiber volumes have the advertised dimensions', () => {
  assert.equal(gunzipSync(file('scan.bin.gz')).length, 332 * planeBytes)
  for (const [compact, name] of [
    ['compact-scan', 'bundles'],
    ['compact-pearl', 'pearl-fibers'],
  ]) {
    const fibers = gunzipSync(file(name + '.bin.gz'))
    const field = fiberField(fibers)
    assert.equal(field.pages.length, 64 * 72 * 52 * 4)
    assert.equal(field.bundles.length, field.bundleSize.reduce((a, b) => a * b) * 3)
    const small = gunzipSync(file(compact + '.bin.gz'))
    assert.ok(fibers.equals(small.subarray(192 * 150 * 130 * 4)))
  }
  assert.throws(() => fiberField(new Uint8Array(57)), /模型数据不匹配/)
})
test('Solo restores opacity and does not leak across views', () => {
  const s = initial()
  const before = s.opacity.slice()
  setSolo(s, 4)
  setSolo(s, 5)
  assert.deepEqual(s.opacity, [0, 0, 0, 0, 0, 1, 0])
  setSolo(s, 5)
  assert.deepEqual(s.opacity, before)
  assert.equal(view('section').open, false)
  assert.equal(view('anatomy').open, true)
})

test('Fine nerve and vessel voxels remain inside the measured pulp and root', () => {
  for (const [name, fibers] of [
    ['pearl', 'pearl-fibers'],
    ['scan', 'bundles'],
  ]) {
    const tissue = gunzipSync(file(name + '.bin.gz'))
    const { pages, bundles } = fiberField(gunzipSync(file(fibers + '.bin.gz')))
    const count = [0, 0, 0]
    const outside = (x, y, z, channel) => {
      const j = 149.5 + 20 * x,
        k = (name === 'pearl' ? 217.5 : 165.5) - 20 * y,
        i = 129.5 - 20 * z
      const a = Math.floor(i),
        b = Math.floor(j),
        c = Math.floor(k)
      let sdf = 0
      for (let s = 0; s < 8; s++) {
        const u = s & 1,
          v = (s >> 1) & 1,
          w = (s >> 2) & 1
        const weight = (u ? i - a : 1 - i + a) * (v ? j - b : 1 - j + b) * (w ? k - c : 1 - k + c)
        const index = 4 * (((c + w) * 300 + b + v) * 260 + a + u)
        sdf += weight * (tissue[index + channel] - 128)
      }
      return sdf
    }
    for (let offset = 0; offset < pages.length; offset += 4) {
      if (pages[offset + 3]) continue
      const index = offset / 4
      for (let k = 0; k < 10; k++)
        for (let j = 0; j < 10; j++)
          for (let i = 0; i < 10; i++) {
            const texel =
              3 *
              (((pages[offset + 2] + k) * 176 + pages[offset + 1] + j) * 176 + pages[offset] + i)
            for (let c = 0; c < 3; c++) {
              if (bundles[texel + c] >= 128) continue
              count[c]++
              const x = ((index % 64) * 10 + i) * 0.02 - 6.4,
                y = ((Math.floor(index / 64) % 72) * 10 + j) * 0.02 - 8.4,
                z = (Math.floor(index / (64 * 72)) * 10 + k) * 0.02 - 4.2
              assert.ok(
                outside(x, y, z, 0) <= 0 && outside(x, y, z, 2) <= 0,
                name + ' at ' + [x, y, z],
              )
            }
          }
    }
    assert.ok(count.every((n) => n > 10000))
  }
})
import { saveSession, readSession } from '../src/session.js'
test('Only an explicit pin restores a selection from a saved demonstration', () => {
  const saved = JSON.parse(saveSession(initial(), 0, 0, 0.7, []))
  // Older sessions still have an opacity editor pointing to dentin.
  saved.controls.selected = 1
  delete saved.controls.pinned
  assert.equal(readSession(JSON.stringify(saved)).state.pinned, -1)
  saved.controls.pinned = -1
  assert.equal(readSession(JSON.stringify(saved)).state.pinned, -1)
  const pinned = { ...initial(), pinned: 3 }
  assert.equal(readSession(saveSession(pinned, 0, 0, 0.7, [])).state.pinned, 3)
})
test('Demonstration archive round trip and invalid settings', () => {
  const state = { ...initial(), ...view('anatomy'), module: 'procedure' }
  const session = saveSession(state, 2, 0, 0.7, [[[1, 2, 3], 0.95]])
  const restored = readSession(session)
  assert.equal(restored.state.open, true)
  assert.equal(restored.edits[0][1], 0.95)
  const bad = JSON.parse(session)
  bad.controls.pan = ['x', 0]
  assert.throws(() => readSession(JSON.stringify(bad)))
  assert.throws(() => readSession('{}'))
})
