// The landing page's one scene: a target laid flat on the page's own ground. 412 made-up postings land on it, most
// sink and leave a mark, the rest slide to their honest distance from the centre, the best one raises a resume page,
// and at the end your own arrow lands and the whole thing is the Jhunt mark. The scroll position drives all of it.
import * as THREE from './vendor/three/three.module.min.js'

const N = 412
const REASONS = [131, 118, 64, 41, 20] // the five counts the page lists, in the same order
const SCORES = [9, 8, 8, 7, 7, 7, 6, 6, 6, 6, 6, 6, 5, 5, 5, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2] // 6 strong, 13 worth a try, 19 weak
const C = { neutral: 0xAAB4C8, guess: 0x7E8AA3, strong: 0x0E8F6E, try: 0xC4861C, weak: 0xC9566E, accent: 0x2447F9, band: 0xF3F6FA, ghost: 0xD3DAE7 }

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t) }
const outCubic = (v) => 1 - Math.pow(1 - clamp01(v), 3)
const mix = (a, b, t) => a + (b - a) * t
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
// how far from the centre a score sits: the zones lie between the ring bands
const RADIUS = [[10, 1.0], [9, 1.2], [8, 2.5], [7, 3.0], [6, 4.15], [5, 4.8], [4, 5.9], [3, 6.5], [2, 7.2], [0, 7.6]]
function radiusFor(score) { for (let i = 1; i < RADIUS.length; i++) if (score >= RADIUS[i][0]) { const [s1, r1] = RADIUS[i - 1], [s0, r0] = RADIUS[i]; return mix(r0, r1, (score - s0) / (s1 - s0)) } return 7.6 }

// A ring band with soft shoulders, turned on a lathe.
function band(inner, outer, height) {
  const b = .05, pts = [[outer, 0], [outer, height - b], [outer - b, height], [inner + b, height], [inner, height - b], [inner, 0]].map(([r, y]) => new THREE.Vector2(r, y))
  return new THREE.LatheGeometry(pts, 128)
}

// The resume page: bars for lines, blue for the lines that changed, amber for the one claim that waits for a yes.
function sheetTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 724
  const g = c.getContext('2d'), bar = (x, y, w, h, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill() }
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 512, 724)
  bar(156, 44, 200, 20, '#14213D'); bar(196, 76, 120, 9, '#9AA6BC'); bar(126, 94, 260, 7, '#C3CBDA')
  let y = 134
  const section = (lines) => { bar(40, y, 150, 11, '#14213D'); g.fillStyle = '#14213D'; g.fillRect(40, y + 18, 432, 2); y += 36
    for (const [w, kind] of lines) { if (kind) { g.fillStyle = kind === 'new' ? 'rgba(36, 71, 249, .16)' : 'rgba(196, 134, 28, .2)'; g.beginPath(); g.roundRect(32, y - 6, 448, 20, 6); g.fill() }
      bar(52, y, w, 8, kind === 'new' ? '#2447F9' : kind === 'ask' ? '#B67A12' : '#B4BDCD'); y += 22 } y += 14 }
  section([[400, 'new'], [330, 'new']])
  section([[250], [390, 'new'], [410], [300, 'ask'], [240], [380, 'new'], [350]])
  section([[280, 'new'], [360], [200, 'new']])
  section([[300], [180]])
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}

