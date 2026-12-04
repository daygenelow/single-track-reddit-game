import type {
  BoardState,
  Coord,
  Dir,
  LineId,
  PieceCounts,
  PieceKind,
  PlacedPiece,
  PuzzleDef,
  SimOutcome,
  SimTick,
  TrainFrame,
} from './types.ts'

export const GRID_SIZE = 6
export const MAX_TICKS = 30

export const DIR_ORDER: Dir[] = ['N', 'E', 'S', 'W']
export const PIECE_KINDS: readonly PieceKind[] = [
  'straight',
  'curve',
  'switch',
  'cross',
]

export const DELTA: Record<Dir, Coord> = {
  N: {r: -1, c: 0},
  E: {r: 0, c: 1},
  S: {r: 1, c: 0},
  W: {r: 0, c: -1},
}
export const OPPOSITE: Record<Dir, Dir> = {N: 'S', S: 'N', E: 'W', W: 'E'}

const BASE_ARM_INDICES: Record<PieceKind, readonly number[]> = {
  straight: [0, 2],
  curve: [0, 1],
  switch: [0, 1, 2],
  cross: [0, 1, 2, 3],
}

export const keyOf = (r: number, c: number): string => `${r},${c}`
export const coordLabel = (r: number, c: number): string =>
  `${String.fromCharCode(65 + c)}${r + 1}` // e.g. C4

export function isInside(r: number, c: number): boolean {
  return r >= 0 && r < GRID_SIZE && c >= 0 && c < GRID_SIZE
}

/** Returns all cardinal directions connected by the given piece kind and rotation, ordered N,E,S,W */
export function getPieceConnections(
  kind: PieceKind,
  rot: 0 | 1 | 2 | 3,
): Dir[] {
  const rotated = new Set<Dir>()
  for (const idx of BASE_ARM_INDICES[kind]) {
    const dir = DIR_ORDER[(idx + rot) % 4]
    if (dir) rotated.add(dir)
  }
  return DIR_ORDER.filter(d => rotated.has(d))
}

export function countUsedPieces(pieces: readonly PlacedPiece[]): PieceCounts {
  const counts: PieceCounts = {straight: 0, curve: 0, switch: 0, cross: 0}
  for (const p of pieces) {
    counts[p.kind]++
  }
  return counts
}

export function getRemainingSupply(
  supply: PieceCounts,
  pieces: readonly PlacedPiece[],
): PieceCounts {
  const used = countUsedPieces(pieces)
  return {
    straight: Math.max(0, supply.straight - used.straight),
    curve: Math.max(0, supply.curve - used.curve),
    switch: Math.max(0, supply.switch - used.switch),
    cross: Math.max(0, supply.cross - used.cross),
  }
}

export function totalPieceCount(counts: PieceCounts): number {
  return counts.straight + counts.curve + counts.switch + counts.cross
}

/** Suggests an intuitive initial rotation when placing a piece at (r, c) */
export function suggestRotation(
  r: number,
  c: number,
  kind: PieceKind,
  pieces: readonly PlacedPiece[],
  puzzle: PuzzleDef,
): 0 | 1 | 2 | 3 {
  if (kind === 'cross') return 0

  const obstacleSet = new Set(puzzle.obstacles.map(o => keyOf(o.r, o.c)))
  const depotEntryMap = new Map(
    puzzle.depots.map(d => [
      keyOf(d.r + DELTA[d.dir].r, d.c + DELTA[d.dir].c),
      OPPOSITE[d.dir],
    ]),
  )
  const depotSet = new Set(puzzle.depots.map(d => keyOf(d.r, d.c)))
  const stationSet = new Set(puzzle.stations.map(s => keyOf(s.r, s.c)))
  const pieceMap = new Map(pieces.map(p => [keyOf(p.r, p.c), p]))

  const rots: readonly (0 | 1 | 2 | 3)[] =
    kind === 'straight' ? [0, 1] : [0, 1, 2, 3]

  let bestRot: 0 | 1 | 2 | 3 = 0
  let bestScore = -Infinity

  for (const rot of rots) {
    const conns = getPieceConnections(kind, rot)
    let score = 0
    for (const d of conns) {
      const nr = r + DELTA[d].r
      const nc = c + DELTA[d].c
      if (!isInside(nr, nc)) {
        score -= 3
        continue
      }
      const nk = keyOf(nr, nc)
      if (obstacleSet.has(nk)) {
        score -= 3
        continue
      }
      if (depotEntryMap.get(keyOf(r, c)) === d) {
        score += 4
        continue
      }
      if (depotSet.has(nk)) {
        score -= 2
        continue
      }
      if (stationSet.has(nk)) {
        score += 3
        continue
      }
      const neighbor = pieceMap.get(nk)
      if (neighbor) {
        const nConns = getPieceConnections(neighbor.kind, neighbor.rot)
        score += nConns.includes(OPPOSITE[d]) ? 3 : -1
      }
    }
    if (score > bestScore) {
      bestScore = score
      bestRot = rot
    }
  }

  return bestRot
}

