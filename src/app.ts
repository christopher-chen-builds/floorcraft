import {
  analyze,
  scenes,
  steps,
  finish,
  tickAt,
  maxTravel,
  ranges,
  routes,
  edit,
  severity,
  distanceAt,
  pose,
  width,
  height,
  type Params,
} from './model.js'
import { draw, handles } from './render.js'
import { parquet } from './wood.js'

const $ = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
  document.getElementById(id) as T
const shapes: Record<string, string> = {
  book: 'M12 6C8 3 5 4 2 4v15q6-1.5 10 1 4-2.5 10-1V4q-6-1-10 2v14',
  reset: 'M4 5v6h6M4 11a8.5 8.5 0 1 1 2.2 7',
  down: 'M5 9l7 7 7-7',
  close: 'M6 6l12 12M6 18L18 6',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  turn: 'M5 20v-6q0-7 7-7h7m-5-5 5 5-5 5',
  undo: 'M9 4 3 10l6 6M4 10h10a6 6 0 0 1 0 12',
  expand: 'M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6',
  shrink: 'M10 4v6H4m10-6v6h6M4 14h6v6m4 0v-6h6',
  play: 'M6 4 20 12 6 20Z',
  pause: 'M6 4h4v16H6zM15 4h4v16h-4z',
  prev: 'M5 5v14M18 5 8 12l10 7z',
  next: 'M19 5v14M6 5l10 7-10 7z',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  drag: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  warn: 'M10 4q2-3 4 0l8 14q1 3-2 3H4q-3 0-2-3zM12 9v4m0 4h.01',
  clear: 'M3 12l6 6L21 5',
}
function icon(name: string) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  el.setAttribute('viewBox', '0 0 24 24')
  el.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(el.namespaceURI, 'path')
  path.setAttribute(
    'fill',
    ['prev', 'next', 'play', 'pause'].includes(name) ? 'currentColor' : 'none',
  )
  path.setAttribute('d', shapes[name])
  path.setAttribute('stroke', 'currentColor')
  path.setAttribute('stroke-width', '1.8')
  path.setAttribute('stroke-linejoin', 'round')
  path.setAttribute('stroke-linecap', 'round')
  el.append(path)
  const wrap = document.createElement('i')
  wrap.append(el)
  return wrap
}
document
  .querySelectorAll<HTMLElement>('[data-icon]')
  .forEach((el) => el.replaceWith(icon(el.dataset.icon!)))
const dance = $<HTMLCanvasElement>('dance'),
  slider = $<HTMLInputElement>('count')
const about = $<HTMLDialogElement>('about'),
  ghost = $<HTMLInputElement>('ghost'),
  compare = $<HTMLInputElement>('compare')
const params = {
  entry: 'Turn entry',
  bend: 'Turn radius',
  start: 'Starting count',
  travel: 'Travel distance',
}
const keys = Object.keys(params) as (keyof Params)[]
let scene = scenes[0],
  p = scene.initial,
  rs = routes(scene, p),
  best = analyze(rs, true),
  tick = 4 * steps
let last = 7 * steps,
  speed = 1,
  playing = false,
  raf = 0,
  edited = false
