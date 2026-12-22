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

edit('src/components/Magnifier.jsx', [
  ["import { pickVertex, pickFragment, lensVertex, lensFragment } from '../shaders/pickShaders'",
   "import { pickVertex, pickFragment } from '../shaders/pickShaders'\nimport { EXT, lensVertex, lensFragment } from '../shaders/fantasyLens'\nimport { makeDust } from '../utils/fairyDust'"],
  ['const PICK = 9',
   "const PICK = 9\nconst calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches"],
  ['const lastPick = useRef(0)', 'const lastPick = useRef(0)\n  const pop = useRef(0)'],
  ['uniforms: { uView: { value: lensTarget.texture } },',
   'uniforms: { uView: { value: lensTarget.texture }, uTime: { value: 0 }, uPop: { value: 0 } },'],
  ['transparent: true, depthTest: false, depthWrite: false,',
   'transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,'],
  ['hudScene.add(disc)', 'const dust = makeDust()\n    hudScene.add(dust.points, disc)'],
  ['pickMesh, pickScene, lensTarget, disc, hudScene,', 'pickMesh, pickScene, lensTarget, disc, hudScene, dust,'],
  ['kit.disc.geometry.dispose()', 'kit.disc.geometry.dispose()\n    kit.dust.dispose()'],
  ['pointer.current = { x: size.width / 2, y: size.height * 0.4, touch: false }',
   "pointer.current = { x: size.width / 2, y: size.height * 0.4, touch: false }\n    pop.current = calm ? 1 : 0\n    kit.dust.clear()\n    gl.domElement.style.cursor = 'none'"],
  ['uniforms.uPick.value = 0', "uniforms.uPick.value = 0\n      gl.domElement.style.cursor = ''"],
  ['useFrame(() => {', 'useFrame((_, dt) => {'],
  ['const cy = p.touch ? Math.max(R + 8, p.y - R - 40) : p.y',
   'const cy = p.touch ? Math.max(R * 1.4 + 8, p.y - R * 1.4 - 30) : p.y\n    const step = Math.min(dt, 0.05)\n    pop.current += (1 - pop.current) * Math.min(1, step * 7)\n    kit.disc.material.uniforms.uPop.value = pop.current\n    if (!calm) {\n      kit.disc.material.uniforms.uTime.value += step\n      kit.dust.step(p.x, h - cy, R, step)\n    }\n    const D = 2 * R * EXT * (0.7 + 0.3 * pop.current)'],
  ['kit.disc.scale.set(2 * R, 2 * R, 1)', 'kit.disc.scale.set(D, D, 1)'],
])

