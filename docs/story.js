// The landing page's story as numbers. One made-up search: 412 postings read, 374 set aside for five reasons, 38 scored
// at three depths, one resume tailored, one application sent. The 3D scene (scene.js) and the counters on the page both
// read from here, so what you see move and what you read change are the same thing, forwards and backwards.
// `p` is the scroll position through the story: 0 at the top of the first chapter, one unit per chapter.

export const N = 412
export const REASONS = [131, 118, 64, 41, 20] // the page lists them in this order
export const SCORES = [9, 8, 8, 7, 7, 7, 6, 6, 6, 6, 6, 6, 5, 5, 5, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2] // the 38 kept, after a full read
export const KEPT = SCORES.length
export const BOARDS = 9
export const CHANGED = 7 // lines changed on the tailored resume; the last one is the claim that waits for a yes

export const clamp01 = (v) => Math.min(1, Math.max(0, v))
export const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t) }
export const outCubic = (v) => 1 - Math.pow(1 - clamp01(v), 3)
export const mix = (a, b, t) => a + (b - a) * t
const span = ([from, len], p) => (p - from) / len

// When each beat happens: [start, length] in chapters.
export const T = {
  fetch: [.5, .45],        // the postings that were not there at load arrive, one job board after another
  wave: (k) => [1.12 + k * .14, .26], // each reason's postings sink in turn
  guess: [2.08, .26], script: [2.38, .26], full: [2.68, .26], // the three reads
  rise: [3.1, .28], write: [3.4, .4], fold: [3.9, .1],        // the resume stands up, is written, folds away
  centre: [3.98, .16],     // the posting you chose moves to the bullseye
  arrow: [4.18, .3],       // and your arrow lands on it
}
export const at = (name, p, k) => span(name === 'wave' ? T.wave(k) : T[name], p)

// A posting's score at each read: a keyword guess flatters it, the script check less so, the full read not at all.
export const scoreAt = (s, read) => Math.min(10, s + (read === 0 ? 2 : read === 1 ? 1 : 0))
const band = (s) => s >= 7 ? 0 : s >= 5 ? 1 : 2 // strong, worth a try, weak
const counts = (read) => SCORES.reduce((c, s) => { c[band(scoreAt(s, read))]++; return c }, [0, 0, 0])
export const READS = [counts(0), counts(1), counts(2)] // [strong, try, weak] after each read

// Everything the page counts, at one point of the story.
export function tally(p) {
  const fetched = Math.round(mix(N * .4, N, smooth(at('fetch', p))))
  const reasons = REASONS.map((n, k) => Math.round(n * smooth(at('wave', p, k))))
  const setAside = reasons.reduce((a, b) => a + b, 0)
  const g = smooth(at('guess', p)), s = smooth(at('script', p)), f = smooth(at('full', p))
  const read = f > 0 ? 3 : s > 0 ? 2 : g > 0 ? 1 : 0 // which read is under way or done
  const fit = [0, 1, 2].map((i) => Math.round(mix(mix(READS[0][i] * g, READS[1][i], s), READS[2][i], f)))
  const lines = Math.round(CHANGED * clamp01(at('write', p)))
  return { fetched, reasons, setAside, kept: N - setAside, read, strong: fit[0], worth: fit[1], weak: fit[2], lines, waiting: lines >= CHANGED ? 1 : 0, sent: at('arrow', p) >= .98 ? 1 : 0 }
}
