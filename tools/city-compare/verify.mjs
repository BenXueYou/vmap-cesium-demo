import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const source = process.env.CITY_PLAYWRIGHT_MODULE
const { chromium } = await import(source ? pathToFileURL(resolve(source)).href : 'playwright')
const mode = process.argv[2] ?? 'views'
const output = resolve(process.argv[3] ?? 'dist/city-compare-evidence')
const base = process.env.CITY_BASE_URL ?? 'http://127.0.0.1:4176'
const browser = await chromium.launch({
  executablePath: process.env.CITY_CHROMIUM,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const viewport = { width: 1280, height: 900 }
await mkdir(output, { recursive: true })

function entry(engine, example, delayed = false) {
  return `${base}/city-compare.html?engine=${engine}&scene=${example}${delayed ? '&delay=1' : ''}`
}

async function context() {
  return browser.newContext({ viewport, acceptDownloads: true })
}

async function open(page, engine, example, delayed = false) {
  await page.goto(entry(engine, example, delayed))
  await ready(page)
}

async function ready(page) {
  await page.locator('#capture:enabled').waitFor({ timeout: 25000 })
  assert.equal(await page.locator('#viewport canvas').count(), 1)
  assert.equal(await page.locator('#retry').isVisible(), false)
}

async function sample(page, name) {
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载采样数据' }).click()
  const download = await downloading
  const stream = await download.createReadStream()
  let json = ''
  for await (const chunk of stream) json += chunk.toString()
  const data = JSON.parse(json)
  if (/(cold|warm|return|weak-network|detail-delay)/.test(name)) assert.equal(data.segments.length, 6)
  await writeFile(join(output, `${name}.json`), JSON.stringify(data, null, 2) + '\n')
  return data
}

async function screenshot(page, name) {
  await page.locator('#viewport').screenshot({ path: join(output, `${name}.png`), animations: 'disabled' })
}

async function selectView(page, label) {
  await page.getByRole('combobox', { name: '观察机位' }).selectOption({ label })
  await page.waitForFunction(value => document.querySelector('#status').textContent === value, label)
}

async function recordRoute(page, filepath) {
  await page.evaluate(() => {
    const canvas = document.querySelector('#viewport canvas')
    const stream = canvas.captureStream(24)
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' })
    const chunks = []
    recorder.ondataavailable = ({ data }) => chunks.push(data)
    window.cityRouteRecording = { recorder, stream, chunks }
    recorder.start()
  })
  await playRoute(page)
  const data = await page.evaluate(() => new Promise(resolve => {
    const { recorder, stream, chunks } = window.cityRouteRecording
    recorder.onstop = async () => {
      stream.getTracks().forEach(track => track.stop())
      const blob = new Blob(chunks, { type: 'video/webm' })
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result.split(',')[1])
      reader.readAsDataURL(blob)
    }
    recorder.stop()
  }))
  await writeFile(filepath, Buffer.from(data, 'base64'))
}

async function playRoute(page) {
  await page.getByRole('button', { name: '回放路线' }).click()
  const stop = page.getByRole('button', { name: '停止回放' })
  await stop.waitFor({ state: 'visible' })
  await stop.waitFor({ state: 'hidden', timeout: 45000 })
  await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('路线回放完成'))
}

