import { test } from 'node:test'
import assert from 'node:assert/strict'
import { frameClock } from '../src/pacing.js'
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
