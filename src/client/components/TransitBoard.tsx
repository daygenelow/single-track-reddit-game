import React, {useRef} from 'react'
import {GRID_SIZE, keyOf} from '../../shared/sim.ts'
import type {BoardState, Coord, PuzzleDef, SimTick} from '../../shared/types.ts'
import {EDGE_POINT, PieceArtwork} from './PieceIcon.tsx'

interface Props {
  puzzle: PuzzleDef
  board: BoardState
  activeFrame: SimTick | null
  failAt: Coord | null
  selectedCell: Coord | null
  isSimulating: boolean
  showOnboardingHint: boolean
  onCellClick: (r: number, c: number) => void
  onCellRemove: (r: number, c: number) => void
}

const CELL = 60
const SIZE = CELL * GRID_SIZE // 360x360 viewBox
const LINE_COLOR = {A: '#D9381E', B: '#0057B8'}

export const TransitBoard: React.FC<Props> = ({
  puzzle,
  board,
  activeFrame,
  failAt,
  selectedCell,
  isSimulating,
  showOnboardingHint,
  onCellClick,
  onCellRemove,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null)

  const obstacleMap = new Map(puzzle.obstacles.map(o => [keyOf(o.r, o.c), o]))
  const depotMap = new Map(puzzle.depots.map(d => [keyOf(d.r, d.c), d]))
  const stationMap = new Map(puzzle.stations.map(s => [keyOf(s.r, s.c), s]))

  const getCellFromClient = (
    clientX: number,
    clientY: number,
  ): Coord | null => {
    const svg = svgRef.current
    if (!svg) return null
    const rect = svg.getBoundingClientRect()
    const x = ((clientX - rect.left) / rect.width) * SIZE
    const y = ((clientY - rect.top) / rect.height) * SIZE
    const c = Math.floor(x / CELL)
    const r = Math.floor(y / CELL)
    if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return null
    return {r, c}
  }

  const isFixedCell = (r: number, c: number): boolean => {
    const k = keyOf(r, c)
    return obstacleMap.has(k) || depotMap.has(k) || stationMap.has(k)
  }

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isSimulating) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const cell = getCellFromClient(e.clientX, e.clientY)
    if (!cell || isFixedCell(cell.r, cell.c)) return
    onCellClick(cell.r, cell.c)
  }

  const handleContextMenu = (e: React.MouseEvent<SVGSVGElement>) => {
    e.preventDefault()
    if (isSimulating) return
    const cell = getCellFromClient(e.clientX, e.clientY)
    if (!cell || isFixedCell(cell.r, cell.c)) return
    onCellRemove(cell.r, cell.c)
  }

  const liveSwitches = activeFrame?.switches
  const depotA = puzzle.depots[0]

  return (
    <div className='relative flex items-center justify-center'>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className='w-[min(84vw,296px)] sm:w-[304px] aspect-square bg-[#F5F2EB] border-2 border-[#111111] select-none touch-none cursor-pointer'
        onPointerDown={handlePointerDown}
        onContextMenu={handleContextMenu}
      >
        <title>Single-Track Transit Board</title>
        <defs>
          <pattern
            id='hatch-water'
            width='8'
            height='8'
            patternUnits='userSpaceOnUse'
            patternTransform='rotate(45)'
          >
            <rect width='8' height='8' fill='#C9D9DC' />
            <line
              x1='0'
              y1='0'
              x2='0'
              y2='8'
              stroke='#AEC3C7'
              strokeWidth='2'
            />
          </pattern>
          <pattern
            id='hatch-park'
            width='8'
            height='8'
            patternUnits='userSpaceOnUse'
            patternTransform='rotate(-45)'
          >
            <rect width='8' height='8' fill='#D3DEC9' />
            <line
              x1='0'
              y1='0'
              x2='0'
              y2='8'
              stroke='#BACAA9'
              strokeWidth='2'
            />
          </pattern>
        </defs>

        {/* Architectural Grid Hairlines */}
        {Array.from({length: GRID_SIZE - 1}).map((_, i) => (
          <React.Fragment key={i}>
            <line
              x1={(i + 1) * CELL}
              y1={0}
              x2={(i + 1) * CELL}
              y2={SIZE}
              stroke='#DDD8CE'
              strokeWidth='1'
            />
            <line
              x1={0}
              y1={(i + 1) * CELL}
              x2={SIZE}
              y2={(i + 1) * CELL}
              stroke='#DDD8CE'
              strokeWidth='1'
            />
          </React.Fragment>
        ))}

        {/* Obstacles */}
        {puzzle.obstacles.map(o => (
          <rect
            key={keyOf(o.r, o.c)}
            x={o.c * CELL + 2}
            y={o.r * CELL + 2}
            width={CELL - 4}
            height={CELL - 4}
            fill={o.kind === 'water' ? 'url(#hatch-water)' : 'url(#hatch-park)'}
            stroke='#111111'
            strokeOpacity='0.15'
          />
        ))}

        {/* Contextual Onboarding Hint */}
        {showOnboardingHint && (
          <line
            x1={depotA.c * CELL + 30}
            y1={depotA.r * CELL + 30}
            x2={
              (depotA.c +
                (depotA.dir === 'E' ? 1 : depotA.dir === 'W' ? -1 : 0)) *
                CELL +
              30
            }
            y2={
              (depotA.r +
                (depotA.dir === 'S' ? 1 : depotA.dir === 'N' ? -1 : 0)) *
                CELL +
              30
            }
            stroke='#D9381E'
            strokeWidth='6'
            strokeDasharray='6 6'
            strokeLinecap='round'
            className='animate-pulse'
          />
        )}

        {/* Placed Explicit Track Pieces */}
        {board.pieces.map(piece => {
          const k = keyOf(piece.r, piece.c)
          const swState = liveSwitches
            ? (liveSwitches[k] ?? piece.sw ?? 0)
            : (piece.sw ?? 0)
          const isSelected =
            !isSimulating &&
            selectedCell?.r === piece.r &&
            selectedCell?.c === piece.c

          return (
            <g
              key={k}
              transform={`translate(${piece.c * CELL},${piece.r * CELL})`}
            >
              {isSelected && (
                <rect
                  x={2}
                  y={2}
                  width={CELL - 4}
                  height={CELL - 4}
                  fill='#111111'
                  fillOpacity='0.06'
                  stroke='#111111'
                  strokeWidth='2'
                  strokeDasharray='4 3'
                />
              )}
              <PieceArtwork
                kind={piece.kind}
                rot={piece.rot}
                sw={swState}
                showSwitchBadge={piece.kind === 'switch'}
              />
            </g>
          )
        })}

        {/* Depots */}
        {puzzle.depots.map(d => {
          const [ex, ey] = EDGE_POINT[d.dir]
          return (
            <g
              key={`depot-${d.line}`}
              transform={`translate(${d.c * CELL},${d.r * CELL})`}
            >
              <line
                x1={30}
                y1={30}
                x2={ex}
                y2={ey}
                stroke='#222222'
                strokeWidth='10'
                strokeLinecap='round'
              />
              <line
                x1={30}
                y1={30}
                x2={ex}
                y2={ey}
                stroke='#F5F2EB'
                strokeWidth='2'
                strokeDasharray='3 5'
              />
              <rect
                x={8}
                y={8}
                width={44}
                height={44}
                rx={4}
                fill={LINE_COLOR[d.line]}
                stroke='#111111'
                strokeWidth='2'
              />
              <text
                x={30}
                y={36}
                textAnchor='middle'
                fill='#F5F2EB'
                fontSize='20'
                fontWeight='800'
              >
                {d.line}
              </text>
            </g>
          )
        })}

        {/* Stations */}
        {puzzle.stations.map(s => (
          <g
            key={`station-${s.line}`}
            transform={`translate(${s.c * CELL},${s.r * CELL})`}
          >
            <circle
              cx={30}
              cy={30}
              r={21}
              fill='#F5F2EB'
              stroke={LINE_COLOR[s.line]}
              strokeWidth='5'
            />
            <text
              x={30}
              y={36}
              textAnchor='middle'
              fill='#111111'
              fontSize='18'
              fontWeight='800'
            >
              {s.line}
            </text>
          </g>
        ))}

        {/* Live Animated Trains */}
        {activeFrame &&
          (['A', 'B'] as const).map(line => {
            const tr = activeFrame.trains[line]
            return (
              <g
                key={`train-${line}`}
                style={{
                  transform: `translate(${tr.c * CELL + 30}px, ${tr.r * CELL + 30}px)`,
                  transition: 'transform 320ms linear',
                }}
              >
                <circle
                  r={14}
                  fill={LINE_COLOR[line]}
                  stroke='#111111'
                  strokeWidth='2.5'
                />
                <text
                  y={5}
                  textAnchor='middle'
                  fill='#F5F2EB'
                  fontSize='13'
                  fontWeight='800'
                >
                  {line}
                </text>
              </g>
            )
          })}

        {/* Collision / Derail Impact Ring */}
        {failAt && (
          <g
            transform={`translate(${failAt.c * CELL + 30}, ${failAt.r * CELL + 30})`}
          >
            <circle
              cx={0}
              cy={0}
              r={24}
              fill='none'
              stroke='#FF2A2A'
              strokeWidth='4'
              className='animate-ping'
            />
          </g>
        )}
      </svg>

      {showOnboardingHint && (
        <div className='pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#111111] text-[#F5F2EB] text-[10px] font-bold tracking-wider uppercase px-2.5 py-0.5'>
          Select piece below &middot; Tap cell to lay
        </div>
      )}
    </div>
  )
}
