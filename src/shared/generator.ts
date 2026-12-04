import {
  countUsedPieces,
  DELTA,
  DIR_ORDER,
  GRID_SIZE,
  isInside,
  keyOf,
  OPPOSITE,
  simulate,
  totalPieceCount,
} from './sim.ts'
import type {
  Coord,
  DepotSpec,
  Dir,
  ObstacleKind,
  ObstacleSpec,
  PieceCounts,
  PieceKind,
  PlacedPiece,
  PuzzleDef,
  StationSpec,
} from './types.ts'

export interface GeneratedPuzzleBundle {
  puzzle: PuzzleDef
  optimalRoute: PlacedPiece[]
}

const PREFIXES = [
  'HUDSON',
  'CANAL',
  'FULTON',
  'MIDTOWN',
  'ASTORIA',
  'SOHO',
  'HARLEM',
  'QUEENS',
  'BATTERY',
  'CHELSEA',
  'TRIBECA',
  'BOWERY',
  'DELANCEY',
  'HERALD',
  'UNION',
  'CHAMBERS',
  'SPRING',
  'HOUSTON',
  'BLEECKER',
  'BROADWAY',
  'NASSAU',
  'RIVINGTON',
  'CORTLANDT',
  'LEXINGTON',
] as const

const SUFFIXES = [
  'SWITCH',
  'CROSSING',
  'JUNCTION',
  'BYPASS',
  'CORRIDOR',
  'MERGE',
  'WEAVE',
  'EXPRESS',
  'LOOP',
  'CHOKEPOINT',
  'GATE',
  'BRANCH',
  'BRIDGE',
  'SPUR',
  'HUB',
  'SPLIT',
] as const

export function hashSeed(input: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function randInt(rng: () => number, min: number, maxInclusive: number): number {
  return min + Math.floor(rng() * (maxInclusive - min + 1))
}

function pick<T>(rng: () => number, arr: readonly T[]): T | undefined {
  if (arr.length === 0) return undefined
  return arr[Math.floor(rng() * arr.length)]
}

function classifyConns(conns: readonly Dir[]): {
  kind: PieceKind
  rot: 0 | 1 | 2 | 3
} {
  if (conns.length >= 4) return {kind: 'cross', rot: 0}
  if (conns.length === 3) {
    if (!conns.includes('W')) return {kind: 'switch', rot: 0}
    if (!conns.includes('N')) return {kind: 'switch', rot: 1}
    if (!conns.includes('E')) return {kind: 'switch', rot: 2}
    return {kind: 'switch', rot: 3}
  }
  const d0 = conns[0]
  const d1 = conns[1]
  if (d0 && d1 && d0 === OPPOSITE[d1]) {
    return {kind: 'straight', rot: conns.includes('N') ? 0 : 1}
  }
  if (conns.includes('N') && conns.includes('E')) return {kind: 'curve', rot: 0}
  if (conns.includes('E') && conns.includes('S')) return {kind: 'curve', rot: 1}
  if (conns.includes('S') && conns.includes('W')) return {kind: 'curve', rot: 2}
  return {kind: 'curve', rot: 3}
}

interface PathCandidate {
  cells: string[]
  needs: Map<string, Set<Dir>>
}

function shortestDistance(puzzle: PuzzleDef, idx: 0 | 1): number {
  const obs = new Set(puzzle.obstacles.map(o => keyOf(o.r, o.c)))
  const depots = new Set(puzzle.depots.map(d => keyOf(d.r, d.c)))
  const stations = new Set(puzzle.stations.map(s => keyOf(s.r, s.c)))
  const depot = puzzle.depots[idx]
  const stationK = keyOf(puzzle.stations[idx].r, puzzle.stations[idx].c)

  const sr = depot.r + DELTA[depot.dir].r
  const sc = depot.c + DELTA[depot.dir].c
  if (!isInside(sr, sc)) return Infinity
  const sk = keyOf(sr, sc)
  if (obs.has(sk) || depots.has(sk) || stations.has(sk)) return Infinity

  const queue: Array<{r: number; c: number; dist: number}> = [
    {r: sr, c: sc, dist: 1},
  ]
  const visited = new Set<string>([sk])

  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]
    if (!cur) break
    for (const d of DIR_ORDER) {
      const nr = cur.r + DELTA[d].r
      const nc = cur.c + DELTA[d].c
      if (!isInside(nr, nc)) continue
      const nk = keyOf(nr, nc)
      if (nk === stationK) return cur.dist
      if (obs.has(nk) || depots.has(nk) || stations.has(nk)) continue
      if (visited.has(nk)) continue
      visited.add(nk)
      queue.push({r: nr, c: nc, dist: cur.dist + 1})
    }
  }
  return Infinity
}

