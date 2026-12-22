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

edit('index.html', [
  ['<title>I missed you Aashi</title>', [
    '<title>For Aashi</title>',
    '<meta property="og:title" content="For Aashi" />',
    '<meta property="og:description" content="I made you a flower." />',
    '<meta name="robots" content="noindex" />',
    '<meta name="theme-color" content="#050205" />',
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />',
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&display=swap" />',
  ].join('\n    ')],
])

edit('src/App.jsx', [
  ["import Experience from './components/Experience'",
   "import Experience from './components/Experience'\nimport Controls from './components/Controls'\nimport Header from './components/Header'\nimport Intro from './components/Intro'"],
  ['const [playId, setPlayId] = useState(0)',
   'const [playId, setPlayId] = useState(0)\n  const [open, setOpen] = useState(false)'],
  ['<Canvas', '<><Canvas'],
  ['{data && (', '{data && open && ('],
  ['</Canvas>',
   '</Canvas>\n      {data && open && <><Header flower={data.flower} onReplay={() => setPlayId((n) => n + 1)} /><Controls /></>}\n      <Intro ready={!!data} open={open} onOpen={() => setOpen(true)} /></>'],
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

edit('src/animations/growthTimeline.js', [
  ['radius: 23, az: 206', 'radius: 26, az: 206'],
  ['radius: 21, az: 236, el: 5, ty: 0.6', 'radius: 25, az: 236, el: 6, ty: 2'],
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
   '}, [free])\n\n  useEffect(() => {\n    zoom.left = 0\n    zoom.to = 0\n    setLens(free ? { ready: true } : { ready: false, on: false })\n  }, [free])'],
  ['autoRotate={free}', 'autoRotate={free && !on}\n      enableRotate={!on}'],
  ['maxDistance={30}', 'maxDistance={75}'],
])

/*
=== src/lens.js ===
import { useSyncExternalStore } from 'react'

let state = { ready: false, on: false, pick: null, others: [] }
const subs = new Set()

export const zoom = { left: 0, to: 0 }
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
const HOME = new THREE.Vector3(0, 2, 0)

// Smooth zoom. Zooming in also moves the view up to the bloom.
export function glide(camera, controls, dt, dist) {
  if (!controls) return
  const offset = camera.position.clone().sub(controls.target)
  let len = offset.length()
  if (zoom.to) {
    if (len > zoom.to) zoom.left = Math.log(len / zoom.to)
    zoom.to = 0
  }
  if (Math.abs(zoom.left) > 1e-3) {
    const s = zoom.left * Math.min(1, dt * 5)
    zoom.left -= s
    len = THREE.MathUtils.clamp(len * Math.exp(-s), controls.minDistance, controls.maxDistance)
    camera.position.copy(controls.target).add(offset.setLength(len))
  }
  const moved = dist.current ? Math.log(dist.current / len) : 0
  dist.current = len
  if (Math.abs(moved) < 1e-4) return
  const before = controls.target.clone()
  controls.target.lerp(moved > 0 ? HEAD : HOME, Math.min(1, Math.abs(moved) * 2.5))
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

float sq(float x) { return x * x; }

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
  vec3 steel = vec3(0.3, 0.31, 0.33) * (0.2 + 0.8 * sqrt(max(0.0, 1.0 - ns * ns)));
  steel += vec3(0.35) * exp(-sq((ns - 0.35) * 4.0));
  over(col, alpha, steel, 1.0 - smoothstep(-0.008, 0.008, neck));

  float grip = bar(p - vec2(1.71, 0.0), vec2(0.4, 0.02), 0.085);
  float gs = clamp(p.y / 0.105, -1.0, 1.0);
  float grain = 0.85 + 0.15 * sin(p.y * 160.0 + sin(p.x * 9.0) * 2.5);
  vec3 wood = vec3(0.105, 0.04, 0.018) * grain * (0.15 + 0.85 * sqrt(max(0.0, 1.0 - gs * gs)));
  wood += vec3(0.2, 0.17, 0.15) * exp(-sq((gs - 0.4) * 5.0));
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
  rim += vec3(0.5) * exp(-sq((t + 0.25) * 4.0)) * around;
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
        const ph = n ? flower.phrases[n - 1] : null
        if (!ph) continue
        const name = label(ph)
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
=== src/components/Intro.jsx ===
import { useEffect, useState } from 'react'

// The first screen. Change these words to your own.
const TITLE = 'For Aashi'
const LINE = 'I made you a flower. Look closely at the petals.'

export default function Intro({ ready, open, onOpen }) {
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => setGone(true), 1600)
    return () => clearTimeout(t)
  }, [open])
  if (gone) return null
  return (
    <div className={open ? 'intro leaving' : 'intro'}>
      <h1>{TITLE}</h1>
      <p>{LINE}</p>
      <button disabled={!ready || open} onClick={onOpen}>{ready ? 'Open it' : 'One moment'}</button>
    </div>
  )
}
=== src/components/Header.jsx ===
import { useMemo } from 'react'
import languages from '../utils/languageData.json'
import { useLens } from '../lens'

const isName = (l) => l.lang.startsWith('Name')
const list = languages.filter((l) => !isName(l))

export default function Header({ flower, onReplay }) {
  const { ready } = useLens()
  const count = useMemo(() => flower.phrases.filter((p) => !isName(p)).length, [flower])
  if (!ready) return null
  return (
    <header className="panel top">
      <h1>I missed you Aashi</h1>
      <p>Written {count.toLocaleString()} times, in {list.length} languages</p>
      <button className="link" onClick={onReplay}>Bloom again</button>
      <details>
        <summary className="link">Every translation</summary>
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

  if (!ready) {
    return (
      <div className="panel tools">
        <button className="quiet" onClick={() => skip.run && skip.run()}>Skip</button>
      </div>
    )
  }

  const toggle = () => {
    if (!on) zoom.to = 14 // move in to reading distance
    setLens({ on: !on })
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
            <div className="hint">Move the glass over the petals</div>
          )}
          {others.length > 0 && (
            <div className="others">
              Also under the glass: {others.slice(0, MAX).join(', ')}{more > 0 ? ` + ${more} more` : ''}
            </div>
          )}
        </div>
      )}
      <div className="panel tools">
        <button onClick={() => { zoom.left += 0.4 }}>Zoom in</button>
        <button onClick={() => { zoom.left -= 0.4 }}>Zoom out</button>
        <button className={on ? 'active' : ''} aria-pressed={on} onClick={toggle}>Magnifier</button>
      </div>
    </>
  )
}
=== src/controls.css ===
.intro {
  position: fixed; inset: 0; z-index: 20; box-sizing: border-box; padding: 24px;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  background: #050205; color: #f8ecef; text-align: center;
  font-family: "Cormorant Garamond", Georgia, serif; transition: opacity 1.5s ease;
}
.intro.leaving { opacity: 0; pointer-events: none; }
.intro h1 { margin: 0; font-size: clamp(44px, 12vw, 72px); font-weight: 500; line-height: 1.1; }
.intro p { margin: 14px 0 34px; max-width: 22em; font-size: 21px; line-height: 1.45; color: #d9c5cb; }
.intro button {
  min-height: 50px; padding: 0 32px; border-radius: 25px; border: 1px solid #c4738c;
  background: transparent; color: #ffdbe5; font: inherit; font-size: 21px; cursor: pointer;
}
.intro button:hover:enabled { background: #4a1728; }
.intro button:disabled { border-color: #4a3a40; color: #a8979d; cursor: default; }

.panel {
  position: fixed; left: 50%; transform: translateX(-50%); z-index: 10; box-sizing: border-box;
  font-family: system-ui, "Segoe UI", "Nirmala UI", sans-serif; color: #f8ecef; text-align: center;
}
.top { top: 18px; width: min(92vw, 480px); animation: appear 1.8s ease; }
.top h1 {
  margin: 0; font-family: "Cormorant Garamond", Georgia, serif;
  font-size: clamp(30px, 8vw, 42px); font-weight: 600; line-height: 1.1;
}
.top p { margin: 6px 0 4px; font-size: 15px; color: #d9c5cb; }
.link {
  display: inline-block; padding: 9px 10px; border: 0; background: none;
  color: #f3a9c0; font: inherit; font-size: 15px; cursor: pointer;
}
.link:hover { color: #fff; }
.top details { display: inline; }
.top ul {
  margin: 6px 0 0; padding: 6px 18px; list-style: none; max-height: 55vh; overflow-y: auto;
  background: rgba(16, 8, 12, 0.95); border: 1px solid #43303a; border-radius: 14px;
}
.top li { display: flex; justify-content: space-between; gap: 16px; padding: 9px 0; font-size: 16px; }
.top li + li { border-top: 1px solid #2b1f25; }
.top li span { color: #b9a4ab; text-align: left; }
.top li bdi { text-align: right; }

.tools { bottom: max(18px, env(safe-area-inset-bottom)); display: flex; gap: 8px; }
.tools button {
  min-height: 46px; padding: 0 17px; border-radius: 23px; border: 1px solid #5c404c;
  background: rgba(20, 9, 14, 0.88); color: #f8ecef; font: inherit; font-size: 15px;
  white-space: nowrap; cursor: pointer;
}
.tools button:hover { background: #3a1a27; }
.tools button.quiet { border-color: transparent; background: none; color: #b9a4ab; }
.tools button.active { background: #f7d3dd; border-color: #f7d3dd; color: #3a0f1f; }
button:focus-visible, summary:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }

.card {
  bottom: 80px; width: max-content; max-width: min(92vw, 520px); padding: 13px 22px;
  border: 1px solid #43303a; border-radius: 16px; background: rgba(16, 8, 12, 0.93); pointer-events: none;
}
.lang { font-size: 15px; color: #f3a9c0; }
.phrase { font-size: 24px; line-height: 1.5; }
.hint { font-size: 16px; }
.others { margin-top: 6px; font-size: 14px; line-height: 1.45; color: #cdb8bf; }

@keyframes appear { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .top { animation: none; }
  .intro { transition: none; }
}
=== END ===
*/
