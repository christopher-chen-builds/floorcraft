import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  routes,
  scenes,
  analyze,
  frame,
  sweep,
  wall,
  edit,
  pose,
  distanceAt,
  severity,
  tickAt,
  last,
} from '../dist/model.js'

const p = (x, y = 2) => ({ x, y })
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, a + ' ≠ ' + b)
test('sweep catches crossing between renders, equal velocities, contact and disjoint times', () => {
  const hit = sweep(p(-20), p(20), p(0, -18), p(0, 22))
  near(hit.t, 0.5)
  near(hit.gap, -0.46)
  near(sweep(p(0), p(1), p(1), p(2)).gap, 0.54)
  near(sweep(p(0), p(0), p(0), p(0)).gap, -0.46)
  near(sweep(p(-1), p(1), p(0, 2.46), p(0, 2.46)).gap, 0)
  assert.ok(sweep(p(-1), p(3), p(0, -1), p(0, 3)).gap > 0.3)
  near(wall(p(0.23)), 0)
  near(wall(p(8, 7.3)), -0.13)
  assert.deepEqual([-0.01, 0, 0.299, 0.3].map(severity), [
    'Overlap',
    'Close pass',
    'Close pass',
    'Clear',
  ])
})
test('every initial exercise has a conflict and reproducible solution', () => {
  const solutions = [{ start: 2 }, { start: 3 }, { entry: 7 }, { start: 2 }]
  for (const [i, s] of scenes.entries()) {
    const solve = (patch) => analyze(routes(s, { ...s.initial, ...patch }))
    assert.ok(solve({}).gap < 0.3)
    assert.ok(solve(solutions[i]).gap >= 0.3)
    assert.ok(solve({ entry: 4, travel: 9.6 }).gap >= 0.3)
  }
  const first = analyze(routes(scenes[0], scenes[0].initial))
  near(first.gap, 0.114797, 0.00001)
  near(first.count, 6.55229, 0.0001)
})
test('frame stays connected over wrap and input stays bounded', () => {
  const s = scenes[0],
    r = { ...s.b, h: -3 }
  for (let i = 0; i <= 700; i++) {
    const [a, b] = frame(r, 1 + i / 100)
    near(Math.hypot(a.x - b.x, a.y - b.y), 0.58)
    const d = i / 100
    assert.ok(Math.abs(pose(r, d + 0.001).h - pose(r, d).h) < 0.001)
  }
  assert.equal(edit(s.initial, 'entry', Infinity), s.initial)
  assert.equal(edit(s.initial, 'start', 999).start, 5)
  assert.equal(edit(s.initial, 'bend', -1).bend, 1)
})
test('fixed tick playback agrees for 30, 60 and 144 Hz with delayed frames', () => {
  for (const hz of [30, 60, 144]) {
    let tick = 0
    for (let n = 1; n <= hz * 2; n++) tick = tickAt(120, (n * 1000) / hz, 0.5)
    assert.equal(tick, 312)
    assert.equal(tickAt(120, 2000, 0.5), tick)
    assert.equal(tickAt(tick, 9000, 1), last)
  }
})

