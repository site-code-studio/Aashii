import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = 'missed-you-aashi'

// 1. create the new files
const text = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8')
const parts = text.split(/^=== (\S+) ===\r?$/m)
for (let i = 1; i < parts.length; i += 2) {
  if (parts[i] === 'END') break
  const file = path.join(ROOT, parts[i])
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, parts[i + 1].trim() + '\n')
  console.log('created', file)
}

// 2. connect them to the flower
function edit(name, pairs) {
  const file = path.join(ROOT, name)
  let s = fs.readFileSync(file, 'utf8')
  for (const [from, to] of pairs) {
    if (!s.includes(from)) throw new Error('Could not find this in ' + name + ': ' + from)
    s = s.replace(from, () => to)
  }
  fs.writeFileSync(file, s)
  console.log('updated', file)
}

edit('src/App.jsx', [
  ["import Experience from './components/Experience'",
   "import Experience from './components/Experience'\nimport Controls from './components/Controls'"],
  ['<Canvas', '<><Canvas'],
  ['</Canvas>', '</Canvas><Controls /></>'],
])

edit('src/components/Experience.jsx', [
  ["import CameraController from './CameraController'",
   "import CameraController from './CameraController'\nimport Magnifier from './Magnifier'"],
  ['uHeadBase: { value: flower.headBase },',
   'uHeadBase: { value: flower.headBase }, uPick: { value: 0 },'],
  ['<EffectComposer multisampling={4}>',
   '<Magnifier flower={flower} uniforms={uniforms} />\n      <EffectComposer multisampling={4}>'],
])

edit('src/components/TypographyFlower.jsx', [
  ['<mesh geometry={geometry} material={solid}', '<mesh name="words" geometry={geometry} material={solid}'],
])

edit('src/utils/petalCoordinates.js', [
  ['count: ctx.out.length, headBase }', 'count: ctx.out.length, headBase, phrases: ctx.out.map((w) => w.ph) }'],
])

edit('src/shaders/wordShaders.js', [
  ['uniform vec3 uB0, uB1, uB2, uB3, uHeadBase;',
   'uniform vec3 uB0, uB1, uB2, uB3, uHeadBase;\nuniform int uPick;'],
  ['gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);',
   'if (gl_InstanceID + 1 == uPick) vColor = vec3(1.0, 0.93, 0.5);\n  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);'],
])

edit('src/components/CameraController.jsx', [
  ["import { STEM } from '../utils/petalCoordinates'",
   "import { STEM } from '../utils/petalCoordinates'\nimport { glide } from '../utils/glide'\nimport { setLens, useLens, zoom } from '../lens'"],
  ['const controls = useRef()',
   'const controls = useRef()\n  const dist = useRef(0)\n  const { on } = useLens()'],
  ['useFrame(() => {', 'useFrame((_, dt) => {'],
  ['if (free) return', 'if (free) { glide(camera, controls.current, dt, dist); return }'],
  ['}, [free])',
   '}, [free])\n\n  useEffect(() => {\n    zoom.left = 0\n    setLens(free ? { ready: true } : { ready: false, on: false })\n  }, [free])'],
  ['autoRotate={free}', 'autoRotate={free && !on}\n      enableRotate={!on}'],
  ['maxDistance={30}', 'maxDistance={60}'],
])