function findSimplePaths(
  puzzle: PuzzleDef,
  idx: 0 | 1,
  maxLen: number,
  maxCount: number,
): PathCandidate[] {
  const obs = new Set(puzzle.obstacles.map(o => keyOf(o.r, o.c)))
  const depots = new Set(puzzle.depots.map(d => keyOf(d.r, d.c)))
  const stations = new Set(puzzle.stations.map(s => keyOf(s.r, s.c)))
  const depot = puzzle.depots[idx]
  const station = puzzle.stations[idx]
  const stationK = keyOf(station.r, station.c)

  const out: PathCandidate[] = []

  // Iterative deepening by length so we always collect the shortest paths first
  for (let limit = 1; limit <= maxLen && out.length < maxCount; limit++) {
    const dfs = (
      r: number,
      c: number,
      inDir: Dir,
      cells: string[],
      needs: Map<string, Set<Dir>>,
      visited: Set<string>,
    ): void => {
      if (out.length >= maxCount) return
      const remainingSteps = limit - cells.length
      const manhattan = Math.abs(station.r - r) + Math.abs(station.c - c)
      if (manhattan - 1 > remainingSteps) return

      const nr = r + DELTA[inDir].r
      const nc = c + DELTA[inDir].c
      if (!isInside(nr, nc)) return
      const nk = keyOf(nr, nc)

      if (nk === stationK) {
        if (cells.length === limit) {
          const cloned = new Map<string, Set<Dir>>()
          for (const [k, v] of needs) cloned.set(k, new Set(v))
          out.push({cells: [...cells], needs: cloned})
        }
        return
      }

      if (cells.length >= limit) return
      if (
        obs.has(nk) ||
        depots.has(nk) ||
        stations.has(nk) ||
        visited.has(nk)
      ) {
        return
      }

      visited.add(nk)
      cells.push(nk)
      const enteredFrom = OPPOSITE[inDir]
      for (const nd of DIR_ORDER) {
        if (nd === enteredFrom) continue
        needs.set(nk, new Set([enteredFrom, nd]))
        dfs(nr, nc, nd, cells, needs, visited)
        if (out.length >= maxCount) break
      }
      needs.delete(nk)
      cells.pop()
      visited.delete(nk)
    }

    dfs(depot.r, depot.c, depot.dir, [], new Map(), new Set())
  }

  return out
}

function solveOptimalRoute(puzzle: PuzzleDef): {
  optimalTiles: number
  optimalTicks: number
  optimalRoute: PlacedPiece[]
} | null {
  const minA = shortestDistance(puzzle, 0)
  const minB = shortestDistance(puzzle, 1)
  if (!Number.isFinite(minA) || !Number.isFinite(minB)) return null
  if (minA > 11 || minB > 11) return null

  const maxPathLen = Math.min(12, Math.max(minA, minB) + 4)
  const pathsA = findSimplePaths(puzzle, 0, maxPathLen, 160)
  const pathsB = findSimplePaths(puzzle, 1, maxPathLen, 160)
  if (pathsA.length === 0 || pathsB.length === 0) return null

  let bestTiles = 15
  let bestTicks = Infinity
  let bestPieces: PlacedPiece[] | null = null

  // Generous temporary supply for exact solver evaluation
  const solvePuzzle: PuzzleDef = {
    ...puzzle,
    optimalTiles: 36,
    optimalTicks: 30,
    supply: {straight: 36, curve: 36, switch: 36, cross: 36},
  }

  for (const pa of pathsA) {
    if (pa.cells.length > bestTiles) break
    for (const pb of pathsB) {
      if (pb.cells.length > bestTiles) break

      const union = new Set<string>(pa.cells)
      for (const c of pb.cells) union.add(c)
      const unionSize = union.size
      if (unionSize > bestTiles) continue

      const minPossibleTicks = Math.max(pa.cells.length, pb.cells.length) + 1
      if (unionSize === bestTiles && minPossibleTicks >= bestTicks) continue

      const pieces: PlacedPiece[] = []
      let valid = true
      for (const k of union) {
        const set = new Set<Dir>()
        const na = pa.needs.get(k)
        const nb = pb.needs.get(k)
        if (na) for (const d of na) set.add(d)
        if (nb) for (const d of nb) set.add(d)
        const conns = DIR_ORDER.filter(d => set.has(d))
        if (conns.length < 2) {
          valid = false
          break
        }
        const [rStr, cStr] = k.split(',')
        const r = Number(rStr)
        const c = Number(cStr)
        const {kind, rot} = classifyConns(conns)
        pieces.push({r, c, kind, rot})
      }
      if (!valid) continue

      const sim = simulate(solvePuzzle, {pieces})
      if (sim.status !== 'WIN') continue

      if (
        sim.tileCount < bestTiles ||
        (sim.tileCount === bestTiles && sim.ticks < bestTicks)
      ) {
        bestTiles = sim.tileCount
        bestTicks = sim.ticks
        bestPieces = pieces
      }
    }
  }

  if (!bestPieces) return null
  return {
    optimalTiles: bestTiles,
    optimalTicks: bestTicks,
    optimalRoute: bestPieces,
  }
}

