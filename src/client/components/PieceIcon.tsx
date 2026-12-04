import type React from 'react'
import {getPieceConnections} from '../../shared/sim.ts'
import type {Dir, PieceKind} from '../../shared/types.ts'

export const EDGE_POINT: Record<Dir, readonly [number, number]> = {
  N: [30, 0],
  E: [60, 30],
  S: [30, 60],
  W: [0, 30],
}

interface PieceArtworkProps {
  kind: PieceKind
  rot: 0 | 1 | 2 | 3
  strokeWidth?: number
  showSwitchHub?: boolean
}

/** Shared SVG track rendering used by both the 6x6 board cells and UI icons */
export const PieceArtwork: React.FC<PieceArtworkProps> = ({
  kind,
  rot,
  strokeWidth = 10,
  showSwitchHub = true,
}) => {
  const conns = getPieceConnections(kind, rot)
  const [d0, d1] = conns

  if (kind === 'straight' && d0 && d1) {
    const [x1, y1] = EDGE_POINT[d0]
    const [x2, y2] = EDGE_POINT[d1]
    return (
      <g>
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke='#222222'
          strokeWidth={strokeWidth}
          strokeLinecap='butt'
        />
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke='#F5F2EB'
          strokeWidth={2}
          strokeDasharray='3 5'
        />
      </g>
    )
  }

  if (kind === 'curve' && d0 && d1) {
    const [x1, y1] = EDGE_POINT[d0]
    const [x2, y2] = EDGE_POINT[d1]
    const d = `M ${x1} ${y1} Q 30 30 ${x2} ${y2}`
    return (
      <g>
        <path
          d={d}
          fill='none'
          stroke='#222222'
          strokeWidth={strokeWidth}
          strokeLinecap='butt'
        />
        <path
          d={d}
          fill='none'
          stroke='#F5F2EB'
          strokeWidth={2}
          strokeDasharray='3 5'
        />
      </g>
    )
  }

  if (kind === 'cross') {
    return (
      <g>
        <line
          x1={30}
          y1={0}
          x2={30}
          y2={60}
          stroke='#222222'
          strokeWidth={strokeWidth}
        />
        <line
          x1={0}
          y1={30}
          x2={60}
          y2={30}
          stroke='#222222'
          strokeWidth={strokeWidth}
        />
        <line
          x1={30}
          y1={0}
          x2={30}
          y2={60}
          stroke='#F5F2EB'
          strokeWidth={2}
          strokeDasharray='3 5'
        />
        <line
          x1={0}
          y1={30}
          x2={60}
          y2={30}
          stroke='#F5F2EB'
          strokeWidth={2}
          strokeDasharray='3 5'
        />
        <rect
          x={24}
          y={24}
          width={12}
          height={12}
          fill='#222222'
          stroke='#F5F2EB'
          strokeWidth={1.5}
        />
      </g>
    )
  }

  // Smart auto-routing T-switch (3 arms)
  return (
    <g>
      {conns.map(d => {
        const [ex, ey] = EDGE_POINT[d]
        return (
          <g key={d}>
            <line
              x1={30}
              y1={30}
              x2={ex}
              y2={ey}
              stroke='#222222'
              strokeWidth={strokeWidth}
              strokeLinecap='round'
            />
            <line
              x1={30}
              y1={30}
              x2={ex}
              y2={ey}
              stroke='#F5F2EB'
              strokeWidth={2}
              strokeDasharray='3 5'
            />
          </g>
        )
      })}
      {showSwitchHub && (
        <g>
          <circle
            cx={30}
            cy={30}
            r={9.5}
            fill='#F5F2EB'
            stroke='#111111'
            strokeWidth={2.5}
          />
          <polygon points='30,24 36,30 30,36 24,30' fill='#D97706' />
        </g>
      )}
    </g>
  )
}

interface PieceIconProps {
  kind: PieceKind
  rot?: 0 | 1 | 2 | 3
  className?: string
}

export const PieceIcon: React.FC<PieceIconProps> = ({
  kind,
  rot = 0,
  className = 'w-7 h-7',
}) => (
  <svg viewBox='0 0 60 60' className={className} aria-hidden='true'>
    <PieceArtwork
      kind={kind}
      rot={rot}
      strokeWidth={11}
      showSwitchHub={kind === 'switch'}
    />
  </svg>
)
