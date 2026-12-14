import assert from 'node:assert/strict'
import test from 'node:test'
import { summarizeFrames } from '../src/city-compare/study/measurements.ts'

test('segment measurements retain long frames and empty rendered frames', () => {
  assert.deepEqual(summarizeFrames([
    { interval: 15, visible: true, calls: 5 },
    { interval: 20, visible: true, calls: 8 },
    { interval: 121, visible: false, calls: 1 },
  ]), {
    frames: 3,
    averageFps: 19.23,
    p95Ms: 121,
    p99Ms: 121,
    over100Ms: 1,
    emptyFrames: 1,
    medianDrawCalls: 5,
  })
})
