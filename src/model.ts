// Metres in screen coordinates. A decreasing angle turns counterclockwise.
export const width = 12,
  height = 7.4,
  radius = 0.23,
  offset = 0.29,
  buffer = 0.3
export const steps = 120,
  last = 7 * steps,
  beatsPerSecond = 1.6
export type Point = { x: number; y: number }
export type Pose = Point & { h: number }
export type Params = { entry: number; bend: number; start: number; travel: number }
export type Route = Pose & Params & { angle: number; waltz?: boolean }
export type Scene = {
  waltz?: boolean
  name: string
  initial: Params
  b: Route
  c: Route
  hint: string
  success: string
}
export const ranges: Record<keyof Params, [number, number, number]> = {
  entry: [3, 7, 0.2],
  bend: [1, 3.4, 0.2],
  start: [1, 5, 1],
  travel: [6, 14, 0.2],
}
export const quarter = Math.PI / 2
const upper: Route = {
  x: 8.3,
  y: 1.25,
  h: Math.PI,
  entry: 4.15,
  bend: 2.75,
  angle: quarter,
  start: 1,
  travel: 8.65,
}
export const scenes: Scene[] = [
  {
    name: 'Crowded corner',
    initial: { entry: 5.8, bend: 2.6, start: 1, travel: 12 },
    b: { x: 5.2, y: 3.95, h: 0, entry: 3, bend: 2.4, angle: quarter, start: 1, travel: 6.9 },
    c: upper,
    hint: 'Pair A catches up to B at the turn. Can you leave 0.30 m between them?',
    success: 'A gives B room to finish the turn. Step through the counts to see how.',
  },
  {
    name: 'Timed crossing',
    initial: { entry: 5.8, bend: 2.6, start: 2, travel: 12 },
    b: {
      x: 6.8,
      y: 6.45,
      h: -quarter,
      entry: 2.75,
      bend: 1.6,
      angle: quarter,
      start: 3,
      travel: 5.3,
    },
    c: { ...upper, x: 7.6, y: 1.05, entry: 3.65, bend: 2.4, travel: 7.55 },
    hint: 'A reaches the crossing while B is still there. Try a later start.',
    success: 'The paths cross, but at different counts. Start A sooner to see the gap shrink.',
  },
  {
    name: 'Outside pass',
    initial: { entry: 5.4, bend: 2.4, start: 1, travel: 12 },
    b: { x: 4.85, y: 5.15, h: 0, entry: 2.15, bend: 2.4, angle: quarter, start: 1, travel: 6.4 },
    c: upper,
    hint: 'A turns into B’s lane during the pass. Try moving the turn entry farther right.',
    success: 'A leaves space for B through the pass. Compare the timing at the bend.',
  },
  {
    name: 'Waltz turn',
    waltz: true,
    initial: { entry: 5.6, bend: 2.6, start: 1, travel: 12 },
    b: { x: 5.35, y: 4.25, h: 0, entry: 3, bend: 2.15, angle: quarter, start: 1, travel: 6.5 },
    c: upper,
    hint: 'A takes a longer stride on beat one of each bar. Can you make room for B?',
    success: 'The two pairs have room through both bars. Step through the longer first beat.',
  },
]
// Leave the frame center on the floor, even if the leading body crosses a wall.
export function maxTravel(p: Params) {
  const available = p.entry + (quarter - 1) * p.bend + 5.85 - 0.3
  return Math.min(ranges.travel[1], Math.floor(available * 5) / 5)
}
export function edit(p: Params, key: keyof Params, value: number): Params {
  const [min, max, step] = ranges[key]
  if (!Number.isFinite(value)) return p
  const v = Math.max(min, Math.min(max, Math.round(value / step) * step))
  const next = { ...p, [key]: Number(v.toFixed(1)) }
  return { ...next, travel: Math.min(next.travel, maxTravel(next)) }
}
export function routes(s: Scene, p: Params): Route[] {
  return [{ ...p, x: 1.2, y: 5.85, h: 0, angle: quarter }, s.b, s.c].map((r) => ({
    ...r,
    waltz: s.waltz,
  }))
}
export function move(p: Point, h: number, d: number): Point {
  return { x: p.x + Math.cos(h) * d, y: p.y + Math.sin(h) * d }
}
export function pose(r: Route, d: number): Pose {
  const a = move(r, r.h, Math.min(d, r.entry))
  if (d <= r.entry) return { ...a, h: r.h }
  const center = move(a, r.h - quarter, r.bend)
  // Retain unwrapped angles throughout the arc, including across -π.
  const h = r.h - Math.min((d - r.entry) / r.bend, r.angle)
  const b = move(center, h + quarter, r.bend)
  return { ...move(b, h, Math.max(0, d - r.entry - r.angle * r.bend)), h }
}
export function finish(r: Route) {
  return r.waltz ? 7 : 8
}
// Two complete bars, with a longer stride on each downbeat.
const pulse = [1.2, 1, 0.8, 1.2, 1, 0.8]
export function distanceAt(r: Route, count: number) {
  if (r.waltz) {
    let units = 0
    for (let beat = r.start; beat <= 6; beat++)
      units += pulse[beat - 1] * Math.max(0, Math.min(1, count - beat))
    return (units * r.travel) / 6
  }
  return (Math.max(0, Math.min(7, count - r.start)) * r.travel) / 7
}
export function partners(p: Pose) {
  return [move(p, p.h, -offset), move(p, p.h, offset)]
}
export function frame(r: Route, count: number) {
  return partners(pose(r, distanceAt(r, count)))
}
export function sweep(a: Point, b: Point, c: Point, d: Point) {
  const x = a.x - c.x,
    y = a.y - c.y,
    vx = b.x - d.x - x,
    vy = b.y - d.y - y
  const speed2 = vx * vx + vy * vy
  const t = speed2 === 0 ? 0 : Math.max(0, Math.min(1, -(x * vx + y * vy) / speed2))
  const dx = x + vx * t,
    dy = y + vy * t
  return { t, gap: Math.sqrt(dx * dx + dy * dy) - 2 * radius }
}
export function wall({ x, y }: Point) {
  return Math.min(x, y, width - x, height - y) - radius
}
export function severity(gap: number) {
  return gap < -1e-9 ? 'Overlap' : gap < buffer - 1e-9 ? 'Close pass' : 'Clear'
}
export type Result = { gap: number; count: number; i: number; j: number; a: number; b: number }
export function analyze(rs: Route[], preferPairs = false): Result {
  let best: Result = { gap: Infinity, count: 1, i: 0, j: 1, a: 0, b: 0 }
  let prev = rs.map((r) => frame(r, 1))
  // Split at both curvature changes as well as every clock tick. This keeps
  // each body on one straight line or one circular arc throughout an interval.
  const end = finish(rs[0])
  const times = Array.from({ length: (end - 1) * steps + 1 }, (_, k) => 1 + k / steps)
  for (const r of rs)
    for (const d of [r.entry, r.entry + r.angle * r.bend]) {
      for (let beat = r.start; beat < end; beat++) {
        const lo = distanceAt(r, beat),
          hi = distanceAt(r, beat + 1)
        if (lo < d && d < hi) times.push(beat + (d - lo) / (hi - lo))
      }
    }
  times.sort((a, b) => a - b)
  for (let k = 0; k < times.length; k++) {
    const t = times[k],
      t0 = times[k - 1] ?? 1
    const next = rs.map((r) => frame(r, t))
    for (let i = 0; i < rs.length; i++)
      for (let a = 0; a < 2; a++) {
        const gap = wall(next[i][a])
        if (gap < best.gap && (!preferPairs || gap < buffer))
          best = { gap, count: t, i, j: -1, a, b: 0 }
        for (let j = i + 1; j < rs.length; j++)
          for (let b = 0; b < 2; b++) {
            const hit = sweep(prev[i][a], next[i][a], prev[j][b], next[j][b])
            if (hit.gap < best.gap)
              best = { gap: hit.gap, count: t0 + (t - t0) * hit.t, i, j, a, b }
          }
      }
    prev = next
  }
  return best
}
export function tickAt(from: number, ms: number, speed: number) {
  return Math.min(last, from + Math.floor((ms * beatsPerSecond * speed * steps) / 1000 + 1e-8))
}
