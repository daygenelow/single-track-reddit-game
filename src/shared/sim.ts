import type {
  BoardState,
  Coord,
  Dir,
  HintResult,
  LineId,
  PieceCounts,
  PieceKind,
  PlacedPiece,
  PuzzleDef,
  SimOutcome,
  SimTick,
  StationSpec,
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

export function samePieceConnections(a: PlacedPiece, b: PlacedPiece): boolean {
  if (a.kind !== b.kind) return false
  const ca = getPieceConnections(a.kind, a.rot)
  const cb = getPieceConnections(b.kind, b.rot)
  return ca.length === cb.length && ca.every((d, i) => d === cb[i])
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
    .map(p => `${p.r},${p.c}:${p.kind}:${p.rot}`)
    .join('|')
}

/** Shortest directed steps from leaving (startR, startC) along startDir to targetLine's station */
function stepsToStation(
  startR: number,
  startC: number,
  startDir: Dir,
  targetLine: LineId,
  pieceMap: Map<string, PlacedPiece>,
  stationMap: Map<string, StationSpec>,
): number {
  const queue: Array<{r: number; c: number; dir: Dir; dist: number}> = [
    {r: startR, c: startC, dir: startDir, dist: 0},
  ]
  const visited = new Set<string>([`${startR},${startC}:${startDir}`])

  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]
    if (!cur) break
    const nr = cur.r + DELTA[cur.dir].r
    const nc = cur.c + DELTA[cur.dir].c
    if (!isInside(nr, nc)) continue

    const nk = keyOf(nr, nc)
    const st = stationMap.get(nk)
    if (st) {
      if (st.line === targetLine) return cur.dist + 1
      continue
    }

    const piece = pieceMap.get(nk)
    if (!piece) continue

    const enteredFrom = OPPOSITE[cur.dir]
    const conns = getPieceConnections(piece.kind, piece.rot)
    if (!conns.includes(enteredFrom)) continue

    const nextDirs =
      piece.kind === 'cross' ? [cur.dir] : conns.filter(d => d !== enteredFrom)

    for (const nd of nextDirs) {
      const stateKey = `${nr},${nc}:${nd}`
      if (visited.has(stateKey)) continue
      visited.add(stateKey)
      queue.push({r: nr, c: nc, dir: nd, dist: cur.dist + 1})
    }
  }

  return Infinity
}

/** Longest valid connected track run from (startR, startC, startDir) when station is unreachable */
function maxTrackReach(
  startR: number,
  startC: number,
  startDir: Dir,
  pieceMap: Map<string, PlacedPiece>,
  stationMap: Map<string, StationSpec>,
): number {
  const queue: Array<{r: number; c: number; dir: Dir; dist: number}> = [
    {r: startR, c: startC, dir: startDir, dist: 0},
  ]
  const visited = new Set<string>([`${startR},${startC}:${startDir}`])
  let maxDist = 0

  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head]
    if (!cur) break
    if (cur.dist > maxDist) maxDist = cur.dist

    const nr = cur.r + DELTA[cur.dir].r
    const nc = cur.c + DELTA[cur.dir].c
    if (!isInside(nr, nc)) continue

    const nk = keyOf(nr, nc)
    if (stationMap.has(nk)) continue

    const piece = pieceMap.get(nk)
    if (!piece) continue

    const enteredFrom = OPPOSITE[cur.dir]
    const conns = getPieceConnections(piece.kind, piece.rot)
    if (!conns.includes(enteredFrom)) continue

    const nextDirs =
      piece.kind === 'cross' ? [cur.dir] : conns.filter(d => d !== enteredFrom)

    for (const nd of nextDirs) {
      const stateKey = `${nr},${nc}:${nd}`
      if (visited.has(stateKey)) continue
      visited.add(stateKey)
      queue.push({r: nr, c: nc, dir: nd, dist: cur.dist + 1})
    }
  }

  return maxDist
}

