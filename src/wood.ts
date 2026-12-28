// A seeded set of walnut planks. Grain runs along the long axis of each strip.
export function parquet(canvas: HTMLCanvasElement) {
  let seed = 4721
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const W = (canvas.width = 1920),
    H = (canvas.height = 1184)
  const g = canvas.getContext('2d')!
  const w = 48,
    n = 5,
    l = w * n
  const boards = Array.from({ length: 36 }, () => {
    const el = document.createElement('canvas')
    el.width = l
    el.height = w
    const ctx = el.getContext('2d')!,
      img = ctx.createImageData(l, w)
    const tone = rand() * 27 - 14,
      red = rand() * 7,
      phase = rand() * 6,
      knot = rand() * l
    const grain = Array.from({ length: 200 }, () => rand() - 0.5)
    for (let x = 0; x < l; x++)
      for (let y = 0; y < w; y++) {
        const v = y + 1.8 * Math.sin(x / 82 + phase + y * 0.05) + 0.55 * Math.sin(x / 23 + phase)
        const wave = v + Math.exp(-(((x - knot) / 58) ** 2)) * Math.sin(y / 14 + phase) * 4
        const p = wave * 2.45 + 22,
          i = Math.floor(p)
        const lines = grain[i] * (1 - p + i) + grain[i + 1] * (p - i)
        const t =
          tone +
          lines * 16 +
          3 * Math.sin(wave / 3 + phase) +
          2 * Math.sin(wave * 0.44) +
          rand() * 8 -
          4
        const k = (x + y * l) * 4
        img.data[k] = 123 + t + red
        img.data[k + 1] = 77 + t * 0.82
        img.data[k + 2] = 49 + t * 0.58
        img.data[k + 3] = 255
      }
    ctx.putImageData(img, 0, 0)
    ctx.fillStyle = '#32180364'
    ctx.fillRect(0, 0, l, 1)
    ctx.fillRect(0, 0, 1, w)
    ctx.fillStyle = '#ffcf922d'
    ctx.fillRect(0, w - 1, l, 1)
    ctx.fillRect(l - 1, 0, 1, w)
    return el
  })
  g.fillStyle = '#54311e'
  g.fillRect(0, 0, W, H)
  g.save()
  g.translate(W / 2, H / 2)
  g.rotate(-Math.PI / 4)
  for (let j = -30; j < 30; j++)
    for (let i = -30; i < 30; i++) {
      if ((i + j) % n) continue
      g.save()
      g.translate(i * w, j * w)
      if ((i + j) % (2 * n)) {
        g.translate(w, 0)
        g.rotate(Math.PI / 2)
      }
      g.drawImage(boards[Math.floor(rand() * boards.length)], 0, 0, l + 0.4, w + 0.4)
      g.restore()
    }
  g.restore()
  // Mitred perimeter, two brass fillets and a small compass inlay.
  g.fillStyle = 'rgba(35,18,7,.38)'
  for (const [x, y, a] of [
    [0, 0, 0],
    [W, 0, Math.PI / 2],
    [W, H, Math.PI],
    [0, H, -Math.PI / 2],
  ]) {
    g.save()
    g.translate(x, y)
    g.rotate(a)
    const len = a === 0 || a === Math.PI ? W : H
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(len, 0)
    g.lineTo(len - 37, 37)
    g.lineTo(37, 37)
    g.clip()
    for (let i = 0; i < len; i += l) g.drawImage(boards[Math.floor(rand() * boards.length)], i, 0)
    g.fillRect(0, 0, len, 40)
    g.restore()
  }
  const light = g.createRadialGradient(W * 0.45, H * 0.42, 60, W * 0.45, H * 0.42, W * 0.62)
  light.addColorStop(0, '#ffd1930d')
  light.addColorStop(0.65, '#240f061a')
  light.addColorStop(1, '#1e0c0166')
  g.fillStyle = light
  g.fillRect(0, 0, W, H)
  for (const [d, c, size] of [
    [28, '#e1b579a8', 2],
    [36, '#33180b', 4],
    [42, '#f6cea073', 2],
  ] as const) {
    g.lineWidth = size
    g.strokeStyle = c
    g.strokeRect(d, d, W - 2 * d, H - 2 * d)
  }
  for (const x of [36, W - 36])
    for (const y of [36, H - 36]) {
      g.save()
      g.translate(x, y)
      g.rotate(Math.PI / 4)
      g.fillStyle = '#c29861'
      g.fillRect(-8, -8, 16, 16)
      g.restore()
    }
  g.save()
  g.translate(W / 2, H / 2)
  g.strokeStyle = '#f9cf983d'
  g.lineWidth = 2
  for (const r of [110, 119]) {
    g.beginPath()
    g.arc(0, 0, r, 0, 2 * Math.PI)
    g.stroke()
  }
  for (let j = 0; j < 16; j++) {
    g.rotate(Math.PI / 8)
    g.fillStyle = '#351b1138'
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(15, 35)
    g.lineTo(0, j % 2 ? 101 : 68)
    g.fill()
    g.fillStyle = '#ffdda120'
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(-15, 35)
    g.lineTo(0, j % 2 ? 101 : 68)
    g.fill()
  }
  g.restore()
}
