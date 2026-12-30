import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import axe from 'axe-core'
import { start } from '../scripts/serve.mjs'

const { server, url } = await start()
const browser = await chromium.launch(
  existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' },
)
const problems = [],
  assets = new Set()
const captures = process.argv.includes('--capture')
console.log('Browser version', browser.version())
async function open(width, height, isMobile = false) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile,
    hasTouch: isMobile,
    reducedMotion: 'reduce',
  })
  page.on('console', (msg) => {
    if (['warning', 'error'].includes(msg.type())) problems.push(msg.text())
  })
  page.on('pageerror', (e) => problems.push(String(e)))
  page.on('requestfailed', (r) => problems.push(r.failure().errorText))
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(r.status() + ' ' + r.url())
  })
  await page.route('**/*', (route) => {
    const u = route.request().url().split('?')[0]
    if (
      !u.startsWith(url) ||
      !['', 'app.js', 'render.js', 'wood.js', 'model.js', 'style.css', 'mark.svg'].includes(
        u.slice(url.length),
      )
    ) {
      problems.push('Unexpected request ' + u)
      return route.abort()
    }
    assets.add(u.slice(url.length) || 'index.html')
    return route.continue()
  })
  await page.goto(url + '?scene=invalid%ZZ#%3Cscript%3E')
  await page.waitForSelector('#play svg', { timeout: 3000 })
  page.setDefaultTimeout(3500)
  return page
}
// Resize while holding the entry ring after a committed one-count wait.
async function checkResizeRollback(page, expect, width, release) {
  const viewport = page.viewportSize()
  const floor = page.locator('#dance')
  const originalWidth = (await floor.boundingBox()).width
  const tick = await page.inputValue('#count')
  await expect('entry', '4.8 m')
  await page.setViewportSize({ ...viewport, width })
  // The observer should discard the preview even before pointer release.
  await expect('entry', '5.8 m')
  assert.ok(Math.abs((await floor.boundingBox()).width - originalWidth) > 1)
  await release()
  await expect('entry', '5.8 m')
  await expect('travel', '12.0 m')
  await expect('start', '2')
  await expect('gap', '0.85')
  assert.equal(await page.inputValue('#count'), tick)
  await page.setViewportSize(viewport)
  console.log('Active drag rolled back across resize', viewport.width, 'to', width)
}
async function checkCompetingEdits(page, expect) {
  await page.goto(url)
  await expect('entry', '5.8 m')
  const cdp = await page.context().newCDPSession(page)
  const floor = await page.locator('#dance').boundingBox()
  const touch = (type, x) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        x === undefined
          ? []
          : [
              {
                id: 1,
                x: floor.x + (x * floor.width) / 12,
                y: floor.y + (5.85 * floor.height) / 7.4,
              },
            ],
    })
  async function preview() {
    await touch('touchStart', 7)
    for (const x of [6.6, 6.3, 6]) await touch('touchMove', x)
    await expect('entry', '4.8 m')
  }
  // A keyboard command can run without a compatibility click on a control.
  await preview()
  await page.keyboard.press('Space')
  await touch('touchEnd')
  await expect('entry', '5.8 m')
  await page.waitForFunction(() => Number(document.querySelector('#count').value) > 480)
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Pause')
  await page.keyboard.press('Space')
  const ruler = page.locator('#count')
  await ruler.press('Home')
  await preview()
  await page.keyboard.press('Shift+ArrowRight')
  await touch('touchEnd')
  await expect('entry', '5.8 m')
  assert.equal(await ruler.inputValue(), '1')
  assert.ok(await page.isDisabled('#undo'))

  // Press a different control, lift the original finger, then complete the click.
  await preview()
  const wait = await page.locator('#wait').boundingBox()
  await page.mouse.move(wait.x + wait.width / 2, wait.y + wait.height / 2)
  await page.mouse.down()
  await touch('touchEnd')
  await page.mouse.up()
  await expect('start', '2')
  await expect('gap', '0.85')
  await preview()
  await touch('touchCancel')
  await expect('entry', '5.8 m')
  await expect('start', '2')
  if (page.viewportSize().width === 390) {
    await preview()
    await checkResizeRollback(page, expect, 768, () => touch('touchEnd'))
  }
  await page.locator('#undo').press('Enter')
  await expect('gap', '0.11')
  assert.equal(await ruler.inputValue(), '1')
  assert.ok(await page.isDisabled('#undo'))
  await cdp.detach()
  console.log(
    'Competing playback, keyboard seek, mixed-pointer wait and canceled drag passed',
    page.viewportSize().width,
  )
}
async function checkLayout(page, name) {
  const data = await page.evaluate(() => ({
    width: innerWidth,
    scroll: document.documentElement.scrollWidth,
    clipped: [...document.querySelectorAll('button,output,label')]
      .filter(
        (el) =>
          el.clientWidth &&
          (el.scrollWidth > el.clientWidth + 2 ||
            el.getBoundingClientRect().right > innerWidth + 1),
      )
      .map((el) => el.id || el.textContent),
  }))
  console.log(name, data)
  assert.equal(data.width, data.scroll)
  assert.deepEqual(data.clipped, [])
}
async function audit(page, name) {
  await page.evaluate(axe.source)
  const issues = await page.evaluate(async () => {
    const { violations } = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    })
    return violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])])
  })
  console.log(name, 'automated accessibility', JSON.stringify(issues))
  if (issues.length) problems.push(issues)
}
try {
  for (const [name, w, h] of [
    ['desktop', 1440, 900],
    ['mobile', 390, 844],
    ['tablet', 768, 1024],
    ['share', 1200, 630],
    ['small', 320, 700],
    ['zoom', 720, 450],
  ]) {
    let page = await open(w, h, w <= 390)
    await checkLayout(page, name)
    const click = (id) => page.locator('#' + id).click()
    // Chromium can finish dispatching a touch before delivering its compatibility click.
    // Wait for the UI response, then assert its exact value.
    const expect = async (id, value) => {
      await page.waitForFunction(
        ([key, text]) => document.getElementById(key)?.textContent === text,
        [id, value],
      )
      assert.equal(await page.locator('#' + id).textContent(), value)
    }
    await expect('gap', '0.11')
    await expect('state', 'Close pass')
    if (captures && ['desktop', 'share', 'mobile'].includes(name)) {
      await page.goto(url)
      await page.waitForSelector('#play svg')
      await page.screenshot({ path: 'docs/' + name + '.png' })
    }
    if (['desktop', 'mobile', 'small'].includes(name)) await audit(page, name)
    if (name === 'mobile') {
      // Native browser touch dispatch exercises gesture cancellation and pointer capture.
      const cdp = await page.context().newCDPSession(page)
      const floor = await page.locator('#dance').boundingBox()
      const touch = (type, x) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints:
            x === undefined
              ? []
              : [
                  {
                    x: floor.x + (x * floor.width) / 12,
                    y: floor.y + (5.85 * floor.height) / 7.4,
                    id: 0,
                  },
                ],
        })
      for (const [key, x, value] of [
        ['entry', 7, '4.8 m'],
        ['bend', 9.6, '1.6 m'],
      ]) {
        for (const end of ['touchCancel', 'touchEnd']) {
          await touch('touchStart', x)
          for (const d of [0.3, 0.6, 1]) await touch('touchMove', x - d)
          await touch(end)
          if (end === 'touchEnd') {
            await expect(key, value)
            await click('undo')
            await expect(key, key === 'entry' ? '5.8 m' : '2.6 m')
            // Finish the scroll before sending another gesture in floor coordinates.
            await page.evaluate(() => window.scrollTo(0, 0))
            await page.waitForFunction(() => window.scrollY === 0)
          }
          await expect('entry', '5.8 m')
          await expect('bend', '2.6 m')
          assert.ok(await page.isDisabled('#undo'))
          assert.equal(await page.inputValue('#count'), '480')
        }
      }
      await cdp.detach()
      // Low-level drag cancellation can suppress the next synthesized tap in Chromium.
      // Test the ordinary tap sequence in a fresh touch context, without a CDP session.
      await page.close()
      page = await open(w, h, true)
      console.log('Touch release, cancellation and single undo passed on both rings')
    }
    if (w <= 390) {
      const wait = page.locator('#wait')
      const box = await wait.boundingBox()
      if (name === 'mobile') assert.ok(box.y + box.height < h)
      await wait.tap()
      await expect('state', 'Clear')
      await expect('gap', '0.85')
      await page.locator('#undo').tap()
      await expect('gap', '0.11')
      await click('choose')
      await page.getByRole('button', { name: 'Timed crossing', exact: true }).tap()
      await expect('title', 'Timed crossing')
      await checkLayout(page, name + ' crossing')
      await click('inside')
      await expect('state', 'Clear')
      await checkCompetingEdits(page, expect)
    }
    if (name === 'zoom') {
      await page.evaluate(() => (document.documentElement.style.zoom = '2'))
      await checkLayout(page, '2x page magnification')
    }
    if (name !== 'desktop') {
      await page.close()
      continue
    }
    await click('wait')
    await expect('state', 'Clear')
    await expect('gap', '0.85')
    await click('compare')
    await click('ghost')
    assert.equal(await page.isChecked('#compare'), false)
    await click('undo')
    await expect('state', 'Close pass')
    await click('inside')
    await expect('entry', '4.0 m')
    await expect('gap', '1.75')
    await click('reset')
    await expect('travel', '12.0 m')
    assert.ok((await page.isChecked('#compare')) && (await page.isChecked('#ghost')))
    for (const [key, label, v] of [
      ['entry', 'turn entry', '6.0 m'],
      ['bend', 'turn radius', '2.8 m'],
      ['start', 'starting count', '2'],
      ['travel', 'travel distance', '12.2 m'],
    ]) {
      const before = await page.locator('#' + key).textContent()
      await page.getByRole('button', { name: 'Increase ' + label }).press('Enter')
      await expect(key, v)
      await page.getByRole('button', { name: 'Decrease ' + label }).press('Space')
      await expect(key, before)
    }
    const rect = await page.locator('#dance').boundingBox()
    for (const [id, x, v] of [
      ['entry', 7, '5.2 m'],
      ['bend', 9.6, '2.0 m'],
    ]) {
      const px = rect.x + (x / 12) * rect.width,
        py = rect.y + (5.85 / 7.4) * rect.height
      await page.mouse.move(px, py)
      await page.mouse.down()
      await page.mouse.move(px - (0.6 / 12) * rect.width, py, { steps: 5 })
      await page.mouse.up()
      await expect(id, v)
      await click('undo')
      await expect(id, id === 'entry' ? '5.8 m' : '2.6 m')
    }
    await click('reset')
    const startX = rect.x + (7 / 12) * rect.width
    const startY = rect.y + (5.85 / 7.4) * rect.height
    await click('wait')
    await page.mouse.move(startX, startY)
    await page.mouse.down()
    await page.mouse.move(startX - rect.width / 12, startY, { steps: 4 })
    await checkResizeRollback(page, expect, 720, () => page.mouse.up())
    await click('undo')
    await expect('gap', '0.11')
    assert.ok(await page.isDisabled('#undo'))
    await page.mouse.move(startX, startY)
    await page.mouse.down()
    await page.mouse.move(rect.x - 10, startY, { steps: 4 })
    await expect('entry', '3.0 m')
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await expect('entry', '5.8 m')
    await expect('travel', '12.0 m')
    assert.ok(await page.isDisabled('#undo'))
    const read = async () => Number(await page.inputValue('#count'))
    const ruler = page.locator('#count')
    for (const [boundary, value, outward, inward, adjacent] of [
      ['Home', 0, 'ArrowLeft', 'ArrowRight', 1],
      ['End', 840, 'ArrowRight', 'ArrowLeft', 839],
    ]) {
      await ruler.press(boundary)
      await ruler.press('Shift+' + outward)
      await ruler.press(outward)
      assert.equal(await read(), value)
      await click('wait')
      await click('inside')
      await expect('start', '2')
      await click('undo')
      await expect('gap', '0.85')
      await click('undo')
      await expect('gap', '0.11')
      assert.equal(await read(), value)
      assert.ok(await page.isDisabled('#undo'))
      await ruler.press('Shift+' + inward)
      assert.equal(await read(), adjacent)
      await ruler.press(outward)
      assert.equal(await read(), value)
    }
    console.log('Mouse Escape, precise stepping and stacked undo at both limits passed')
    await click('wait')
    await click('play')
    await page.waitForFunction(() => Number(document.querySelector('#count').value) > 5)
    await click('undo')
    const restored = await read()
    assert.ok(restored > 0 && restored < 840)
    await page.waitForTimeout(80)
    assert.equal(await read(), restored)
    await expect('gap', '0.11')
    assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play')
    await click('jump')
    assert.equal(await read(), 666)
    await click('prev')
    assert.equal(await read(), 600)
    await click('next')
    assert.equal(await read(), 720)
    await page.locator('#count').press('ArrowLeft')
    assert.equal(await read(), 600)
    await page.locator('#count').press('Shift+ArrowRight')
    assert.equal(await read(), 601)
    await page.locator('#count').fill('300')
    assert.equal(await read(), 300)
    for (let i = 0; i < 8; i++) {
      await page.locator('#numbers button').nth(i).click()
      assert.equal(await read(), 120 * i)
    }
    await page.getByRole('button', { name: 'Replay' }).click()
    await page.waitForFunction(() => Number(document.querySelector('#count').value) > 5)
    await page.getByRole('button', { name: 'Pause' }).click()
    const stopped = await read()
    assert.ok(stopped > 0 && stopped < 840)
    await page.waitForTimeout(80)
    assert.equal(await read(), stopped)
    await click('speed')
    await expect('speed', '0.5×')
    await page.locator('#count').fill('810')
    await click('play')
    await page.waitForSelector('#play[aria-label=Replay]')
    assert.equal(await read(), 840)
    await click('reset')
    await click('expand')
    assert.ok(await page.locator('#viewer.big').isVisible())
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('#viewer.big').count(), 0)
    await click('guide')
    const guide = await page.locator('#about').innerText()
    for (const text of ['Wait one count', 'Take the inside path', '0.85 m', '1.75 m'])
      assert.ok(guide.includes(text))
    await audit(page, 'guide')
    await click('close')
    assert.equal(await page.locator('dialog').isVisible(), false)
    for (const [i, state] of [
      [1, 'Close pass'],
      [2, 'Overlap'],
      [3, 'Overlap'],
      [0, 'Close pass'],
    ]) {
      await click('choose')
      await page.locator('#scenes button').nth(i).click()
      await expect('state', state)
      if (i === 2)
        for (let j = 0; j < 8; j++)
          await page.getByRole('button', { name: 'Increase turn entry' }).click()
      else await click('wait')
      await expect('state', 'Clear')
      if (i === 3) {
        await page.getByRole('button', { name: 'End of bar 2' }).click()
        assert.equal(await read(), 720)
        assert.equal(await ruler.getAttribute('aria-valuetext'), 'End of bar 2')
        await click('undo')
        assert.equal(await read(), 720)
        await expect('state', 'Overlap')
        await ruler.press('Shift+ArrowLeft')
        assert.equal(await read(), 719)
        await click('play')
        await page.waitForSelector('#play[aria-label=Replay]')
        assert.equal(await read(), 720)
        await ruler.press('Home')
        assert.equal(await ruler.getAttribute('aria-valuetext'), 'Bar 1, beat 1')
      }
      await click('reset')
      await expect('state', state)
    }
    await page.close()
    console.log('Playback, scenarios, drag, keyboard, overlays, zoom, reset, guide and undo passed')
  }
  console.log('Loaded resources', Array.from(assets).sort())
  assert.deepEqual(problems, [])
} finally {
  await browser.close()
  server.close()
}