function validInwardDirs(r: number, c: number): Dir[] {
  return DIR_ORDER.filter(d => isInside(r + DELTA[d].r, c + DELTA[d].c))
}

function buildCandidateGeometry(rng: () => number): {
  depots: [DepotSpec, DepotSpec]
  stations: [StationSpec, StationSpec]
  obstacles: ObstacleSpec[]
} | null {
  const archetype = randInt(rng, 0, 3)
  const occupied = new Set<string>()
  const reserve = (r: number, c: number) => occupied.add(keyOf(r, c))

  let depots: [DepotSpec, DepotSpec]
  let stations: [StationSpec, StationSpec]
  const obstacles: ObstacleSpec[] = []

  if (archetype === 0) {
    // Vertical or horizontal river/park barrier with 1-2 narrow gates
    const vertical = rng() < 0.5
    const barrierIdx = randInt(rng, 2, 3)
    const kind: ObstacleKind = rng() < 0.7 ? 'water' : 'park'
    const gap1 = randInt(rng, 1, 4)
    const gap2 = rng() < 0.55 ? (gap1 === 4 ? 3 : gap1 + 1) : gap1

    if (vertical) {
      const rA = randInt(rng, 0, 2)
      const rB = randInt(rng, 3, 5)
      const dACol = randInt(rng, 0, 1)
      const dBCol = randInt(rng, 0, 1)
      const sACol = randInt(rng, 4, 5)
      const sBCol = randInt(rng, 4, 5)
      depots = [
        {line: 'A', r: rA, c: dACol, dir: 'E'},
        {line: 'B', r: rB, c: dBCol, dir: 'E'},
      ]
      stations = [
        {line: 'A', r: randInt(rng, 3, 5), c: sACol},
        {line: 'B', r: randInt(rng, 0, 2), c: sBCol},
      ]
      for (const d of depots) {
        reserve(d.r, d.c)
        reserve(d.r + DELTA[d.dir].r, d.c + DELTA[d.dir].c)
      }
      for (const s of stations) reserve(s.r, s.c)

      for (let r = 0; r < GRID_SIZE; r++) {
        if (r === gap1 || r === gap2) continue
        if (!occupied.has(keyOf(r, barrierIdx))) {
          obstacles.push({r, c: barrierIdx, kind})
          reserve(r, barrierIdx)
        }
      }
    } else {
      const cA = randInt(rng, 0, 2)
      const cB = randInt(rng, 3, 5)
      depots = [
        {line: 'A', r: randInt(rng, 0, 1), c: cA, dir: 'S'},
        {line: 'B', r: randInt(rng, 0, 1), c: cB, dir: 'S'},
      ]
      stations = [
        {line: 'A', r: randInt(rng, 4, 5), c: randInt(rng, 3, 5)},
        {line: 'B', r: randInt(rng, 4, 5), c: randInt(rng, 0, 2)},
      ]
      for (const d of depots) {
        reserve(d.r, d.c)
        reserve(d.r + DELTA[d.dir].r, d.c + DELTA[d.dir].c)
      }
      for (const s of stations) reserve(s.r, s.c)

      for (let c = 0; c < GRID_SIZE; c++) {
        if (c === gap1 || c === gap2) continue
        if (!occupied.has(keyOf(barrierIdx, c))) {
          obstacles.push({r: barrierIdx, c, kind})
          reserve(barrierIdx, c)
        }
      }
    }
  } else if (archetype === 1) {
    // Orthogonal crossing axis (one horizontal, one vertical)
    const rA = randInt(rng, 1, 4)
    const cB = randInt(rng, 1, 4)
    const aFromLeft = rng() < 0.5
    const bFromTop = rng() < 0.5
    const straightCross = rng() < 0.65

    depots = [
      {
        line: 'A',
        r: rA,
        c: aFromLeft ? 0 : 5,
        dir: aFromLeft ? 'E' : 'W',
      },
      {
        line: 'B',
        r: bFromTop ? 0 : 5,
        c: cB,
        dir: bFromTop ? 'S' : 'N',
      },
    ]
    stations = [
      {
        line: 'A',
        r: straightCross ? rA : randInt(rng, 0, 5),
        c: aFromLeft ? 5 : 0,
      },
      {
        line: 'B',
        r: bFromTop ? 5 : 0,
        c: straightCross ? cB : randInt(rng, 0, 5),
      },
    ]
    for (const d of depots) {
      if (occupied.has(keyOf(d.r, d.c))) return null
      reserve(d.r, d.c)
    }
    for (const d of depots) {
      const er = d.r + DELTA[d.dir].r
      const ec = d.c + DELTA[d.dir].c
      if (!isInside(er, ec) || occupied.has(keyOf(er, ec))) return null
      reserve(er, ec)
    }
    for (const s of stations) {
      if (occupied.has(keyOf(s.r, s.c))) return null
      reserve(s.r, s.c)
    }
  } else if (archetype === 2) {
    // Central park block bypass
    const pr = randInt(rng, 1, 3)
    const pc = randInt(rng, 1, 3)
    const topLeft: Coord = {r: randInt(rng, 0, 1), c: randInt(rng, 0, 1)}
    const botLeft: Coord = {r: randInt(rng, 4, 5), c: randInt(rng, 0, 1)}
    const topRight: Coord = {r: randInt(rng, 0, 1), c: randInt(rng, 4, 5)}
    const botRight: Coord = {r: randInt(rng, 4, 5), c: randInt(rng, 4, 5)}

    const dirA = pick(rng, validInwardDirs(topLeft.r, topLeft.c)) ?? 'E'
    const dirB = pick(rng, validInwardDirs(botLeft.r, botLeft.c)) ?? 'E'
    depots = [
      {line: 'A', r: topLeft.r, c: topLeft.c, dir: dirA},
      {line: 'B', r: botLeft.r, c: botLeft.c, dir: dirB},
    ]
    stations = [
      {line: 'A', r: botRight.r, c: botRight.c},
      {line: 'B', r: topRight.r, c: topRight.c},
    ]
    for (const d of depots) {
      if (occupied.has(keyOf(d.r, d.c))) return null
      reserve(d.r, d.c)
      const er = d.r + DELTA[d.dir].r
      const ec = d.c + DELTA[d.dir].c
      if (!isInside(er, ec) || occupied.has(keyOf(er, ec))) return null
      reserve(er, ec)
    }
    for (const s of stations) {
      if (occupied.has(keyOf(s.r, s.c))) return null
      reserve(s.r, s.c)
    }
    const blockCells: Coord[] = [
      {r: pr, c: pc},
      {r: pr, c: pc + 1},
      {r: pr + 1, c: pc},
      {r: pr + 1, c: pc + 1},
    ]
    for (const bc of blockCells) {
      if (isInside(bc.r, bc.c) && !occupied.has(keyOf(bc.r, bc.c))) {
        obstacles.push({r: bc.r, c: bc.c, kind: 'park'})
        reserve(bc.r, bc.c)
      }
    }
  } else {
    // Free opposing pairs with random perimeter/interior positions
    const pickEmpty = (): Coord | null => {
      for (let tries = 0; tries < 20; tries++) {
        const r = randInt(rng, 0, 5)
        const c = randInt(rng, 0, 5)
        if (!occupied.has(keyOf(r, c))) return {r, c}
      }
      return null
    }
    const dACoord = {r: randInt(rng, 0, 2), c: randInt(rng, 0, 1)}
    const dBCoord = {r: randInt(rng, 3, 5), c: randInt(rng, 0, 1)}
    const dirA = pick(rng, validInwardDirs(dACoord.r, dACoord.c)) ?? 'E'
    const dirB = pick(rng, validInwardDirs(dBCoord.r, dBCoord.c)) ?? 'E'
    depots = [
      {line: 'A', r: dACoord.r, c: dACoord.c, dir: dirA},
      {line: 'B', r: dBCoord.r, c: dBCoord.c, dir: dirB},
    ]
    for (const d of depots) {
      if (occupied.has(keyOf(d.r, d.c))) return null
      reserve(d.r, d.c)
      const er = d.r + DELTA[d.dir].r
      const ec = d.c + DELTA[d.dir].c
      if (!isInside(er, ec) || occupied.has(keyOf(er, ec))) return null
      reserve(er, ec)
    }
    const sA = pickEmpty()
    if (!sA) return null
    reserve(sA.r, sA.c)
    const sB = pickEmpty()
    if (!sB) return null
    reserve(sB.r, sB.c)
    stations = [
      {line: 'A', r: sA.r, c: sA.c},
      {line: 'B', r: sB.r, c: sB.c},
    ]
  }

  // Validate minimum separation between depots and their own stations
  for (let i = 0; i < 2; i++) {
    const d = depots[i]
    const s = stations[i]
    if (!d || !s) return null
    const dist = Math.abs(d.r - s.r) + Math.abs(d.c - s.c)
    if (dist < 5) return null
  }

  // Add extra scattered obstacles up to 4-6 total
  const targetObstacles = randInt(rng, 4, 6)
  for (
    let tries = 0;
    tries < 25 && obstacles.length < targetObstacles;
    tries++
  ) {
    const r = randInt(rng, 0, 5)
    const c = randInt(rng, 0, 5)
    const k = keyOf(r, c)
    if (occupied.has(k)) continue
    reserve(r, c)
    obstacles.push({
      r,
      c,
      kind: rng() < 0.5 ? 'water' : 'park',
    })
  }

  return {depots, stations, obstacles}
}