type LineStepResult =
  | {ok: false; outcome: SimOutcome}
  | {ok: true; candidates: TrainFrame[]}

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

  const initialTrains: Record<LineId, TrainFrame> = {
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

  const initialFrames: SimTick[] = [
    {
      tick: 0,
      trains: {A: {...initialTrains.A}, B: {...initialTrains.B}},
    },
  ]

  for (const kind of PIECE_KINDS) {
    if (used[kind] > puzzle.supply[kind]) {
      return {
        status: 'OVER_SUPPLY',
        ticks: 0,
        at: {r: puzzle.depots[0].r, c: puzzle.depots[0].c},
        message: `TOO MANY ${kind.toUpperCase()} PIECES (${used[kind]}/${puzzle.supply[kind]})`,
        frames: initialFrames,
      }
    }
  }

  const advanceLine = (
    tr: TrainFrame,
    tick: number,
    frames: SimTick[],
  ): LineStepResult => {
    if (tr.docked) {
      return {ok: true, candidates: [{...tr}]}
    }

    const nr = tr.r + DELTA[tr.dir].r
    const nc = tr.c + DELTA[tr.dir].c

    if (!isInside(nr, nc)) {
      return {
        ok: false,
        outcome: {
          status: 'DERAIL',
          ticks: tick,
          at: {r: tr.r, c: tr.c},
          line: tr.line,
          message: `LINE ${tr.line} DERAILED AT ${coordLabel(tr.r, tr.c)}`,
          frames,
        },
      }
    }

    const nk = keyOf(nr, nc)
    const st = stationMap.get(nk)
    if (st) {
      if (st.line === tr.line) {
        return {
          ok: true,
          candidates: [
            {line: tr.line, r: nr, c: nc, dir: tr.dir, docked: true},
          ],
        }
      }
      return {
        ok: false,
        outcome: {
          status: 'DERAIL',
          ticks: tick,
          at: {r: nr, c: nc},
          line: tr.line,
          message: `WRONG STATION AT ${coordLabel(nr, nc)}`,
          frames,
        },
      }
    }

    const piece = pieceMap.get(nk)
    if (!piece) {
      return {
        ok: false,
        outcome: {
          status: 'DERAIL',
          ticks: tick,
          at: {r: nr, c: nc},
          line: tr.line,
          message: `LINE ${tr.line} DERAILED AT ${coordLabel(nr, nc)}`,
          frames,
        },
      }
    }

    const enteredFrom = OPPOSITE[tr.dir]
    const conns = getPieceConnections(piece.kind, piece.rot)
    if (!conns.includes(enteredFrom)) {
      return {
        ok: false,
        outcome: {
          status: 'DERAIL',
          ticks: tick,
          at: {r: nr, c: nc},
          line: tr.line,
          message: `OPEN TRACK END AT ${coordLabel(nr, nc)}`,
          frames,
        },
      }
    }

    const exits = conns.filter(d => d !== enteredFrom)
    if (exits.length === 1 && exits[0]) {
      return {
        ok: true,
        candidates: [
          {line: tr.line, r: nr, c: nc, dir: exits[0], docked: false},
        ],
      }
    }

    if (exits.length === 2 && exits[0] && exits[1]) {
      // Auto-route at switch node toward target station (or longest valid track)
      const d0 = exits[0]
      const d1 = exits[1]
      const dist0 = stepsToStation(nr, nc, d0, tr.line, pieceMap, stationMap)
      const dist1 = stepsToStation(nr, nc, d1, tr.line, pieceMap, stationMap)

      let orderedDirs: Dir[]
      if (Number.isFinite(dist0) && Number.isFinite(dist1)) {
        orderedDirs = dist0 <= dist1 ? [d0, d1] : [d1, d0]
      } else if (Number.isFinite(dist0)) {
        orderedDirs = [d0]
      } else if (Number.isFinite(dist1)) {
        orderedDirs = [d1]
      } else {
        const reach0 = maxTrackReach(nr, nc, d0, pieceMap, stationMap)
        const reach1 = maxTrackReach(nr, nc, d1, pieceMap, stationMap)
        orderedDirs = reach1 > reach0 ? [d1] : [d0]
      }

      return {
        ok: true,
        candidates: orderedDirs.map(nd => ({
          line: tr.line,
          r: nr,
          c: nc,
          dir: nd,
          docked: false,
        })),
      }
    }

    // 4-way crossing: proceed straight
    return {
      ok: true,
      candidates: [{line: tr.line, r: nr, c: nc, dir: tr.dir, docked: false}],
    }
  }

  const bestTickSeen = new Map<string, number>()
  let exploredBranches = 0
  const MAX_BRANCHES = 512
  let bestWin: Extract<SimOutcome, {status: 'WIN'}> | null = null
  let firstFailure: SimOutcome | null = null

  const search = (
    tick: number,
    trains: Record<LineId, TrainFrame>,
    frames: SimTick[],
  ): boolean => {
    if (tick > MAX_TICKS) {
      if (!firstFailure) {
        firstFailure = {
          status: 'LOOP',
          ticks: MAX_TICKS,
          at: {r: trains.A.r, c: trains.A.c},
          message: 'INFINITE LOOP DETECTED',
          frames,
        }
      }
      return false
    }

    const stateKey = `${trains.A.r},${trains.A.c},${trains.A.dir},${trains.A.docked ? 1 : 0}|${trains.B.r},${trains.B.c},${trains.B.dir},${trains.B.docked ? 1 : 0}`
    const prevBestTick = bestTickSeen.get(stateKey)
    if (prevBestTick !== undefined && prevBestTick <= tick) {
      return false
    }
    bestTickSeen.set(stateKey, tick)

    if (exploredBranches >= MAX_BRANCHES) return false
    exploredBranches++

    const resA = advanceLine(trains.A, tick, frames)
    if (!resA.ok) {
      if (!firstFailure) firstFailure = resA.outcome
      return false
    }
    const resB = advanceLine(trains.B, tick, frames)
    if (!resB.ok) {
      if (!firstFailure) firstFailure = resB.outcome
      return false
    }

    for (const candA of resA.candidates) {
      for (const candB of resB.candidates) {
        const nextFrames: SimTick[] = [
          ...frames,
          {tick, trains: {A: {...candA}, B: {...candB}}},
        ]

        // Vertex collision
        if (candA.r === candB.r && candA.c === candB.c) {
          if (!firstFailure) {
            firstFailure = {
              status: 'COLLISION_VERTEX',
              ticks: tick,
              at: {r: candA.r, c: candA.c},
              message: `COLLISION AT ${coordLabel(candA.r, candA.c)}`,
              frames: nextFrames,
            }
          }
          continue
        }

        // Head-on edge swap collision
        if (
          candA.r === trains.B.r &&
          candA.c === trains.B.c &&
          candB.r === trains.A.r &&
          candB.c === trains.A.c
        ) {
          if (!firstFailure) {
            firstFailure = {
              status: 'COLLISION_HEADON',
              ticks: tick,
              at: {r: candA.r, c: candA.c},
              message: `HEAD-ON COLLISION AT ${coordLabel(candA.r, candA.c)}`,
              frames: nextFrames,
            }
          }
          continue
        }

        if (candA.docked && candB.docked) {
          const isOptimal =
            pieceMap.size <= puzzle.optimalTiles && tick <= puzzle.optimalTicks
          const winOutcome: Extract<SimOutcome, {status: 'WIN'}> = {
            status: 'WIN',
            isOptimal,
            ticks: tick,
            tileCount: pieceMap.size,
            frames: nextFrames,
          }
          if (!bestWin || winOutcome.ticks < bestWin.ticks) {
            bestWin = winOutcome
          }
          if (isOptimal) return true
          continue
        }

        if (search(tick + 1, {A: candA, B: candB}, nextFrames)) {
          return true
        }
      }
    }

    return false
  }

  search(1, initialTrains, initialFrames)

  if (bestWin) return bestWin
  if (firstFailure) return firstFailure

  return {
    status: 'LOOP',
    ticks: MAX_TICKS,
    at: {r: initialTrains.A.r, c: initialTrains.A.c},
    message: 'INFINITE LOOP DETECTED',
    frames: initialFrames,
  }
}

