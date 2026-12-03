// The landing page's one scene: a target laid flat on the page's own ground. Postings land on it, most sink and leave
// a mark, the rest slide to their honest distance from the centre, the best one raises a resume page that is written
// line by line, then moves to the bullseye, and your own arrow lands on it: the Jhunt mark. The scroll drives all of it,
// and docs/story.js says when each beat happens, so the counters on the page can never disagree with the picture.
import * as THREE from './vendor/three/three.module.min.js'
import { N, REASONS, SCORES, KEPT, CHANGED, T, at, scoreAt, clamp01, smooth, outCubic, mix } from './story.js'

const C = { ground: 0xE9EDF4, neutral: 0x9CA8C0, ink: 0x56627F, guess: 0x7E8AA3, strong: 0x0E8F6E, try: 0xC4861C, weak: 0xC9566E, accent: 0x2447F9, band: 0xF3F6FA, mark: 0xBCC6D8, mote: 0x8FA2E6 }
const REASON_LABELS = ['Location excludes you', 'Title not a match', 'A level you did not ask for', 'Office or hybrid', 'Pays under your floor']
const ZONES = [['7 and up', 2.75], ['5 or 6', 4.45], ['Weak fit', 6.3]]
const WINNER = 'Senior Backend Engineer, Payments'
const TAU = Math.PI * 2

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
// how far from the centre a score sits: the zones lie between the ring bands
const RADIUS = [[10, 1.0], [9, 1.2], [8, 2.5], [7, 3.0], [6, 4.15], [5, 4.8], [4, 5.9], [3, 6.5], [2, 7.2], [0, 7.6]]
function radiusFor(score) { for (let i = 1; i < RADIUS.length; i++) if (score >= RADIUS[i][0]) { const [s1, r1] = RADIUS[i - 1], [s0, r0] = RADIUS[i]; return mix(r0, r1, (score - s0) / (s1 - s0)) } return 7.6 }

// Shapes turned on a lathe, bottom edge first and round to the top, so every face looks outward.
const lathe = (pts, around) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), around)
const band = (inner, outer, h, b = .05) => lathe([[outer, 0], [outer, h - b], [outer - b, h], [inner + b, h], [inner, h - b], [inner, 0]], 128)
const puck = (r, h, b) => lathe([[0, 0], [r - b, 0], [r, b], [r, h - b], [r - b, h], [0, h]], 22)

// The measuring marks on the ground: a hairline every half step out from the centre, a tick every ten degrees.
function groundMarks() {
  const c = document.createElement('canvas'); c.width = c.height = 1024
  const g = c.getContext('2d'), u = 512 / 9.6 // pixels to one step
  g.translate(512, 512); g.strokeStyle = 'rgba(20, 33, 61, .07)'; g.lineWidth = 1
  for (let r = 1; r <= 9; r += .5) { g.beginPath(); g.arc(0, 0, r * u, 0, TAU); g.stroke() }
  for (let d = 0; d < 360; d += 10) { const a = d * Math.PI / 180, long = d % 30 === 0; g.strokeStyle = `rgba(20, 33, 61, ${long ? .16 : .09})`; g.beginPath(); g.moveTo(Math.cos(a) * 5.62 * u, Math.sin(a) * 5.62 * u); g.lineTo(Math.cos(a) * (long ? 9.3 : 6.2) * u, Math.sin(a) * (long ? 9.3 : 6.2) * u); g.stroke() }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}

// The resume page. Bars stand for lines. The seven changed lines are written in order: blue for a change, amber for
// the one claim that waits for a yes, which comes last. `amount` is how many are written; its fraction is the line in hand.
const PAGE = [[[400, 1], [330, 2]], [[250], [390, 3], [410], [300, 7], [240], [380, 4], [350]], [[280, 5], [360], [200, 6]], [[300], [180]]]
function paintPage(g, amount) {
  const bar = (x, y, w, h, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, Math.max(w, h), h, h / 2); g.fill() }
  const done = Math.floor(amount), part = amount - done
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 512, 724)
  bar(156, 44, 200, 20, '#14213D'); bar(196, 76, 120, 9, '#9AA6BC'); bar(126, 94, 260, 7, '#C3CBDA')
  let y = 134
  for (const lines of PAGE) {
    bar(40, y, 150, 11, '#14213D'); g.fillStyle = '#14213D'; g.fillRect(40, y + 18, 432, 2); y += 36
    for (const [w, order] of lines) {
      const k = !order ? 0 : order <= done ? 1 : order === done + 1 ? part : 0, ask = order === CHANGED, tone = ask ? '#B67A12' : '#2447F9'
      bar(52, y, w, 8, '#B4BDCD')
      if (k > 0) {
        g.fillStyle = ask ? 'rgba(196, 134, 28, .22)' : 'rgba(36, 71, 249, .16)'; g.beginPath(); g.roundRect(32, y - 6, 20 + (w + 20) * k, 20, 6); g.fill()
        bar(52, y, w * k, 8, tone)
        if (k < 1) { g.fillStyle = tone; g.beginPath(); g.arc(52 + w * k, y + 4, 8, 0, TAU); g.fill() } // the pen
      }
      y += 22
    }
    y += 14
  }
}

