import assert from 'node:assert/strict'
import {test} from 'node:test'
import {CURATED_OPTIMAL_ROUTES, CURATED_PACK, getDailyPuzzle} from './puzzle.ts'
import {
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

test('all 14 curated puzzles have valid fixed optimal routes and excess supply', () => {
  for (let i = 0; i < CURATED_PACK.length; i++) {
    const puzzle = getDailyPuzzle('2026-10-16', i)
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

test('valid suboptimal route using excess pieces wins with isOptimal=false', () => {
  const puzzle = getDailyPuzzle('2026-10-16', 0) // hudson-choke (opt 9 tiles, supply 14)
  // Build a longer 11-tile suboptimal route using excess pieces or detour?
  // Wait: let's verify a 11-tile valid route on hudson-choke:
  // A: (1,1)SW -> (2,1)S -> (3,1)NES(sw=1) -> (3,2)EW -> (3,3)EW -> (3,4)EW -> (3,5)NSW(sw=0) -> (2,5)N -> Station B? No, A goes S to (4,5).
  // Add an extra loop/detour at (1,1) -> (0,1)? Wait: supply has 7 straight, 4 curve, 2 switch, 1 cross.
  // A: (1,1)ES -> (1,2 is water) -> so A goes (1,1)SW -> (2,1)NS -> (3,1)SW? Let's send B via (4,1)NE -> (4,2 is water) -> wait:
  // Suboptimal detour for B after (3,5): instead of (2,5), go (3,5)EW -> ... no, (3,5) is col 5.
  // Detour for A before (4,5): from (3,5) go (4,5 is station) -> detour A at (3,3): (3,3)SW -> (4,3)NE -> (4,4)EW -> Station A (4,5),
  // while B continues (3,3) -> (3,4)EW -> (3,5)NW -> (2,5)NS -> Station B (1,5)!
  // Let's trace that!
  // (3,3) connects W(3,2), S(4,3), E(3,4) -> switch rot 1 (ESW)!
  // Tick 4: B at (3,3) from W -> exits={E, S}. If sw=0, goes E to (3,4)->(3,5)->(2,5)->(1,5)!
  // Tick 5: A at (3,3) from W -> flips to sw=1 -> goes S to (4,3)->(4,4)->(4,5)!
  // Total tiles: (1,1),(2,1),(3,1),(4,1),(3,2),(3,3),(3,4),(3,5),(2,5),(4,3),(4,4) = 11 tiles!
  // Pieces used: 6 straight, 3 curve, 2 switch (all within supply: 7 straight, 4 curve, 2 switch, 1 cross)!
  const suboptimalPieces: PlacedPiece[] = [
    {r: 1, c: 1, kind: 'curve', rot: 2},
    {r: 2, c: 1, kind: 'straight', rot: 0},
    {r: 3, c: 1, kind: 'switch', rot: 0, sw: 1},
    {r: 4, c: 1, kind: 'curve', rot: 3},
    {r: 3, c: 2, kind: 'straight', rot: 1},
    {r: 3, c: 3, kind: 'switch', rot: 1, sw: 0},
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
  const puzzle = getDailyPuzzle('2026-10-16', 0) // Depot A at (1,0) dir E -> enters (1,1) from W
  const sim = simulate(puzzle, {
    pieces: [{r: 1, c: 1, kind: 'straight', rot: 0}], // N-S only, no W entry
  })
  assert.equal(sim.status, 'DERAIL')
})

test('exceeding piece supply returns OVER_SUPPLY', () => {
  const puzzle = getDailyPuzzle('2026-10-16', 0) // cross supply is 1
  const sim = simulate(puzzle, {
    pieces: [
      {r: 1, c: 1, kind: 'cross', rot: 0},
      {r: 2, c: 1, kind: 'cross', rot: 0},
    ],
  })
  assert.equal(sim.status, 'OVER_SUPPLY')
})

test('incorrect switch initial state causes failure on hudson-choke', () => {
  const puzzle = getDailyPuzzle('2026-10-16', 0)
  const optimal = CURATED_OPTIMAL_ROUTES[puzzle.id]
  assert.ok(optimal)
  const broken = optimal.map(p =>
    p.r === 3 && p.c === 1 ? {...p, sw: 0 as const} : p,
  )
  const sim = simulate(puzzle, {pieces: broken})
  assert.notEqual(sim.status, 'WIN')
})

test('piece connection, remaining supply, smart rotation, and duration helpers', () => {
  assert.deepEqual(getPieceConnections('straight', 0), ['N', 'S'])
  assert.deepEqual(getPieceConnections('straight', 1), ['E', 'W'])
  assert.deepEqual(getPieceConnections('curve', 1), ['E', 'S'])
  assert.deepEqual(getPieceConnections('switch', 2), ['N', 'S', 'W'])
  assert.deepEqual(getPieceConnections('cross', 0), ['N', 'E', 'S', 'W'])

  const puzzle = getDailyPuzzle('2026-10-16', 0)
  const remaining = getRemainingSupply(puzzle.supply, [
    {r: 1, c: 1, kind: 'curve', rot: 2},
  ])
  assert.equal(remaining.curve, puzzle.supply.curve - 1)

  // At (1,1), Depot A exits E toward (1,1) and (1,2) is water -> straight should suggest E-W or curve should connect W
  const rot = suggestRotation(1, 1, 'curve', [], puzzle)
  const conns = getPieceConnections('curve', rot)
  assert.ok(conns.includes('W'))
  assert.ok(!conns.includes('E')) // avoids water at (1,2)

  assert.equal(formatDuration(4250), '4.3s')
  assert.equal(formatDuration(65400), '1:05.4')
})
