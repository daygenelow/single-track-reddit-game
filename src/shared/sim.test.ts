import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  CURATED_OPTIMAL_ROUTES,
  CURATED_PACK,
  getDailyPuzzleBundle,
  getOptimalRoute,
} from './puzzle.ts'
import {
  computeHint,
  countUsedPieces,
  formatDuration,
  getPieceConnections,
  getRemainingSupply,
  PIECE_KINDS,
  simulate,
  suggestRotation,
  totalPieceCount,
} from './sim.ts'
import type {PlacedPiece} from './types.ts'

test('all 14 fallback curated puzzles win optimally with automatic switch routing', () => {
  for (let i = 0; i < CURATED_PACK.length; i++) {
    const spec = CURATED_PACK[i]
    assert.ok(spec)
    const puzzle = {...spec, edition: i + 1, date: '2026-10-16'}
    const optimalRoute = CURATED_OPTIMAL_ROUTES[puzzle.id]
    assert.ok(optimalRoute, `Missing optimal route for ${puzzle.id}`)
    assert.equal(
      optimalRoute.length,
      puzzle.optimalTiles,
      `${puzzle.id} optimalRoute length should match optimalTiles`,
    )

    const used = countUsedPieces(optimalRoute)
    for (const kind of PIECE_KINDS) {
      assert.ok(
        used[kind] <= puzzle.supply[kind],
        `${puzzle.id} exceeds supply for ${kind}: ${used[kind]} > ${puzzle.supply[kind]}`,
      )
    }

    const totalSup = totalPieceCount(puzzle.supply)
    assert.ok(
      totalSup > puzzle.optimalTiles,
      `${puzzle.id} supply (${totalSup}) should include excess pieces over optimal (${puzzle.optimalTiles})`,
    )

    const sim = simulate(puzzle, {pieces: optimalRoute})
    assert.equal(sim.status, 'WIN', `${puzzle.id} optimal route must win`)
    assert.equal(sim.isOptimal, true, `${puzzle.id} must register as optimal`)
    assert.equal(sim.tileCount, puzzle.optimalTiles)
    assert.equal(sim.ticks, puzzle.optimalTicks)
  }
})

function getCuratedPuzzle(idx: number) {
  const spec = CURATED_PACK[idx]
  assert.ok(spec)
  return {...spec, edition: idx + 1, date: '2026-10-16'}
}

test('valid suboptimal route with switches auto-routes cleanly with isOptimal=false', () => {
  const puzzle = getCuratedPuzzle(0) // hudson-choke (opt 9 tiles, supply 14)
  const suboptimalPieces: PlacedPiece[] = [
    {r: 1, c: 1, kind: 'curve', rot: 2},
    {r: 2, c: 1, kind: 'straight', rot: 0},
    {r: 3, c: 1, kind: 'switch', rot: 0},
    {r: 4, c: 1, kind: 'curve', rot: 3},
    {r: 3, c: 2, kind: 'straight', rot: 1},
    {r: 3, c: 3, kind: 'switch', rot: 1},
    {r: 3, c: 4, kind: 'straight', rot: 1},
    {r: 3, c: 5, kind: 'curve', rot: 3},
    {r: 2, c: 5, kind: 'straight', rot: 0},
    {r: 4, c: 3, kind: 'curve', rot: 0},
    {r: 4, c: 4, kind: 'straight', rot: 1},
  ]

  const sim = simulate(puzzle, {pieces: suboptimalPieces})
  assert.equal(sim.status, 'WIN')
  assert.equal(sim.isOptimal, false)
  assert.equal(sim.tileCount, 11)
})

test('disconnected track edge causes derail', () => {
  const puzzle = getCuratedPuzzle(0) // Depot A at (1,0) dir E -> enters (1,1) from W
  const sim = simulate(puzzle, {
    pieces: [{r: 1, c: 1, kind: 'straight', rot: 0}], // N-S only, no W entry
  })
  assert.equal(sim.status, 'DERAIL')
})

test('exceeding piece supply returns OVER_SUPPLY', () => {
  const puzzle = getCuratedPuzzle(0) // cross supply is 1
  const sim = simulate(puzzle, {
    pieces: [
      {r: 1, c: 1, kind: 'cross', rot: 0},
      {r: 2, c: 1, kind: 'cross', rot: 0},
    ],
  })
  assert.equal(sim.status, 'OVER_SUPPLY')
})

test('hint clears wrong tracks and starts at depot terminal when no correct tracks exist', () => {
  const puzzle = getCuratedPuzzle(0)
  const optimal = getOptimalRoute(puzzle.id)

  const wrongBoard: PlacedPiece[] = [
    {r: 0, c: 0, kind: 'straight', rot: 1},
    {r: 1, c: 1, kind: 'straight', rot: 0}, // wrong kind/rot at (1,1)
  ]

  const res = computeHint(puzzle, {pieces: wrongBoard}, optimal)
  assert.equal(res.clearedWrong, true)
  assert.equal(res.alreadyOptimal, false)
  assert.equal(res.pieces.length, 1)
  assert.deepEqual(res.placed, {r: 1, c: 1, kind: 'curve', rot: 2})
})