const history: Params[] = []
const format = (v: number) => Number(v.toFixed(2)).toString()
function button(label: string, action: () => void, symbol?: string) {
  const b = document.createElement('button')
  if (symbol) {
    b.setAttribute('aria-label', label)
    b.append(icon(symbol))
  } else b.textContent = label
  b.onclick = action
  return b
}
function render() {
  const count = 1 + tick / steps
  draw(
    dance,
    rs,
    count,
    best,
    ghost.checked,
    edited && compare.checked ? routes(scene, scene.initial)[0] : undefined,
  )
  slider.value = String(tick)
  slider.style.setProperty('--played', (100 * tick) / last + '%')
  const position = scene.waltz
    ? tick === last
      ? 'End of bar 2'
      : 'Bar ' +
        (1 + Math.floor(tick / (3 * steps))) +
        ', beat ' +
        format(1 + (tick % (3 * steps)) / steps)
    : 'Count ' + format(count) + ' of ' + finish(rs[0])
  slider.setAttribute('aria-valuetext', position)
  const beat = $('numbers').children[Math.floor(tick / steps)]
  if (beat && !beat.classList.contains('current')) {
    const old = $('numbers').querySelector('.current')
    old?.classList.remove('current')
    old?.removeAttribute('aria-current')
    beat.classList.add('current')
    beat.setAttribute('aria-current', 'step')
  }
  $('description').textContent =
    position +
    '. Positions in meters from the left and top. ' +
    rs
      .map((r, i) => {
        const c = pose(r, distanceAt(r, count))
        return 'Pair ' + 'ABC'[i] + ' at ' + c.x.toFixed(2) + ', ' + c.y.toFixed(2) + '.'
      })
      .join(' ')
  const name = playing ? 'Pause' : tick === last ? 'Replay' : 'Play'
  if (name !== $('play').title) {
    $('play').setAttribute('aria-label', name)
    $('play').title = name
    $('play').replaceChildren(icon(playing ? 'pause' : tick === last ? 'reset' : 'play'))
  }
}
function pause() {
  cancelAnimationFrame(raf)
  playing = false
}
function seek(value: number) {
  cancelDrag()
  pause()
  tick = Math.min(last, Math.max(0, Math.round(value)))
  render()
}
function play() {
  cancelDrag()
  if (playing) {
    pause()
    render()
    return
  }
  if (tick === last) tick = 0
  playing = true
  const origin = performance.now(),
    from = tick
  function advance(time: number) {
    tick = Math.min(last, tickAt(from, Math.max(0, time - origin), speed))
    if (tick === last) pause()
    render()
    if (playing) raf = requestAnimationFrame(advance)
  }
  advance(origin)
}
function update() {
  edited = keys.some((k) => p[k] !== scene.initial[k])
  rs = routes(scene, p)
  best = analyze(rs, true)
  const state = severity(best.gap),
    ok = state === 'Clear',
    isWall = best.j < 0
  $('state').className = ok ? 'clear' : state === 'Overlap' ? 'collision' : 'warn'
  $('state').replaceChildren(icon(ok ? 'clear' : 'warn'), state)
  $('gap').textContent = best.gap.toFixed(2)
  $('jump').textContent = scene.waltz
    ? best.count >= 6.995
      ? 'at end'
      : 'bar ' +
        (1 + Math.floor((best.count - 1) / 3)) +
        ' · beat ' +
        format(1 + ((best.count - 1) % 3))
    : 'at count ' + format(best.count)
  const who = 'Pair ' + 'ABC'[best.i] + ' and Pair ' + 'ABC'[best.j]
  $('hint').textContent = isWall
    ? 'Pair A reaches the wall buffer. Reduce travel or change the turn to leave 0.30 m.'
    : !edited
      ? scene.hint
      : ok && best.i === 0 && best.j === 1
        ? scene.success
        : ok
          ? who + ' are closest. All three pairs clear the 0.30 m buffer.'
          : who +
            (state === 'Overlap' ? ' overlap. ' : ' pass within 0.30 m. ') +
            'Try another turn or starting count.'
  $('undo').disabled = !history.length
  $('wait').disabled = p.start >= ranges.start[1]
  $('inside').disabled = p.entry === 4 && p.travel === 9.6 && p.bend === 2.6
  $('source').textContent = edited ? 'Edited exercise' : 'Simulated exercise'
  for (const key of keys) {
    $(key).textContent = key === 'start' ? String(p[key]) : p[key].toFixed(1) + ' m'
    $(key + '-').disabled = p[key] <= ranges[key][0]
    $(key + '+').disabled = p[key] >= (key === 'travel' ? maxTravel(p) : ranges[key][1])
  }
  render()
}
function change(next: Params) {
  if (keys.every((key) => next[key] === p[key])) return
  pause()
  history.push(p)
  if (history.length > 100) history.shift()
  p = next
  update()
}
function choose(index: number) {
  pause()
  scene = scenes[index]
  p = scene.initial
  history.length = 0
  tick = [4, 3, 3, 3][index] * steps
  const intervals = scene.waltz ? 6 : 7
  last = intervals * steps
  slider.max = String(last)
  $('phrase').textContent = scene.waltz ? 'Waltz  ·  2 bars' : 'Foxtrot  ·  8 counts'
  $('ticks').replaceChildren()
  $('numbers').replaceChildren()
  for (let i = 0; i <= 4 * intervals; i++) $('ticks').append(document.createElement('span'))
  for (let i = 0; i <= intervals; i++) {
    const b = button(String(i + 1), () => seek(i * steps))
    if (scene.waltz) {
      b.textContent = i === 6 ? 'End' : String((i % 3) + 1)
      b.setAttribute(
        'aria-label',
        i === 6 ? 'End of bar 2' : 'Bar ' + (1 + Math.floor(i / 3)) + ' beat ' + (1 + (i % 3)),
      )
      if (i % 3 === 0) b.classList.add('bar')
    }
    $('numbers').append(b)
  }
  $('title').textContent = scene.name
  for (const [i, b] of Array.from($('scenes').children).entries()) {
    if (i === index) b.setAttribute('aria-current', 'true')
    else b.removeAttribute('aria-current')
  }
  speed = 1
  $('speed').textContent = '1×'
  $('speed').setAttribute('aria-pressed', 'false')
  ghost.checked = compare.checked = true
  update()
}
function menu(open: boolean) {
  $('choose').setAttribute('aria-expanded', String(open))
  $('scenes').hidden = !open
  if (open) $('scenes').querySelector<HTMLButtonElement>('[aria-current]')?.focus()
}
scenes.forEach((s, i) =>
  $('scenes').append(
    button(s.name, () => {
      choose(i)
      menu(false)
      $('choose').focus()
    }),
  ),
)
$('choose').onclick = () => menu($('scenes').hidden)
document.addEventListener('click', (e) => {
  if (!(e.target as Element).closest('.chooser')) menu(false)
})
document.addEventListener('focusin', (e) => {
  if (!(e.target as Element).closest('.chooser')) menu(false)
})
$('reset').onclick = () => choose(scenes.indexOf(scene))
$('guide').onclick = () => {
  pause()
  render()
  about.showModal()
}
$('close').onclick = () => about.close()
$('expand').onclick = () => {
  const big = $('viewer').classList.toggle('big')
  $('expand').replaceChildren(icon(big ? 'shrink' : 'expand'))
  $('expand').title = big ? 'Restore floor' : 'Enlarge floor'
  $('expand').setAttribute('aria-label', $('expand').title)
  for (const el of document.querySelectorAll<HTMLElement>('header,aside,.heading,.under'))
    el.inert = big
}
document.addEventListener('keydown', (e) => {
  if (about.open) return
  if (e.key === 'Escape') {
    if (drag) {
      cancelDrag()
      return
    }
    if (!$('scenes').hidden) {
      menu(false)
      $('choose').focus()
    } else if ($('viewer').classList.contains('big')) $('expand').click()
  }
  if (e.target === document.body && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (e.code === 'Space') {
      e.preventDefault()
      play()
    }
    if (e.key === 'ArrowLeft') $('prev').click()
    if (e.key === 'ArrowRight') $('next').click()
  }
})
$('prev').onclick = () => seek((Math.ceil(tick / steps) - 1) * steps)
$('next').onclick = () => seek((Math.floor(tick / steps) + 1) * steps)
$('play').onclick = play
$('speed').onclick = () => {
  const resume = playing
  pause()
  speed = speed === 1 ? 0.5 : 1
  $('speed').textContent = speed === 1 ? '1×' : '0.5×'
  $('speed').setAttribute('aria-pressed', String(speed === 0.5))
  if (resume) play()
}
slider.oninput = () => seek(slider.valueAsNumber)
slider.onkeydown = (e) => {
  if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    seek(e.key === 'Home' ? 0 : last)
    return
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    if (e.shiftKey) seek(tick + (e.key === 'ArrowLeft' ? -1 : 1))
    else $(e.key === 'ArrowLeft' ? 'prev' : 'next').click()
  }
}
$('jump').onclick = () => seek((best.count - 1) * steps)
$('wait').onclick = () => change(edit(p, 'start', p.start + 1))
$('inside').onclick = () => change({ ...p, entry: 4, bend: 2.6, travel: 9.6 })
$('undo').onclick = () => {
  if (history.length) {
    pause()
    p = history.pop()!
    update()
  }
}
ghost.onchange = compare.onchange = render
for (const k of keys) {
  const row = document.createElement('div'),
    stepper = document.createElement('div'),
    out = document.createElement('output')
  row.className = 'row'
  stepper.className = 'stepper'
  out.id = k
  out.setAttribute('aria-label', params[k])
  for (const dir of [-1, 1]) {
    const b = button(
      (dir === 1 ? 'Increase ' : 'Decrease ') + params[k].toLowerCase(),
      () => change(edit(p, k, p[k] + dir * ranges[k][2])),
      dir === 1 ? 'plus' : 'minus',
    )
    b.id = k + (dir === 1 ? '+' : '-')
    if (dir === 1) stepper.append(out)
    stepper.append(b)
  }
  row.append(params[k], stepper)
  $('params').append(row)
}
let drag: { id: number; x: number; width: number; key: 'entry' | 'bend'; before: Params } | undefined
function hit(e: PointerEvent) {
  const rect = dance.getBoundingClientRect()
  const x = ((e.clientX - rect.left) * width) / rect.width,
    y = ((e.clientY - rect.top) * height) / rect.height
  const dist = handles(rs[0]).map((q) => Math.hypot(q.x - x, q.y - y))
  const min = Math.min(...dist)
  return min < Math.max(0.26, (22 * width) / rect.width) ? dist.indexOf(min) : -1
}
dance.onpointerdown = (e) => {
  const i = hit(e)
  if (i < 0 || drag || e.button !== 0) return
  pause()
  render()
  drag = { id: e.pointerId, x: e.clientX, width: dance.getBoundingClientRect().width, key: i ? 'bend' : 'entry', before: p }
  dance.setPointerCapture(e.pointerId)
}
dance.onpointermove = (e) => {
  if (!drag) {
    dance.style.cursor = hit(e) < 0 ? 'default' : 'ew-resize'
    return
  }
  if (e.pointerId !== drag.id || cancelResizedDrag()) return
  const v =
    drag.before[drag.key] + ((e.clientX - drag.x) * width) / drag.width
  const next = edit(drag.before, drag.key, v)
  if (next[drag.key] !== p[drag.key]) {
    p = next
    update()
  }
}
// A drag previews many edits but only an explicit release commits one undo step.
dance.onpointerup = (e) => {
  if (!drag || e.pointerId !== drag.id || cancelResizedDrag()) return
  const { before, key, x, width: dragWidth } = drag
  const delta = ((e.clientX - x) * width) / dragWidth
  const next = edit(before, key, before[key] + delta)
  drag = undefined
  p = before
  if (next[key] === before[key]) update()
  else change(next)
}
function cancelDrag() {
  if (!drag) return
  const { before, id } = drag
  drag = undefined
  if (dance.hasPointerCapture(id)) dance.releasePointerCapture(id)
  p = before
  update()
}
// A resize makes the captured pointer's original floor scale obsolete.
// Preserve the prior edit and undo history rather than committing a jump.
function cancelResizedDrag() {
  if (!drag || Math.abs(dance.getBoundingClientRect().width - drag.width) <= 0.5) return false
  cancelDrag()
  return true
}
dance.onpointercancel = dance.onlostpointercapture = (e) => {
  if (drag?.id === e.pointerId) cancelDrag()
}
window.addEventListener('blur', cancelDrag)
// Another control can be pressed before the dragging finger lifts, but clicked
// afterwards. Roll back at press time and retain the click guard for keyboard use.
document.addEventListener(
  'pointerdown',
  (e) => {
    if (drag && e.target instanceof Element && e.target.closest('button, input, label')) cancelDrag()
  },
  true,
)
document.addEventListener(
  'click',
  (e) => {
    if (drag && e.target !== dance) cancelDrag()
  },
  true,
)
parquet($('wood'))
choose(0)
new ResizeObserver(() => {
  if (!cancelResizedDrag()) render()
}).observe(dance)