/*
=== src/lens.js ===
import { useSyncExternalStore } from 'react'

let state = { ready: false, on: false, pick: null }
const subs = new Set()

export const zoom = { left: 0 }

export function setLens(patch) {
  state = { ...state, ...patch }
  subs.forEach((f) => f())
}

function subscribe(f) {
  subs.add(f)
  return () => { subs.delete(f) }
}

export const useLens = () => useSyncExternalStore(subscribe, () => state)
=== src/utils/glide.js ===
import * as THREE from 'three'
import { zoom } from '../lens'

const HEAD = new THREE.Vector3(0.05, 6.3, 0.12)
const HOME = new THREE.Vector3(0, 0.6, 0)

// Smooth zoom. Zooming in also moves the view up to the bloom.
export function glide(camera, controls, dt, dist) {
  if (!controls) return
  const offset = camera.position.clone().sub(controls.target)
  let len = offset.length()
  if (Math.abs(zoom.left) > 1e-3) {
    const s = zoom.left * Math.min(1, dt * 6)
    zoom.left -= s
    len = THREE.MathUtils.clamp(len * Math.exp(-s), controls.minDistance, controls.maxDistance)
    camera.position.copy(controls.target).add(offset.setLength(len))
  }
  const moved = dist.current ? Math.log(dist.current / len) : 0
  dist.current = len
  if (Math.abs(moved) < 1e-4) return
  const before = controls.target.clone()
  controls.target.lerp(moved > 0 ? HEAD : HOME, Math.min(1, Math.abs(moved) * 1.5))
  camera.position.add(controls.target.clone().sub(before))
}
=== src/shaders/pickShaders.js ===
import { solidVertex } from './wordShaders'

// Draws each sentence as a number, so we know which one is under the lens.
export const pickVertex = solidVertex.replace('void main() {', `
flat varying vec3 vPick;
void main() {
  int pid = gl_InstanceID + 1;
  vPick = vec3(float(pid & 255), float((pid >> 8) & 255), float((pid >> 16) & 255)) / 255.0;
`)

export const pickFragment = `
varying vec2 vUv;
varying float vVis;
flat varying vec3 vPick;
void main() {
  if (vVis < 0.5 || vUv.y < 0.12 || vUv.y > 0.88) discard;
  gl_FragColor = vec4(vPick, 1.0);
}
`

export const lensVertex = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const lensFragment = `
uniform sampler2D uView;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  if (d > 1.0) discard;
  vec3 c = texture2D(uView, vUv).rgb;
  c = mix(c, vec3(1.0, 0.3, 0.55), smoothstep(0.945, 0.96, d));
  gl_FragColor = vec4(c, 1.0 - smoothstep(0.985, 1.0, d));
  #include <colorspace_fragment>
}
`
=== src/components/Magnifier.jsx ===
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { pickVertex, pickFragment, lensVertex, lensFragment } from '../shaders/pickShaders'
import { setLens, useLens } from '../lens'

const POWER = 3 // how strongly the lens magnifies
const PICK = 9

export default function Magnifier({ flower, uniforms }) {
  const { gl, scene, camera, size } = useThree()
  const { on } = useLens()
  const pointer = useRef(null)
  const lastPick = useRef(0)

  const kit = useMemo(() => {
    const pickMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        uniforms: { ...uniforms }, vertexShader: pickVertex, fragmentShader: pickFragment,
        side: THREE.DoubleSide,
      })
    )
    pickMesh.frustumCulled = false
    const pickScene = new THREE.Scene()
    pickScene.add(pickMesh)

    const lensTarget = new THREE.WebGLRenderTarget(16, 16, { samples: 4, type: THREE.HalfFloatType })
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        uniforms: { uView: { value: lensTarget.texture } },
        vertexShader: lensVertex, fragmentShader: lensFragment,
        transparent: true, depthTest: false, depthWrite: false,
      })
    )
    disc.frustumCulled = false
    const hudScene = new THREE.Scene()
    hudScene.add(disc)

    return {
      pickMesh, pickScene, lensTarget, disc, hudScene,
      pickTarget: new THREE.WebGLRenderTarget(PICK, PICK),
      pixels: new Uint8Array(PICK * PICK * 4),
      hud: new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1),
      clear: new THREE.Color(),
    }
  }, [uniforms])

  useEffect(() => () => {
    kit.pickTarget.dispose()
    kit.lensTarget.dispose()
    kit.pickMesh.material.dispose()
    kit.disc.material.dispose()
    kit.disc.geometry.dispose()
  }, [kit])

  useEffect(() => {
    if (!on) return
    pointer.current = { x: size.width / 2, y: size.height * 0.4, touch: false }
    const move = (e) => {
      if (e.target instanceof Element && e.target.closest('.panel')) return
      const r = gl.domElement.getBoundingClientRect()
      pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top, touch: e.pointerType === 'touch' }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerdown', move)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', move)
      uniforms.uPick.value = 0
      setLens({ pick: null })
    }
  }, [on])

  function findSentence(p, w, h) {
    const words = scene.getObjectByName('words')
    if (!words) return
    kit.pickMesh.geometry = words.geometry
    gl.getClearColor(kit.clear)
    const alpha = gl.getClearAlpha()
    camera.setViewOffset(w, h, p.x - PICK / 2, p.y - PICK / 2, PICK, PICK)
    gl.setClearColor(0x000000, 0)
    gl.setRenderTarget(kit.pickTarget)
    gl.clear()
    gl.render(kit.pickScene, camera)
    gl.readRenderTargetPixels(kit.pickTarget, 0, 0, PICK, PICK, kit.pixels)
    gl.setClearColor(kit.clear, alpha)

    let id = 0, best = Infinity
    const mid = (PICK - 1) / 2
    for (let y = 0; y < PICK; y++) {
      for (let x = 0; x < PICK; x++) {
        const i = (y * PICK + x) * 4
        const n = kit.pixels[i] + kit.pixels[i + 1] * 256 + kit.pixels[i + 2] * 65536
        const d = (x - mid) ** 2 + (y - mid) ** 2
        if (n && d < best) { best = d; id = n }
      }
    }
    if (id !== uniforms.uPick.value) {
      uniforms.uPick.value = id
      const ph = id ? flower.phrases[id - 1] : null
      setLens({ pick: ph ? { lang: ph.lang, text: ph.text } : null })
    }
  }

  // runs after the main picture is drawn
  useFrame(() => {
    const p = pointer.current
    if (!on || !p) return
    const w = size.width, h = size.height
    const R = Math.min(130, Math.min(w, h) * 0.24)
    const oldAuto = gl.autoClear

    const now = performance.now()
    if (now - lastPick.current > 90) {
      lastPick.current = now
      findSentence(p, w, h)
    }

    const px = Math.round(R * 2 * gl.getPixelRatio())
    if (kit.lensTarget.width !== px) kit.lensTarget.setSize(px, px)
    const part = (2 * R) / POWER
    camera.setViewOffset(w, h, p.x - part / 2, p.y - part / 2, part, part)
    gl.autoClear = true
    gl.setRenderTarget(kit.lensTarget)
    gl.render(scene, camera)
    camera.clearViewOffset()

    // on touch screens the lens sits above the finger
    const cy = p.touch ? Math.max(R + 8, p.y - R - 40) : p.y
    kit.hud.right = w
    kit.hud.top = h
    kit.hud.updateProjectionMatrix()
    kit.disc.position.set(p.x, h - cy, 0)
    kit.disc.scale.set(2 * R, 2 * R, 1)
    gl.setRenderTarget(null)
    gl.autoClear = false
    gl.render(kit.hudScene, kit.hud)
    gl.autoClear = oldAuto
  }, 2)

  return null
}
=== src/components/Controls.jsx ===
import { setLens, useLens, zoom } from '../lens'
import '../controls.css'

const LABEL = { Name: 'English', 'Name (Hindi)': 'Hindi' }

export default function Controls() {
  const { ready, on, pick } = useLens()
  if (!ready) return null
  return (
    <>
      {on && (
        <div className="panel card" aria-live="polite">
          {pick ? (
            <>
              <div className="lang">{LABEL[pick.lang] || pick.lang}</div>
              <div className="phrase" dir="auto">{pick.text}</div>
            </>
          ) : (
            <div className="hint">Move the lens over the flower</div>
          )}
        </div>
      )}
      <div className="panel tools">
        <button onClick={() => { zoom.left += 0.4 }}>Zoom in</button>
        <button onClick={() => { zoom.left -= 0.4 }}>Zoom out</button>
        <button className={on ? 'active' : ''} aria-pressed={on} onClick={() => setLens({ on: !on })}>
          Magnifier
        </button>
      </div>
    </>
  )
}
=== src/controls.css ===
.panel { position: fixed; left: 50%; transform: translateX(-50%); z-index: 10; font-family: system-ui, "Nirmala UI", sans-serif; }
.tools { bottom: max(18px, env(safe-area-inset-bottom)); display: flex; gap: 8px; }
.tools button {
  min-height: 44px; padding: 0 16px; border-radius: 22px; white-space: nowrap;
  border: 1px solid rgba(255, 150, 185, 0.45); background: rgba(20, 6, 13, 0.8);
  color: #ffe3ec; font: inherit; font-size: 15px; cursor: pointer;
}
.tools button:hover { background: rgba(70, 18, 42, 0.9); }
.tools button:focus-visible { outline: 2px solid #ffd77a; outline-offset: 2px; }
.tools button.active { background: #e4517f; border-color: #e4517f; color: #fff; }
.card {
  bottom: 80px; box-sizing: border-box; width: max-content; max-width: 90vw; padding: 12px 22px;
  border-radius: 16px; background: rgba(20, 6, 13, 0.88); color: #fff; text-align: center; pointer-events: none;
}
.lang { color: #ffd77a; font-size: 15px; margin-bottom: 4px; }
.phrase { font-size: 22px; line-height: 1.5; }
.hint { font-size: 15px; color: #ffe3ec; }
=== END ===
*/