// Independent dense oracle: evaluate the circular turn directly in local axes.
// No use of production interpolation, body construction, wall or sweep code.
function reference(rs) {
  let min = Infinity
  const points = rs.map(() => [
    [0, 0],
    [0, 0],
  ])
  for (let n = 0; n <= (rs[0].waltz ? 60000 : 70000); n++) {
    for (const [i, r] of rs.entries()) {
      const beat = n / 10000,
        complete = Math.floor(beat)
      const cumulative = [0, 1.2, 2.2, 3, 4.2, 5.2, 6]
      const progress = cumulative[complete] + (beat - complete) * [1.2, 1, 0.8][complete % 3]
      const d = r.waltz
        ? (Math.max(0, progress - cumulative[r.start - 1]) * r.travel) / 6
        : (Math.max(0, 1 + beat - r.start) * r.travel) / 7
      const t = Math.min(Math.PI / 2, Math.max(0, (d - r.entry) / r.bend))
      const along = Math.min(d, r.entry) + r.bend * Math.sin(t)
      const across = r.bend * (Math.cos(t) - 1) - Math.max(0, d - r.entry - (Math.PI / 2) * r.bend)
      for (const [k, q] of points[i].entries()) {
        const side = k === 0 ? -0.29 : 0.29
        q[0] = r.x + along * Math.cos(r.h) - across * Math.sin(r.h) + side * Math.cos(r.h - t)
        q[1] = r.y + along * Math.sin(r.h) + across * Math.cos(r.h) + side * Math.sin(r.h - t)
        min = Math.min(min, Math.min(q[0], q[1], 12 - q[0], 7.4 - q[1]) - 0.23)
        for (let j = 0; j < i; j++)
          for (const other of points[j])
            min = Math.min(min, Math.hypot(q[0] - other[0], q[1] - other[1]) - 0.46)
      }
    }
  }
  return min
}
test('swept solver agrees with independent 0.0001-count reference within 0.3 mm', () => {
  const fixed = { ...scenes[0].b, travel: 0, x: 3, y: 2 }
  const line = { ...fixed, entry: 20, x: 1, travel: 8 }
  const cases = [
    [fixed, { ...fixed, y: 2.46 }],
    [line, { ...fixed, y: 2.46 }],
    [line, { ...line, h: Math.PI, x: 9 }],
    [{ ...line, y: 0.23 }],
    [{ ...line, x: 0.4 }],
    [line, { ...line, start: 3, x: 3 }],
    ...scenes.flatMap((s) =>
      [s.initial, { ...s.initial, start: 3 }, { ...s.initial, bend: 1, travel: 14 }].map((p) =>
        routes(s, p),
      ),
    ),
  ]
  let worst = 0
  for (const rs of cases) {
    const delta = Math.abs(analyze(rs).gap - reference(rs))
    assert.ok(delta <= 0.0003, String(delta))
    worst = Math.max(worst, delta)
  }
  console.log('Largest absolute error (m)', worst)
})

test('waltz accents both downbeats and ends after six beats', () => {
  const s = scenes[3],
    r = routes(s, s.initial)[0]
  ;[0, 2.4, 4.4, 6, 8.4, 10.4, 12].forEach((d, i) => near(distanceAt(r, 1 + i), d))
  near(distanceAt(r, 8), 12)
})

test('same lane at different times, synchronized contact, wall warning and bounded edits', () => {
  const s = scenes[0]
  const lead = { ...s.b, x: 3, y: 3, entry: 10, travel: 6 }
  const follow = { ...lead, x: 1 }
  assert.ok(analyze([lead, follow]).gap > 0.3)
  assert.equal(severity(analyze([lead, { ...follow, x: 3 }]).gap), 'Overlap')
  const reduced = edit(s.initial, 'entry', 3)
  assert.ok(reduced.travel < 12)
  assert.equal(analyze(routes(s, reduced), true).j, -1)
  assert.ok(analyze(routes(s, reduced), true).gap < 0.3)
})

test('full solver catches a grazing overlap hidden between two clear tick samples', () => {
  const moving = { ...scenes[0].b, x: 1.2, y: 3, entry: 10, travel: 6 }
  // The leading partner passes the stationary rear partner halfway through the last tick.
  const count = 8 - 1 / 240
  const fixed = {
    ...moving,
    x: moving.x + (6 * (count - 1)) / 7 + 0.58,
    y: 3 + 0.46 - 0.000005,
    travel: 0,
  }
  for (const time of [8 - 1 / 120, 8]) {
    for (const a of frame(moving, time)) {
      for (const b of frame(fixed, time)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 0.46)
    }
  }
  const result = analyze([moving, fixed])
  near(result.count, count)
  near(result.gap, -0.000005)
  assert.equal(severity(result.gap), 'Overlap')
  near(analyze([moving, { ...fixed, y: 3.46 }]).gap, 0)
})
