// The landing page's one scene: a target laid flat on the page's own ground. Postings land on it, most sink and leave
// a mark, the rest slide to their honest distance from the centre, the best one raises a resume page that is written
// line by line, then moves to the bullseye, and your own arrow lands on it: the Jhunt mark. The scroll drives all of it,
// and docs/story.js says when each beat happens, so the counters on the page can never disagree with the picture.
import * as THREE from './vendor/three/three.module.min.js'
import { N, REASONS, SCORES, KEPT, CHANGED, T, at, scoreAt, tally, smooth, outCubic, mix } from './story.js'

const C = { neutral: 0xAAB4C8, ink: 0x56627F, guess: 0x7E8AA3, strong: 0x0E8F6E, try: 0xC4861C, weak: 0xC9566E, accent: 0x2447F9, band: 0xF3F6FA, mark: 0xBCC6D8 }
const REASON_LABELS = ['Location excludes you', 'Title not a match', 'A level you did not ask for', 'Office or hybrid', 'Pays under your floor']
const ZONES = [['7 and up', 2.75], ['5 or 6', 4.45], ['Weak fit', 6.3]]
const WINNER = 'Senior Backend Engineer, Payments'

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
// how far from the centre a score sits: the zones lie between the ring bands
const RADIUS = [[10, 1.0], [9, 1.2], [8, 2.5], [7, 3.0], [6, 4.15], [5, 4.8], [4, 5.9], [3, 6.5], [2, 7.2], [0, 7.6]]
function radiusFor(score) { for (let i = 1; i < RADIUS.length; i++) if (score >= RADIUS[i][0]) { const [s1, r1] = RADIUS[i - 1], [s0, r0] = RADIUS[i]; return mix(r0, r1, (score - s0) / (s1 - s0)) } return 7.6 }

// A ring band with soft shoulders, turned on a lathe. Outer wall first, so the faces look outward and up.
function band(inner, outer, height) {
  const b = .05, pts = [[outer, 0], [outer, height - b], [outer - b, height], [inner + b, height], [inner, height - b], [inner, 0]].map(([r, y]) => new THREE.Vector2(r, y))
  return new THREE.LatheGeometry(pts, 128)
}

// The resume page. Bars stand for lines. `written` of the seven changed lines are shown in colour: blue for a change,
// amber for the one claim that waits for a yes, which is written last.
const PAGE = [[[400, 1], [330, 2]], [[250], [390, 3], [410], [300, 7], [240], [380, 4], [350]], [[280, 5], [360], [200, 6]], [[300], [180]]]
function paintPage(g, written) {
  const bar = (x, y, w, h, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill() }
  g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 512, 724)
  bar(156, 44, 200, 20, '#14213D'); bar(196, 76, 120, 9, '#9AA6BC'); bar(126, 94, 260, 7, '#C3CBDA')
  let y = 134
  for (const lines of PAGE) {
    bar(40, y, 150, 11, '#14213D'); g.fillStyle = '#14213D'; g.fillRect(40, y + 18, 432, 2); y += 36
    for (const [w, order] of lines) {
      const on = order && order <= written, ask = order === CHANGED
      if (on) { g.fillStyle = ask ? 'rgba(196, 134, 28, .22)' : 'rgba(36, 71, 249, .16)'; g.beginPath(); g.roundRect(32, y - 6, 448, 20, 6); g.fill() }
      bar(52, y, w, 8, on ? (ask ? '#B67A12' : '#2447F9') : '#B4BDCD'); y += 22
    }
    y += 14
  }
}