export function start({ canvas, stage, story, progress }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, .5, 200)
  const small = () => stage.clientWidth < 900

  scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xD5DCEA, 2.3))
  const sun = new THREE.DirectionalLight(0xFFFFFF, 1.5)
  sun.position.set(-7, 13, 5); sun.castShadow = true
  sun.shadow.mapSize.setScalar(small() ? 1024 : 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .02
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 })
  scene.add(sun)

  // the ground takes shadows and nothing else, so the page's own colour shows through
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9.6, 64), new THREE.ShadowMaterial({ color: 0x5B6B8C, opacity: .27 }))
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor)

  const clay = new THREE.MeshStandardMaterial({ color: C.band, roughness: .92 })
  for (const [a, b] of [[5.0, 5.5], [3.3, 3.8], [1.6, 2.1]]) { const m = new THREE.Mesh(band(a, b, .16), clay); m.castShadow = m.receiveShadow = true; scene.add(m) }
  const blue = new THREE.MeshStandardMaterial({ color: C.accent, roughness: .5 })
  const centre = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, .22, 64), blue); centre.position.y = .11; centre.castShadow = centre.receiveShadow = true; scene.add(centre)

  // ---- the postings
  const rand = rng(11), T = []
  const kinds = REASONS.flatMap((n, k) => Array(n).fill(k))
  for (let i = 0; i < N; i++) {
    const kept = i < SCORES.length, th = i === 0 ? .9 : rand() * Math.PI * 2, r0 = 1.1 + Math.sqrt(rand()) * 6.6
    const t = { kept, th, r0, x: Math.cos(th) * r0, z: Math.sin(th) * r0, delay: .15 + rand() * 1.9, kind: kept ? -1 : kinds[i - SCORES.length] }
    if (kept) { const s = SCORES[i], j = (rand() - .5) * .34; Object.assign(t, { score: s, rG: radiusFor(Math.min(10, s + 1.6)) + j, rS: radiusFor(Math.min(10, s + .7)) + j, rT: radiusFor(s) + (i === 0 ? 0 : j), tone: new THREE.Color(s >= 7 ? C.strong : s >= 5 ? C.try : C.weak) }) }
    T.push(t)
  }
  const pucks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.15, .15, .09, 18), new THREE.MeshStandardMaterial({ roughness: .55 }), N)
  pucks.castShadow = true; scene.add(pucks)
  const marks = new THREE.InstancedMesh(new THREE.CircleGeometry(.15, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.ghost, depthWrite: false }), N)
  scene.add(marks)
  const neutral = new THREE.Color(C.neutral), guess = new THREE.Color(C.guess), tint = new THREE.Color()
  for (let i = 0; i < N; i++) pucks.setColorAt(i, neutral)

  // ---- the resume page, and your arrow
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.4).translate(0, 1.2, 0), new THREE.MeshBasicMaterial({ map: sheetTexture(), side: THREE.DoubleSide }))
  sheet.position.set(.72, .02, .5); sheet.rotation.set(-.1, .24, 0); sheet.castShadow = true; sheet.visible = false; scene.add(sheet)
  const arrow = new THREE.Group(), L = 9.4, D = new THREE.Vector3(1, 0, -1).normalize(), TIP = new THREE.Vector3(.34, .36, -.34)
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(L, .24, .3), blue); shaft.rotation.y = Math.PI / 4; shaft.position.copy(D).multiplyScalar(L / 2)
  const barbA = new THREE.Mesh(new THREE.BoxGeometry(1.9, .24, .3), blue); barbA.position.set(.95, 0, 0)
  const barbB = new THREE.Mesh(new THREE.BoxGeometry(.3, .24, 1.9), blue); barbB.position.set(0, 0, -.95)
  for (const m of [shaft, barbA, barbB]) { m.castShadow = true; arrow.add(m) }
  arrow.visible = false; scene.add(arrow)

  // ---- where the camera is at each point of the story: [progress, position, what it looks at, how much it backs off on a narrow screen]
  const KEYS = [[.4, [0, 8.6, 17], [0, 0, 0], 1.35], [1.45, [-2.6, 12, 14], [0, 0, 0], 1.35], [2.5, [0, 16.5, 8.5], [0, 0, 0], 1.35], [3.5, [3.3, 3.5, 7.4], [.7, 1.15, .5], .8], [4.4, [0, 24, 1.5], [0, 0, 0], 1.35]]
    .map(([t, p, l, fit]) => ({ t, p: new THREE.Vector3(...p), l: new THREE.Vector3(...l), fit }))
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), dummy = new THREE.Object3D()
  function aim(p) {
    let i = 0; while (i < KEYS.length - 2 && p > KEYS[i + 1].t) i++
    const a = KEYS[i], b = KEYS[i + 1], f = smooth((p - a.t) / (b.t - a.t)), back = Math.max(1, mix(a.fit, b.fit, f) / camera.aspect)
    look.lerpVectors(a.l, b.l, f); pos.lerpVectors(a.p, b.p, f).sub(look).multiplyScalar(back).add(look)
    camera.position.copy(pos); camera.lookAt(look)
    const w = stage.clientWidth, h = stage.clientHeight
    small() ? camera.setViewOffset(w, h, 0, h * .21, w, h) : camera.setViewOffset(w, h, -w * .17, 0, w, h) // keep the scene clear of the words
  }

  function draw(p, time) {
    for (let i = 0; i < N; i++) {
      const t = T[i], land = (time - t.delay) / .8
      let x = t.x, z = t.z, y = .045 + (1 - outCubic(land)) * 7, s = land <= 0 ? 0 : 1, mark = 0
      if (t.kept) {
        const a = smooth((p - 2.1) / .25), b = smooth((p - 2.4) / .25), c = smooth((p - 2.7) / .25), r = mix(mix(mix(t.r0, t.rG, a), t.rS, b), t.rT, c)
        x = Math.cos(t.th) * r; z = Math.sin(t.th) * r; s *= 1 + .6 * a + (i === 0 ? .7 * smooth((p - 3.05) / .3) : 0)
        pucks.setColorAt(i, tint.copy(neutral).lerp(guess, a).lerp(t.tone, c * .75 + b * .25))
      } else {
        const e = smooth((p - (1.15 + t.kind * .14)) / .26); s *= 1 - e; y -= .05 * e; mark = e
      }
      dummy.position.set(x, y, z); dummy.scale.setScalar(Math.max(s, .0001)); dummy.updateMatrix(); pucks.setMatrixAt(i, dummy.matrix)
      dummy.position.set(t.x, .004, t.z); dummy.scale.setScalar(Math.max(mark, .0001)); dummy.updateMatrix(); marks.setMatrixAt(i, dummy.matrix)
    }
    pucks.instanceMatrix.needsUpdate = marks.instanceMatrix.needsUpdate = pucks.instanceColor.needsUpdate = true

    const up = smooth((p - 3.12) / .42) * (1 - smooth((p - 3.92) / .16))
    sheet.visible = up > .003; sheet.scale.set(.7 + .3 * up, Math.max(up, .001), 1)
    const fly = outCubic((p - 4.02) / .34)
    arrow.visible = p > 4.02; arrow.position.copy(TIP).addScaledVector(D, (1 - fly) * 20); arrow.position.y += (1 - fly) * 7

    aim(p); renderer.render(scene, camera)
  }

  function fit() {
    const w = stage.clientWidth, h = stage.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true
  }

  // Draws only while something is changing: postings landing, the scroll moving, or the view easing after it.
  let dirty = true, now = progress(), raf = 0, t0 = performance.now(), seen = false
  function frame() {
    raf = requestAnimationFrame(frame)
    const want = progress(), time = (performance.now() - t0) / 1000
    if (Math.abs(want - now) > .0004) { now += (want - now) * .1; dirty = true } else if (now !== want) { now = want; dirty = true }
    if (!dirty && time > 3.2) return
    dirty = false; draw(now, time)
    if (!seen) { seen = true; stage.classList.add('live') }
  }
  addEventListener('resize', fit); fit()
  let onScreen = false
  const run = () => { cancelAnimationFrame(raf); if (onScreen && !document.hidden) { dirty = true; frame() } } // nothing runs once the story has scrolled away, or the tab is hidden
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; run() }).observe(story)
  document.addEventListener('visibilitychange', run)
}
