import { test } from 'node:test'
import assert from 'node:assert/strict'
import { frameClock, gestureLoad, motionDensity } from '../src/pacing.js'
test('Playback remains time-based and limits work on high-refresh displays', () => {
  for (const hz of [30, 50, 60, 75, 90, 120, 144, 160, 165, 240]) {
    const due = frameClock()
    let count = 0
    for (let i = 0; i < hz * 10; i++) {
      if (due(Math.round((i * 10000) / hz) / 10)) count++
    }
    assert.ok(
      Math.abs(count - 10 * Math.min(hz, 60)) <= 1,
      hz + ' Hz produced ' + count + ' frames',
    )
    assert.ok(due(30000))
    assert.equal(due(30001), false, 'No burst of catch-up renders after a pause')
  }
})

test('Reframing can use the full display. Rotation and slow frames have bounded work.', () => {
  for (const [w, h] of [
    [402, 800],
    [874, 402],
    [1024, 1366],
    [1920, 1080],
  ]) {
    for (const compact of [true, false]) {
      const density = (pan, pressure) => motionDensity(w, h, 3, compact, pan, pressure)
      assert.equal(density(true, 0), 3)
      assert.equal(density(true, 1), density(false, 0))
      assert.equal(density(true, 2), density(false, 1))
      assert.ok(density(false, 0) > density(false, 1))
      for (const load of [0, 1, 2]) {
        const dpr = density(false, load)
        const max = compact ? (load ? 760000 : 2400000) : load ? 2250000 : 3100000
        assert.ok(dpr >= 1 && dpr <= 2.2)
        assert.ok(w * h * dpr ** 2 <= Math.max(w * h, max) + 1)
        assert.equal(motionDensity(w, h, 1, compact, false, load), 1)
      }
    }
  }
})

test('Large touch canvases retain more than one sample per point when time permits', () => {
  assert.equal(motionDensity(402, 562, 3, true), 2.2)
  assert.ok(motionDensity(1024, 1366, 2, true) > 1.3)
  assert.ok(motionDensity(1366, 1024, 2, true) > 1.3)
  assert.equal(motionDensity(1024, 1366, 2, true, false, 2), 1)
})

test('Drop detail only after repeated late frames and recover between gestures', () => {
  let time = 0,
    callback
  const sample = gestureLoad(
    () => time,
    (cb) => (callback = cb),
  )
  function move(ms, gap = 0) {
    time += gap
    const level = sample()
    time += ms
    callback()
    return level
  }
  assert.equal(move(34), 0)
  assert.equal(move(17, 600), 0)
  for (let i = 0; i < 9; ++i) assert.equal(move(17, 100), 0)
  assert.equal(move(36), 0)
  assert.equal(move(33), 0)
  assert.equal(move(35), 1)
  assert.equal(move(34), 1)
  for (let i = 0; i < 350; ++i) assert.equal(move(16), 2)
  assert.equal(move(16, 320), 0)
  assert.equal(move(1000), 0)
  assert.equal(move(16), 0)
})
