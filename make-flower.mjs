import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const text = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8')
const parts = text.split(/^=== (\S+) ===\r?$/m)
for (let i = 1; i < parts.length; i += 2) {
  if (parts[i] === 'END') break
  const file = path.join('missed-you-aashi', parts[i])
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, parts[i + 1].trim() + '\n')
  console.log('created', file)
}

/*
=== package.json ===
{
  "name": "missed-you-aashi",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "build:single": "vite build --mode single --outDir dist-single",
    "preview": "vite preview"
  },
  "dependencies": {
    "@react-three/drei": "^9.122.0",
    "@react-three/fiber": "^8.18.0",
    "@react-three/postprocessing": "^2.19.1",
    "gsap": "^3.15.1",
    "postprocessing": "^6.39.6",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "three": "^0.169.0"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.7.0",
    "vite": "^5.4.21",
    "vite-plugin-singlefile": "^2.3.4"
  }
}
=== index.html ===
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>I missed you Aashi</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
=== vite.config.js ===
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: {
    assetsInlineLimit: mode === 'single' ? 100_000_000 : 4096,
    chunkSizeWarningLimit: 2000,
  },
}))
=== src/main.jsx ===
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

createRoot(document.getElementById('root')).render(<App />)
=== src/styles.css ===
html, body, #root { margin: 0; height: 100%; background: #050205; overflow: hidden; }
canvas { display: block; touch-action: none; }
=== src/App.jsx ===
import { useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import languages from './utils/languageData.json'
import { buildAtlas } from './utils/textAtlas'
import { buildFlower } from './utils/petalCoordinates'
import Experience from './components/Experience'

// Press R to replay the growth.
export default function App() {
  const [data, setData] = useState(null)
  const [playId, setPlayId] = useState(0)

  useEffect(() => {
    const atlas = buildAtlas(languages)
    const small = Math.min(window.innerWidth, window.innerHeight) < 700
    const flower = buildFlower(atlas.entries, { density: small ? 0.6 : 1 })
    console.info(`[flower] ${flower.count} sentences`)
    setData({ atlas, flower })

    const onKey = (e) => {
      if (e.key === 'r' || e.key === 'R') setPlayId((n) => n + 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <Canvas
      dpr={[1, 2]}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: 38, near: 0.05, far: 250, position: [3, 2, 4] }}
    >
      {data && (
        <Experience key={playId} atlas={data.atlas} flower={data.flower} playId={playId} />
      )}
    </Canvas>
  )
}
=== src/components/Experience.jsx ===
import { useLayoutEffect, useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing'
import TypographyFlower from './TypographyFlower'
import ReflectiveFloor from './ReflectiveFloor'
import ParticleSystem from './ParticleSystem'
import CameraController from './CameraController'
import { createGrowthTimeline } from '../animations/growthTimeline'
import { STEM } from '../utils/petalCoordinates'

function Lighting() {
  return (
    <>
      <ambientLight intensity={1} color="#ffe6ee" />
      <pointLight position={[3, 8, 5]} intensity={40} distance={30} color="#ffb3c8" />
      <spotLight position={[-6, 10, -4]} angle={0.5} penumbra={1} intensity={60} color="#ffe2b8" />
    </>
  )
}

export default function Experience({ atlas, flower, playId }) {
  const [free, setFree] = useState(false)
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 }, uGrow: { value: 0 }, uAssemble: { value: 0 }, uBudScale: { value: 0.16 },
      uBloom: { value: 0 }, uLeaf: { value: 0 }, uLeafOpen: { value: 0 }, uSway: { value: 0 }, uDust: { value: 0 },
      uB0: { value: STEM.P0 }, uB1: { value: STEM.P1 }, uB2: { value: STEM.P2 }, uB3: { value: STEM.P3 },
      uHeadBase: { value: flower.headBase },
    }),
    [flower]
  )
  const cam = useMemo(() => ({}), [])

  useLayoutEffect(() => {
    setFree(false)
    const tl = createGrowthTimeline(uniforms, cam, { onComplete: () => setFree(true) })
    // ?seek=18&pause freezes any moment
    const q = new URLSearchParams(window.location.search)
    const seek = Number(q.get('seek'))
    if (seek && playId === 0) {
      tl.seek(seek)
      if (q.has('pause')) tl.pause()
    }
    return () => tl.kill()
  }, [uniforms, cam, playId])

  useFrame((_, dt) => {
    uniforms.uTime.value += Math.min(dt, 0.05)
  })

  return (
    <>
      <color attach="background" args={['#070306']} />
      <fogExp2 attach="fog" args={['#070306', 0.03]} />
      <Lighting />
      <TypographyFlower atlas={atlas} flower={flower} uniforms={uniforms} />
      <ParticleSystem uniforms={uniforms} />
      <ReflectiveFloor />
      <CameraController cam={cam} uniforms={uniforms} free={free} />
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur luminanceThreshold={0.86} luminanceSmoothing={0.2} intensity={0.35} radius={0.6} />
        <Vignette eskil={false} offset={0.3} darkness={0.6} />
      </EffectComposer>
    </>
  )
}
=== src/components/TypographyFlower.jsx ===
import { useMemo } from 'react'
import * as THREE from 'three'
import { solidVertex, solidFragment, glowVertex, glowFragment } from '../shaders/wordShaders'

export default function TypographyFlower({ atlas, flower, uniforms }) {
  const geometry = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1, 8, 1)
    const g = new THREE.InstancedBufferGeometry()
    g.index = base.index
    g.setAttribute('position', base.getAttribute('position'))
    g.setAttribute('uv', base.getAttribute('uv'))
    const four = new Set(['iUV', 'iShape', 'iFrom', 'iColor', 'iMeta'])
    for (const [k, arr] of Object.entries(flower.attributes)) {
      g.setAttribute(k, new THREE.InstancedBufferAttribute(arr, four.has(k) ? 4 : 3))
    }
    g.instanceCount = flower.count
    return g
  }, [flower])

  const [solid, glow] = useMemo(() => {
    const u = {
      ...uniforms,
      uMap: { value: atlas.texture },
      uAtlasSize: { value: new THREE.Vector2(atlas.canvas.width, atlas.canvas.height) },
    }
    return [
      new THREE.ShaderMaterial({
        uniforms: u, vertexShader: solidVertex, fragmentShader: solidFragment,
        side: THREE.DoubleSide, alphaToCoverage: true,
      }),
      new THREE.ShaderMaterial({
        uniforms: u, vertexShader: glowVertex, fragmentShader: glowFragment, side: THREE.DoubleSide,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    ]
  }, [uniforms, atlas])

  return (
    <group>
      <mesh geometry={geometry} material={solid} frustumCulled={false} renderOrder={1} />
      <mesh geometry={geometry} material={glow} frustumCulled={false} renderOrder={2} />
    </group>
  )
}
=== src/components/CameraController.jsx ===
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { STEM } from '../utils/petalCoordinates'

const DEG = Math.PI / 180

export default function CameraController({ cam, uniforms, free }) {
  const { camera, size } = useThree()
  const controls = useRef()
  const target = useRef(new THREE.Vector3(0, 1, 0))
  const curve = useMemo(() => new THREE.CubicBezierCurve3(STEM.P0, STEM.P1, STEM.P2, STEM.P3), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const view = useMemo(
    () => new URLSearchParams(window.location.search).get('view')?.split(',').map(Number),
    []
  )

  useFrame(() => {
    if (free) return
    if (view) Object.assign(cam, { radius: view[0], az: view[1], el: view[2], ty: view[3], follow: 0 })
    curve.getPoint(uniforms.uGrow.value, tmp)
    tmp.y += 0.3 + 0.5 * uniforms.uBudScale.value
    const fixed = new THREE.Vector3(0, cam.ty, 0)
    target.current.copy(fixed).lerp(tmp, cam.follow)
    const aspect = size.width / size.height
    const r = cam.radius / Math.min(1, aspect * 0.95)
    const az = cam.az * DEG, el = cam.el * DEG
    camera.position.set(
      target.current.x + r * Math.cos(el) * Math.sin(az),
      Math.max(0.25, target.current.y + r * Math.sin(el)),
      target.current.z + r * Math.cos(el) * Math.cos(az)
    )
    camera.lookAt(target.current)
  })

  useEffect(() => {
    if (free && controls.current) {
      controls.current.target.copy(target.current)
      controls.current.update()
    }
  }, [free])

  return (
    <OrbitControls
      ref={controls}
      enabled={free}
      enableDamping
      dampingFactor={0.06}
      autoRotate={free}
      autoRotateSpeed={0.35}
      minDistance={2.5}
      maxDistance={30}
      maxPolarAngle={Math.PI / 2 - 0.04}
      enablePan={false}
    />
  )
}
=== src/components/ReflectiveFloor.jsx ===
import { useMemo } from 'react'
import * as THREE from 'three'
import { MeshReflectorMaterial } from '@react-three/drei'

function useNoiseTexture() {
  return useMemo(() => {
    const s = 128, c = document.createElement('canvas')
    c.width = c.height = s
    const g = c.getContext('2d'), img = g.createImageData(s, s)
    for (let i = 0; i < s * s; i++) {
      const v = 110 + Math.random() * 40
      img.data.set([v, v, v, 255], i * 4)
    }
    g.putImageData(img, 0, 0)
    const t = new THREE.CanvasTexture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(6, 6)
    return t
  }, [])
}

function useShadowTexture() {
  return useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const g = c.getContext('2d')
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128)
    grd.addColorStop(0, 'rgba(0,0,0,0.85)')
    grd.addColorStop(0.35, 'rgba(0,0,0,0.45)')
    grd.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, 256, 256)
    return new THREE.CanvasTexture(c)
  }, [])
}

export default function ReflectiveFloor() {
  const noise = useNoiseTexture()
  const shadow = useShadowTexture()
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={0}>
        <planeGeometry args={[400, 400]} />
        <MeshReflectorMaterial
          resolution={1024}
          blur={[160, 40]}
          mixBlur={0.25}
          mixStrength={62}
          mixContrast={1.05}
          mirror={0.97}
          depthScale={0.35}
          minDepthThreshold={0.35}
          maxDepthThreshold={1.6}
          distortion={0.06}
          distortionMap={noise}
          color="#1a1418"
          metalness={0}
          roughness={0.75}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.004, 0]} renderOrder={0}>
        <planeGeometry args={[1.6, 1.6]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0.05, 0.003, 0.1]} renderOrder={0}>
        <planeGeometry args={[7, 7]} />
        <meshBasicMaterial map={shadow} transparent opacity={0.45} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  )
}
=== src/components/ParticleSystem.jsx ===
import { useMemo } from 'react'
import * as THREE from 'three'

export default function ParticleSystem({ uniforms, count = 700 }) {
  const [geometry, material] = useMemo(() => {
    const pos = new Float32Array(count * 3), seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = 2 + Math.pow(Math.random(), 0.7) * 16
      pos.set([Math.cos(a) * r, Math.random() * 13, Math.sin(a) * r], i * 3)
      seed[i] = Math.random()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: uniforms.uTime, uDust: uniforms.uDust,
        uPx: { value: Math.min(window.devicePixelRatio, 2) },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float seed; uniform float uTime, uDust, uPx; varying float vA; varying float vS;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + uTime * (0.05 + seed * 0.08), 13.0);
          p.x += sin(uTime * 0.21 + seed * 40.0) * 0.35;
          p.z += cos(uTime * 0.17 + seed * 23.0) * 0.35;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_PointSize = (1.2 + seed * 2.4) * uPx * (9.0 / -mv.z);
          vA = uDust * (0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * (0.7 + seed) + seed * 60.0), 2.0)) * smoothstep(0.0, 1.0, p.y);
          vS = seed;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying float vA; varying float vS;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = (1.0 - smoothstep(0.0, 0.5, d)) * vA * 0.5;
          vec3 c = mix(vec3(1.0, 0.72, 0.82), vec3(1.0, 0.86, 0.62), vS);
          gl_FragColor = vec4(c * a, 1.0);
        }`,
    })
    return [g, m]
  }, [count, uniforms])
  return <points geometry={geometry} material={material} frustumCulled={false} />
}
=== src/animations/growthTimeline.js ===
import gsap from 'gsap'

export const DURATION = 30

export function createGrowthTimeline(u, cam, { onComplete } = {}) {
  const set = {
    uGrow: 0.06, uAssemble: 0, uBudScale: 0.16, uBloom: 0, uLeaf: 0, uLeafOpen: 0, uSway: 0, uDust: 0,
  }
  for (const [k, v] of Object.entries(set)) u[k].value = v
  Object.assign(cam, { radius: 4.2, az: 32, el: 13, follow: 1, ty: 1.2 })

  const tl = gsap.timeline({ defaults: { lazy: false }, onComplete })
  tl.to(u.uDust, { value: 1, duration: 4, ease: 'sine.out' }, 0)
    .to(u.uAssemble, { value: 1, duration: 22, ease: 'none' }, 0.4)
    .to(u.uBudScale, { value: 1, duration: 10, ease: 'power1.inOut' }, 0.4)
    .to(u.uGrow, { value: 1, duration: 13.5, ease: 'sine.inOut' }, 1.0)
    .to(u.uLeaf, { value: 1, duration: 8.5, ease: 'sine.inOut' }, 4.5)
    .to(u.uLeafOpen, { value: 1, duration: 7.5, ease: 'sine.inOut' }, 8.5)
    .to(u.uBloom, { value: 1, duration: 13, ease: 'sine.inOut' }, 10)
    .to(u.uSway, { value: 1, duration: 4, ease: 'sine.inOut' }, 22)
    .to(cam, { radius: 7.2, az: 68, el: 14, duration: 10, ease: 'sine.inOut' }, 0)
    .to(cam, { radius: 9.2, az: 112, el: 19, duration: 6, ease: 'sine.inOut' }, 10)
    .to(cam, { radius: 10.5, az: 162, el: 30, follow: 0.6, ty: 5.6, duration: 7, ease: 'sine.inOut' }, 16)
    .to(cam, { radius: 23, az: 206, el: 6, follow: 0, ty: 1.4, duration: 4, ease: 'sine.inOut' }, 23)
    .to(cam, { radius: 21, az: 236, el: 5, ty: 0.6, duration: 3, ease: 'sine.inOut' }, 27)
  return tl
}
=== src/shaders/wordShaders.js ===
const vertex = `
attribute vec3 iPos0, iPos1, iTan0, iTan1, iNrm0, iNrm1, iHinge;
attribute vec4 iUV, iShape, iFrom, iColor, iMeta;

uniform float uTime, uGrow, uAssemble, uBudScale, uBloom, uLeaf, uLeafOpen, uSway;
uniform vec3 uB0, uB1, uB2, uB3, uHeadBase;

varying vec2 vUv;
varying vec4 vRect;
varying vec3 vColor;
varying float vVis, vFly, vElec;
varying vec3 vNeon;

vec3 bez(float t) {
  float s = 1.0 - t;
  return s*s*s*uB0 + 3.0*s*s*t*uB1 + 3.0*s*t*t*uB2 + t*t*t*uB3;
}
mat3 rotZX(float az, float ax) {
  float cz = cos(az), sz = sin(az), cx = cos(ax), sx = sin(ax);
  return mat3(cz, sz, 0., -sz, cz, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., cx, sx, 0., -sx, cx);
}

void main() {
  float comp = iMeta.x;
  float seed = iColor.w;
  vUv = uv;
  vRect = iUV;
  vec2 p = position.xy;
  float len = iShape.x, h = iShape.y;

  // where in its life is this sentence?
  float local, uo, raw, rate;
  if (comp < 0.5) {
    raw = (uGrow * 1.07 - iFrom.w) / 0.07; rate = 1.5;
    uo = 1.0;
  } else if (comp < 1.5) {
    raw = (uLeaf - iFrom.w * 0.72) / 0.28; rate = 3.5;
    uo = smoothstep(0.0, 1.0, clamp((uLeafOpen - iMeta.y * 0.6) / 0.4, 0.0, 1.0));
  } else {
    raw = (uAssemble - iFrom.w * 0.94) / 0.06; rate = 1.8;
    uo = comp < 2.5 ? 1.0 : smoothstep(0.0, 1.0, clamp((uBloom - iMeta.y) / 0.26, 0.0, 1.0));
  }
  local = clamp(raw, 0.0, 1.0);
  vElec = raw < 1.0 ? 1.0 : exp(-(raw - 1.0) * rate);
  vNeon = comp < 1.5 ? vec3(0.18, 1.0, 0.42) : mix(vec3(1.0, 0.1, 0.5), vec3(1.0, 0.28, 0.78), seed);

  // unfold about the petal/leaf hinge
  vec3 d0 = iPos0 - iHinge, d1 = iPos1 - iHinge;
  vec3 target = iHinge + normalize(mix(d0, d1, uo) + 1e-6) * mix(length(d0), length(d1), uo);
  vec3 T = normalize(mix(iTan0, iTan1, uo));
  vec3 N = normalize(mix(iNrm0, iNrm1, uo));
  N = normalize(N - dot(N, T) * T);

  // the head rides the tip of the growing stem
  float scale = 1.0;
  if (comp > 1.5) {
    target = bez(uGrow) + uBudScale * (target - uHeadBase);
    scale = uBudScale;
  }

  // gentle sway
  float sw = iMeta.z * uSway;
  mat3 R = rotZX(sw * 0.028 * sin(uTime * 0.5), sw * 0.02 * sin(uTime * 0.37 + 1.3));
  target = R * target; T = R * T; N = R * N;
  vec3 B = cross(N, T);

  len *= scale; h *= scale;
  vec3 surf = T * (p.x * len) + B * (p.y * h)
    + N * (iShape.z * scale * 4.0 * p.x * p.x + iShape.w * scale * 4.0 * p.y * p.y);

  // curved path from the dark into place
  float e = 1.0 - pow(1.0 - local, 3.0);
  vec3 O = target + iFrom.xyz;
  if (O.y < 0.2) O.y = 0.2 + fract(seed * 13.0);
  vec3 swirl = vec3(sin(seed * 81.0), 0.4 + cos(seed * 37.0) * 0.5, cos(seed * 53.0)) * 0.9;
  vec3 C = mix(O, target, 0.45) + swirl + cross(normalize(target - O + 1e-5), vec3(0.0, 1.0, 0.0)) * 1.1;
  vec3 pos = (1.0 - e) * (1.0 - e) * O + 2.0 * (1.0 - e) * e * C + e * e * target;

  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float settle = smoothstep(0.55, 1.0, local);
  vec3 bill = (camRight * p.x * len + camUp * p.y * h) * mix(0.35, 1.0, e);
  vec3 wp = pos + mix(bill, surf, settle);

  vVis = smoothstep(0.02, 0.45, local);
  vFly = 1.0 - settle;

  // light
  vec3 V = normalize(cameraPosition - wp);
  vec3 L = normalize(vec3(0.45, 0.85, 0.55));
  float diff = abs(dot(N, L));
  float rim = pow(1.0 - min(1.0, abs(dot(N, V))), 3.0);
  vec3 base = iColor.rgb;
  vColor = base * (0.28 + 0.8 * diff) * vec3(1.0, 0.95, 0.97)
    + vec3(1.0, 0.86, 0.62) * rim * 0.12 * (0.3 + dot(base, vec3(0.33)));
  if (wp.y < 0.0) vVis = 0.0;

  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`

const fragHead = `
uniform sampler2D uMap;
uniform vec2 uAtlasSize;
varying vec2 vUv;
varying vec4 vRect;
varying vec3 vColor;
varying float vVis, vFly, vElec;
varying vec3 vNeon;
vec2 atlasUv() {
  float x = gl_FrontFacing ? vUv.x : 1.0 - vUv.x;
  return vec2(mix(vRect.x, vRect.z, x), mix(vRect.y, vRect.w, vUv.y));
}
`

export const solidVertex = vertex
export const solidFragment = fragHead + `
void main() {
  if (vVis < 0.002) discard;
  vec2 uv = atlasUv();
  float a = texture2D(uMap, uv).a;
  vec2 dx = dFdx(uv * uAtlasSize), dy = dFdy(uv * uAtlasSize);
  float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  a *= 1.0 + lod * 0.28;
  float th = mix(1.0, 0.42, vVis);
  float cov = smoothstep(th - 0.14, th + 0.14, a);
  if (cov < 0.01) discard;
  vec3 col = vColor * (1.0 + 0.45 * vFly) + vec3(1.0, 0.9, 0.75) * 0.1 * vFly;
  col = mix(col, vNeon * 1.45, vElec * 0.92);
  gl_FragColor = vec4(col, cov);
}
`

export const glowVertex = vertex
export const glowFragment = fragHead + `
void main() {
  float g = max(vFly * 0.35, vElec * 0.5);
  if (g < 0.01 || vVis < 0.01) discard;
  float halo = texture2D(uMap, atlasUv(), 2.5).a;
  gl_FragColor = vec4(mix(vColor, vNeon, vElec) * halo * g * vVis, 1.0);
}
`
=== src/utils/textAtlas.js ===
// Draws every sentence once into a texture, using the fonts on the device.
import * as THREE from 'three'

const FONT = '"Times New Roman","Nirmala UI","Noto Serif","Noto Sans","Yu Mincho","Malgun Gothic","Microsoft YaHei","Leelawadee UI",serif'
const FONT_PX = 84
const CELL = 128
const PAD = 16
const ATLAS_W = 4096
const SIZE = { latin: 1.18, greek: 1.06, urdu: 0.78, jp: 0.95, kr: 0.95, sc: 0.95, arabic: 1.1, hebrew: 1.05 }

export function buildAtlas(phrases) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const measured = phrases.map((p) => {
    let px = FONT_PX * (SIZE[p.font] || 1)
    let m
    for (let i = 0; i < 6; i++) {
      ctx.font = `600 ${px}px ${FONT}`
      ctx.direction = p.rtl ? 'rtl' : 'ltr'
      m = ctx.measureText(p.text)
      const ink = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
      if (ink <= CELL - PAD * 1.5) break
      px *= (CELL - PAD * 1.5) / ink
    }
    const inkW = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight)
    return { ...p, px, w: inkW + PAD * 2 }
  })

  let x = 0, y = 0
  for (const e of measured) {
    if (x + e.w > ATLAS_W) { x = 0; y += CELL }
    e.x = x; e.y = y; x += e.w
  }
  const H = THREE.MathUtils.ceilPowerOfTwo(y + CELL)
  canvas.width = ATLAS_W
  canvas.height = H
  ctx.clearRect(0, 0, ATLAS_W, H)
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'alphabetic'

  const entries = measured.map((e, i) => {
    ctx.font = `600 ${e.px}px ${FONT}`
    ctx.direction = e.rtl ? 'rtl' : 'ltr'
    ctx.textAlign = 'left'
    const m = ctx.measureText(e.text)
    const left = e.x + PAD + m.actualBoundingBoxLeft
    const base = e.y + CELL / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
    ctx.fillText(e.text, left, base)
    return {
      id: i,
      lang: e.lang,
      text: e.text,
      weight: e.weight || 1,
      aspect: e.w / CELL,
      uv: [e.x / ATLAS_W, 1 - (e.y + CELL) / H, (e.x + e.w) / ATLAS_W, 1 - e.y / H],
    }
  })

  const texture = new THREE.CanvasTexture(canvas)
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.anisotropy = 8
  texture.needsUpdate = true
  return { texture, entries, canvas }
}
=== src/utils/petalCoordinates.js ===
// Invisible guides: these surfaces only tell sentences where to stand.
import * as THREE from 'three'
import { v3, COMP, rng32, Picker, lerpColor, layLine, pack } from './typographyPlacement'

const DEG = Math.PI / 180
const GOLDEN = 137.50776 * DEG
const clamp = THREE.MathUtils.clamp
const smooth = THREE.MathUtils.smoothstep

const PAL = {
  petal: [[0, '#3f0619'], [0.2, '#7c0f38'], [0.42, '#bf1f5c'], [0.64, '#e4517f'], [0.84, '#f594b1'], [1, '#fcd6df']],
  innerPetal: [[0, '#4a0626'], [0.4, '#9a1050'], [0.75, '#d43c78'], [1, '#f287ac']],
  edge: [[0, '#f6a9bf'], [0.55, '#fbc9d3'], [1, '#f1cf9f']],
  centre: [[0, '#fbedc8'], [0.5, '#ecc58a'], [1, '#c9607f']],
  stem: [[0, '#0d3524'], [0.5, '#1d6a45'], [1, '#4f9d6e']],
  leaf: [[0, '#13492f'], [0.45, '#2f8f5c'], [1, '#a8d8b0']],
  sepal: [[0, '#164a31'], [1, '#86c196']],
}

export const STEM = {
  P0: v3(0, 0, 0),
  P1: v3(0.75, 2.2, -0.4),
  P2: v3(-0.6, 4.25, 0.4),
  P3: v3(0.05, 6.0, 0.12),
}

export function buildFlower(entries, { seed = 11, density = 1 } = {}) {
  const rnd = rng32(seed)
  const ctx = { rnd, picker: new Picker(entries, rnd), out: [] }
  const sp = (x) => x / Math.sqrt(density)

  const stemCurve = new THREE.CubicBezierCurve3(STEM.P0, STEM.P1, STEM.P2, STEM.P3)
  const headBase = STEM.P3.clone()
  const axis = STEM.P3.clone().sub(STEM.P2).normalize().lerp(v3(0, 1, 0), 0.55).normalize()
  const headQ = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), axis)
  const headM = new THREE.Matrix4().compose(headBase, headQ, v3(1, 1, 1))
  const toWorld = (p) => p.applyMatrix4(headM)
  const sway = (P) => clamp(P.y / headBase.y, 0, 1.3)

  // ---- stem
  const SEG = 300
  const frames = { normals: [], binormals: [] }
  {
    let Nn = v3(1, 0, 0)
    for (let i = 0; i <= SEG; i++) {
      const T = stemCurve.getTangent(i / SEG).normalize()
      Nn = Nn.clone().addScaledVector(T, -Nn.dot(T)).normalize()
      frames.normals.push(Nn)
      frames.binormals.push(T.clone().cross(Nn).normalize())
    }
  }
  const stemR = (t) => 0.075 + 0.045 * Math.pow(1 - t, 1.4) + 0.06 * Math.pow(1 - smooth(t, 0, 0.05), 2)
  const stemS = (rScale) => (t, ang) => {
    const tt = clamp(t, 0, 1)
    const C = stemCurve.getPoint(tt)
    const i = Math.round(tt * SEG)
    const r = stemR(tt) * rScale
    return C.addScaledVector(frames.normals[i], Math.cos(ang) * r)
      .addScaledVector(frames.binormals[i], Math.sin(ang) * r)
  }
  for (const L of [{ n: 9, r: 1, tw: 1.7, c: 1 }, { n: 7, r: 0.7, tw: -1.25, c: 0.6 }]) {
    const S = stemS(L.r)
    for (let s = 0; s < L.n; s++) {
      const a0 = (s / L.n) * Math.PI * 2 + rnd() * 0.25
      layLine(ctx, {
        S,
        line: (t) => [t, a0 + L.tw * Math.PI * 2 * t],
        next: (t) => [t, a0 + (Math.PI * 2) / L.n + L.tw * Math.PI * 2 * t],
        t0: 0.004, t1: 0.995, fill: 1.25, maxH: 0.14,
        decorate: (w) => {
          const c = lerpColor(PAL.stem, w.tc + (rnd() - 0.5) * 0.18)
            .multiplyScalar(L.c * (1 - 0.45 * smooth(w.tc, 0.85, 1)))
          Object.assign(w, {
            comp: COMP.STEM, color: c, delay: w.tc,
            hinge: w.pose[1].P.clone(), sway: sway(w.pose[1].P),
          })
        },
      })
    }
  }

  // ---- leaves
  const leaves = [
    { t: 0.24, az: 205, L: 2.3, W: 0.66, elev: [80, 26], droop: [4, 46], fold: [1.2, 0.34], twist: 0.35 },
    { t: 0.43, az: 28, L: 2.0, W: 0.58, elev: [82, 30], droop: [4, 42], fold: [1.2, 0.3], twist: -0.4 },
    { t: 0.62, az: 118, L: 1.45, W: 0.44, elev: [84, 36], droop: [4, 36], fold: [1.2, 0.34], twist: 0.3 },
  ]
  leaves.forEach((lf, li) => {
    const base = stemCurve.getPoint(lf.t)
    const D = v3(Math.cos(lf.az * DEG), 0, Math.sin(lf.az * DEG))
    base.addScaledVector(D, stemR(lf.t) * 0.8)
    const up = v3(0, 1, 0), Lt = D.clone().cross(up).normalize()
    const N = 72
    const mid = [0, 1].map((pose) => {
      const arr = []
      let x = 0, y = 0
      for (let i = 0; i <= N; i++) {
        const e = (lf.elev[pose] - lf.droop[pose] * Math.pow(i / N, 1.4)) * DEG
        arr.push([x, y, e])
        x += (Math.cos(e) * lf.L) / N
        y += (Math.sin(e) * lf.L) / N
      }
      return arr
    })
    const shape = (u) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.62))), 0.85)
    const S = (u, v, pose) => {
      const f = clamp(u, 0, 1) * N, i = Math.min(N - 1, Math.floor(f)), k = f - i
      const A = mid[pose][i], B = mid[pose][i + 1]
      const x = A[0] + (B[0] - A[0]) * k, y = A[1] + (B[1] - A[1]) * k, e = A[2] + (B[2] - A[2]) * k
      const nUp = D.clone().multiplyScalar(-Math.sin(e)).addScaledVector(up, Math.cos(e))
      const tw = lf.twist * u
      const lat = Lt.clone().multiplyScalar(Math.cos(tw)).addScaledVector(nUp, Math.sin(tw))
      const nn = Lt.clone().multiplyScalar(-Math.sin(tw)).addScaledVector(nUp, Math.cos(tw))
      const w = lf.W * shape(u) * (pose === 0 ? 0.4 : 1)
      return base.clone().addScaledVector(D, x).addScaledVector(up, y).addScaledVector(lat, v * w)
        .addScaledVector(nn, lf.fold[pose] * Math.abs(v) * w * 0.8 + 0.04 * lf.W * Math.sin(u * 11 + v * 3) * v * v)
    }
    const hinge = S(0, 0, 1)
    const deco = (kind) => (w) => {
      const [u, v] = w.ab
      const tone = kind === 'rib' ? 0.92 : kind === 'edge' ? 0.85 : 0.38 + 0.5 * Math.abs(v)
      const c = lerpColor(PAL.leaf, tone + (rnd() - 0.5) * 0.1)
      if (kind === 'rib') c.multiplyScalar(1.1)
      Object.assign(w, {
        comp: COMP.LEAF, color: c, hinge, sway: sway(hinge),
        delay: clamp(li * 0.14 + u * 0.5 + Math.abs(v) * 0.16 + rnd() * 0.08, 0, 1), open: li * 0.2,
      })
    }
    layLine(ctx, {
      S, line: (t) => [t, 0], t0: 0.02, t1: 0.97,
      hScale: (t) => 0.035 + 0.045 * Math.sin(Math.PI * Math.min(1, t * 1.2)),
      decorate: deco('rib'),
    })
    const veins = Math.round(30 * Math.sqrt(density)), kk = 0.38, du = 0.98 / veins
    for (const side of [-1, 1]) {
      for (let j = 0; j < veins; j++) {
        const u0 = j * du + 0.02
        layLine(ctx, {
          S,
          line: (t) => [u0 + kk * t, side * t],
          next: (t) => [u0 + du + kk * t, side * t],
          t0: 0.07, t1: Math.min(0.93, (0.995 - u0) / kk),
          fill: 1.6, minH: 0.014, maxH: 0.12, decorate: deco('vein'),
        })
      }
      layLine(ctx, {
        S, line: (t) => [t, side * 0.985], t0: 0.03, t1: 0.985,
        hScale: () => 0.045, gap: 0.12, decorate: deco('edge'),
      })
    }
  })

  // ---- shared petal guide
  const petalShape = (u) => {
    const x = 2 * Math.pow(clamp(u, 0, 1), 1.3) - 1
    return Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(x), 2.4)))
  }
  const sepalShape = (u) => Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.55))), 1.1)

  function petalGuide(P) {
    const N = 64
    const er = v3(Math.cos(P.theta), 0, Math.sin(P.theta))
    const cl = [0, 1].map((pose) => {
      const phi = P.phi[pose] * DEG, bend = P.bend[pose] * DEG
      const arr = []
      let rho = 0, y = 0
      for (let k = 0; k <= N; k++) {
        const a = phi + bend * Math.pow(k / N, 1.5)
        arr.push([rho, y, a])
        rho += (Math.sin(a) * P.L) / N
        y += (Math.cos(a) * P.L) / N
      }
      return arr
    })
    const up = v3(0, 1, 0)
    return (u, v, pose) => {
      const f = clamp(u, 0, 1) * N, k = Math.min(N - 1, Math.floor(f)), q = f - k
      const A = cl[pose][k], B = cl[pose][k + 1]
      const rho = P.r0 + A[0] + (B[0] - A[0]) * q, y = A[1] + (B[1] - A[1]) * q, a = A[2] + (B[2] - A[2]) * q
      const w = P.W * P.shape(u)
      const s = v * w
      const Rw = Math.max(rho, 0.1) / Math.max(P.wrap[pose], 0.05)
      const al = clamp(s / Rw, -2.6, 2.6)
      const c = er.clone().multiplyScalar(rho - Rw)
      const ea = v3(Math.cos(P.theta + al), 0, Math.sin(P.theta + al))
      const nin = ea.clone().multiplyScalar(-Math.cos(a)).addScaledVector(up, Math.sin(a))
      const cup = P.cup[pose] * w * v * v * (0.4 + 0.6 * u)
      const roll = P.roll[pose] * w * (smooth(u, 0.45, 1) * Math.pow(Math.abs(v), 2.5) + 0.45 * smooth(u, 0.8, 1))
      const ruffle = 0.05 * P.W * Math.sin(u * 11 + v * 4 + P.seed) * v * v * u
      return toWorld(
        c.addScaledVector(ea, Rw).addScaledVector(up, y + P.lift).addScaledVector(nin, cup - roll + ruffle)
      )
    }
  }

  const TINTS = ['#9e0f3e', '#c2187a', '#f7c8d2', '#f2d9bf'].map((c) => new THREE.Color(c))

  function drawPetal(P, comp, palette, k, dBase, openDelay) {
    const S = petalGuide(P)
    const tint = TINTS[Math.floor(rnd() * TINTS.length)]
    const tintAmt = comp === COMP.PETAL ? 0.12 + rnd() * 0.22 : 0
    const hinge = S(0, 0, 1)
    const K = Math.round(clamp((2 * P.W) / sp(0.078), 5, 34))
    const sheets = k > 0.35 || comp === COMP.SEPAL ? [0, 1] : [0]
    for (const sheet of sheets) {
      const off = -0.024 * P.W
      const Ss = sheet
        ? (u, v, pose) => {
            const p = S(u, v, pose)
            const n = S(u + 1e-3, v, pose).sub(S(u - 1e-3, v, pose))
              .cross(S(u, v + 1e-3, pose).sub(S(u, v - 1e-3, pose))).normalize()
            return p.addScaledVector(n, off)
          }
        : S
      for (let j = 0; j < K; j++) {
        const v0 = -1 + ((j + 0.5 + sheet * 0.5) * 2) / K
        if (v0 >= 0.999) continue
        layLine(ctx, {
          S: Ss, line: (t) => [t, v0], next: (t) => [t, v0 + 2 / K], t0: 0.03, t1: 0.985,
          fill: 1.42, minH: 0.012, maxH: 0.13,
          decorate: (w) => {
            const u = w.tc
            const tone = 0.06 + u * 0.78 + Math.abs(v0) * 0.08 + (rnd() - 0.5) * 0.12
            const c = lerpColor(palette, tone)
            c.lerp(tint, tintAmt).multiplyScalar((0.55 + 0.45 * smooth(u, 0, 0.55)) * (sheet ? 0.55 : 1))
            Object.assign(w, {
              comp, color: c, hinge,
              delay: clamp(dBase + u * 0.06 + rnd() * 0.04, 0, 1),
              open: openDelay, sway: 1, aux: k,
            })
          },
        })
      }
    }
    for (const side of [-1, 1]) {
      layLine(ctx, {
        S, line: (t) => [t, side * 0.975], t0: 0.04, t1: 0.995,
        hScale: () => (comp === COMP.SEPAL ? 0.04 : 0.032 + 0.03 * k), gap: 0.1,
        decorate: (w) => {
          const c = comp === COMP.SEPAL
            ? lerpColor(PAL.sepal, 0.9)
            : lerpColor(PAL.edge, rnd() * 0.7 + 0.3 * w.tc).lerp(tint, tintAmt).multiplyScalar(0.62 + 0.18 * k)
          Object.assign(w, {
            comp, color: c, hinge,
            delay: clamp(dBase + 0.03 + w.tc * 0.05, 0, 1),
            open: openDelay, sway: 1, aux: k,
          })
        },
      })
    }
  }

  // ---- sepals
  for (let i = 0; i < 5; i++) {
    drawPetal({
      theta: (i / 5) * Math.PI * 2 + 0.3, r0: 0.34, L: 1.05 + rnd() * 0.2, W: 0.3, lift: -0.12,
      seed: rnd() * 6, shape: sepalShape,
      phi: [12, 118 + rnd() * 10], bend: [-14, 26], wrap: [0.9, 0.2], cup: [0.6, 0.3], roll: [0, 0],
    }, COMP.SEPAL, PAL.sepal, 0.5, 0.16 + rnd() * 0.06, rnd() * 0.04)
  }

  // ---- petals
  const NP = 72
  for (let i = 0; i < NP; i++) {
    const k = i / (NP - 1)
    const j = () => rnd() - 0.5
    drawPetal({
      theta: i * GOLDEN + j() * 0.15,
      r0: 0.26 + 0.34 * k,
      L: (0.5 + 1.9 * Math.pow(k, 0.75)) * (0.92 + rnd() * 0.16),
      W: (0.34 + 0.98 * Math.pow(k, 0.62)) * (0.9 + rnd() * 0.2),
      lift: 0.16 * (1 - k) - 0.04,
      seed: rnd() * 6,
      shape: petalShape,
      phi: [3 + 16 * k, 5 + 100 * Math.pow(k, 1.3) + j() * 10],
      bend: [-(8 + 58 * Math.pow(k, 1.2)), -14 + 52 * k + j() * 8],
      wrap: [1.0, Math.max(0.12, 0.95 - 0.8 * k)],
      cup: [1.0, 0.95 - 0.5 * k],
      roll: [0, 0.4 * k],
    }, COMP.PETAL, k < 0.3 ? PAL.innerPetal : PAL.petal, k,
    (1 - k) * 0.66, clamp((1 - k) * 0.72 + rnd() * 0.05, 0, 1))
  }

  // ---- spiral centre
  const domes = [
    { R: 0.27, hgt: 0.16, lift: 0.08, arms: 5, turns: 3.6, dir: 1 },
    { R: 0.17, hgt: 0.12, lift: 0.17, arms: 4, turns: 2.6, dir: -1 },
  ]
  domes.forEach((d, di) => {
    const dome = (r) => d.hgt * Math.pow(Math.max(0, 1 - (r / d.R) ** 2), 0.7)
    const S = (r, ang) => toWorld(v3(r * Math.cos(ang), d.lift + dome(r), r * Math.sin(ang)))
    for (let a = 0; a < d.arms; a++) {
      const a0 = (a / d.arms) * Math.PI * 2 + di
      layLine(ctx, {
        S,
        line: (t) => [d.R * t, a0 + d.dir * d.turns * Math.PI * 2 * t],
        next: (t) => [d.R * t, a0 + (d.dir * Math.PI * 2) / d.arms + d.dir * d.turns * Math.PI * 2 * t],
        t0: 0.06, t1: 0.99, fill: 1.4, minH: 0.006, maxH: 0.05,
        hScale: (t) => 0.55 + 0.45 * t,
        decorate: (w) => {
          const t = w.ab[0] / d.R
          const c = lerpColor(PAL.centre, t * 0.9 + (rnd() - 0.5) * 0.12).multiplyScalar(0.8 + 0.2 * t)
          Object.assign(w, {
            comp: COMP.CENTRE, color: c, hinge: w.pose[1].P.clone(),
            delay: clamp(0.92 - t * 0.14 - di * 0.02 + rnd() * 0.02, 0, 1), sway: 1,
          })
        },
      })
    }
  })

  return { attributes: pack(ctx.out, rnd), count: ctx.out.length, headBase }
}
=== src/utils/typographyPlacement.js ===
// Lays sentences end to end along invisible guides and packs the GPU data.
import * as THREE from 'three'

export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const COMP = { STEM: 0, LEAF: 1, CENTRE: 2, PETAL: 3, SEPAL: 4 }

export function rng32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Shuffled rotation; "weight" makes a phrase appear more often.
export class Picker {
  constructor(entries, rnd) {
    this.entries = entries.flatMap((e) => Array(e.weight || 1).fill(e))
    this.rnd = rnd
    this.bag = []
  }
  refill() {
    const b = this.entries.slice()
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1))
      ;[b[i], b[j]] = [b[j], b[i]]
    }
    this.bag.push(...b)
  }
  next(maxAspect = Infinity) {
    while (this.bag.length < 24) this.refill()
    for (let i = 0; i < 24; i++) {
      if (this.bag[i].aspect <= maxAspect) return this.bag.splice(i, 1)[0]
    }
    return null
  }
}

export const lerpColor = (stops, t) => {
  t = THREE.MathUtils.clamp(t, 0, 1)
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [t0, c0] = stops[i - 1], [t1, c1] = stops[i]
      return new THREE.Color(c0).lerp(new THREE.Color(c1), (t - t0) / (t1 - t0))
    }
  }
  return new THREE.Color(stops[stops.length - 1][1])
}

const E = 1e-3

export function layLine(ctx, {
  S, line, next, t0, t1, fill = 1.3, minH = 0.012, maxH = 1, gap = 0.2, hScale = () => 1, decorate,
}) {
  const { picker, rnd } = ctx
  const at = (t, pose = 1) => S(...line(t), pose)
  const speed = (t) => at(t).distanceTo(at(t + E)) / E
  // keep text small enough for a whole "I missed you Aashi" to fit on short petals
  const fitH = (speed((t0 + t1) / 2) * (t1 - t0)) / 7
  const heightAt = (t) => {
    if (!next) return hScale(t)
    const P = at(t), T = at(t + E).sub(at(t - E)).normalize()
    const d = S(...next(t), 1).sub(P)
    d.addScaledVector(T, -d.dot(T))
    return Math.min(maxH, d.length() * fill * hScale(t))
  }
  let t = t0 + rnd() * 0.05 * (t1 - t0)
  let guard = 0
  while (t < t1 && guard++ < 500) {
    const sp = speed(t)
    if (sp < 1e-5) break
    const h = Math.min(heightAt(t), fitH) * (0.84 + rnd() * 0.3)
    if (h < minH) { t += (minH * 2.5) / sp; continue }
    const ph = picker.next(((t1 - t) * sp) / h)
    if (!ph) break
    const len = ph.aspect * h
    let dt = len / sp
    dt = len / speed(t + dt / 2)
    if (t + dt > t1) break
    pushWord(ctx, { S, line, ta: t, tb: t + dt, h, ph, decorate })
    t += dt + (gap * h) / sp
  }
}

export function pushWord(ctx, { S, line, ta, tb, h, ph, decorate }) {
  const tc = (ta + tb) / 2
  const [ac, bc] = line(tc)
  const poses = [0, 1].map((pose) => {
    const Pa = S(...line(ta), pose), Pb = S(...line(tb), pose)
    const P = S(ac, bc, pose)
    const Su = S(ac + E, bc, pose).sub(S(ac - E, bc, pose)).multiplyScalar(1 / (2 * E))
    const Sv = S(ac, bc + E, pose).sub(S(ac, bc - E, pose)).multiplyScalar(1 / (2 * E))
    const T = Pb.clone().sub(Pa).normalize()
    if (!isFinite(T.x) || T.lengthSq() < 0.5) T.set(1, 0, 0)
    const N = Su.clone().cross(Sv)
    if (N.lengthSq() < 1e-14) N.set(0, 0, 1)
    N.normalize().addScaledVector(T, -N.dot(T)).normalize()
    const cx = N.dot(Pa.clone().add(Pb).multiplyScalar(0.5).sub(P))
    const qa = Sv.dot(T), qb = -Su.dot(T)
    const Wq = Su.clone().multiplyScalar(qa).addScaledVector(Sv, qb)
    let cy = 0
    if (Wq.length() > 1e-9) {
      const s = h / 2 / Wq.length()
      const Pl = S(ac + qa * s, bc + qb * s, pose)
      const Pr = S(ac - qa * s, bc - qb * s, pose)
      cy = N.dot(Pl.add(Pr).multiplyScalar(0.5).sub(P))
    }
    return { P, T, N, cx, cy, len: Pa.distanceTo(Pb) }
  })
  const w = { pose: poses, h, ph, tc, ab: [ac, bc] }
  decorate(w)
  ctx.out.push(w)
}

export function pack(words, rnd) {
  const n = words.length
  const A = (k) => new Float32Array(n * k)
  const at = {
    iPos0: A(3), iPos1: A(3), iTan0: A(3), iTan1: A(3), iNrm0: A(3), iNrm1: A(3), iHinge: A(3),
    iUV: A(4), iShape: A(4), iFrom: A(4), iColor: A(4), iMeta: A(4),
  }
  words.forEach((w, i) => {
    const [p0, p1] = w.pose
    p0.P.toArray(at.iPos0, i * 3); p1.P.toArray(at.iPos1, i * 3)
    p0.T.toArray(at.iTan0, i * 3); p1.T.toArray(at.iTan1, i * 3)
    p0.N.toArray(at.iNrm0, i * 3); p1.N.toArray(at.iNrm1, i * 3)
    w.hinge.toArray(at.iHinge, i * 3)
    at.iUV.set(w.ph.uv, i * 4)
    at.iShape.set([p1.len, w.h, p1.cx, p1.cy], i * 4)
    const a = rnd() * Math.PI * 2, el = (rnd() - 0.35) * 1.1, rad = 1.4 + rnd() * 2.8
    at.iFrom.set([
      Math.cos(a) * Math.cos(el) * rad, Math.sin(el) * rad, Math.sin(a) * Math.cos(el) * rad, w.delay,
    ], i * 4)
    at.iColor.set([w.color.r, w.color.g, w.color.b, rnd()], i * 4)
    at.iMeta.set([w.comp, w.open ?? 0, w.sway ?? 0, w.aux ?? 0], i * 4)
  })
  return at
}
=== src/utils/languageData.json ===
[
  {"lang": "English", "text": "I missed you Aashi", "font": "latin", "weight": 10},
  {"lang": "Name", "text": "Aashi", "font": "latin", "weight": 8},
  {"lang": "Name (Hindi)", "text": "आशी", "font": "devanagari", "weight": 3},
  {"lang": "Hindi", "text": "मुझे तुम्हारी याद आई आशी", "font": "devanagari", "weight": 3},
  {"lang": "Bengali", "text": "তোমাকে মনে পড়েছে আশী", "font": "bengali"},
  {"lang": "Marathi", "text": "मला तुझी आठवण आली आशी", "font": "devanagari"},
  {"lang": "Nepali", "text": "मलाई तिम्रो याद आयो आशी", "font": "devanagari"},
  {"lang": "Gujarati", "text": "મને તારી યાદ આવી આશી", "font": "gujarati"},
  {"lang": "Punjabi", "text": "ਮੈਨੂੰ ਤੇਰੀ ਯਾਦ ਆਈ ਆਸ਼ੀ", "font": "gurmukhi"},
  {"lang": "Tamil", "text": "உன் நினைவு வந்தது ஆஷி", "font": "tamil"},
  {"lang": "Telugu", "text": "నువ్వు గుర్తొచ్చావు ఆషి", "font": "telugu"},
  {"lang": "Kannada", "text": "ನಿನ್ನ ನೆನಪಾಯಿತು ಆಶಿ", "font": "kannada"},
  {"lang": "Urdu", "text": "مجھے تمہاری یاد آئی آشی", "font": "urdu", "rtl": true},
  {"lang": "Persian", "text": "دلم برایت تنگ شده بود آشی", "font": "arabic", "rtl": true},
  {"lang": "Arabic", "text": "اشتقت إليك آشي", "font": "arabic", "rtl": true},
  {"lang": "Hebrew", "text": "התגעגעתי אליך אשי", "font": "hebrew", "rtl": true},
  {"lang": "French", "text": "Tu m'as manqué Aashi", "font": "latin"},
  {"lang": "Spanish", "text": "Te extrañé Aashi", "font": "latin"},
  {"lang": "Portuguese", "text": "Senti sua falta Aashi", "font": "latin"},
  {"lang": "Italian", "text": "Ho sentito la tua mancanza Aashi", "font": "latin"},
  {"lang": "German", "text": "Ich habe dich vermisst Aashi", "font": "latin"},
  {"lang": "Dutch", "text": "Ik heb je gemist Aashi", "font": "latin"},
  {"lang": "Japanese", "text": "会いたかったよアーシ", "font": "jp"},
  {"lang": "Korean", "text": "보고 싶었어 아시", "font": "kr"},
  {"lang": "Chinese", "text": "我想你了 Aashi", "font": "sc"},
  {"lang": "Thai", "text": "คิดถึงเธอนะ อาชิ", "font": "thai"},
  {"lang": "Russian", "text": "Мне тебя не хватало Ааши", "font": "latin"},
  {"lang": "Ukrainian", "text": "Мені тебе бракувало Ааші", "font": "latin"},
  {"lang": "Turkish", "text": "Seni özledim Aashi", "font": "latin"},
  {"lang": "Azerbaijani", "text": "Sənin üçün darıxdım Aashi", "font": "latin"},
  {"lang": "Greek", "text": "Μου έλειψες Aashi", "font": "greek"},
  {"lang": "Indonesian", "text": "Aku merindukanmu Aashi", "font": "latin"},
  {"lang": "Malay", "text": "Saya rindu awak Aashi", "font": "latin"},
  {"lang": "Filipino", "text": "Na-miss kita Aashi", "font": "latin"},
  {"lang": "Polish", "text": "Brakowało mi ciebie Aashi", "font": "latin"},
  {"lang": "Hungarian", "text": "Hiányoztál Aashi", "font": "latin"},
  {"lang": "Romanian", "text": "Mi-a fost dor de tine Aashi", "font": "latin"},
  {"lang": "Swedish", "text": "Jag har saknat dig Aashi", "font": "latin"},
  {"lang": "Norwegian", "text": "Jeg har savnet deg Aashi", "font": "latin"},
  {"lang": "Danish", "text": "Jeg har savnet dig Aashi", "font": "latin"},
  {"lang": "Finnish", "text": "Minulla oli ikävä sinua Aashi", "font": "latin"},
  {"lang": "Icelandic", "text": "Ég saknaði þín Aashi", "font": "latin"},
  {"lang": "Catalan", "text": "T'he trobat a faltar Aashi", "font": "latin"},
  {"lang": "Afrikaans", "text": "Ek het jou gemis Aashi", "font": "latin"},
  {"lang": "Estonian", "text": "Ma igatsesin sind Aashi", "font": "latin"},
  {"lang": "Albanian", "text": "Më ke munguar Aashi", "font": "latin"},
  {"lang": "Esperanto", "text": "Vi mankis al mi Aashi", "font": "latin"}
]
=== END ===
*/
