import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { planeBytes, tissueAt } from '../src/volume.js'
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
    const cy = y < 0 ? y * 0.86 : y
    for (const xyz of [
      [x, cy, 0],
      [-x, cy, z],
      [-x, cy, -z],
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
  for (const [name, size] of [
    ['scan', 332 * planeBytes],
    ['bundles', 288 * 256 * 200 * 3],
    ['pearl-fibers', 288 * 256 * 200 * 3],
  ])
    assert.equal(gunzipSync(file(name + '.bin.gz')).length, size)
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

test('All illustrated nerve and vessel voxels lie within the pulp space', () => {
  const data = gunzipSync(file('pearl.bin.gz')),
    vessels = gunzipSync(file('pearl-fibers.bin.gz'))
  const counts = [0, 0, 0]
  let n = 0
  for (let k = 96; k < 384; k++)
    for (let j = 25; j < 281; j++)
      for (let i = 6; i < 206; i++) {
        const pulp = data[((k * 300 + j) * 260 + i) * 4 + 2]
        for (let c = 0; c < 3; c++)
          if (vessels[n++] < 128) {
            counts[c]++
            assert.ok(pulp <= 128, 'A bundle exits the segmented space')
          }
      }
  assert.ok(counts.every((n) => n > 1000))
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