async function verifyViews(engine) {
  const session = await context()
  try {
    const page = await session.newPage()
    page.on('pageerror', error => console.error(page.url(), error))
    page.on('console', message => {
      if (message.type() === 'error') console.error(page.url(), message.text())
    })
    await open(page, engine, 'material')
    assert.equal(await page.getByRole('checkbox', { name: '水洼反射' }).isEnabled(), engine === 'three')
    for (const [label, name] of [['正视', 'front'], ['斜视', 'oblique'], ['贴近', 'close'], ['水洼', 'puddle']]) {
      await selectView(page, label)
      await screenshot(page, `${engine}-material-${name}`)
    }
    if (engine === 'three') {
      await page.waitForTimeout(1500)
      const baseline = await sample(page, 'three-puddle-base')
      await page.getByRole('checkbox', { name: '水洼反射' }).check()
      await screenshot(page, 'three-material-reflection')
      await page.waitForTimeout(1500)
      const reflection = await sample(page, 'three-puddle-reflection')
      assert.ok(reflection.drawCalls > baseline.drawCalls)
    }
    await selectView(page, '贴近')
    await sample(page, `${engine}-material`)
    const capturing = page.waitForEvent('download')
    await page.getByRole('button', { name: '保存截图' }).click()
    const capture = await capturing
    assert.match(capture.suggestedFilename(), /\.png$/)
    await capture.saveAs(join(output, `${engine}-canvas-capture.png`))
    await page.getByRole('radio', { name: engine === 'three' ? 'Cesium' : 'Three.js' }).check()
    await ready(page)
    assert.equal(await page.getByRole('combobox', { name: '观察机位' }).inputValue(), '2')
    await page.getByRole('radio', { name: engine === 'three' ? 'Three.js' : 'Cesium' }).check()
    await ready(page)

    const failure = '**/city-compare/corner.glb'
    await page.route(failure, request => request.abort())
    await page.reload()
    await page.getByRole('button', { name: '重新加载场景' }).waitFor()
    await page.unroute(failure)
    await page.getByRole('button', { name: '重新加载场景' }).click()
    await ready(page)

    await page.getByRole('button', { name: '双街段模型' }).click()
    await ready(page)
    await page.waitForFunction(() => {
      const content = document.querySelector('#viewport').dataset.content
      return content.includes('west.glb') && content.includes('east.glb')
    })
    for (const [label, name] of [
      ['共同边界', 'seam'], ['门洞侧壁', 'entrance'], ['店招', 'sign'], ['路缘', 'curb'],
    ]) {
      await selectView(page, label)
      await screenshot(page, `${engine}-model-${name}`)
    }
    await selectView(page, '共同边界')
    await page.waitForTimeout(1500)
    const batched = await sample(page, `${engine}-model-batched`)
    await page.getByRole('checkbox', { name: '逐个绘制重复构件' }).check()
    await ready(page)
    await page.waitForFunction(() => document.querySelector('#viewport').dataset.content.includes('east-unbatched.glb'))
    await page.waitForTimeout(1500)
    const unbatched = await sample(page, `${engine}-model-unbatched`)
    assert.ok(unbatched.drawCalls > batched.drawCalls, `${engine} should draw fewer calls after batching`)

    await page.getByRole('button', { name: '城市漫游' }).click()
    await ready(page)
    await screenshot(page, `${engine}-tour-overview`)
    await page.getByRole('button', { name: '自由漫游' }).click()
    const before = await sample(page, `${engine}-manual-before`)
    await page.locator('#viewport').focus()
    await page.keyboard.down('ArrowUp')
    await page.waitForTimeout(500)
    await page.keyboard.up('ArrowUp')
    await page.keyboard.down('j')
    await page.waitForTimeout(300)
    await page.keyboard.up('j')
    const after = await sample(page, `${engine}-manual-after`)
    assert.notDeepEqual(after.pose.position, before.pose.position)
    assert.ok(Math.abs(after.pose.position[1] - before.pose.position[1]) < 6)
    assert.ok(after.pose.heading < before.pose.heading)
    await page.getByRole('button', { name: '退出自由漫游' }).click()
    console.log(`${engine}: capture, engine switch, model batching and manual movement verified`)
  } finally {
    await session.close()
  }
}

async function verifyRoutes(engine, includeCache) {
  for (let iteration = 1; includeCache && iteration <= 3; iteration++) {
    const session = await context()
    try {
      const page = await session.newPage()
      await open(page, engine, 'tour')
      await playRoute(page)
      await sample(page, `${engine}-cold-${iteration}`)
      await page.reload()
      await ready(page)
      await playRoute(page)
      await sample(page, `${engine}-warm-${iteration}`)
      console.log(`${engine}: cold/warm pair ${iteration}`)
    } finally {
      await session.close()
    }
  }
  const session = await context()
  try {
    const page = await session.newPage()
    await open(page, engine, 'tour')
    for (let iteration = 1; iteration <= 3; iteration++) {
      await playRoute(page)
      await sample(page, `${engine}-return-${iteration}`)
      console.log(`${engine}: return ${iteration}`)
    }
    await recordRoute(page, join(output, `${engine}-route.webm`))
    const cdp = await session.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.clearBrowserCache')
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 80,
      downloadThroughput: 2500000,
      uploadThroughput: 2500000,
    })
    await open(page, engine, 'tour')
    await playRoute(page)
    await sample(page, `${engine}-weak-network`)
    await cdp.detach()
  } finally {
    await session.close()
  }
  const delayed = await context()
  try {
    const page = await delayed.newPage()
    await open(page, engine, 'tour', true)
    await selectView(page, '门洞侧壁')
    await page.waitForFunction(() => document.querySelector('#viewport').dataset.content.includes('coarse.glb'))
    await screenshot(page, `${engine}-coarse-during-delay`)
    await page.waitForFunction(() => document.querySelector('#viewport').dataset.content.includes('west.glb'))
    await screenshot(page, `${engine}-detail-after-delay`)
    await page.reload()
    await ready(page)
    await playRoute(page)
    const data = await sample(page, `${engine}-detail-delay`)
    assert.ok(data.visibleContent.includes('coarse.glb'))
    assert.ok(data.visibleContent.includes('west.glb'))
    assert.ok(data.resources.some(item => item.url.includes('detailDelay=3000') && item.ms >= 2950))
    const overlap = data.transitions.filter(({ visible }) =>
      visible.includes('coarse.glb') && visible.some(name => /^(east|west)\.glb$/.test(name)))
    assert.equal(overlap.length, 0, `${engine} replaced the street without rendering both layers together`)
    console.log(`${engine}: demonstration delay and route evidence saved`)
  } finally {
    await delayed.close()
  }
}