export function start({ canvas, stage, story, labels, progress, onFrame }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, .5, 240)
  const small = () => stage.clientWidth < 900
  scene.fog = new THREE.Fog(C.ground, 20, 60) // far things fade into the page's own colour

  // light: a soft room to reflect, the sky above, and one sun from the upper left like every raised surface on the page
  const room = new THREE.Scene(), glow = (color, w, h, at, turn) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); m.position.set(...at); m.rotation.set(...turn); room.add(m) }
  room.background = new THREE.Color(0xDCE2EE)
  glow(0xFFFFFF, 14, 14, [0, 9, 0], [Math.PI / 2, 0, 0]); glow(0xC9D1F9, 10, 8, [-9, 3, 0], [0, Math.PI / 2, 0]); glow(0xCDE6DE, 10, 8, [9, 3, 0], [0, -Math.PI / 2, 0]); glow(0xFFFFFF, 8, 5, [0, 4, 9], [0, Math.PI, 0])
  const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(room, .035).texture; scene.environmentIntensity = .42; pmrem.dispose()
  scene.add(new THREE.HemisphereLight(0xFFFFFF, 0xD5DCEA, 1.75))
  const sun = new THREE.DirectionalLight(0xFFFFFF, 1.5)
  sun.position.set(-7, 13, 5); sun.castShadow = true
  sun.shadow.mapSize.setScalar(small() ? 1024 : 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .02
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 })
  scene.add(sun)

  // the ground takes shadows and its measuring marks, and nothing else, so the page's own colour shows through
  const flat = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; scene.add(m); return m }
  flat(new THREE.CircleGeometry(9.6, 64), new THREE.ShadowMaterial({ color: 0x5B6B8C, opacity: .27 }), 0).receiveShadow = true
  flat(new THREE.CircleGeometry(9.6, 64), new THREE.MeshBasicMaterial({ map: groundMarks(), transparent: true, depthWrite: false }), .002)

  const clay = new THREE.MeshStandardMaterial({ color: C.band, roughness: .78 })
  const rings = [[5.0, 5.5], [3.3, 3.8], [1.6, 2.1]].map(([a, b]) => { const m = new THREE.Mesh(band(a, b, .16), clay); m.castShadow = m.receiveShadow = true; scene.add(m); return m })
  const blue = new THREE.MeshPhysicalMaterial({ color: C.accent, roughness: .34, clearcoat: .7, clearcoatRoughness: .2 })
  const centre = new THREE.Mesh(puck(.7, .22, .04), blue); centre.castShadow = centre.receiveShadow = true; scene.add(centre)
  const halo = flat(new THREE.RingGeometry(.74, 1.02, 64), new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: .1, depthWrite: false }), .006) // the centre breathes

  // the sweep: while postings are still being read, a beam turns over the field like a search
  const sweepGeo = new THREE.BufferGeometry(), sv = [], sc = [], WEDGE = 1.1, SLICES = 28
  for (let i = 0; i < SLICES; i++) { const a0 = WEDGE * i / SLICES, a1 = WEDGE * (i + 1) / SLICES, k0 = Math.pow(i / SLICES, 2.2) * .2, k1 = Math.pow((i + 1) / SLICES, 2.2) * .2
    for (const [a, r, k] of [[a0, .78, k0], [a0, 9.2, k0 * .25], [a1, 9.2, k1 * .25], [a0, .78, k0], [a1, 9.2, k1 * .25], [a1, .78, k1]]) { sv.push(Math.cos(a) * r, 0, -Math.sin(a) * r); sc.push(.14, .28, .98, k) } }
  sweepGeo.setAttribute('position', new THREE.Float32BufferAttribute(sv, 3)); sweepGeo.setAttribute('color', new THREE.Float32BufferAttribute(sc, 4))
  const sweep = new THREE.Mesh(sweepGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); sweep.position.y = .008; scene.add(sweep)

  // ---- the postings. Two in five are there when the page opens; the rest arrive as you scroll, one job board after another.
  const rand = rng(11), P = [], kinds = REASONS.flatMap((n, k) => Array(n).fill(k))
  for (let i = 0; i < N; i++) {
    const kept = i < KEPT, th = i === 0 ? .9 : rand() * TAU, r0 = 1.1 + Math.sqrt(rand()) * 6.6, late = i > 0 && rand() > .4
    const t = { kept, th, r0, x: Math.cos(th) * r0, z: Math.sin(th) * r0, delay: .15 + rand() * 1.9, late, landP: T.fetch[0] + Math.floor(rand() * 9) / 9 * T.fetch[1] * .82 + rand() * .03, kind: kept ? -1 : kinds[i - KEPT], lag: th / TAU * .07, bob: rand() * TAU }
    if (kept) { const s = SCORES[i], j = i === 0 ? 0 : (rand() - .5) * .34; Object.assign(t, { rG: radiusFor(scoreAt(s, 0)) + j, rS: radiusFor(scoreAt(s, 1)) + j, rT: radiusFor(s) + j, tone: new THREE.Color(s >= 7 ? C.strong : s >= 5 ? C.try : C.weak) }) }
    P.push(t)
  }
  const pucks = new THREE.InstancedMesh(puck(.155, .1, .03), new THREE.MeshStandardMaterial({ roughness: .5 }), N)
  pucks.castShadow = true; scene.add(pucks)
  const marks = new THREE.InstancedMesh(new THREE.CircleGeometry(.15, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.mark, depthWrite: false }), N)
  scene.add(marks)
  const neutral = new THREE.Color(C.neutral), inked = new THREE.Color(C.ink), guess = new THREE.Color(C.guess), tint = new THREE.Color()
  for (let i = 0; i < N; i++) pucks.setColorAt(i, neutral)

  // the fall: a line from where the keyword guess put each posting to where it really belongs
  const fallGeo = new THREE.BufferGeometry(), fallPos = new Float32Array(KEPT * 6), fallCol = new Float32Array(KEPT * 6)
  P.slice(0, KEPT).forEach((t, i) => { for (const o of [0, 3]) { fallCol[i * 6 + o] = t.tone.r; fallCol[i * 6 + o + 1] = t.tone.g; fallCol[i * 6 + o + 2] = t.tone.b } })
  fallGeo.setAttribute('position', new THREE.BufferAttribute(fallPos, 3)); fallGeo.setAttribute('color', new THREE.BufferAttribute(fallCol, 3))
  const falls = new THREE.LineSegments(fallGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false })); scene.add(falls)

  // motes in the light, so the air has depth
  const MOTES = 90, moteGeo = new THREE.BufferGeometry(), motePos = new Float32Array(MOTES * 3), M = []
  for (let i = 0; i < MOTES; i++) { const a = rand() * TAU, r = 1 + rand() * 9; M.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, y: rand() * 6, v: .06 + rand() * .12, w: rand() * TAU }) }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3))
  scene.add(new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: C.mote, size: .07, transparent: true, opacity: .55, depthWrite: false, sizeAttenuation: true })))

  // ---- the resume page: it lies on the posting, hinges upright, and is written a line at a time
  const paper = document.createElement('canvas'); paper.width = 512; paper.height = 724
  const ink = paper.getContext('2d'), page = new THREE.CanvasTexture(paper); page.colorSpace = THREE.SRGBColorSpace; page.anisotropy = 4
  let written = -1
  const hinge = new THREE.Group(); hinge.position.set(.72, .03, .5); hinge.rotation.y = .24
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.4).translate(0, 1.2, 0), new THREE.MeshBasicMaterial({ map: page, side: THREE.DoubleSide, fog: false }))
  sheet.castShadow = true; hinge.add(sheet); hinge.visible = false; scene.add(hinge)

  // ---- your arrow, the streak behind it, and what its landing throws up
  const arrow = new THREE.Group(), L = 9.4, D = new THREE.Vector3(1, 0, -1).normalize(), TIP = new THREE.Vector3(.3, .44, -.3)
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(L, .24, .3), blue); shaft.rotation.y = Math.PI / 4; shaft.position.copy(D).multiplyScalar(L / 2)
  const barbA = new THREE.Mesh(new THREE.BoxGeometry(1.9, .24, .3), blue); barbA.position.set(.95, 0, 0)
  const barbB = new THREE.Mesh(new THREE.BoxGeometry(.3, .24, 1.9), blue); barbB.position.set(0, 0, -.95)
  for (const m of [shaft, barbA, barbB]) { m.castShadow = true; arrow.add(m) }
  const fade = document.createElement('canvas'); fade.width = 256; fade.height = 4
  const fg = fade.getContext('2d'), grad = fg.createLinearGradient(0, 0, 256, 0); grad.addColorStop(0, 'rgba(36, 71, 249, .55)'); grad.addColorStop(1, 'rgba(36, 71, 249, 0)'); fg.fillStyle = grad; fg.fillRect(0, 0, 256, 4)
  const streak = new THREE.Mesh(new THREE.PlaneGeometry(12, .34), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(fade), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 }))
  streak.rotation.set(-Math.PI / 2, 0, Math.PI / 4); streak.position.copy(D).multiplyScalar(L + 6); arrow.add(streak)
  arrow.visible = false; scene.add(arrow)
  const wave = flat(new THREE.RingGeometry(.92, 1.06, 72), new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0, depthWrite: false }), .03)
  const SPECKS = 30, speckGeo = new THREE.BufferGeometry(), speckPos = new Float32Array(SPECKS * 3), S = []
  for (let i = 0; i < SPECKS; i++) { const a = rand() * TAU; S.push({ x: Math.cos(a), z: Math.sin(a), out: 1.6 + rand() * 3.4, up: 2.2 + rand() * 3 }) }
  speckGeo.setAttribute('position', new THREE.BufferAttribute(speckPos, 3))
  const specks = new THREE.Points(speckGeo, new THREE.PointsMaterial({ color: C.accent, size: .13, transparent: true, opacity: 0, depthWrite: false })); scene.add(specks)

  // ---- names for what is on the field: a few, never a crowd
  const tag = (text, cls) => { const el = document.createElement('span'); el.className = 'tag ' + cls; el.textContent = text; labels.append(el); return el }
  const zoneTags = ZONES.map(([text, r]) => ({ el: tag(text, 'zone'), where: new THREE.Vector3(Math.cos(.42) * r, .2, Math.sin(.42) * r) }))
  const winnerTag = tag(WINNER, 'winner')
  const pick = (k) => { const good = P.findIndex((t) => t.kind === k && t.x > .2 && t.x < 3.6 && t.z > -.5 && t.r0 > 2.4 && t.r0 < 5.2); return good < 0 ? P.findIndex((t) => t.kind === k) : good }
  const reasonTags = REASON_LABELS.map((text, k) => ({ el: tag(text, 'reason'), t: P[pick(k)] }))
  const spot = new THREE.Vector3(), point = new THREE.Vector3()
  function place(el, v, alpha) {
    if (alpha < .02) { el.style.opacity = 0; return }
    spot.copy(v).project(camera)
    el.style.opacity = alpha.toFixed(2); el.style.transform = `translate(${((spot.x * .5 + .5) * stage.clientWidth).toFixed(1)}px, ${((-spot.y * .5 + .5) * stage.clientHeight).toFixed(1)}px) translate(-50%, -170%)`
  }

  // ---- where the camera is at each point of the story: [progress, position, what it looks at, how much it backs off on a narrow screen]
  const KEYS = [[.4, [0, 8.6, 17], [0, 0, 0], 1.35], [1.45, [-2.6, 12, 14], [0, 0, 0], 1.35], [2.5, [0, 16.5, 8.5], [0, 0, 0], 1.35], [3.38, [3.3, 3.5, 7.4], [.7, 1.15, .5], .8], [3.86, [3.1, 3.7, 7.6], [.7, 1.15, .5], .8], [4.5, [0, 24, 1.5], [0, 0, 0], 1.35]]
    .map(([t, p, l, fit]) => ({ t, p: new THREE.Vector3(...p), l: new THREE.Vector3(...l), fit }))
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), side = new THREE.Vector3(), dummy = new THREE.Object3D(), winnerAt = new THREE.Vector3(), home = new THREE.Vector3(0, .27, 0)
  const lean = { x: 0, y: 0, tx: 0, ty: 0 } // the view leans a little toward your pointer
  if (matchMedia('(pointer: fine)').matches) stage.parentElement.addEventListener('pointermove', (e) => { lean.tx = e.clientX / innerWidth * 2 - 1; lean.ty = e.clientY / innerHeight * 2 - 1 })
  function aim(p) {
    let i = 0; while (i < KEYS.length - 2 && p > KEYS[i + 1].t) i++
    const a = KEYS[i], b = KEYS[i + 1], f = smooth((p - a.t) / (b.t - a.t)), back = Math.max(1, mix(a.fit, b.fit, f) / camera.aspect)
    look.lerpVectors(a.l, b.l, f); pos.lerpVectors(a.p, b.p, f).sub(look).multiplyScalar(back)
    const far = pos.length(); side.crossVectors(pos, camera.up).normalize()
    pos.addScaledVector(side, -lean.x * far * .035).add(look); pos.y += -lean.y * far * .02
    camera.position.copy(pos); camera.lookAt(look)
    scene.fog.near = far * 1.02; scene.fog.far = far * 2.7
    const w = stage.clientWidth, h = stage.clientHeight
    small() ? camera.setViewOffset(w, h, 0, h * .2, w, h) : camera.setViewOffset(w, h, -w * .17, 0, w, h) // keep the scene clear of the words
  }

  // The landing: for a little over a second after the arrow arrives, everything near it answers.
  let landedAt = -1, fresh = true
  const shake = (u, rate, decay) => u < 0 ? 0 : Math.exp(-decay * u) * Math.sin(rate * u)

  function draw(p, time) {
    const hit = landedAt < 0 ? -1 : time - landedAt, settle = smooth((p - 2.95) / .1) // once scored, the kept ones rest; before, they hover a hair
    for (let i = 0; i < N; i++) {
      const t = P[i], land = t.late ? outCubic((p - t.landP) / .06) : fresh ? outCubic((time - t.delay) / .8) : 1
      let x = t.x, z = t.z, y = .0 + (1 - land) * (t.late ? 4 : 7), s = land <= 0 ? 0 : 1, mark = 0
      if (t.kept) {
        const q = p - t.lag, a = outCubic(at('guess', q)), b = outCubic(at('script', q)), c = outCubic(at('full', q)), r = mix(mix(mix(t.r0, t.rG, a), t.rS, b), t.rT, c)
        x = Math.cos(t.th) * r; z = Math.sin(t.th) * r; s *= 1 + .6 * a; y += a * (1 - settle) * (.05 + .03 * Math.sin(time * 2.2 + t.bob))
        pucks.setColorAt(i, tint.copy(neutral).lerp(guess, a).lerp(t.tone, c * .75 + b * .25))
        const j = i * 6; fallPos[j] = Math.cos(t.th) * t.rG; fallPos[j + 1] = .02; fallPos[j + 2] = Math.sin(t.th) * t.rG; fallPos[j + 3] = x; fallPos[j + 4] = .02; fallPos[j + 5] = z
        if (i === 0) { // the one you choose: it grows, then moves to the bullseye
          const m = smooth(at('centre', p)); s *= 1 + .7 * smooth(at('rise', p))
          x = mix(x, home.x, m); z = mix(z, home.z, m); y = mix(y, home.y - .045, m) + Math.sin(m * Math.PI) * .7
          winnerAt.set(x, y, z)
        } else if (hit >= 0 && r < 4) y += .16 * Math.abs(shake(hit - r * .05, 13, 5))
      } else {
        const e = smooth(at('wave', p, t.kind)); s *= 1 - e; y -= .05 * e; mark = e * (1 + .28 * Math.sin(e * Math.PI))
        pucks.setColorAt(i, tint.copy(neutral).lerp(inked, smooth(e / .3) * (1 - e)))
      }
      dummy.position.set(x, y, z); dummy.scale.setScalar(Math.max(s, .0001)); dummy.updateMatrix(); pucks.setMatrixAt(i, dummy.matrix)
      dummy.position.set(t.x, .004, t.z); dummy.scale.setScalar(Math.max(mark, .0001)); dummy.updateMatrix(); marks.setMatrixAt(i, dummy.matrix)
    }
    pucks.instanceMatrix.needsUpdate = marks.instanceMatrix.needsUpdate = pucks.instanceColor.needsUpdate = fallGeo.attributes.position.needsUpdate = true
    falls.material.opacity = .5 * smooth(at('script', p)) * (1 - smooth((p - 3.0) / .15))

    sweep.rotation.y = time * .55; sweep.material.opacity = 1 - smooth((p - 1.95) / .2); sweep.visible = sweep.material.opacity > .01
    halo.material.opacity = .09 + .05 * Math.sin(time * 1.5); halo.scale.setScalar(1 + .05 * Math.sin(time * 1.5))
    for (let i = 0; i < MOTES; i++) { const m = M[i], j = i * 3; motePos[j] = m.x + Math.sin(time * .3 + m.w) * .25; motePos[j + 1] = (m.y + time * m.v) % 6; motePos[j + 2] = m.z + Math.cos(time * .26 + m.w) * .25 }
    moteGeo.attributes.position.needsUpdate = true

    const up = outCubic(at('rise', p)), away = smooth(at('fold', p)), amount = CHANGED * clamp01(at('write', p))
    hinge.visible = up > .002 && away < .998
    sheet.rotation.x = mix(-Math.PI / 2, -.1, up * (1 - away)); hinge.scale.setScalar(Math.max(mix(.3, 1, up) * (1 - away), .001))
    if (hinge.visible && amount !== written) { written = amount; paintPage(ink, amount); page.needsUpdate = true }

    const fly = outCubic(at('arrow', p))
    if (fly >= .98 && landedAt < 0) landedAt = time
    if (at('arrow', p) < .9) landedAt = -1
    arrow.visible = at('arrow', p) > 0
    arrow.position.copy(TIP).addScaledVector(D, (1 - fly) * 20 + .2 * shake(hit, 24, 7)); arrow.position.y += (1 - fly) * 7
    streak.material.opacity = Math.sin(clamp01(at('arrow', p)) * Math.PI) * (1 - fly * .6)
    rings.forEach((m, k) => { m.position.y = .1 * shake(hit - (2 - k) * .08, 15, 6) })
    centre.position.y = -.04 * shake(hit, 22, 8)
    const blast = hit < 0 ? 1 : hit / .95
    wave.visible = specks.visible = blast < 1
    if (blast < 1) {
      wave.scale.setScalar(1 + outCubic(blast) * 8); wave.material.opacity = .5 * (1 - blast)
      specks.material.opacity = 1 - blast
      for (let i = 0; i < SPECKS; i++) { const s = S[i], j = i * 3; speckPos[j] = s.x * s.out * hit; speckPos[j + 1] = .4 + s.up * hit - 4.6 * hit * hit; speckPos[j + 2] = s.z * s.out * hit }
      speckGeo.attributes.position.needsUpdate = true
    }

    aim(p)
    zoneTags.forEach(({ el, where }) => place(el, where, smooth((p - 2.02) / .12) * (1 - smooth((p - 3.0) / .12))))
    place(winnerTag, winnerAt, smooth((p - 2.92) / .12) * (1 - smooth((p - 3.96) / .08)))
    reasonTags.forEach(({ el, t }, k) => { const w = at('wave', p, k); place(el, point.set(t.x, .1, t.z), smooth(w / .2) * (1 - smooth((w - 1.1) / .7))) })
    renderer.render(scene, camera)
  }

  function fit() {
    const w = stage.clientWidth, h = stage.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix()
  }

  // The scene is alive while you can see it: at full rate while you scroll or point, at half rate when you are still.
  let now = progress(), raf = 0, last = performance.now(), seen = false, onScreen = false, quiet = 0, skip = false
  const t0 = last
  fresh = now < 1 // opened in the middle of the story: nothing rains, everything is already where it belongs
  function frame() {
    raf = requestAnimationFrame(frame)
    const stamp = performance.now(), dt = Math.min(.1, (stamp - last) / 1000), time = (stamp - t0) / 1000, want = progress()
    const moving = Math.abs(want - now) > .0004 || Math.abs(lean.tx - lean.x) + Math.abs(lean.ty - lean.y) > .002 || (fresh && time < 3.2) || landedAt >= 0 && time - landedAt < 1.4
    quiet = moving ? 0 : quiet + dt
    if (quiet > .4 && (skip = !skip)) return // every other frame once things are still
    last = stamp
    now = Math.abs(want - now) > .0004 ? now + (want - now) * (1 - Math.exp(-dt * 7)) : want // the same glide at any refresh rate
    lean.x += (lean.tx - lean.x) * (1 - Math.exp(-dt * 3)); lean.y += (lean.ty - lean.y) * (1 - Math.exp(-dt * 3))
    draw(now, time); onFrame?.(now)
    if (!seen) { seen = true; stage.classList.add('live') }
  }
  const run = () => { cancelAnimationFrame(raf); if (onScreen && !document.hidden) { last = performance.now(); frame() } } // nothing runs once the story has scrolled away, or the tab is hidden
  addEventListener('resize', fit); fit()
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; run() }).observe(story)
  document.addEventListener('visibilitychange', run)
}