export function start({ canvas, stage, story, labels, progress, onFrame }) {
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
  const rings = [[5.0, 5.5], [3.3, 3.8], [1.6, 2.1]].map(([a, b]) => { const m = new THREE.Mesh(band(a, b, .16), clay); m.castShadow = m.receiveShadow = true; scene.add(m); return m })
  const blue = new THREE.MeshStandardMaterial({ color: C.accent, roughness: .5 })
  const centre = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, .22, 64), blue); centre.position.y = .11; centre.castShadow = centre.receiveShadow = true; scene.add(centre)

  // ---- the postings. Two in five are there when the page opens; the rest arrive as you scroll, one job board after another.
  const rand = rng(11), P = [], kinds = REASONS.flatMap((n, k) => Array(n).fill(k))
  for (let i = 0; i < N; i++) {
    const kept = i < KEPT, th = i === 0 ? .9 : rand() * Math.PI * 2, r0 = 1.1 + Math.sqrt(rand()) * 6.6, late = i > 0 && rand() > .4
    const t = { kept, th, r0, x: Math.cos(th) * r0, z: Math.sin(th) * r0, delay: .15 + rand() * 1.9, late, landP: T.fetch[0] + Math.floor(rand() * 9) / 9 * T.fetch[1] * .82 + rand() * .03, kind: kept ? -1 : kinds[i - KEPT], lag: th / (Math.PI * 2) * .07 }
    if (kept) { const s = SCORES[i], j = i === 0 ? 0 : (rand() - .5) * .34; Object.assign(t, { rG: radiusFor(scoreAt(s, 0)) + j, rS: radiusFor(scoreAt(s, 1)) + j, rT: radiusFor(s) + j, tone: new THREE.Color(s >= 7 ? C.strong : s >= 5 ? C.try : C.weak) }) }
    P.push(t)
  }
  const pucks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.15, .15, .09, 18), new THREE.MeshStandardMaterial({ roughness: .55 }), N)
  pucks.castShadow = true; scene.add(pucks)
  const marks = new THREE.InstancedMesh(new THREE.CircleGeometry(.15, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.mark, depthWrite: false }), N)
  scene.add(marks)
  const neutral = new THREE.Color(C.neutral), inked = new THREE.Color(C.ink), guess = new THREE.Color(C.guess), tint = new THREE.Color()
  for (let i = 0; i < N; i++) pucks.setColorAt(i, neutral)

  // ---- the resume page: it lies on the posting, hinges upright, and is written a line at a time
  const paper = document.createElement('canvas'); paper.width = 512; paper.height = 724
  const ink = paper.getContext('2d'), page = new THREE.CanvasTexture(paper); page.colorSpace = THREE.SRGBColorSpace; page.anisotropy = 4
  let written = -1
  const hinge = new THREE.Group(); hinge.position.set(.72, .03, .5); hinge.rotation.y = .24
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.4).translate(0, 1.2, 0), new THREE.MeshBasicMaterial({ map: page, side: THREE.DoubleSide }))
  sheet.castShadow = true; hinge.add(sheet); hinge.visible = false; scene.add(hinge)

  // ---- your arrow
  const arrow = new THREE.Group(), L = 9.4, D = new THREE.Vector3(1, 0, -1).normalize(), TIP = new THREE.Vector3(.3, .44, -.3)
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(L, .24, .3), blue); shaft.rotation.y = Math.PI / 4; shaft.position.copy(D).multiplyScalar(L / 2)
  const barbA = new THREE.Mesh(new THREE.BoxGeometry(1.9, .24, .3), blue); barbA.position.set(.95, 0, 0)
  const barbB = new THREE.Mesh(new THREE.BoxGeometry(.3, .24, 1.9), blue); barbB.position.set(0, 0, -.95)
  for (const m of [shaft, barbA, barbB]) { m.castShadow = true; arrow.add(m) }
  arrow.visible = false; scene.add(arrow)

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
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), dummy = new THREE.Object3D(), winnerAt = new THREE.Vector3(), home = new THREE.Vector3(0, .27, 0)
  function aim(p) {
    let i = 0; while (i < KEYS.length - 2 && p > KEYS[i + 1].t) i++
    const a = KEYS[i], b = KEYS[i + 1], f = smooth((p - a.t) / (b.t - a.t)), back = Math.max(1, mix(a.fit, b.fit, f) / camera.aspect)
    look.lerpVectors(a.l, b.l, f); pos.lerpVectors(a.p, b.p, f).sub(look).multiplyScalar(back).add(look)
    camera.position.copy(pos); camera.lookAt(look)
    const w = stage.clientWidth, h = stage.clientHeight
    small() ? camera.setViewOffset(w, h, 0, h * .2, w, h) : camera.setViewOffset(w, h, -w * .17, 0, w, h) // keep the scene clear of the words
  }

  // The landing: for a little over a second after the arrow arrives, everything near it answers.
  let landedAt = -1, fresh = true
  const shake = (u, rate, decay) => u < 0 ? 0 : Math.exp(-decay * u) * Math.sin(rate * u)

  function draw(p, time) {
    const hit = landedAt < 0 ? -1 : time - landedAt
    for (let i = 0; i < N; i++) {
      const t = P[i], land = t.late ? outCubic((p - t.landP) / .06) : fresh ? outCubic((time - t.delay) / .8) : 1
      let x = t.x, z = t.z, y = .045 + (1 - land) * (t.late ? 4 : 7), s = land <= 0 ? 0 : 1, mark = 0
      if (t.kept) {
        const q = p - t.lag, a = outCubic(at('guess', q)), b = outCubic(at('script', q)), c = outCubic(at('full', q)), r = mix(mix(mix(t.r0, t.rG, a), t.rS, b), t.rT, c)
        x = Math.cos(t.th) * r; z = Math.sin(t.th) * r; s *= 1 + .6 * a
        pucks.setColorAt(i, tint.copy(neutral).lerp(guess, a).lerp(t.tone, c * .75 + b * .25))
        if (i === 0) { // the one you choose: it grows, then moves to the bullseye
          const m = smooth(at('centre', p)); s *= 1 + .7 * smooth(at('rise', p))
          x = mix(x, home.x, m); z = mix(z, home.z, m); y = mix(y, home.y, m) + Math.sin(m * Math.PI) * .7
          winnerAt.set(x, y, z)
        } else if (hit >= 0 && r < 4) y += .16 * Math.abs(shake(hit - r * .05, 13, 5))
      } else {
        const e = smooth(at('wave', p, t.kind)); s *= 1 - e; y -= .05 * e; mark = e * (1 + .28 * Math.sin(e * Math.PI))
        pucks.setColorAt(i, tint.copy(neutral).lerp(inked, smooth(e / .3) * (1 - e)))
      }
      dummy.position.set(x, y, z); dummy.scale.setScalar(Math.max(s, .0001)); dummy.updateMatrix(); pucks.setMatrixAt(i, dummy.matrix)
      dummy.position.set(t.x, .004, t.z); dummy.scale.setScalar(Math.max(mark, .0001)); dummy.updateMatrix(); marks.setMatrixAt(i, dummy.matrix)
    }
    pucks.instanceMatrix.needsUpdate = marks.instanceMatrix.needsUpdate = pucks.instanceColor.needsUpdate = true

    const up = outCubic(at('rise', p)), away = smooth(at('fold', p)), lines = tally(p).lines
    hinge.visible = up > .002 && away < .998
    sheet.rotation.x = mix(-Math.PI / 2, -.1, up * (1 - away)); hinge.scale.setScalar(Math.max(mix(.3, 1, up) * (1 - away), .001))
    if (hinge.visible && lines !== written) { written = lines; paintPage(ink, lines); page.needsUpdate = true }

    const fly = outCubic(at('arrow', p))
    if (fly >= .98 && landedAt < 0) landedAt = time
    if (at('arrow', p) < .9) landedAt = -1
    arrow.visible = at('arrow', p) > 0
    arrow.position.copy(TIP).addScaledVector(D, (1 - fly) * 20 + .2 * shake(hit, 24, 7)); arrow.position.y += (1 - fly) * 7
    rings.forEach((m, k) => { m.position.y = .1 * shake(hit - (2 - k) * .08, 15, 6) })
    centre.position.y = .11 - .04 * shake(hit, 22, 8)

    aim(p)
    zoneTags.forEach(({ el, where }) => place(el, where, smooth((p - 2.02) / .12) * (1 - smooth((p - 3.0) / .12))))
    place(winnerTag, winnerAt, smooth((p - 2.92) / .12) * (1 - smooth((p - 3.96) / .08)))
    reasonTags.forEach(({ el, t }, k) => { const w = at('wave', p, k); place(el, point.set(t.x, .1, t.z), smooth(w / .2) * (1 - smooth((w - 1.1) / .7))) })
    renderer.render(scene, camera)
    return hit >= 0 && hit < 1.4 // still settling
  }

  function fit() {
    const w = stage.clientWidth, h = stage.clientHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true
  }

  // Draws only while something is changing: postings landing, the scroll moving, the view easing after it, or the landing settling.
  let dirty = true, now = progress(), raf = 0, last = performance.now(), seen = false, onScreen = false
  const t0 = last
  fresh = now < 1 // opened in the middle of the story: nothing rains, everything is already where it belongs
  function frame() {
    raf = requestAnimationFrame(frame)
    const stamp = performance.now(), dt = Math.min(.1, (stamp - last) / 1000), time = (stamp - t0) / 1000, want = progress(); last = stamp
    if (Math.abs(want - now) > .0004) { now += (want - now) * (1 - Math.exp(-dt * 7)); dirty = true } else if (now !== want) { now = want; dirty = true } // the same glide at any refresh rate
    if (!dirty && !(fresh && time < 3.2)) return
    dirty = draw(now, time); onFrame?.(now)
    if (!seen) { seen = true; stage.classList.add('live') }
  }
  const run = () => { cancelAnimationFrame(raf); if (onScreen && !document.hidden) { dirty = true; last = performance.now(); frame() } } // nothing runs once the story has scrolled away, or the tab is hidden
  addEventListener('resize', fit); fit()
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; run() }).observe(story)
  document.addEventListener('visibilitychange', run)
}