async function arrival(page, label, region) {
  return page.evaluate(async ({ label, region }) => {
    const source = document.querySelector('#viewport canvas')
    const stream = source.captureStream(12)
    const video = document.createElement('video')
    video.muted = true
    video.srcObject = stream
    const target = document.createElement('canvas')
    target.width = 96
    target.height = 64
    const pixels = target.getContext('2d', { willReadFrequently: true })
    try {
      await video.play()
      const view = document.querySelector('#view')
      view.selectedIndex = Array.from(view.options).findIndex(option => option.textContent === label)
      const arrived = performance.now()
      view.dispatchEvent(new Event('change'))
      const frames = await new Promise(resolve => {
        const samples = []
        const timer = setTimeout(() => resolve(samples), 4500)
        function read(now) {
          const [x, y, width, height] = region
          pixels.drawImage(video, x * video.videoWidth, y * video.videoHeight,
            width * video.videoWidth, height * video.videoHeight, 0, 0, 96, 64)
          samples.push({
            ms: Math.round(now - arrived),
            hasDetail: document.querySelector('#viewport').dataset.content.includes('west.glb'),
            rgba: pixels.getImageData(0, 0, 96, 64).data,
          })
          if (now - arrived >= 4000) {
            clearTimeout(timer)
            resolve(samples)
          } else {
            video.requestVideoFrameCallback(read)
          }
        }
        video.requestVideoFrameCallback(read)
      })
      if (frames.length < 3 || !frames.at(-1).hasDetail) return { label, clearMs: null, frames: frames.length }
      const reference = frames.at(-1).rgba
      const errors = frames.map(({ rgba }) => {
        let difference = 0
        for (let offset = 0; offset < rgba.length; offset += 4) {
          for (let channel = 0; channel < 3; channel++) {
            difference += Math.abs(rgba[offset + channel] - reference[offset + channel])
          }
        }
        return difference / (96 * 64 * 3)
      })
      // Require sustained agreement with the reference over the remaining samples.
      const lastMismatch = errors.findLastIndex((error, index) => error > 2 || !frames[index].hasDetail)
      const clearMs = lastMismatch < frames.length - 2 ? frames[lastMismatch + 1].ms : null
      const frameGapMs = Math.max(...frames.slice(1).map((frame, index) => frame.ms - frames[index].ms))
      return { label, region, clearMs, frames: frames.length, frameGapMs }
    } finally {
      video.pause()
      stream.getTracks().forEach(track => track.stop())
    }
  }, { label, region })
}

async function verifyArrivals(engine) {
  const result = { cold: [], warm: [] }
  for (const [label, name, region] of [
    ['门洞侧壁', 'entrance', [0.13, 0.09, 0.58, 0.78]],
    ['店招', 'sign', [0.24, 0.33, 0.53, 0.35]],
    ['路缘', 'curb', [0.33, 0.40, 0.61, 0.53]],
  ]) {
    const session = await context()
    try {
      const page = await session.newPage()
      await open(page, engine, 'tour')
      result.cold.push(await arrival(page, label, region))
      await page.waitForFunction(() => document.querySelector('#viewport').dataset.content.includes('west.glb'))
      await screenshot(page, `${engine}-arrival-${name}`)
      await page.reload()
      await ready(page)
      result.warm.push(await arrival(page, label, region))
    } finally {
      await session.close()
    }
  }
  for (const condition of ['cold', 'warm']) {
    const times = result[condition].map(item => item.clearMs)
    result[`${condition}WorstMs`] = times.includes(null) ? null : Math.max(...times)
  }
  await writeFile(join(output, `${engine}-arrivals.json`), JSON.stringify(result, null, 2) + '\n')
  console.log(`${engine}: visual arrival measurements saved`)
}

try {
  const requestedEngine = process.env.CITY_ENGINE
  const engines = requestedEngine ? [requestedEngine] : ['cesium', 'three']
  for (const engine of engines) {
    assert.ok(engine === 'cesium' || engine === 'three', 'CITY_ENGINE must be cesium or three')
    if (mode === 'views') await verifyViews(engine)
    else if (mode === 'routes' || mode === 'route-followups') await verifyRoutes(engine, mode === 'routes')
    else if (mode === 'arrivals') await verifyArrivals(engine)
    else throw new Error('Use views, routes, route-followups or arrivals')
  }
} finally {
  await browser.close()
}
