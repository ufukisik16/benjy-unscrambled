// The frontispiece, drawn as a block is cut: solid ink, with the light carved out of it.
// Everything is a filled shape with uneven edges. The fixed seed keeps every print the same.

const WIDTH = 600
const HEIGHT = 680
const HORIZON = 322

function carve() {
  let seed = 1928
  const layers = []

  function random() {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const waver = (amount) => (random() - 0.5) * 2 * amount
  const between = (low, high) => low + random() * (high - low)
  const at = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`
  const polygon = (points) => `M${points.map(at).join('L')}Z`

  const ink = (...shapes) => layers.push({ tone: 'ink', d: shapes.join('') })
  const light = (...shapes) => layers.push({ tone: 'light', d: shapes.join('') })
  /** Ink with a line of light cut around it, so that it stands clear of what is behind. */
  const standing = (width, ...shapes) =>
    layers.push({ tone: 'ink', d: shapes.join(''), clearing: width })

  /** One push of the gouge: it enters blunt, swells and runs out to a point. */
  function stroke(x1, y1, x2, y2, width, bend = 0) {
    const length = Math.hypot(x2 - x1, y2 - y1) || 1
    const across = [-(y2 - y1) / length, (x2 - x1) / length]
    const t = between(0.25, 0.45)
    const side = (offset) => [
      x1 + (x2 - x1) * t + across[0] * offset,
      y1 + (y2 - y1) * t + across[1] * offset,
    ]
    return `M${at([x1, y1])}Q${at(side(bend + width))} ${at([x2, y2])}Q${at(side(bend - width))} ${at([x1, y1])}Z`
  }

  /** Straight sides as a knife leaves them: many short facets, none quite true. */
  function rough(points, amount = 1.6, step = 26) {
    const edge = []
    points.forEach(([x, y], i) => {
      const [nextX, nextY] = points[(i + 1) % points.length]
      const facets = Math.max(1, Math.round(Math.hypot(nextX - x, nextY - y) / step))
      for (let f = 0; f < facets; f++) {
        const t = f / facets
        edge.push([x + (nextX - x) * t + waver(amount), y + (nextY - y) * t + waver(amount)])
      }
    })
    return polygon(edge)
  }

  /** A stem that thins along its length. */
  function stem(points, from, to) {
    const left = []
    const right = []
    points.forEach(([x, y], i) => {
      const [aheadX, aheadY] = points[Math.min(i + 1, points.length - 1)]
      const [behindX, behindY] = points[Math.max(i - 1, 0)]
      const length = Math.hypot(aheadX - behindX, aheadY - behindY) || 1
      const half = (from + ((to - from) * i) / (points.length - 1)) / 2 + waver(0.35)
      const acrossX = (-(aheadY - behindY) / length) * half
      const acrossY = ((aheadX - behindX) / length) * half
      left.push([x + acrossX, y + acrossY])
      right.unshift([x - acrossX, y - acrossY])
    })
    return polygon([...left, ...right])
  }

  function sky() {
    // Rows of cuts, close and wide near the ground, thin and sparse overhead.
    for (let y = 24; y < HORIZON; ) {
      const low = y / HORIZON
      const cuts = []
      for (let x = between(-60, 10); x < WIDTH - 20; ) {
        const length = between(60, 190)
        const from = Math.max(x, 16 + waver(3))
        const to = Math.min(x + length, WIDTH - 16 + waver(3))
        const slope = (across) => y + Math.sin(across / 120 + y / 60) * 7 * (1 - low)
        if (to - from > 40) {
          cuts.push(stroke(from, slope(from), to, slope(to), 2.4 + low * 6.4 + waver(0.8), waver(3)))
        }
        x += length * between(0.86, 1.02)
      }
      light(...cuts)
      y += 9.5 + low * 1.5 + waver(1)
    }
  }

  function pasture() {
    light(rough([[15, HORIZON], [150, HORIZON - 9], [330, HORIZON + 3], [585, HORIZON - 12], [585, 470], [15, 470]], 1.5))
    // A line of far trees.
    const crowns = []
    for (let x = 16; x < 584; x += between(9, 19)) {
      crowns.push([x, HORIZON - 5 - between(3, 13) - (x > 450 ? (x - 450) / 9 : 0)])
    }
    ink(polygon([[16, HORIZON + 3], ...crowns, [584, HORIZON - 22], [584, HORIZON - 3], [330, HORIZON + 8]]))
    // Furrows and grass, heavier as they come nearer.
    for (let y = HORIZON + 14; y < 470; y += 8 + (y - HORIZON) / 22) {
      const near = (y - HORIZON) / 150
      const cuts = []
      for (let x = between(10, 40); x < 575; ) {
        const length = between(24, 90) * (0.7 + near)
        const to = Math.min(x + length, 585)
        cuts.push(stroke(x, y + waver(1.5), to, y + waver(3), 1.6 + near * 5.5, waver(3)))
        x += length + between(4, 34) * (1.1 - near * 0.7)
      }
      ink(...cuts)
    }
    // The near ground is solid ink with blades of light.
    ink(rough([[14, 440], [160, 432], [340, 436], [586, 430], [586, 667], [14, 667]], 4))
    const blades = []
    for (let y = 448; y < 662; y += 13) {
      for (let x = between(18, 34); x < 580; x += between(11, 24)) {
        const height = between(12, 26)
        blades.push(stroke(x, y + height / 2, x + waver(7), y - height / 2, between(1.4, 3.2), waver(3)))
      }
    }
    light(...blades)
  }

  function tree() {
    // Its own seed, chosen for a well-shaped tree that stays inside the frame.
    seed = 4
    const limbs = []
    const grow = (x, y, angle, length, width, depth) => {
      const points = [[x, y]]
      const joints = 3
      let turn = angle
      for (let i = 0; i < joints; i++) {
        turn += waver(0.2)
        x += (Math.cos(turn) * length) / joints
        y += (Math.sin(turn) * length) / joints
        points.push([x, y])
      }
      limbs.push(stem(points, width, width * 0.6))
      if (depth === 0) return
      const forks = depth > 3 ? 2 : depth > 1 ? between(2, 3.2) | 0 : 2
      for (let i = 0; i < forks; i++) {
        const spread = forks === 1 ? 0 : (i / (forks - 1) - 0.5) * between(0.7, 1.15)
        // Limbs lift again towards the light, as a tree's do.
        const lift = (-Math.PI / 2 - turn) * 0.2
        grow(x, y, turn + spread + lift, length * between(0.7, 0.86), width * 0.6, depth - 1)
      }
    }
    grow(178, HORIZON + 22, -Math.PI / 2 - 0.05, 84, 25, 5)
    standing(5, ...limbs)
    ink(polygon([[154, 352], [166, 336], [168, 312], [188, 312], [191, 334], [206, 353], [186, 346], [176, 354], [168, 347]]))
    light(
      stroke(173, 341, 172, 272, 2.8, 2),
      stroke(181, 332, 179, 292, 2, -1),
      stroke(177, 288, 175, 266, 1.6, 1),
    )
  }

  function flag() {
    standing(5, stem([[362, 418], [363, 370], [361.5, 300], [363, 222]], 5.6, 3.8))
    standing(5, polygon([[364, 221], [381, 226], [399, 221], [418, 226], [416, 239], [419, 253], [400, 249], [382, 255], [364, 251]]))
    light(stroke(371, 233, 411, 231, 2.4, 3), stroke(370, 245, 409, 243, 2.2, -3))
  }

  /** A paling: a light board with an inked edge and the grain running up it. */
  function paling(x, top, width, lean = 0, foot = 668, broken = false) {
    const right = x + width
    const head = broken
      ? [[x + lean, top + 16], [x + 9 + lean, top - 8], [x + 15 + lean, top + 9], [x + 24 + lean, top - 22], [x + 31 + lean, top + 4], [right + lean, top - 5]]
      : [[x + lean, top + 24 + waver(4)], [x + width * between(0.42, 0.58) + lean, top], [right + lean, top + 22 + waver(4)]]
    const outline = (grow) =>
      rough([[x - grow, foot], ...head.map(([px, py], i) => [px + (i / (head.length - 1) - 0.5) * 2 * grow, py - grow]), [right + grow, foot]], 1.3, 34)
    ink(outline(5))
    light(outline(0))
    const grain = [stroke(right - 3, foot, right - 4 + lean, top + 30, 5.5, -2)]
    for (let i = 0; i < 4; i++) {
      const line = x + 7 + (i * (width - 16)) / 3 + waver(2)
      for (let y = foot - between(0, 40); y > top + 46; ) {
        const length = between(34, 110)
        const end = Math.max(y - length, top + 30)
        const slide = (h) => (lean * (foot - h)) / (foot - top)
        grain.push(stroke(line + slide(y), y, line + slide(end) + waver(1.5), end, between(1, 2.5), waver(2)))
        y -= length + between(8, 46)
      }
    }
    ink(...grain)
  }

  function rail(from, to, y, brokenAt) {
    const end = (x, away) => [[x, y - 9], [x + away * 13, y - 3], [x + away * 5, y + 2], [x + away * 19, y + 8], [x, y + 11]]
    const points =
      brokenAt === 'right'
        ? [[from, y - 9], ...end(to, 1), [from, y + 11]]
        : brokenAt === 'left'
          ? [[to, y - 9], ...end(from, -1), [to, y + 11]]
          : [[from, y - 9], [to, y - 10], [to, y + 10], [from, y + 11]]
    standing(0, rough(points.map(([px, py]) => [px, py < y ? py - 5 : py + 5]), 1.2, 40))
    light(rough(points, 1.2, 40))
    const grain = []
    for (let x = from + 6; x < to - 20; x += between(26, 60)) {
      grain.push(stroke(x, y + waver(5), Math.min(x + between(30, 70), to - 4), y + waver(5), 1.8, waver(1)))
    }
    ink(...grain, stroke(from, y + 9, to, y + 9, 3, 0))
  }

  function fence() {
    rail(16, 584, 470)
    rail(16, 346, 566, 'right')
    rail(424, 584, 566, 'left')
    // Two palings are out. One left its stump, and its nail is still in the rail.
    const tops = [398, 389, 401, 392, 404, 394]
    tops.forEach((top, i) => paling(20 + i * 50 + waver(2), top, 37 + waver(3), waver(3)))
    paling(330, 612, 36, 2, 668, true)
    paling(438, 400, 37, 13)
    paling(493, 391, 38, 2)
    paling(543, 402, 37, -2)
    nails()
  }

  function nails() {
    const heads = []
    for (const x of [38, 88, 139, 189, 238, 289, 512, 561]) {
      const y = 470 + waver(3)
      heads.push(rough([[x - 4, y - 3], [x + 3, y - 4], [x + 4, y + 3], [x - 3, y + 4]], 0.8))
    }
    ink(...heads)
    // The nail that Benjy snags on.
    standing(
      6,
      stem([[388, 473], [401, 465], [411, 455], [415, 441], [412, 424], [408, 412]], 5, 8),
      polygon([[394, 414], [397, 406], [416, 399], [423, 404], [419, 410], [400, 417]]),
    )
  }

  const curve = (points) => {
    // Catmull-Rom, so a vine passes through every point given.
    const path = []
    for (let i = 0; i < points.length - 1; i++) {
      const [a, b, c, d] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]]
      for (let s = 0; s < 9; s++) {
        const t = s / 9
        path.push(
          [0, 1].map(
            (k) =>
              0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3),
          ),
        )
      }
    }
    return [...path, points.at(-1)]
  }

  /** A tendril that winds in on itself from the point (x, y). */
  function curl(x, y, size, angle, hand) {
    const path = []
    const middle = [x + Math.cos(angle) * size, y + Math.sin(angle) * size]
    for (let i = 0; i <= 30; i++) {
      const t = i / 30
      const reach = size * (1 - t * 0.82)
      const turn = angle + Math.PI + hand * t * 8.6
      path.push([middle[0] + Math.cos(turn) * reach, middle[1] + Math.sin(turn) * reach * 0.9])
    }
    return stem(path, 4.6, 2.4)
  }

  function leaf(x, y, length, angle) {
    const along = (t, off) => [
      x + Math.cos(angle) * length * t - Math.sin(angle) * off,
      y + Math.sin(angle) * length * t + Math.cos(angle) * off,
    ]
    const wide = length * 0.27
    standing(4, polygon([along(0, 0), along(0.25, wide * 0.8), along(0.5, wide), along(0.78, wide * 0.55), along(1, 0), along(0.74, -wide * 0.6), along(0.46, -wide), along(0.2, -wide * 0.7)]))
    light(stroke(...along(0.14, 0), ...along(0.88, 0), 2, 0.6), stroke(...along(0.35, wide * 0.2), ...along(0.55, wide * 0.75), 1.6), stroke(...along(0.35, -wide * 0.2), ...along(0.55, -wide * 0.75), 1.6))
  }

  function flower(x, y, size, turn) {
    const petals = []
    const veins = []
    for (let i = 0; i < 5; i++) {
      const angle = turn + (i * Math.PI * 2) / 5 + waver(0.12)
      const reach = size * between(0.9, 1.12)
      const point = (t, off) => [x + Math.cos(angle + off) * reach * t, y + Math.sin(angle + off) * reach * t]
      petals.push([point(0.12, -0.6), point(0.6, -0.52), point(0.94, -0.36), point(0.9, -0.06), point(1.04, 0.2), point(0.72, 0.5), point(0.14, 0.6)])
      veins.push(stroke(...point(0.26, 0), ...point(0.76, waver(0.12)), size * 0.09), stroke(...point(0.34, 0.26), ...point(0.62, 0.3), size * 0.06))
    }
    const swell = (grow) => petals.map((petal) => polygon(petal.map(([px, py]) => {
      const length = Math.hypot(px - x, py - y) || 1
      return [px + ((px - x) / length) * grow, py + ((py - y) / length) * grow]
    })))
    layers.push({ tone: 'light', d: swell(0).join(''), edge: 7 })
    ink(...veins, rough([[x - size * 0.17, y - 2], [x, y - size * 0.18], [x + size * 0.18, y], [x + 1, y + size * 0.17]], 1.2, 6))
  }

  function vines() {
    const left = [[58, 657], [46, 610], [84, 560], [122, 520], [104, 462], [66, 424], [84, 372]]
    const across = [[126, 657], [160, 620], [206, 590], [236, 540], [212, 486], [240, 440], [280, 420]]
    const right = [[546, 657], [566, 612], [538, 560], [500, 530], [512, 470], [552, 430], [540, 376]]
    standing(
      5,
      ...[left, across, right].map((points) => stem(curve(points), 7.5, 3.4)),
      curl(84, 372, 17, -0.5, 1),
      curl(118, 505, 21, 0.1, 1),
      curl(52, 634, 11, 2.9, 1),
      curl(280, 420, 18, -0.4, -1),
      curl(228, 556, 20, 0.5, 1),
      curl(172, 612, 17, -2.2, 1),
      curl(540, 376, 17, -2.5, -1),
      curl(502, 520, 19, 2.6, 1),
      curl(552, 632, 13, -0.4, -1),
    )
    leaf(70, 577, 34, -2.6)
    leaf(100, 545, 30, 1)
    leaf(98, 452, 34, -0.3)
    leaf(66, 428, 30, -2.9)
    leaf(150, 628, 30, 0.5)
    leaf(236, 530, 34, 0)
    leaf(214, 480, 32, -2.8)
    leaf(244, 436, 30, 1.2)
    leaf(552, 572, 34, 2.6)
    leaf(506, 500, 32, -0.5)
    leaf(550, 432, 32, 2.8)
    leaf(556, 632, 28, 2.6)
    flower(54, 490, 26, 0.4)
    flower(150, 566, 30, 1.1)
    flower(196, 440, 25, 0.2)
    flower(270, 612, 28, 0.9)
    flower(544, 500, 27, 0.7)
    flower(480, 600, 27, 0.1)
    flower(100, 632, 22, 0.8)
  }

  function grass() {
    const tufts = []
    for (let x = 16; x < 584; x += between(5, 10)) {
      tufts.push([x, 668 - between(4, 15)], [x + 3, 662])
    }
    ink(polygon([[14, 669], ...tufts, [586, 669]]))
    const blades = []
    for (let x = 22; x < 580; x += between(12, 26)) {
      blades.push(stroke(x, 668, x + waver(9), between(636, 652), 2.6, waver(4)))
    }
    standing(0, ...blades)
  }

  ink(rough([[9, 10], [591, 8], [593, 671], [8, 672]], 2.2, 34))
  sky()
  pasture()
  tree()
  flag()
  fence()
  vines()
  grass()
  return layers
}

const LAYERS = carve()

export default function Woodcut() {
  return (
    <svg
      className="woodcut"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label="Woodcut: a paling fence with a gap in it and a bent nail, flowers curling up the boards, and beyond it a pasture, a small flag and a bare tree"
    >
      {LAYERS.map(({ tone, d, clearing, edge }, i) => (
        <path
          key={i}
          d={d}
          className={edge ? 'cut-light edged' : clearing ? 'cut-ink cleared' : `cut-${tone}`}
          strokeWidth={edge ?? (clearing ? clearing * 2 : undefined)}
        />
      ))}
    </svg>
  )
}