/**
 * Places 1 correct track piece from the fixed optimal route:
 * - If at least 1 correct track is on the board, places 1 optimal track touching the last correct track placed.
 * - If no correct tracks are on the board, clears all placed tracks and places 1 optimal track at a starting terminal.
 */
export function computeHint(
  puzzle: PuzzleDef,
  board: BoardState,
  optimalRoute: readonly PlacedPiece[],
): HintResult {
  if (optimalRoute.length === 0) {
    return {
      pieces: board.pieces,
      placed: null,
      clearedWrong: false,
      alreadyOptimal: false,
    }
  }

  const currentSim = simulate(puzzle, board)
  if (currentSim.status === 'WIN' && currentSim.isOptimal) {
    return {
      pieces: board.pieces,
      placed: null,
      clearedWrong: false,
      alreadyOptimal: true,
    }
  }

  const optimalByKey = new Map(
    optimalRoute.map(opt => [keyOf(opt.r, opt.c), opt]),
  )

  const isCorrectPiece = (p: PlacedPiece): boolean => {
    const opt = optimalByKey.get(keyOf(p.r, p.c))
    return opt !== undefined && samePieceConnections(p, opt)
  }

  const correctIndices: number[] = []
  const correctKeys = new Set<string>()
  for (let i = 0; i < board.pieces.length; i++) {
    const piece = board.pieces[i]
    if (piece && isCorrectPiece(piece)) {
      correctIndices.push(i)
      correctKeys.add(keyOf(piece.r, piece.c))
    }
  }

  const terminalKeys = puzzle.depots.map(d =>
    keyOf(d.r + DELTA[d.dir].r, d.c + DELTA[d.dir].c),
  )

  // Case 1: No correct tracks placed -> clear all placed tracks and place 1 at A or B starting terminal
  if (correctIndices.length === 0) {
    let startOpt: PlacedPiece | undefined
    for (const tk of terminalKeys) {
      startOpt = optimalByKey.get(tk)
      if (startOpt) break
    }
    if (!startOpt) startOpt = optimalRoute[0]
    if (!startOpt) {
      return {
        pieces: board.pieces,
        placed: null,
        clearedWrong: false,
        alreadyOptimal: false,
      }
    }
    const placed: PlacedPiece = {...startOpt}
    return {
      pieces: [placed],
      placed,
      clearedWrong: board.pieces.length > 0,
      alreadyOptimal: false,
    }
  }

  // Case 2: Find an unplaced/incorrect optimal track touching the last correct track placed
  let chosen: PlacedPiece | undefined
  for (let k = correctIndices.length - 1; k >= 0; k--) {
    const idx = correctIndices[k]
    if (idx === undefined) continue
    const anchor = board.pieces[idx]
    if (!anchor) continue

    const anchorConns = getPieceConnections(anchor.kind, anchor.rot)
    const touchingOptimal = optimalRoute.filter(
      opt =>
        !correctKeys.has(keyOf(opt.r, opt.c)) &&
        Math.abs(opt.r - anchor.r) + Math.abs(opt.c - anchor.c) === 1,
    )

    if (touchingOptimal.length > 0) {
      const connectedMatch = touchingOptimal.find(opt => {
        const dirToOpt = DIR_ORDER.find(
          d =>
            anchor.r + DELTA[d].r === opt.r && anchor.c + DELTA[d].c === opt.c,
        )
        if (!dirToOpt || !anchorConns.includes(dirToOpt)) return false
        const optConns = getPieceConnections(opt.kind, opt.rot)
        return optConns.includes(OPPOSITE[dirToOpt])
      })
      chosen = connectedMatch ?? touchingOptimal[0]
      break
    }
  }

  // Fallback if all optimal neighbors of current correct tracks are already placed (e.g. second train branch)
  if (!chosen) {
    for (const tk of terminalKeys) {
      if (!correctKeys.has(tk)) {
        const termOpt = optimalByKey.get(tk)
        if (termOpt) {
          chosen = termOpt
          break
        }
      }
    }
  }
  if (!chosen) {
    chosen = optimalRoute.find(opt => !correctKeys.has(keyOf(opt.r, opt.c)))
  }

  if (!chosen) {
    return {
      pieces: board.pieces,
      placed: null,
      clearedWrong: false,
      alreadyOptimal: true,
    }
  }

  const chosenKey = keyOf(chosen.r, chosen.c)
  const nextPieces = board.pieces.filter(p => keyOf(p.r, p.c) !== chosenKey)

  // Ensure adding chosen stays within supply by trimming an incorrect piece of the same kind if needed
  let kindCount = nextPieces.filter(p => p.kind === chosen.kind).length
  while (kindCount >= puzzle.supply[chosen.kind]) {
    let removeIdx = -1
    for (let i = nextPieces.length - 1; i >= 0; i--) {
      const candidate = nextPieces[i]
      if (
        candidate &&
        candidate.kind === chosen.kind &&
        !isCorrectPiece(candidate)
      ) {
        removeIdx = i
        break
      }
    }
    if (removeIdx === -1) break
    nextPieces.splice(removeIdx, 1)
    kindCount--
  }

  const placed: PlacedPiece = {...chosen}
  nextPieces.push(placed)

  return {
    pieces: nextPieces,
    placed,
    clearedWrong: false,
    alreadyOptimal: false,
  }
}
