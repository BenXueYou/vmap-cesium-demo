import assert from 'node:assert/strict'
import test from 'node:test'
import { puddleView, route, sampleRoute } from '../src/city-compare/route.ts'

test('the shared route crosses the street seam and preserves the signed turn', () => {
  const cross = sampleRoute(route, 6)
  assert.deepEqual(cross.pose.position, [0, -5.35, 1.7])
  assert.deepEqual(sampleRoute(route, 4).pose.position, puddleView.position)
  assert.deepEqual(sampleRoute(route, 21).pose.position, puddleView.position)
  const turn = sampleRoute(route, 10)
  assert.equal(turn.pose.heading, 110)
  assert.equal(sampleRoute(route, 99).done, true)
  assert.deepEqual(sampleRoute(route, 99).pose.position, route[0].position)
})