/*
=== src/shaders/fantasyLens.js ===
// The lens has radius 1; petals, glow and stars reach out to EXT.
export const EXT = 1.6

export const lensVertex = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

export const lensFragment = `
uniform sampler2D uView;
uniform float uTime, uPop;
varying vec2 vUv;

float star(vec2 p, float s) {
  p = abs(p) / s;
  float rays = max(0.0, 1.0 - p.x) * max(0.0, 1.0 - p.y * 9.0)
             + max(0.0, 1.0 - p.y) * max(0.0, 1.0 - p.x * 9.0);
  float core = pow(max(0.0, 1.0 - length(p)), 5.0);
  return rays * rays + core;
}

// x = inside the petal, y = base to tip, z = middle to edge
vec3 petal(vec2 q, float n, float turn, float r0, float len, float wid) {
  float seg = 6.2831853 / n;
  float a = atan(q.y, q.x) + turn;
  float la = a - floor(a / seg + 0.5) * seg;
  vec2 p = length(q) * vec2(sin(la), cos(la));
  float t = (p.y - r0) / len;
  if (t < 0.0 || t > 1.0) return vec3(0.0);
  float w = wid * sin(3.14159 * pow(t, 0.75));
  float m = smoothstep(0.0, 0.014, w - abs(p.x));
  return vec3(m, t, abs(p.x) / max(w, 0.001));
}

void over(inout vec3 col, inout float alpha, vec3 c, float m) {
  col = c * m + col * (1.0 - m);
  alpha = m + alpha * (1.0 - m);
}

void main() {
  vec2 q = (vUv - 0.5) * 2.0 * ${EXT.toFixed(1)};
  float d = length(q);
  float a = atan(q.y, q.x);
  float breathe = 1.0 + 0.04 * sin(uTime * 1.1);
  float turn = uTime * 0.06;

  // soft glow behind everything
  float glow = exp(-max(0.0, d - 1.0) * 5.0) * (1.0 - smoothstep(1.15, 1.58, d));
  vec3 col = vec3(0.9, 0.1, 0.38) * glow * (0.38 + 0.08 * sin(uTime * 1.7));
  float alpha = glow * 0.35;

  // leaves, then petals
  vec3 lf = petal(q, 14.0, turn + 0.2243995, 0.92, 0.52 * breathe, 0.10);
  over(col, alpha, mix(vec3(0.01, 0.09, 0.04), vec3(0.16, 0.5, 0.24), lf.y) * (1.0 - 0.35 * lf.z), lf.x);
  vec3 pt = petal(q, 14.0, turn, 0.92, 0.43 * breathe, 0.19);
  vec3 pc = mix(vec3(0.22, 0.01, 0.07), vec3(0.95, 0.24, 0.42), smoothstep(0.1, 0.8, pt.y));
  pc = mix(pc, vec3(1.0, 0.62, 0.62), smoothstep(0.65, 1.0, pt.z) * 0.6);
  pc *= 0.85 + 0.15 * smoothstep(0.0, 0.12, pt.z);
  over(col, alpha, pc, pt.x);

  // curved glass
  if (d < 1.02) {
    float k = mix(0.86, 0.99, min(1.0, d * d));
    float split = 0.012 * d * d;
    vec3 c;
    c.r = texture2D(uView, q * 0.5 * (k - split) + 0.5).r;
    c.g = texture2D(uView, q * 0.5 * k + 0.5).g;
    c.b = texture2D(uView, q * 0.5 * (k + split) + 0.5).b;
    c = min(c, vec3(1.0));
    c += vec3(0.32, 0.05, 0.24) * pow(min(d, 1.0), 7.0);
    float shine = smoothstep(0.7, 0.85, d) * (1.0 - smoothstep(0.86, 0.93, d));
    c += vec3(1.0, 0.85, 0.9) * shine * pow(max(0.0, cos(a - 2.2)), 9.0) * 0.3;
    over(col, alpha, c, 1.0 - smoothstep(1.0, 1.02, d));
  }

  // gold ring with a travelling glint
  float bevel = 1.0 - abs(d - 1.015) / 0.045;
  if (bevel > 0.0) {
    float sheen = 0.5 + 0.5 * sin(a * 3.0 + uTime * 0.5);
    vec3 gold = mix(vec3(0.16, 0.05, 0.01), vec3(1.0, 0.56, 0.16), bevel * (0.4 + 0.6 * sheen));
    gold += vec3(1.0, 0.82, 0.5) * pow(max(0.0, cos(a - uTime * 0.8)), 50.0) * bevel;
    over(col, alpha, gold, smoothstep(0.0, 0.25, bevel));
  }

  // little stars circling the lens
  for (int i = 0; i < 10; i++) {
    float f = float(i);
    float an = f * 2.399 + uTime * (0.12 + 0.05 * sin(f * 3.7));
    float r = 1.27 + 0.18 * sin(uTime * 0.5 + f * 1.7);
    float tw = pow(0.5 + 0.5 * sin(uTime * 1.8 + f * 2.1), 3.0);
    col += vec3(1.0, 0.7, 0.34) * star(q - r * vec2(cos(an), sin(an)), 0.05 + 0.1 * tw) * (0.2 + 0.8 * tw);
  }

  gl_FragColor = vec4(col, alpha) * uPop;
  #include <colorspace_fragment>
}
`
=== src/utils/fairyDust.js ===
import * as THREE from 'three'

// Sparkles that fall from the lens as it moves.
export function makeDust(n = 90) {
  const pos = new Float32Array(n * 3), life = new Float32Array(n), seed = new Float32Array(n)
  const vel = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) seed[i] = Math.random()

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geometry.setAttribute('life', new THREE.BufferAttribute(life, 1))
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 1))

  const material = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: Math.min(window.devicePixelRatio, 2) } },
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float life; attribute float seed;
      uniform float uPx; varying float vLife; varying float vSeed;
      void main() {
        vLife = life; vSeed = seed;
        gl_PointSize = (7.0 + 13.0 * seed) * uPx * (0.4 + 0.6 * life);
        gl_Position = life > 0.0
          ? projectionMatrix * modelViewMatrix * vec4(position, 1.0)
          : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      varying float vLife; varying float vSeed;
      void main() {
        vec2 p = abs(gl_PointCoord * 2.0 - 1.0);
        float rays = max(0.0, 1.0 - p.x) * max(0.0, 1.0 - p.y * 7.0)
                   + max(0.0, 1.0 - p.y) * max(0.0, 1.0 - p.x * 7.0);
        float core = pow(max(0.0, 1.0 - length(p)), 4.0);
        vec3 c = mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.28, 0.52), step(0.55, vSeed));
        gl_FragColor = vec4(c * (rays * rays + core) * vLife, 1.0);
        #include <colorspace_fragment>
      }`,
  })

  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = -1

  let next = 0, lastX = null, lastY = null, walked = 0

  function step(x, y, R, dt) {
    if (lastX !== null) walked += Math.hypot(x - lastX, y - lastY)
    lastX = x; lastY = y
    let born = 0
    while (walked > 9 && born < 4) {
      walked -= 9
      born++
      const a = Math.random() * Math.PI * 2, r = R * (1 + Math.random() * 0.4)
      pos[next * 3] = x + Math.cos(a) * r
      pos[next * 3 + 1] = y + Math.sin(a) * r
      vel[next * 2] = (Math.random() - 0.5) * 30
      vel[next * 2 + 1] = (Math.random() - 0.3) * 30
      life[next] = 1
      next = (next + 1) % n
    }
    walked = Math.min(walked, 36)
    for (let i = 0; i < n; i++) {
      if (life[i] <= 0) continue
      life[i] = Math.max(0, life[i] - dt * (0.5 + seed[i] * 0.5))
      vel[i * 2 + 1] -= 34 * dt
      pos[i * 3] += vel[i * 2] * dt
      pos[i * 3 + 1] += vel[i * 2 + 1] * dt
    }
    geometry.attributes.position.needsUpdate = true
    geometry.attributes.life.needsUpdate = true
  }

  function clear() {
    life.fill(0)
    geometry.attributes.life.needsUpdate = true
    lastX = lastY = null
    walked = 0
  }

  function dispose() {
    geometry.dispose()
    material.dispose()
  }

  return { points, step, clear, dispose }
}
=== src/components/Controls.jsx ===
import { setLens, useLens, zoom } from '../lens'
import '../controls.css'

const LABEL = { Name: 'English', 'Name (Hindi)': 'Hindi' }

function Star() {
  return (
    <svg className="star" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 1c1 7 4 10 11 11-7 1-10 4-11 11-1-7-4-10-11-11 7-1 10-4 11-11z" fill="currentColor" />
    </svg>
  )
}

function Icon({ kind }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      {kind === 'in' && <path d="M12 5v14M5 12h14" />}
      {kind === 'out' && <path d="M5 12h14" />}
      {kind === 'lens' && (
        <>
          <circle cx="10" cy="10" r="6.5" />
          <path d="M15 15l6 6" />
          <path d="M10 6.5c.3 2.3 1.2 3.200 3.500 3.500-2.300.3-3.200 1.200-3.500 3.500-.3-2.300-1.200-3.200-3.500-3.500 2.300-.3 3.200-1.200 3.500-3.500z" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  )
}

export default function Controls() {
  const { ready, on, pick } = useLens()
  if (!ready) return null
  return (
    <>
      {on && (
        <div className="panel card" aria-live="polite">
          {pick ? (
            <div className="reveal" key={pick.text}>
              <div className="lang"><Star />{LABEL[pick.lang] || pick.lang}<Star /></div>
              <div className="phrase" dir="auto">{pick.text}</div>
            </div>
          ) : (
            <div className="hint">Move the lens over the petals</div>
          )}
        </div>
      )}
      <div className="panel tools">
        <button onClick={() => { zoom.left += 0.4 }}><Icon kind="in" />Zoom in</button>
        <button onClick={() => { zoom.left -= 0.4 }}><Icon kind="out" />Zoom out</button>
        <button className={on ? 'active' : ''} aria-pressed={on} onClick={() => setLens({ on: !on })}>
          <Icon kind="lens" />Magnifier
        </button>
      </div>
    </>
  )
}
=== src/controls.css ===
.panel {
  position: fixed; left: 50%; transform: translateX(-50%); z-index: 10;
  font-family: "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Nirmala UI", serif;
}
.tools {
  bottom: max(16px, env(safe-area-inset-bottom)); display: flex; padding: 6px;
  border-radius: 26px; border: 1px solid rgba(255, 205, 120, 0.4);
  background: linear-gradient(rgba(58, 14, 38, 0.86), rgba(18, 5, 14, 0.92));
  box-shadow: 0 0 34px rgba(228, 81, 127, 0.28), inset 0 1px 0 rgba(255, 225, 170, 0.22);
}
.tools button {
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  min-width: 88px; padding: 9px 8px 8px; border: 0; border-radius: 20px; background: transparent;
  color: #ffe6d2; font: inherit; font-size: 14px; white-space: nowrap; cursor: pointer;
  transition: background 0.25s, color 0.25s;
}
.tools button:hover { background: rgba(255, 190, 120, 0.12); }
.tools button:focus-visible { outline: 2px solid #ffd77a; outline-offset: 1px; }
.tools button.active {
  color: #3a0a1e; background: linear-gradient(#ffe2a0, #f0a765);
  box-shadow: 0 0 22px rgba(255, 190, 110, 0.55);
}
.icon { width: 24px; height: 24px; color: #ffd077; }
.active .icon { color: #7a1238; }
.card {
  bottom: 112px; box-sizing: border-box; width: max-content; min-width: 240px; max-width: 92vw;
  padding: 14px 28px 16px; border-radius: 28px; text-align: center; color: #fff5ee; pointer-events: none;
  border: 1px solid rgba(255, 205, 120, 0.45);
  background: radial-gradient(120% 140% at 50% 0%, rgba(94, 20, 58, 0.92), rgba(18, 5, 14, 0.94));
  box-shadow: 0 0 44px rgba(228, 81, 127, 0.32), inset 0 1px 0 rgba(255, 225, 170, 0.25);
}
.lang { display: flex; align-items: center; justify-content: center; gap: 10px; color: #ffd077; font-size: 17px; font-style: italic; }
.star { width: 11px; height: 11px; }
.phrase { margin-top: 4px; font-size: 26px; line-height: 1.5; text-shadow: 0 0 20px rgba(255, 140, 180, 0.65); }
.hint { font-size: 17px; font-style: italic; color: #ffe0cc; }
.reveal { animation: reveal 0.45s ease-out; }
@keyframes reveal { from { opacity: 0; filter: blur(5px); } }
@media (prefers-reduced-motion: reduce) { .reveal { animation: none; } }
=== END ===
*/
