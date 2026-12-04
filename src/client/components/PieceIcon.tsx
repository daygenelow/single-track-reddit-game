import type React from 'react'
import {getPieceConnections} from '../../shared/sim.ts'
import type {Dir, LineId, PieceKind} from '../../shared/types.ts'

export const EDGE_POINT: Record<Dir, readonly [number, number]> = {
  N: [30, 0],
  E: [60, 30],
  S: [30, 60],
  W: [0, 30],
}

const LINE_COLOR: Record<LineId, string> = {
  A: '#D9381E',
  B: '#0057B8',
}

const DIR_ANGLE: Record<Dir, number> = {
  E: 0,
  S: 90,
  W: 180,
  N: 270,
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

interface TrainArtworkProps {
  line: LineId
  dir: Dir
  scale?: number
}

/** Top-down locomotive sprite oriented in travel direction with upright line badge */
export const TrainArtwork: React.FC<TrainArtworkProps> = ({
  line,
  dir,
  scale = 1,
}) => {
  const angle = DIR_ANGLE[dir]
  const color = LINE_COLOR[line]
  return (
    <g transform={`translate(30, 30) scale(${scale}) rotate(${angle})`}>
      {/* Wheel bogies */}
      <rect x={-16} y={-15} width={7} height={30} rx={2} fill='#111111' />
      <rect x={1} y={-15} width={7} height={30} rx={2} fill='#111111' />
      {/* Locomotive body */}
      <path
        d='M -19 -12 H 7 C 15 -12 21 -7 21 0 C 21 7 15 12 7 12 H -19 C -20.5 12 -21 11 -21 9.5 V -9.5 C -21 -11 -20.5 -12 -19 -12 Z'
        fill={color}
        stroke='#111111'
        strokeWidth={2.2}
      />
      {/* Cab windshield */}
      <path
        d='M 8 -7.5 C 12.5 -7 15.8 -4 16.5 0 C 15.8 4 12.5 7 8 7.5 Z'
        fill='#111111'
      />
      <path
        d='M 10 -5 C 12.5 -4.2 14 -2.3 14.3 0 C 14 2.3 12.5 4.2 10 5'
        fill='none'
        stroke='#F5F2EB'
        strokeWidth={1.3}
        strokeLinecap='round'
        opacity={0.75}
      />
      {/* Headlights */}
      <circle cx={19} cy={-5} r={1.8} fill='#FDE047' />
      <circle cx={19} cy={5} r={1.8} fill='#FDE047' />
      {/* Upright line badge */}
      <g transform={`translate(-6, 0) rotate(${-angle})`}>
        <circle r={8.5} fill='#F5F2EB' stroke='#111111' strokeWidth={1.6} />
        <text
          y={4}
          textAnchor='middle'
          fontSize='11.5'
          fontWeight='900'
          fill={color}
        >
          {line}
        </text>
      </g>
    </g>
  )
}

interface StationArtworkProps {
  line: LineId
}

/** Gabled transit station building with platform deck and line roundel */
export const StationArtwork: React.FC<StationArtworkProps> = ({line}) => {
  const color = LINE_COLOR[line]
  return (
    <g>
      <rect
        x={5}
        y={6}
        width={50}
        height={48}
        rx={3}
        fill='#EFECE3'
        stroke='#111111'
        strokeOpacity={0.25}
        strokeWidth={1}
      />
      {/* Station inner bay & pillars */}
      <rect x={12} y={23} width={36} height={24} fill='#F5F2EB' />
      <rect x={10} y={23} width={5} height={24} fill='#111111' />
      <rect x={45} y={23} width={5} height={24} fill='#111111' />
      {/* Gabled roof */}
      <polygon
        points='30,7 5,23 55,23'
        fill={color}
        stroke='#111111'
        strokeWidth={2}
        strokeLinejoin='round'
      />
      <circle
        cx={30}
        cy={17}
        r={3}
        fill='#F5F2EB'
        stroke='#111111'
        strokeWidth={1.2}
      />
      {/* Center station roundel */}
      <circle
        cx={30}
        cy={35}
        r={10}
        fill='#F5F2EB'
        stroke={color}
        strokeWidth={3.2}
      />
      <text
        x={30}
        y={39}
        textAnchor='middle'
        fill='#111111'
        fontSize='13'
        fontWeight='900'
      >
        {line}
      </text>
      {/* Platform deck & safety edge */}
      <rect x={5} y={47} width={50} height={7} rx={1.5} fill='#111111' />
      <line
        x1={6}
        y1={48.5}
        x2={54}
        y2={48.5}
        stroke={color}
        strokeWidth={2.2}
      />
    </g>
  )
}

export const TrainIcon: React.FC<{
  line: LineId
  dir?: Dir
  className?: string
}> = ({line, dir = 'E', className = 'w-8 h-8'}) => (
  <svg viewBox='0 0 60 60' className={className} aria-hidden='true'>
    <TrainArtwork line={line} dir={dir} />
  </svg>
)

export const StationIcon: React.FC<{
  line: LineId
  className?: string
}> = ({line, className = 'w-8 h-8'}) => (
  <svg viewBox='0 0 60 60' className={className} aria-hidden='true'>
    <StationArtwork line={line} />
  </svg>
)

interface TrainArtworkProps {
  line: LineId
  dir: Dir
  scale?: number
}

/** Top-down locomotive sprite oriented in travel direction with upright line badge */
export const TrainArtwork: React.FC<TrainArtworkProps> = ({
  line,
  dir,
  scale = 1,
}) => {
  const angle = DIR_ANGLE[dir]
  const color = LINE_COLOR[line]
  return (
    <g transform={`translate(30, 30) scale(${scale}) rotate(${angle})`}>
      {/* Wheel bogies */}
      <rect x={-16} y={-15} width={7} height={30} rx={2} fill='#111111' />
      <rect x={1} y={-15} width={7} height={30} rx={2} fill='#111111' />
      {/* Locomotive body */}
      <path
        d='M -19 -12 H 7 C 15 -12 21 -7 21 0 C 21 7 15 12 7 12 H -19 C -20.5 12 -21 11 -21 9.5 V -9.5 C -21 -11 -20.5 -12 -19 -12 Z'
        fill={color}
        stroke='#111111'
        strokeWidth={2.2}
      />
      {/* Cab windshield */}
      <path
        d='M 8 -7.5 C 12.5 -7 15.8 -4 16.5 0 C 15.8 4 12.5 7 8 7.5 Z'
        fill='#111111'
      />
      <path
        d='M 10 -5 C 12.5 -4.2 14 -2.3 14.3 0 C 14 2.3 12.5 4.2 10 5'
        fill='none'
        stroke='#F5F2EB'
        strokeWidth={1.3}
        strokeLinecap='round'
        opacity={0.75}
      />
      {/* Headlights */}
      <circle cx={19} cy={-5} r={1.8} fill='#FDE047' />
      <circle cx={19} cy={5} r={1.8} fill='#FDE047' />
      {/* Upright line badge */}
      <g transform={`translate(-6, 0) rotate(${-angle})`}>
        <circle
          r={8.5}
          fill='#F5F2EB'
          stroke='#111111'
          strokeWidth={1.6}
        />
        <text
          y={4}
          textAnchor='middle'
          fontSize='11.5'
          fontWeight='900'
          fill={color}
        >
          {line}
        </text>
      </g>
    </g>
  )
}

interface StationArtworkProps {
  line: LineId
}

/** Gabled transit station building with platform deck and line roundel */
export const StationArtwork: React.FC<StationArtworkProps> = ({line}) => {
  const color = LINE_COLOR[line]
  return (
    <g>
      <rect
        x={5}
        y={6}
        width={50}
        height={48}
        rx={3}
        fill='#EFECE3'
        stroke='#111111'
        strokeOpacity={0.25}
        strokeWidth={1}
      />
      {/* Station inner bay & pillars */}
      <rect x={12} y={23} width={36} height={24} fill='#F5F2EB' />
      <rect x={10} y={23} width={5} height={24} fill='#111111' />
      <rect x={45} y={23} width={5} height={24} fill='#111111' />
      {/* Gabled roof */}
      <polygon
        points='30,7 5,23 55,23'
        fill={color}
        stroke='#111111'
        strokeWidth={2}
        strokeLinejoin='round'
      />
      <circle
        cx={30}
        cy={17}
        r={3}
        fill='#F5F2EB'
        stroke='#111111'
        strokeWidth={1.2}
      />
      {/* Center station roundel */}
      <circle
        cx={30}
        cy={35}
        r={10}
        fill='#F5F2EB'
        stroke={color}
        strokeWidth={3.2}
      />
      <text
        x={30}
        y={39}
        textAnchor='middle'
        fill='#111111'
        fontSize='13'
        fontWeight='900'
      >
        {line}
      </text>
      {/* Platform deck & safety edge */}
      <rect x={5} y={47} width={50} height={7} rx={1.5} fill='#111111' />
      <line
        x1={6}
        y1={48.5}
        x2={54}
        y2={48.5}
        stroke={color}
        strokeWidth={2.2}
      />
    </g>
  )
}

export const TrainIcon: React.FC<{
  line: LineId
  dir?: Dir
  className?: string
}> = ({line, dir = 'E', className = 'w-8 h-8'}) => (
  <svg viewBox='0 0 60 60' className={className} aria-hidden='true'>
    <TrainArtwork line={line} dir={dir} />
  </svg>
)

export const StationIcon: React.FC<{
  line: LineId
  className?: string
}> = ({line, className = 'w-8 h-8'}) => (
  <svg viewBox='0 0 60 60' className={className} aria-hidden='true'>
    <StationArtwork line={line} />
  </svg>
)
