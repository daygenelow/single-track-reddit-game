export type Dir = 'N' | 'E' | 'S' | 'W'
export type LineId = 'A' | 'B'
export type ObstacleKind = 'water' | 'park'
export type PieceKind = 'straight' | 'curve' | 'switch' | 'cross'

export type PieceCounts = Record<PieceKind, number>

export interface Coord {
  r: number // 0..5
  c: number // 0..5
}

export interface DepotSpec extends Coord {
  line: LineId
  dir: Dir // Initial departure direction
}

export interface StationSpec extends Coord {
  line: LineId
}

export interface ObstacleSpec extends Coord {
  kind: ObstacleKind
}

export interface PlacedPiece extends Coord {
  kind: PieceKind
  rot: 0 | 1 | 2 | 3 // 90-deg clockwise orientation steps
}

export interface PuzzleDef {
  id: string
  edition: number
  date: string // YYYY-MM-DD (UTC)
  name: string
  optimalTiles: number
  optimalTicks: number
  supply: PieceCounts
  depots: [DepotSpec, DepotSpec]
  stations: [StationSpec, StationSpec]
  obstacles: ObstacleSpec[]
}

export interface BoardState {
  pieces: PlacedPiece[]
}

export interface HintResult {
  pieces: PlacedPiece[]
  placed: PlacedPiece | null
  clearedWrong: boolean
  alreadyOptimal: boolean
}

export interface TrainFrame {
  line: LineId
  r: number
  c: number
  dir: Dir
  docked: boolean
}

export interface SimTick {
  tick: number
  trains: Record<LineId, TrainFrame>
}

export type SimOutcome =
  | {
      status: 'WIN'
      isOptimal: boolean
      ticks: number
      tileCount: number
      frames: SimTick[]
    }
  | {
      status:
        | 'COLLISION_VERTEX'
        | 'COLLISION_HEADON'
        | 'DERAIL'
        | 'LOOP'
        | 'OVER_SUPPLY'
      ticks: number
      at: Coord
      line?: LineId
      message: string
      frames: SimTick[]
    }

export interface UserDailyState {
  completed: boolean
  bestTimeMs: number | null
  bestTiles: number | null
  ticks: number | null
  shared: boolean
  gridHash: string | null
}

export interface UserStreak {
  current: number
  best: number
  lastPlayedDate: string | null
}

export interface InitResponse {
  puzzle: PuzzleDef
  bestRecordMs: number | null
  recordHolder: string | null
  totalPlays: number
  userDaily: UserDailyState
  streak: UserStreak
  username: string
  isModOrDev: boolean
}

export interface SubmitResponse {
  ok: boolean
  error?: string
  elapsedMs: number
  isBestPersonal: boolean
  tileCount: number
  ticks: number
  beatPercent: number
  bestRecordMs: number
  recordHolder: string
  isNewRecord: boolean
  streak: UserStreak
  unlockedFlair: string | null
}
