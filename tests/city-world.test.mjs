import assert from 'node:assert/strict'
import test from 'node:test'
import { globeZoom, inCity, worldViews } from '../src/city-compare/geoScene.ts'
import { streetLamps } from '../src/city-compare/nightLighting.ts'

test('lamp centers follow the exported blocks and omit the coffee shop entrance', () => {
  const lamps = streetLamps()
  assert.equal(lamps.length, 239)
  assert.equal(new Set(lamps.map(lamp =>
    `${lamp.east},${lamp.north}`)).size, 239)
  assert.deepEqual(lamps[0], { east: -431.925, north: -303.55 })
  assert.ok(!lamps.some(lamp =>
    Math.abs(lamp.east) < 10 && Math.abs(lamp.north) < 10))
})

test('the Qingdao boundary excludes the repeated pressure districts', () => {
  assert.ok(inCity([-450, -500, 10]))
  assert.ok(inCity([550, 500, 10]))
  assert.equal(inCity([551, 20, 2]), false)
  assert.equal(inCity([0, -501, 5]), false)
})

test('world zoom preserves the local anchor and remains inside camera limits', () => {
  let pose = worldViews[0]
  for (let step = 0; step < 14; step++) {
    const next = globeZoom(pose, pose.position[2] / 3)
    assert.ok(next.position[2] < pose.position[2])
    assert.ok(next.pitch >= -89.9 && next.pitch < 0)
    assert.deepEqual(next.position.slice(0, 2), [0, 0])
    pose = next
  }
  assert.ok(pose.position[2] < 300)
  assert.equal(globeZoom(pose, 1e8).position[2], 1.7)
  assert.equal(globeZoom(pose, -1e8).position[2], 32000000)
})