export function formatDuration(ms: number): string {
  const safe = Math.max(0, ms)
  const totalSeconds = safe / 1000
  if (totalSeconds < 60) {
    return `${totalSeconds.toFixed(1)}s`
  }
  const mins = Math.floor(totalSeconds / 60)
  const secs = (totalSeconds % 60).toFixed(1).padStart(4, '0')
  return `${mins}:${secs}`
}

export function hashBoard(pieces: readonly PlacedPiece[]): string {
  return pieces
    .slice()
    .sort((a, b) => a.r - b.r || a.c - b.c)
    .map(p => `${p.r},${p.c}:${p.kind}:${p.rot}:${p.sw ?? 0}`)
    .join('|')
}

export function simulate(puzzle: PuzzleDef, board: BoardState): SimOutcome {
  const obstacleSet = new Set(puzzle.obstacles.map(o => keyOf(o.r, o.c)))
  const depotMap = new Map(puzzle.depots.map(d => [keyOf(d.r, d.c), d]))
  const stationMap = new Map(puzzle.stations.map(s => [keyOf(s.r, s.c), s]))

  const pieceMap = new Map<string, PlacedPiece>()
  const used: PieceCounts = {straight: 0, curve: 0, switch: 0, cross: 0}

  for (const p of board.pieces) {
    if (!isInside(p.r, p.c)) continue
    const k = keyOf(p.r, p.c)
    if (obstacleSet.has(k) || depotMap.has(k) || stationMap.has(k)) continue
    if (pieceMap.has(k)) continue
    pieceMap.set(k, p)
    used[p.kind]++
  }

  const switches: Record<string, 0 | 1> = {}
  for (const [k, p] of pieceMap) {
    if (p.kind === 'switch') {
      switches[k] = p.sw === 1 ? 1 : 0
    }
  }

  const trains: Record<LineId, TrainFrame> = {
    A: {
      line: 'A',
      r: puzzle.depots[0].r,
      c: puzzle.depots[0].c,
      dir: puzzle.depots[0].dir,
      docked: false,
    },
    B: {
      line: 'B',
      r: puzzle.depots[1].r,
      c: puzzle.depots[1].c,
      dir: puzzle.depots[1].dir,
      docked: false,
    },
  }

  const frames: SimTick[] = [
    {
      tick: 0,
      trains: {A: {...trains.A}, B: {...trains.B}},
      switches: {...switches},
    },
  ]

  for (const kind of PIECE_KINDS) {
    if (used[kind] > puzzle.supply[kind]) {
      return {
        status: 'OVER_SUPPLY',
        ticks: 0,
        at: {r: puzzle.depots[0].r, c: puzzle.depots[0].c},
        message: `TOO MANY ${kind.toUpperCase()} PIECES (${used[kind]}/${puzzle.supply[kind]})`,
        frames,
      }
    }
  }

  for (let tick = 1; tick <= MAX_TICKS; tick++) {
    const prevA = {...trains.A}
    const prevB = {...trains.B}
    const flipsThisTick: string[] = []

    for (const line of ['A', 'B'] as LineId[]) {
      const tr = trains[line]
      if (tr.docked) continue

      const nr = tr.r + DELTA[tr.dir].r
      const nc = tr.c + DELTA[tr.dir].c

      if (!isInside(nr, nc)) {
        return {
          status: 'DERAIL',
          ticks: tick,
          at: {r: tr.r, c: tr.c},
          line,
          message: `LINE ${line} DERAILED AT ${coordLabel(tr.r, tr.c)}`,
          frames,
        }
      }

      const nk = keyOf(nr, nc)

      // Check station arrival
      const st = stationMap.get(nk)
      if (st) {
        if (st.line === line) {
          tr.r = nr
          tr.c = nc
          tr.docked = true
          continue
        }
        return {
          status: 'DERAIL',
          ticks: tick,
          at: {r: nr, c: nc},
          line,
          message: `WRONG STATION AT ${coordLabel(nr, nc)}`,
          frames,
        }
      }

      const piece = pieceMap.get(nk)
      if (!piece) {
        return {
          status: 'DERAIL',
          ticks: tick,
          at: {r: nr, c: nc},
          line,
          message: `LINE ${line} DERAILED AT ${coordLabel(nr, nc)}`,
          frames,
        }
      }

      const enteredFrom = OPPOSITE[tr.dir]
      const conns = getPieceConnections(piece.kind, piece.rot)
      if (!conns.includes(enteredFrom)) {
        return {
          status: 'DERAIL',
          ticks: tick,
          at: {r: nr, c: nc},
          line,
          message: `OPEN TRACK END AT ${coordLabel(nr, nc)}`,
          frames,
        }
      }

      const exits = conns.filter(d => d !== enteredFrom)
      let nextDir: Dir
      if (exits.length === 1 && exits[0]) {
        nextDir = exits[0]
      } else if (exits.length === 2) {
        // T-junction: use timed switch state, then schedule flip
        const state = switches[nk] ?? 0
        const chosen = exits[state] ?? exits[0]
        if (!chosen) {
          return {
            status: 'DERAIL',
            ticks: tick,
            at: {r: nr, c: nc},
            line,
            message: `DEAD END AT ${coordLabel(nr, nc)}`,
            frames,
          }
        }
        nextDir = chosen
        flipsThisTick.push(nk)
      } else {
        // 4-way crossing: proceed straight
        nextDir = tr.dir
      }

      tr.r = nr
      tr.c = nc
      tr.dir = nextDir
    }

    // Apply switch flips after both trains evaluate the tick
    for (const k of flipsThisTick) {
      switches[k] = (switches[k] ?? 0) === 0 ? 1 : 0
    }

    frames.push({
      tick,
      trains: {A: {...trains.A}, B: {...trains.B}},
      switches: {...switches},
    })

    // Vertex collision
    if (trains.A.r === trains.B.r && trains.A.c === trains.B.c) {
      return {
        status: 'COLLISION_VERTEX',
        ticks: tick,
        at: {r: trains.A.r, c: trains.A.c},
        message: `COLLISION AT ${coordLabel(trains.A.r, trains.A.c)}`,
        frames,
      }
    }

    // Head-on edge swap collision
    if (
      trains.A.r === prevB.r &&
      trains.A.c === prevB.c &&
      trains.B.r === prevA.r &&
      trains.B.c === prevA.c
    ) {
      return {
        status: 'COLLISION_HEADON',
        ticks: tick,
        at: {r: trains.A.r, c: trains.A.c},
        message: `HEAD-ON COLLISION AT ${coordLabel(trains.A.r, trains.A.c)}`,
        frames,
      }
    }

    if (trains.A.docked && trains.B.docked) {
      return {
        status: 'WIN',
        isOptimal:
          pieceMap.size <= puzzle.optimalTiles && tick <= puzzle.optimalTicks,
        ticks: tick,
        tileCount: pieceMap.size,
        frames,
      }
    }
  }

  return {
    status: 'LOOP',
    ticks: MAX_TICKS,
    at: {r: trains.A.r, c: trains.A.c},
    message: 'INFINITE LOOP DETECTED',
    frames,
  }
}
