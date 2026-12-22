import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = 'missed-you-aashi'

const text = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8')
const parts = text.split(/^=== (\S+) ===\r?$/m)
for (let i = 1; i < parts.length; i += 2) {
  if (parts[i] === 'END') break
  const file = path.join(ROOT, parts[i])
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, parts[i + 1].trim() + '\n')
  console.log('created', file)
}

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
   "import Experience from './components/Experience'\nimport Controls from './components/Controls'\nimport Header from './components/Header'"],
  ['<Canvas', '<><Canvas'],
  ['</Canvas>', '</Canvas>{data && <><Header count={data.flower.count} /><Controls /></>}</>'],
])

edit('src/components/Experience.jsx', [
  ["import CameraController from './CameraController'",
   "import CameraController from './CameraController'\nimport Magnifier from './Magnifier'\nimport { skip } from '../lens'"],
  ['uHeadBase: { value: flower.headBase },',
   'uHeadBase: { value: flower.headBase }, uPick: { value: 0 },'],
  ['return () => tl.kill()', 'skip.run = () => tl.progress(1)\n    return () => tl.kill()'],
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
   'if (gl_InstanceID + 1 == uPick) vColor = vec3(1.0, 0.96, 0.88);\n  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);'],
])

edit('src/components/CameraController.jsx', [
  ["import { STEM } from '../utils/petalCoordinates'",
   "import { STEM } from '../utils/petalCoordinates'\nimport { glide } from '../utils/glide'\nimport { setLens, useLens, zoom } from '../lens'"],
  ['const controls = useRef()',
   'const controls = useRef()\n  const dist = useRef(0)\n  const placed = useRef(false)\n  const { on } = useLens()'],
  ['useFrame(() => {', 'useFrame((_, dt) => {'],
  ['if (free) return',
   'if (free && placed.current) { glide(camera, controls.current, dt, dist); return }\n    placed.current = free'],
  ['camera.lookAt(target.current)',
   'camera.lookAt(target.current)\n    if (free && controls.current) {\n      controls.current.target.copy(target.current)\n      controls.current.update()\n    }'],
  ['}, [free])',
   '}, [free])\n\n  useEffect(() => {\n    if (!free) zoom.left = 0\n    setLens(free ? { ready: true } : { ready: false, on: false })\n  }, [free])'],
  ['autoRotate={free}', 'autoRotate={free && !on}\n      enableRotate={!on}'],
  ['maxDistance={30}', 'maxDistance={60}'],
])