test('hint places 1 correct track touching the last correct track placed', () => {
  const puzzle = getCuratedPuzzle(0)
  const optimal = getOptimalRoute(puzzle.id)

  // Placed (1,1) right, then (0,0) wrong, then (4,1) right (Depot B terminal)
  // Last correct track placed is (4,1) -> hint must place (3,1) touching (4,1)
  const board: PlacedPiece[] = [
    {r: 1, c: 1, kind: 'curve', rot: 2},
    {r: 0, c: 0, kind: 'straight', rot: 0},
    {r: 4, c: 1, kind: 'curve', rot: 3},
  ]

  const res = computeHint(puzzle, {pieces: board}, optimal)
  assert.equal(res.clearedWrong, false)
  assert.ok(res.placed)
  assert.equal(res.placed.r, 3)
  assert.equal(res.placed.c, 1)
  assert.equal(res.placed.kind, 'switch')
  const manhattanFromLastCorrect =
    Math.abs(res.placed.r - 4) + Math.abs(res.placed.c - 1)
  assert.equal(manhattanFromLastCorrect, 1)
})

test('hint trims wrong pieces of same kind when supply is exhausted and solves step-by-step', () => {
  const puzzle = getCuratedPuzzle(0) // switch supply is 2
  const optimal = getOptimalRoute(puzzle.id)

  // (4,1) correct, plus both switches used in wrong spots (0,1) and (0,3)
  const board: PlacedPiece[] = [
    {r: 4, c: 1, kind: 'curve', rot: 3},
    {r: 0, c: 1, kind: 'switch', rot: 0},
    {r: 0, c: 3, kind: 'switch', rot: 0},
  ]

  const step1 = computeHint(puzzle, {pieces: board}, optimal)
  assert.ok(step1.placed)
  assert.equal(step1.placed.kind, 'switch')
  const usedSwitches = countUsedPieces(step1.pieces).switch
  assert.ok(usedSwitches <= puzzle.supply.switch)

  // Repeatedly applying hint from an empty board reaches the optimal solution
  let current: PlacedPiece[] = []
  for (let step = 0; step < puzzle.optimalTiles; step++) {
    const h = computeHint(puzzle, {pieces: current}, optimal)
    assert.ok(h.placed, `Expected hint piece at step ${step}`)
    current = h.pieces
  }

  const finalSim = simulate(puzzle, {pieces: current})
  assert.equal(finalSim.status, 'WIN')
  assert.equal(finalSim.isOptimal, true)

  const afterComplete = computeHint(puzzle, {pieces: current}, optimal)
  assert.equal(afterComplete.alreadyOptimal, true)
  assert.equal(afterComplete.placed, null)
})

test('piece connection, remaining supply, smart rotation, and duration helpers', () => {
  assert.deepEqual(getPieceConnections('straight', 0), ['N', 'S'])
  assert.deepEqual(getPieceConnections('straight', 1), ['E', 'W'])
  assert.deepEqual(getPieceConnections('curve', 1), ['E', 'S'])
  assert.deepEqual(getPieceConnections('switch', 2), ['N', 'S', 'W'])
  assert.deepEqual(getPieceConnections('cross', 0), ['N', 'E', 'S', 'W'])

  const puzzle = getCuratedPuzzle(0)
  const remaining = getRemainingSupply(puzzle.supply, [
    {r: 1, c: 1, kind: 'curve', rot: 2},
  ])
  assert.equal(remaining.curve, puzzle.supply.curve - 1)

  const rot = suggestRotation(1, 1, 'curve', [], puzzle)
  const conns = getPieceConnections('curve', rot)
  assert.ok(conns.includes('W'))
  assert.ok(!conns.includes('E')) // avoids water at (1,2)

  assert.equal(formatDuration(4250), '4.3s')
  assert.equal(formatDuration(65400), '1:05.4')
})

test('procedural daily map generator produces deterministic solvable optimal maps across 60 days', () => {
  const base = new Date(Date.UTC(2026, 11, 1))
  const seenIds = new Set<string>()

  for (let i = 0; i < 60; i++) {
    const d = new Date(base)
    d.setUTCDate(base.getUTCDate() + i)
    const dateStr = d.toISOString().slice(0, 10)

    const bundleA = getDailyPuzzleBundle(dateStr)
    const bundleB = getDailyPuzzleBundle(dateStr)
    assert.deepEqual(bundleA, bundleB)

    const {puzzle, optimalRoute} = bundleA
    seenIds.add(puzzle.id)
    assert.equal(optimalRoute.length, puzzle.optimalTiles)
    assert.ok(totalPieceCount(puzzle.supply) > puzzle.optimalTiles)

    const counts = countUsedPieces(optimalRoute)
    assert.ok(
      counts.switch + counts.cross >= 1,
      `${dateStr} should require switch or cross interaction`,
    )
    for (const kind of PIECE_KINDS) {
      assert.ok(counts[kind] <= puzzle.supply[kind])
    }

    const sim = simulate(puzzle, {pieces: optimalRoute})
    assert.equal(sim.status, 'WIN')
    assert.equal(sim.isOptimal, true)
    assert.equal(sim.ticks, puzzle.optimalTicks)

    // Verify repeated computeHint solves the generated map end-to-end
    let pieces: PlacedPiece[] = []
    for (let s = 0; s < puzzle.optimalTiles; s++) {
      const h = computeHint(puzzle, {pieces}, optimalRoute)
      assert.ok(h.placed, `Expected hint step ${s} on ${dateStr}`)
      pieces = h.pieces
    }
    const hintSim = simulate(puzzle, {pieces})
    assert.equal(hintSim.status, 'WIN')
    assert.equal(hintSim.isOptimal, true)
  }

  assert.equal(seenIds.size, 60)
})