function buildSupplyWithExcess(
  optimalRoute: readonly PlacedPiece[],
  rng: () => number,
): PieceCounts {
  const opt = countUsedPieces(optimalRoute)
  const supply: PieceCounts = {
    straight: opt.straight + randInt(rng, 1, 2),
    curve: opt.curve + randInt(rng, 1, 2),
    switch: opt.switch + (rng() < 0.65 ? 1 : 0),
    cross: opt.cross + (opt.cross === 0 ? 1 : rng() < 0.4 ? 1 : 0),
  }

  // Guarantee at least 4 excess decoy pieces total
  const optTotal = optimalRoute.length
  while (totalPieceCount(supply) < optTotal + 4) {
    if (rng() < 0.5) supply.straight++
    else supply.curve++
  }
  return supply
}

/** Deterministically generates and verifies a solvable daily puzzle with fixed optimal route and excess supply */
export function generatePuzzleBundle(
  dateStr: string,
  edition: number,
  seedString: string,
): GeneratedPuzzleBundle | null {
  const baseSeed = hashSeed(seedString)
  const nameRng = mulberry32(baseSeed ^ 0x9e3779b9)
  const prefix = pick(nameRng, PREFIXES) ?? 'HUDSON'
  const suffix = pick(nameRng, SUFFIXES) ?? 'JUNCTION'
  const name = `${prefix} ${suffix}`

  for (let attempt = 0; attempt < 40; attempt++) {
    const rng = mulberry32((baseSeed + attempt * 2654435761) >>> 0)
    const geom = buildCandidateGeometry(rng)
    if (!geom) continue

    const draft: PuzzleDef = {
      id: `gen-${dateStr}-${seedString.slice(-6)}`,
      edition,
      date: dateStr,
      name,
      optimalTiles: 36,
      optimalTicks: 30,
      supply: {straight: 36, curve: 36, switch: 36, cross: 36},
      depots: geom.depots,
      stations: geom.stations,
      obstacles: geom.obstacles,
    }

    const solved = solveOptimalRoute(draft)
    if (!solved) continue
    if (solved.optimalTiles < 7 || solved.optimalTiles > 14) continue
    if (solved.optimalTicks > 20) continue

    const optCounts = countUsedPieces(solved.optimalRoute)
    // Ensure trains actually interact via a shared switch or crossing
    if (optCounts.switch + optCounts.cross < 1) continue

    const supply = buildSupplyWithExcess(solved.optimalRoute, rng)
    const finalPuzzle: PuzzleDef = {
      ...draft,
      id: `daily-${String(edition).padStart(3, '0')}-${baseSeed.toString(36)}`,
      optimalTiles: solved.optimalTiles,
      optimalTicks: solved.optimalTicks,
      supply,
    }

    const verify = simulate(finalPuzzle, {pieces: solved.optimalRoute})
    if (verify.status !== 'WIN' || !verify.isOptimal) continue

    return {
      puzzle: finalPuzzle,
      optimalRoute: solved.optimalRoute,
    }
  }

  return null
}
