import type {PlacedPiece, PuzzleDef} from './types.ts'

function hashDate(dateStr: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i)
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

/** 14 hand-tuned 6x6 puzzles with fixed optimal routes and constrained piece supplies (with excess) */
export const CURATED_PACK: Omit<PuzzleDef, 'edition' | 'date'>[] = [
  {
    id: 'hudson-choke',
    name: 'HUDSON CHOKEPOINT',
    optimalTiles: 9,
    optimalTicks: 8,
    supply: {straight: 7, curve: 4, switch: 2, cross: 1},
    depots: [
      {line: 'A', r: 1, c: 0, dir: 'E'},
      {line: 'B', r: 4, c: 0, dir: 'E'},
    ],
    stations: [
      {line: 'A', r: 4, c: 5},
      {line: 'B', r: 1, c: 5},
    ],
    obstacles: [
      {r: 0, c: 2, kind: 'water'},
      {r: 1, c: 2, kind: 'water'},
      {r: 4, c: 2, kind: 'water'},
      {r: 5, c: 2, kind: 'water'},
      {r: 2, c: 4, kind: 'park'},
    ],
  },
  {
    id: 'midtown-cross',
    name: 'MIDTOWN CROSSING',
    optimalTiles: 7,
    optimalTicks: 8,
    supply: {straight: 6, curve: 3, switch: 2, cross: 1},
    depots: [
      {line: 'A', r: 0, c: 1, dir: 'S'},
      {line: 'B', r: 2, c: 0, dir: 'E'},
    ],
    stations: [
      {line: 'A', r: 5, c: 4},
      {line: 'B', r: 2, c: 5},
    ],
    obstacles: [
      {r: 0, c: 3, kind: 'park'},
      {r: 1, c: 3, kind: 'park'},
      {r: 4, c: 1, kind: 'water'},
      {r: 4, c: 2, kind: 'water'},
    ],
  },
  {
    id: 'east-river-switch',
    name: 'EAST RIVER SWITCH',
    optimalTiles: 14,
    optimalTicks: 10,
    supply: {straight: 11, curve: 4, switch: 3, cross: 1},
    depots: [
      {line: 'A', r: 0, c: 0, dir: 'E'},
      {line: 'B', r: 5, c: 0, dir: 'E'},
    ],
    stations: [
      {line: 'A', r: 5, c: 5},
      {line: 'B', r: 0, c: 5},
    ],
    obstacles: [
      {r: 1, c: 2, kind: 'water'},
      {r: 2, c: 2, kind: 'water'},
      {r: 3, c: 3, kind: 'park'},
      {r: 4, c: 3, kind: 'park'},
    ],
  },
  {
    id: 'central-loop',
    name: 'CENTRAL PARK BYPASS',
    optimalTiles: 10,
    optimalTicks: 8,
    supply: {straight: 8, curve: 3, switch: 3, cross: 1},
    depots: [
      {line: 'A', r: 1, c: 0, dir: 'E'},
      {line: 'B', r: 0, c: 4, dir: 'S'},
    ],
    stations: [
      {line: 'A', r: 4, c: 5},
      {line: 'B', r: 5, c: 1},
    ],
    obstacles: [
      {r: 2, c: 2, kind: 'park'},
      {r: 2, c: 3, kind: 'park'},
      {r: 3, c: 2, kind: 'park'},
      {r: 3, c: 3, kind: 'park'},
    ],
  },
  {
    id: 'canal-split',
    name: 'CANAL STREET SPLIT',
    optimalTiles: 9,
    optimalTicks: 9,
    supply: {straight: 5, curve: 5, switch: 3, cross: 1},
    depots: [
      {line: 'A', r: 2, c: 0, dir: 'E'},
      {line: 'B', r: 5, c: 2, dir: 'N'},
    ],
    stations: [
      {line: 'A', r: 0, c: 5},
      {line: 'B', r: 2, c: 5},
    ],
    obstacles: [
      {r: 0, c: 2, kind: 'water'},
      {r: 1, c: 2, kind: 'water'},
      {r: 4, c: 4, kind: 'park'},
      {r: 5, c: 4, kind: 'park'},
    ],
  },
  {
    id: 'battery-neck',
    name: 'BATTERY NECK',
    optimalTiles: 9,
    optimalTicks: 8,
    supply: {straight: 7, curve: 3, switch: 3, cross: 1},
    depots: [
      {line: 'A', r: 0, c: 2, dir: 'S'},
      {line: 'B', r: 0, c: 3, dir: 'S'},
    ],
    stations: [
      {line: 'A', r: 5, c: 5},
      {line: 'B', r: 5, c: 0},
    ],
    obstacles: [
      {r: 2, c: 0, kind: 'water'},
      {r: 2, c: 1, kind: 'water'},
      {r: 2, c: 4, kind: 'water'},
      {r: 2, c: 5, kind: 'water'},
    ],
  },
  {
    id: 'harlem-merge',
    name: 'HARLEM MERGE',
    optimalTiles: 10,
    optimalTicks: 8,
    supply: {straight: 6, curve: 5, switch: 3, cross: 1},
    depots: [
      {line: 'A', r: 0, c: 0, dir: 'S'},
      {line: 'B', r: 3, c: 0, dir: 'E'},
    ],
    stations: [
      {line: 'A', r: 3, c: 5},
      {line: 'B', r: 0, c: 5},
    ],
    obstacles: [
      {r: 1, c: 1, kind: 'park'},
      {r: 1, c: 2, kind: 'park'},
      {r: 4, c: 3, kind: 'water'},
      {r: 5, c: 3, kind: 'water'},
    ],
  },
  {
    id: 'queens-bridge',
    name: 'QUEENSBORO BRIDGE',
    optimalTiles: 9,
    optimalTicks: 9,
    supply: {straight: 6, curve: 4, switch: 3, cross: 1},
    depots: [
      {line: 'A', r: 1, c: 0, dir: 'E'},
      {line: 'B', r: 4, c: 0, dir: 'E'},
    ],
    stations: [
      {line: 'A', r: 1, c: 5},
      {line: 'B', r: 4, c: 5},
    ],
    obstacles: [
      {r: 0, c: 3, kind: 'water'},
      {r: 1, c: 3, kind: 'water'},
      {r: 3, c: 3, kind: 'water'},
      {r: 4, c: 3, kind: 'water'},
      {r: 5, c: 3, kind: 'water'},
    ],
  },
  {
    id: 'fulton-hub',
    name: 'FULTON HUB',
    optimalTiles: 8,
    optimalTicks: 12,
    supply: {straight: 3, curve: 5, switch: 4, cross: 1},
    depots: [
      {line: 'A', r: 5, c: 1, dir: 'N'},
      {line: 'B', r: 1, c: 5, dir: 'W'},
    ],
    stations: [
      {line: 'A', r: 0, c: 4},
      {line: 'B', r: 4, c: 0},
    ],
    obstacles: [
      {r: 0, c: 1, kind: 'park'},
      {r: 1, c: 1, kind: 'park'},
      {r: 4, c: 4, kind: 'water'},
      {r: 5, c: 4, kind: 'water'},
    ],
  },
  {
    id: 'astoria-bend',
    name: 'ASTORIA BEND',
    optimalTiles: 9,
    optimalTicks: 8,
    supply: {straight: 4, curve: 6, switch: 3, cross: 1},
    depots: [
      {line: 'A', r: 0, c: 0, dir: 'E'},
      {line: 'B', r: 2, c: 0, dir: 'E'},
    ],
    stations: [
      {line: 'A', r: 5, c: 3},
      {line: 'B', r: 5, c: 5},
    ],
    obstacles: [
      {r: 1, c: 3, kind: 'water'},
      {r: 2, c: 3, kind: 'water'},
      {r: 3, c: 1, kind: 'park'},
      {r: 4, c: 1, kind: 'park'},
    ],
  },
  {
    id: 'soho-weave',
    name: 'SOHO WEAVE',
    optimalTiles: 12,
    optimalTicks: 7,
    supply: {straight: 7, curve: 7, switch: 2, cross: 1},
    depots: [
      {line: 'A', r: 0, c: 5, dir: 'W'},
      {line: 'B', r: 5, c: 0, dir: 'E'},
    ],
    stations: [
      {line: 'A', r: 5, c: 5},
      {line: 'B', r: 0, c: 0},
    ],
    obstacles: [
      {r: 2, c: 1, kind: 'park'},
      {r: 2, c: 4, kind: 'park'},
      {r: 3, c: 1, kind: 'water'},
      {r: 3, c: 4, kind: 'water'},
    ],
  },
  {
    id: 'lexington-express',
    name: 'LEXINGTON EXPRESS',
    optimalTiles: 9,
    optimalTicks: 8,
    supply: {straight: 7, curve: 4, switch: 2, cross: 1},
    depots: [
      {line: 'A', r: 0, c: 1, dir: 'S'},
      {line: 'B', r: 0, c: 4, dir: 'S'},
    ],
    stations: [
      {line: 'A', r: 5, c: 4},
      {line: 'B', r: 5, c: 1},
    ],
    obstacles: [
      {r: 2, c: 0, kind: 'park'},
      {r: 2, c: 5, kind: 'park'},
      {r: 3, c: 0, kind: 'water'},
      {r: 3, c: 5, kind: 'water'},
    ],
  },
  {
    id: 'brooklyn-neck',
    name: 'BROOKLYN NECK',
    optimalTiles: 7,
    optimalTicks: 5,
    supply: {straight: 7, curve: 3, switch: 2, cross: 1},
    depots: [
      {line: 'A', r: 1, c: 0, dir: 'E'},
      {line: 'B', r: 5, c: 3, dir: 'N'},
    ],
    stations: [
      {line: 'A', r: 1, c: 5},
      {line: 'B', r: 0, c: 3},
    ],
    obstacles: [
      {r: 0, c: 1, kind: 'water'},
      {r: 3, c: 1, kind: 'park'},
      {r: 3, c: 4, kind: 'park'},
      {r: 4, c: 4, kind: 'water'},
    ],
  },
  {
    id: 'grand-central',
    name: 'GRAND CENTRAL',
    optimalTiles: 8,
    optimalTicks: 8,
    supply: {straight: 5, curve: 4, switch: 3, cross: 1},
    depots: [
      {line: 'A', r: 2, c: 0, dir: 'E'},
      {line: 'B', r: 0, c: 2, dir: 'S'},
    ],
    stations: [
      {line: 'A', r: 3, c: 5},
      {line: 'B', r: 5, c: 3},
    ],
    obstacles: [
      {r: 1, c: 4, kind: 'park'},
      {r: 4, c: 1, kind: 'water'},
      {r: 0, c: 5, kind: 'water'},
      {r: 5, c: 0, kind: 'park'},
    ],
  },
]

