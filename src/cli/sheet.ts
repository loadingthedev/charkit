// bun run sheet <glb> <out.jpg> [--poses=T,Idle:0.5,Run:0.3,Sitting:0.3,Crouch:0.5] [--tile=600]
// One row per pose: front, three-quarter, side, back and a face close-up. Look at it before calling a character done.
// Needs Google Chrome installed: three.js renders the .glb in headless Chrome through playwright-core.
import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { createRequire } from 'node:module'
import path from 'node:path'
import { chromium } from 'playwright-core'

const require = createRequire(import.meta.url)
const three = path.dirname(require.resolve('three'))
const addons = path.resolve(three, '../examples/jsm')

const argv = process.argv.slice(2)
const args = argv.filter((a) => !a.startsWith('--'))
const opt: Record<string, string | undefined> = Object.fromEntries(
  argv
    .filter((a) => a.startsWith('--') && a.includes('='))
    .map((a) => a.slice(2).split('=')),
)
const [glb, outFile] = args

interface SheetOptions {
  poses: string
  tile: number | string
}

interface SheetWindow {
  run: (url: string, o: SheetOptions) => Promise<string>
}

const PAGE = `<!doctype html><body style="margin:0"><canvas id=c></canvas>
<script type=importmap>{"imports":{"three":"/three/three.module.js","three/addons/":"/three-addons/"}}</script>
<script type=module>
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const c0 = document.getElementById('c')
const renderer = new THREE.WebGLRenderer({ canvas: c0, antialias: true, preserveDrawingBuffer: true })
renderer.outputColorSpace = THREE.SRGBColorSpace
renderer.setPixelRatio(1)
renderer.toneMapping = THREE.NeutralToneMapping
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xe9e7e2)
scene.add(new THREE.HemisphereLight(0xffffff, 0xb8b2a6, 1.6))
const sun = new THREE.DirectionalLight(0xfff3e0, 2.6)
sun.position.set(2.5, 4.5, 3)
scene.add(sun)
const out = document.createElement('canvas')
const ctx = out.getContext('2d')

window.run = async (url, o) => {
  const g = await new GLTFLoader().loadAsync(url)
  const root = g.scene
  scene.add(root)
  root.traverse((m) => { if (m.isMesh) m.frustumCulled = false })
  const mx = new THREE.AnimationMixer(root)
  const poses = o.poses.split(',').map((p) => p.split(':'))
  const views = [['front', 0], ['3/4', 35], ['side', 90], ['back', 180], ['face', 20, 'face']]
  const T = +o.tile
  renderer.setSize(T, T, false)
  out.width = T * views.length
  out.height = T * poses.length
  // framing is fixed by the first pose, so rows compare at the same scale
  let h0, hd0
  poses.forEach(([name, t], r) => {
    mx.stopAllAction()
    const cl = g.animations.find((a) => a.name === name)
    if (cl) {
      mx.clipAction(cl).play()
      mx.setTime(+t || 0)
    }
    root.updateMatrixWorld(true)
    const box = new THREE.Box3()
    root.traverse((m) => {
      if (m.isSkinnedMesh) {
        m.computeBoundingBox()
        box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld))
      }
    })
    const head = root.getObjectByName('Head')
    const h = (h0 ??= box.max.y - box.min.y)
    const hs = (hd0 ??= box.max.y - head.getWorldPosition(new THREE.Vector3()).y)
    const c = box.getCenter(new THREE.Vector3())
    const hp = new THREE.Vector3()
    head.getWorldPosition(hp)
    views.forEach(([vn, deg, mode], i) => {
      const cam = new THREE.PerspectiveCamera(24, 1, 0.01, 100)
      const a = (deg * Math.PI) / 180
      if (mode === 'face') {
        const d = Math.max(h * 0.85, hs * 3.6)
        const ty = hp.y + h * 0.07
        cam.position.set(hp.x + Math.sin(a) * d, ty + 0.05, hp.z + Math.cos(a) * d)
        cam.lookAt(hp.x, ty, hp.z)
      } else {
        const d = h * 2.9
        cam.position.set(c.x + Math.sin(a) * d, c.y + h * 0.15, c.z + Math.cos(a) * d)
        cam.lookAt(c.x, c.y, c.z)
      }
      renderer.render(scene, cam)
      ctx.drawImage(c0, i * T, r * T)
      ctx.fillStyle = '#333'
      ctx.font = '600 ' + Math.round(T / 32) + 'px Helvetica'
      ctx.fillText((cl ? name : 'T-pose') + ' - ' + vn, i * T + 12, r * T + T / 22)
    })
  })
  return out.toDataURL('image/jpeg', 0.92)
}
window.ready = true
</script>`

// Local only, and it serves just the page, three.js and the one model being rendered.
const srv = http
  .createServer((q, r) => {
    const u = decodeURIComponent((q.url ?? '').split('?')[0])
    if (u === '/') return r.end(PAGE)
    let f: string | null = null
    if (u.startsWith('/three-addons/')) f = path.join(addons, u.slice(14))
    else if (u.startsWith('/three/')) f = path.join(three, u.slice(7))
    else if (u === '/model.glb') f = path.resolve(glb as string)
    if (!f || !fs.existsSync(f)) {
      r.statusCode = 404
      return r.end()
    }
    r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
    fs.createReadStream(f).pipe(r)
  })
  .listen(0, '127.0.0.1')
await new Promise<void>((resolve) => srv.once('listening', () => resolve()))
const port = (srv.address() as AddressInfo).port

const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await b.newPage()
p.on('pageerror', (e) => console.log('Browser:', e.message))
await p.goto(`http://127.0.0.1:${port}/`)
await p.waitForFunction('window.ready')
const options: SheetOptions = { poses: 'T,Idle:0.5,Run:0.3,Sitting:0.3,Crouch:0.5', tile: 600, ...opt }
const d = await p.evaluate(
  ([u, o]) => (window as unknown as SheetWindow).run(u, o),
  ['/model.glb', options] as const,
)
fs.writeFileSync(outFile as string, Buffer.from(d.split(',')[1], 'base64'))
await b.close()
srv.close()
console.log('wrote', outFile)