/*
=== src/lens.js ===
import { useSyncExternalStore } from 'react'

let state = { ready: false, on: false, pick: null, others: [] }
const subs = new Set()

export const zoom = { left: 0 }
export const skip = { run: null }
export const LABEL = { Name: 'English', 'Name (Hindi)': 'Hindi' }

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
=== src/shaders/lensShaders.js ===
import { solidVertex } from './wordShaders'

// Draws each sentence as a number, so we know which ones are under the lens.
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

// The glass has radius 1; the handle reaches towards the corner of the square.
export const EXT = 1.7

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

void over(inout vec3 col, inout float alpha, vec3 c, float m) {
  col = c * m + col * (1.0 - m);
  alpha = m + alpha * (1.0 - m);
}

float bar(vec2 p, vec2 halfSize, float r) {
  return length(max(abs(p) - halfSize, 0.0)) - r;
}

void main() {
  vec2 q = (vUv - 0.5) * 2.0 * ${EXT.toFixed(1)};
  float d = length(q);
  float a = atan(q.y, q.x);
  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // soft shadow
  float ds = length(q - vec2(0.05, -0.08));
  over(col, alpha, vec3(0.0), 0.5 * (1.0 - smoothstep(0.95, 1.32, ds)));

  // handle: x runs along it, y across it
  vec2 p = vec2(q.x - q.y, q.x + q.y) * 0.70710678;

  float neck = bar(p - vec2(1.17, 0.0), vec2(0.1, 0.035), 0.02);
  float ns = clamp(p.y / 0.055, -1.0, 1.0);
  vec3 steel = vec3(0.3, 0.31, 0.33) * (0.2 + 0.8 * sqrt(1.0 - ns * ns)) + 0.35 * exp(-pow((ns - 0.35) * 4.0, 2.0));
  over(col, alpha, steel, 1.0 - smoothstep(-0.008, 0.008, neck));

  float grip = bar(p - vec2(1.71, 0.0), vec2(0.4, 0.02), 0.085);
  float gs = clamp(p.y / 0.105, -1.0, 1.0);
  float grain = 0.85 + 0.15 * sin(p.y * 160.0 + sin(p.x * 9.0) * 2.5);
  vec3 wood = vec3(0.105, 0.04, 0.018) * grain * (0.15 + 0.85 * sqrt(1.0 - gs * gs));
  wood += vec3(0.2, 0.17, 0.15) * exp(-pow((gs - 0.4) * 5.0, 2.0));
  over(col, alpha, wood, 1.0 - smoothstep(-0.008, 0.008, grip));

  // glass: slightly curved, darker at the edge
  if (d < 1.02) {
    float k = mix(0.9, 1.0, min(1.0, d * d));
    vec3 c = min(texture2D(uView, q * 0.5 * k + 0.5).rgb, vec3(1.0));
    c *= 1.0 - 0.4 * smoothstep(0.8, 1.0, d);
    float shine = smoothstep(0.68, 0.84, d) * (1.0 - smoothstep(0.86, 0.95, d));
    c += vec3(0.1) * shine * pow(max(0.0, cos(a - 2.2)), 8.0);
    over(col, alpha, c, 1.0 - smoothstep(1.0, 1.02, d));
  }

  // steel rim
  float t = (d - 1.04) / 0.05;
  float body = sqrt(max(0.0, 1.0 - t * t));
  float around = pow(0.5 + 0.5 * cos(a * 2.0 - 1.5), 3.0);
  vec3 rim = vec3(0.34, 0.35, 0.37) * body * (0.22 + 0.9 * around);
  rim += vec3(0.5) * exp(-pow((t + 0.25) * 4.0, 2.0)) * around;
  over(col, alpha, rim, 1.0 - smoothstep(0.86, 1.0, abs(t)));

  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}
`
=== src/components/Magnifier.jsx ===
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { EXT, pickVertex, pickFragment, lensVertex, lensFragment } from '../shaders/lensShaders'
import { LABEL, setLens, useLens } from '../lens'

const POWER = 4 // how strongly the lens magnifies
const PICK = 64

const label = (ph) => LABEL[ph.lang] || ph.lang

export default function Magnifier({ flower, uniforms }) {
  const { gl, scene, camera, size } = useThree()
  const { on } = useLens()
  const pointer = useRef(null)
  const lastPick = useRef(0)
  const lastKey = useRef('')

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
        transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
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
    pointer.current = { x: size.width / 2, y: size.height * 0.42, touch: false }
    lastKey.current = ''
    gl.domElement.style.cursor = 'none'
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
      gl.domElement.style.cursor = ''
      uniforms.uPick.value = 0
      setLens({ pick: null, others: [] })
    }
  }, [on])

  // which sentences are inside the glass, and which one is at its centre?
  function readLens() {
    const words = scene.getObjectByName('words')
    if (!words) return
    kit.pickMesh.geometry = words.geometry
    gl.getClearColor(kit.clear)
    const alpha = gl.getClearAlpha()
    gl.setClearColor(0x000000, 0)
    gl.setRenderTarget(kit.pickTarget)
    gl.clear()
    gl.render(kit.pickScene, camera)
    gl.readRenderTargetPixels(kit.pickTarget, 0, 0, PICK, PICK, kit.pixels)
    gl.setClearColor(kit.clear, alpha)

    const mid = (PICK - 1) / 2
    const area = new Map()
    let id = 0, best = 36
    for (let y = 0; y < PICK; y++) {
      for (let x = 0; x < PICK; x++) {
        const d = (x - mid) ** 2 + (y - mid) ** 2
        if (d > mid * mid) continue
        const i = (y * PICK + x) * 4
        const n = kit.pixels[i] + kit.pixels[i + 1] * 256 + kit.pixels[i + 2] * 65536
        if (!n) continue
        const name = label(flower.phrases[n - 1])
        area.set(name, (area.get(name) || 0) + 1)
        if (d < best) { best = d; id = n }
      }
    }
    uniforms.uPick.value = id
    const ph = id ? flower.phrases[id - 1] : null
    const main = ph ? label(ph) : ''
    const others = [...area.entries()]
      .filter(([name, n]) => name !== main && n >= 12)
      .map(([name]) => name)
      .sort()
    const key = id + '|' + others.join()
    if (key !== lastKey.current) {
      lastKey.current = key
      setLens({ pick: ph ? { lang: main, text: ph.text } : null, others })
    }
  }

  // runs after the main picture is drawn
  useFrame(() => {
    const p = pointer.current
    if (!on || !p) return
    const w = size.width, h = size.height
    const R = Math.min(135, Math.min(w, h) * 0.26)
    const part = (2 * R) / POWER
    const oldAuto = gl.autoClear
    camera.setViewOffset(w, h, p.x - part / 2, p.y - part / 2, part, part)

    const now = performance.now()
    if (now - lastPick.current > 120) {
      lastPick.current = now
      readLens()
    }

    const px = Math.round(R * 2 * gl.getPixelRatio())
    if (kit.lensTarget.width !== px) kit.lensTarget.setSize(px, px)
    gl.autoClear = true
    gl.setRenderTarget(kit.lensTarget)
    gl.render(scene, camera)
    camera.clearViewOffset()

    // on touch screens the glass sits above the finger
    const cy = p.touch ? Math.max(R + 12, p.y - R - 45) : p.y
    kit.hud.right = w
    kit.hud.top = h
    kit.hud.updateProjectionMatrix()
    kit.disc.position.set(p.x, h - cy, 0)
    kit.disc.scale.set(2 * R * EXT, 2 * R * EXT, 1)
    gl.setRenderTarget(null)
    gl.autoClear = false
    gl.render(kit.hudScene, kit.hud)
    gl.autoClear = oldAuto
  }, 2)

  return null
}
=== src/components/Header.jsx ===
import languages from '../utils/languageData.json'

const list = languages.filter((l) => !l.lang.startsWith('Name'))

export default function Header({ count }) {
  return (
    <header className="panel top">
      <h1>I missed you Aashi</h1>
      <p>Written in {list.length} languages, {count.toLocaleString()} times</p>
      <details>
        <summary>See every translation</summary>
        <ul>
          {list.map((l) => (
            <li key={l.lang}><span>{l.lang}</span><bdi>{l.text}</bdi></li>
          ))}
        </ul>
      </details>
    </header>
  )
}
=== src/components/Controls.jsx ===
import { setLens, skip, useLens, zoom } from '../lens'
import '../controls.css'

const MAX = 12

export default function Controls() {
  const { ready, on, pick, others } = useLens()
  const act = (f) => () => {
    if (!ready && skip.run) skip.run()
    f()
  }
  const more = others.length - MAX
  return (
    <>
      {on && (
        <div className="panel card" aria-live="polite">
          {pick ? (
            <>
              <div className="lang">{pick.lang}</div>
              <div className="phrase" dir="auto">{pick.text}</div>
            </>
          ) : (
            <div className="hint">Move the glass over the flower</div>
          )}
          {others.length > 0 && (
            <div className="others">
              Also under the glass: {others.slice(0, MAX).join(', ')}{more > 0 ? ` + ${more} more` : ''}
            </div>
          )}
        </div>
      )}
      <div className="panel tools">
        <button onClick={act(() => { zoom.left += 0.4 })}>Zoom in</button>
        <button onClick={act(() => { zoom.left -= 0.4 })}>Zoom out</button>
        <button className={on ? 'active' : ''} aria-pressed={on} onClick={act(() => setLens({ on: !on }))}>
          Magnifier
        </button>
      </div>
    </>
  )
}
=== src/controls.css ===
.panel {
  position: fixed; left: 50%; transform: translateX(-50%); z-index: 10; box-sizing: border-box;
  font-family: system-ui, "Segoe UI", "Nirmala UI", sans-serif; color: #f3eef0; text-align: center;
}
.top { top: 16px; width: min(92vw, 460px); }
.top h1 { margin: 0; font-size: 24px; font-weight: 600; }
.top p { margin: 4px 0 6px; font-size: 15px; color: #cfc4c9; }
.top summary { display: inline-block; padding: 6px 10px; font-size: 14px; color: #f3a9c0; cursor: pointer; }
.top ul {
  margin: 6px 0 0; padding: 6px 16px; list-style: none; max-height: 55vh; overflow-y: auto;
  background: rgba(14, 10, 12, 0.94); border: 1px solid #3a2f34; border-radius: 12px;
}
.top li {
  display: flex; justify-content: space-between; gap: 16px; padding: 8px 0; font-size: 15px; text-align: left;
}
.top li + li { border-top: 1px solid #2a2226; }
.top li span { color: #b3a7ac; }
.top li bdi { text-align: right; }
.tools { bottom: max(18px, env(safe-area-inset-bottom)); display: flex; gap: 8px; }
.tools button {
  min-height: 44px; padding: 0 16px; border-radius: 10px; border: 1px solid #4a3e43;
  background: rgba(20, 15, 17, 0.9); color: #f3eef0; font: inherit; font-size: 15px;
  white-space: nowrap; cursor: pointer;
}
.tools button:hover { background: #30262a; }
.tools button:focus-visible, .top summary:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.tools button.active { background: #f3eef0; border-color: #f3eef0; color: #1a1215; }
.card {
  bottom: 78px; width: max-content; max-width: min(92vw, 520px); padding: 12px 20px;
  border: 1px solid #3a2f34; border-radius: 12px; background: rgba(14, 10, 12, 0.92); pointer-events: none;
}
.lang { font-size: 15px; color: #f3a9c0; }
.phrase { font-size: 23px; line-height: 1.5; }
.hint { font-size: 15px; }
.others { margin-top: 6px; font-size: 14px; line-height: 1.45; color: #cfc4c9; }
=== END ===
*/