/** Verified canonical fixed optimal route for each puzzle (kept off InitResponse) */
export const CURATED_OPTIMAL_ROUTES: Record<string, PlacedPiece[]> = {
  'hudson-choke': [
    {r: 1, c: 1, kind: 'curve', rot: 2},
    {r: 2, c: 1, kind: 'straight', rot: 0},
    {r: 3, c: 1, kind: 'switch', rot: 0, sw: 1},
    {r: 3, c: 2, kind: 'straight', rot: 1},
    {r: 3, c: 3, kind: 'straight', rot: 1},
    {r: 3, c: 4, kind: 'straight', rot: 1},
    {r: 3, c: 5, kind: 'switch', rot: 2, sw: 0},
    {r: 4, c: 1, kind: 'curve', rot: 3},
    {r: 2, c: 5, kind: 'straight', rot: 0},
  ],
  'midtown-cross': [
    {r: 1, c: 1, kind: 'straight', rot: 0},
    {r: 2, c: 1, kind: 'switch', rot: 3, sw: 1},
    {r: 2, c: 2, kind: 'straight', rot: 1},
    {r: 2, c: 3, kind: 'straight', rot: 1},
    {r: 2, c: 4, kind: 'switch', rot: 1, sw: 0},
    {r: 3, c: 4, kind: 'straight', rot: 0},
    {r: 4, c: 4, kind: 'straight', rot: 0},
  ],
  'east-river-switch': [
    {r: 0, c: 1, kind: 'curve', rot: 2},
    {r: 1, c: 1, kind: 'straight', rot: 0},
    {r: 2, c: 1, kind: 'straight', rot: 0},
    {r: 3, c: 1, kind: 'straight', rot: 0},
    {r: 4, c: 1, kind: 'straight', rot: 0},
    {r: 5, c: 1, kind: 'switch', rot: 3, sw: 1},
    {r: 5, c: 2, kind: 'straight', rot: 1},
    {r: 5, c: 3, kind: 'straight', rot: 1},
    {r: 5, c: 4, kind: 'switch', rot: 3, sw: 0},
    {r: 4, c: 4, kind: 'straight', rot: 0},
    {r: 3, c: 4, kind: 'straight', rot: 0},
    {r: 2, c: 4, kind: 'straight', rot: 0},
    {r: 1, c: 4, kind: 'straight', rot: 0},
    {r: 0, c: 4, kind: 'curve', rot: 1},
  ],
  'central-loop': [
    {r: 1, c: 1, kind: 'straight', rot: 1},
    {r: 1, c: 2, kind: 'straight', rot: 1},
    {r: 1, c: 3, kind: 'straight', rot: 1},
    {r: 1, c: 4, kind: 'switch', rot: 2, sw: 0},
    {r: 2, c: 4, kind: 'straight', rot: 0},
    {r: 3, c: 4, kind: 'straight', rot: 0},
    {r: 4, c: 4, kind: 'switch', rot: 0, sw: 1},
    {r: 5, c: 4, kind: 'curve', rot: 3},
    {r: 5, c: 3, kind: 'straight', rot: 1},
    {r: 5, c: 2, kind: 'straight', rot: 1},
  ],
  'canal-split': [
    {r: 2, c: 1, kind: 'straight', rot: 1},
    {r: 2, c: 2, kind: 'curve', rot: 2},
    {r: 3, c: 2, kind: 'switch', rot: 0, sw: 1},
    {r: 4, c: 2, kind: 'straight', rot: 0},
    {r: 3, c: 3, kind: 'curve', rot: 3},
    {r: 2, c: 3, kind: 'straight', rot: 0},
    {r: 1, c: 3, kind: 'curve', rot: 1},
    {r: 1, c: 4, kind: 'straight', rot: 1},
    {r: 1, c: 5, kind: 'switch', rot: 2, sw: 1},
  ],
  'battery-neck': [
    {r: 1, c: 2, kind: 'curve', rot: 0},
    {r: 1, c: 3, kind: 'switch', rot: 2, sw: 0},
    {r: 2, c: 3, kind: 'straight', rot: 0},
    {r: 3, c: 3, kind: 'straight', rot: 0},
    {r: 4, c: 3, kind: 'straight', rot: 0},
    {r: 5, c: 3, kind: 'switch', rot: 3, sw: 1},
    {r: 5, c: 4, kind: 'straight', rot: 1},
    {r: 5, c: 2, kind: 'straight', rot: 1},
    {r: 5, c: 1, kind: 'straight', rot: 1},
  ],
  'harlem-merge': [
    {r: 1, c: 0, kind: 'straight', rot: 0},
    {r: 2, c: 0, kind: 'curve', rot: 0},
    {r: 2, c: 1, kind: 'curve', rot: 2},
    {r: 3, c: 1, kind: 'switch', rot: 3, sw: 1},
    {r: 3, c: 2, kind: 'straight', rot: 1},
    {r: 3, c: 3, kind: 'straight', rot: 1},
    {r: 3, c: 4, kind: 'switch', rot: 3, sw: 0},
    {r: 2, c: 4, kind: 'straight', rot: 0},
    {r: 1, c: 4, kind: 'straight', rot: 0},
    {r: 0, c: 4, kind: 'curve', rot: 1},
  ],
  'queens-bridge': [
    {r: 1, c: 1, kind: 'curve', rot: 2},
    {r: 2, c: 1, kind: 'switch', rot: 0, sw: 0},
    {r: 3, c: 1, kind: 'straight', rot: 0},
    {r: 4, c: 1, kind: 'curve', rot: 3},
    {r: 2, c: 2, kind: 'straight', rot: 1},
    {r: 2, c: 3, kind: 'straight', rot: 1},
    {r: 2, c: 4, kind: 'straight', rot: 1},
    {r: 2, c: 5, kind: 'switch', rot: 2, sw: 0},
    {r: 3, c: 5, kind: 'straight', rot: 0},
  ],
  'fulton-hub': [
    {r: 4, c: 1, kind: 'switch', rot: 2, sw: 0},
    {r: 3, c: 1, kind: 'curve', rot: 1},
    {r: 3, c: 2, kind: 'switch', rot: 3, sw: 0},
    {r: 2, c: 2, kind: 'curve', rot: 1},
    {r: 2, c: 3, kind: 'switch', rot: 2, sw: 0},
    {r: 1, c: 3, kind: 'curve', rot: 1},
    {r: 1, c: 4, kind: 'switch', rot: 3, sw: 1},
    {r: 3, c: 3, kind: 'curve', rot: 3},
  ],
  'astoria-bend': [
    {r: 0, c: 1, kind: 'curve', rot: 2},
    {r: 1, c: 1, kind: 'straight', rot: 0},
    {r: 2, c: 1, kind: 'switch', rot: 3, sw: 1},
    {r: 2, c: 2, kind: 'curve', rot: 2},
    {r: 3, c: 2, kind: 'curve', rot: 0},
    {r: 3, c: 3, kind: 'curve', rot: 2},
    {r: 4, c: 3, kind: 'switch', rot: 0, sw: 0},
    {r: 4, c: 4, kind: 'straight', rot: 1},
    {r: 4, c: 5, kind: 'curve', rot: 2},
  ],
  'soho-weave': [
    {r: 0, c: 4, kind: 'curve', rot: 1},
    {r: 1, c: 4, kind: 'curve', rot: 0},
    {r: 1, c: 5, kind: 'curve', rot: 2},
    {r: 2, c: 5, kind: 'straight', rot: 0},
    {r: 3, c: 5, kind: 'straight', rot: 0},
    {r: 4, c: 5, kind: 'straight', rot: 0},
    {r: 5, c: 1, kind: 'curve', rot: 3},
    {r: 4, c: 1, kind: 'curve', rot: 2},
    {r: 4, c: 0, kind: 'curve', rot: 0},
    {r: 3, c: 0, kind: 'straight', rot: 0},
    {r: 2, c: 0, kind: 'straight', rot: 0},
    {r: 1, c: 0, kind: 'straight', rot: 0},
  ],
  'lexington-express': [
    {r: 1, c: 1, kind: 'curve', rot: 0},
    {r: 1, c: 2, kind: 'straight', rot: 1},
    {r: 1, c: 3, kind: 'switch', rot: 1, sw: 0},
    {r: 1, c: 4, kind: 'curve', rot: 3},
    {r: 2, c: 3, kind: 'straight', rot: 0},
    {r: 3, c: 3, kind: 'straight', rot: 0},
    {r: 4, c: 3, kind: 'straight', rot: 0},
    {r: 5, c: 3, kind: 'switch', rot: 3, sw: 1},
    {r: 5, c: 2, kind: 'straight', rot: 1},
  ],
  'brooklyn-neck': [
    {r: 1, c: 1, kind: 'straight', rot: 1},
    {r: 1, c: 2, kind: 'straight', rot: 1},
    {r: 1, c: 3, kind: 'cross', rot: 0},
    {r: 1, c: 4, kind: 'straight', rot: 1},
    {r: 4, c: 3, kind: 'straight', rot: 0},
    {r: 3, c: 3, kind: 'straight', rot: 0},
    {r: 2, c: 3, kind: 'straight', rot: 0},
  ],
  'grand-central': [
    {r: 1, c: 1, kind: 'curve', rot: 1},
    {r: 1, c: 2, kind: 'curve', rot: 3},
    {r: 2, c: 1, kind: 'switch', rot: 3, sw: 1},
    {r: 2, c: 2, kind: 'straight', rot: 1},
    {r: 2, c: 3, kind: 'curve', rot: 2},
    {r: 3, c: 3, kind: 'switch', rot: 0, sw: 0},
    {r: 3, c: 4, kind: 'straight', rot: 1},
    {r: 4, c: 3, kind: 'straight', rot: 0},
  ],
}

export function getUtcDateKey(offsetDays = 0): string {
  const now = new Date()
  now.setUTCDate(now.getUTCDate() + offsetDays)
  return now.toISOString().slice(0, 10)
}

export function getDailyPuzzle(
  dateStr: string,
  devSeedOverride?: number,
): PuzzleDef {
  const epoch = Date.UTC(2026, 9, 16) // Edition #1 anchor
  const [y = 2026, m = 1, d = 1] = dateStr.split('-').map(Number)
  const current = Date.UTC(y, m - 1, d)
  const edition = Math.max(1, Math.floor((current - epoch) / 86_400_000) + 1)

  if (typeof devSeedOverride === 'number') {
    const picked = CURATED_PACK[devSeedOverride % CURATED_PACK.length]
    if (!picked) throw new Error('Missing puzzle in curated pack')
    return {...picked, edition, date: dateStr}
  }

  const rng = mulberry32(hashDate(dateStr))
  const idx =
    edition - 1 < CURATED_PACK.length
      ? edition - 1
      : Math.floor(rng() * CURATED_PACK.length)

  const selected = CURATED_PACK[idx]
  if (!selected) throw new Error('Missing daily puzzle in curated pack')
  return {
    ...selected,
    edition,
    date: dateStr,
  }
}
