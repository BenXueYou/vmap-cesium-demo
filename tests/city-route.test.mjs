import assert from 'node:assert/strict'
import test from 'node:test'
import { cityRoute, puddleView, route, sampleRoute } from '../src/city-compare/route.ts'
import { hybridTarget, readyForStreet } from '../src/city-compare/tileNavigation.ts'

test('city tour enters both shopping districts and waits for the local street in hybrid mode', () => {
  const west = sampleRoute(cityRoute, 33).pose
  const east = sampleRoute(cityRoute, 58).pose
  assert.ok(west.position[0] < -300 && east.position[0] > 200)
  assert.equal(hybridTarget(east, 'cesium').engine, 'three')
  assert.equal(readyForStreet(east, ['city-coast.glb', 'west.glb', 'city-10-street.glb']), false)
  assert.equal(readyForStreet(east, ['city-13-street.glb']), true)
  assert.equal(readyForStreet(west, ['city-10-street.glb']), true)
  assert.equal(hybridTarget(sampleRoute(cityRoute, 77).pose, 'three').engine, 'cesium')
})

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
