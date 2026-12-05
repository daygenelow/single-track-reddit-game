import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {
  coordLabel,
  formatDuration,
  getRemainingSupply,
  PIECE_KINDS,
  simulate,
  suggestRotation,
  totalPieceCount,
} from '../shared/sim.ts'
import type {
  BoardState,
  Coord,
  HintResult,
  InitResponse,
  PieceKind,
  PlacedPiece,
  SimTick,
  SubmitResponse,
} from '../shared/types.ts'
import {synth} from './audio/synth.ts'
import {InstructionsPage} from './components/InstructionsPage.tsx'
import {PieceIcon} from './components/PieceIcon.tsx'
import {TransitBoard} from './components/TransitBoard.tsx'

type ToolMode = PieceKind | 'erase'
type ScreenMode = 'start' | 'instructions' | 'play'

interface StatusBanner {
  kind: 'fail' | 'suboptimal' | 'info'
  text: string
}

const HINT_COOLDOWN_MS = 10_000

const PIECE_LABELS: Record<PieceKind, string> = {
  straight: 'STR',
  curve: 'CRV',
  switch: 'SW',
  cross: 'CRS',
}

export default function App() {
  const [init, setInit] = useState<InitResponse | null>(null)
  const [screen, setScreen] = useState<ScreenMode>('start')
  const [returnScreen, setReturnScreen] = useState<'start' | 'play'>('start')
  const [board, setBoard] = useState<BoardState>({pieces: []})
  const [history, setHistory] = useState<BoardState[]>([])
  const [tool, setTool] = useState<ToolMode>('straight')
  const [selectedCell, setSelectedCell] = useState<Coord | null>(null)
  const [emptyFlash, setEmptyFlash] = useState<PieceKind | null>(null)
  const [muted, setMuted] = useState(false)

  const [elapsedMs, setElapsedMs] = useState(0)
  const [timerRunning, setTimerRunning] = useState(false)
  const runStartRef = useRef<number | null>(null)
  const screenRef = useRef<ScreenMode>('start')
  screenRef.current = screen

  const [isSimulating, setIsSimulating] = useState(false)
  const [isHintLoading, setIsHintLoading] = useState(false)
  const [hintCooldownUntil, setHintCooldownUntil] = useState<number | null>(
    null,
  )
  const [hintCooldownSec, setHintCooldownSec] = useState(0)
  const [activeFrame, setActiveFrame] = useState<SimTick | null>(null)
  const [banner, setBanner] = useState<StatusBanner | null>(null)
  const [failAt, setFailAt] = useState<Coord | null>(null)
  const simTimerRef = useRef<number | null>(null)

  const [report, setReport] = useState<SubmitResponse | null>(null)
  const [shared, setShared] = useState(false)
  const [devSeed, setDevSeed] = useState<number | undefined>(undefined)

  const clearSimTimer = useCallback(() => {
    if (simTimerRef.current !== null) {
      window.clearTimeout(simTimerRef.current)
      simTimerRef.current = null
    }
  }, [])

  useEffect(() => clearSimTimer, [clearSimTimer])

  const resetRunState = useCallback(
    (startClock: boolean) => {
      clearSimTimer()
      setIsSimulating(false)
      setBoard({pieces: []})
      setHistory([])
      setSelectedCell(null)
      setReport(null)
      setBanner(null)
      setFailAt(null)
      setActiveFrame(null)
      setElapsedMs(0)
      setTimerRunning(startClock)
      runStartRef.current = startClock ? performance.now() : null
      setHintCooldownUntil(null)
      setHintCooldownSec(0)
    },
    [clearSimTimer],
  )

  const fetchInit = useCallback(
    async (seed?: number) => {
      const q = seed !== undefined ? `?devSeed=${seed}` : ''
      const res = await fetch(`/api/init${q}`)
      const data: InitResponse = await res.json()
      setInit(data)
      setShared(data.userDaily.shared)
      resetRunState(screenRef.current === 'play')
      const firstAvail =
        PIECE_KINDS.find(k => data.puzzle.supply[k] > 0) ?? 'straight'
      setTool(firstAvail)
    },
    [resetRunState],
  )

  useEffect(() => {
    void fetchInit(devSeed)
  }, [fetchInit, devSeed])

  // Live timer ticker while run is active
  useEffect(() => {
    if (!timerRunning || runStartRef.current === null) return
    const id = window.setInterval(() => {
      if (runStartRef.current !== null) {
        setElapsedMs(
          Math.max(0, Math.round(performance.now() - runStartRef.current)),
        )
      }
    }, 100)
    return () => window.clearInterval(id)
  }, [timerRunning])

  // 10-second hint cooldown countdown
  useEffect(() => {
    if (hintCooldownUntil === null) {
      setHintCooldownSec(0)
      return
    }
    const update = () => {
      const remMs = hintCooldownUntil - Date.now()
      if (remMs <= 0) {
        setHintCooldownUntil(null)
        setHintCooldownSec(0)
      } else {
        setHintCooldownSec(Math.ceil(remMs / 1000))
      }
    }
    update()
    const id = window.setInterval(update, 200)
    return () => window.clearInterval(id)
  }, [hintCooldownUntil])

  const startHintCooldown = useCallback((durationMs: number) => {
    setHintCooldownUntil(Date.now() + durationMs)
    setHintCooldownSec(Math.max(1, Math.ceil(durationMs / 1000)))
  }, [])

  const startPlayRun = useCallback(() => {
    if (!init) return
    resetRunState(true)
    const firstAvail =
      PIECE_KINDS.find(k => init.puzzle.supply[k] > 0) ?? 'straight'
    setTool(firstAvail)
    setScreen('play')
  }, [init, resetRunState])

  const remaining = useMemo(() => {
    if (!init) return {straight: 0, curve: 0, switch: 0, cross: 0}
    return getRemainingSupply(init.puzzle.supply, board.pieces)
  }, [init, board.pieces])

  const totalUsed = board.pieces.length
  const totalSupply = init ? totalPieceCount(init.puzzle.supply) : 0

  const selectedPiece: PlacedPiece | null = useMemo(() => {
    if (!selectedCell) return null
    return (
      board.pieces.find(
        p => p.r === selectedCell.r && p.c === selectedCell.c,
      ) ?? null
    )
  }, [board.pieces, selectedCell])

  const returnTrainsToStart = useCallback((startFrame?: SimTick) => {
    if (!startFrame) {
      setActiveFrame(null)
      return
    }
    setActiveFrame(startFrame)
    simTimerRef.current = window.setTimeout(() => {
      simTimerRef.current = null
      setActiveFrame(null)
    }, 340)
  }, [])

  const updateBoardWithHistory = useCallback(
    (updater: (prev: BoardState) => BoardState | null) => {
      clearSimTimer()
      setActiveFrame(null)
      setBanner(null)
      setFailAt(null)
      setBoard(prev => {
        const next = updater(prev)
        if (!next) return prev
        setHistory(h => [...h.slice(-30), prev])
        return next
      })
    },
    [clearSimTimer],
  )

  const handleCellRemove = useCallback(
    (r: number, c: number) => {
      updateBoardWithHistory(prev => {
        const idx = prev.pieces.findIndex(p => p.r === r && p.c === c)
        if (idx === -1) return null
        synth.removeTrack()
        const nextPieces = prev.pieces.filter((_, i) => i !== idx)
        if (selectedCell?.r === r && selectedCell?.c === c) {
          setSelectedCell(null)
        }
        return {pieces: nextPieces}
      })
    },
    [selectedCell, updateBoardWithHistory],
  )

  const handleRotateCell = useCallback(
    (r: number, c: number) => {
      updateBoardWithHistory(prev => {
        const idx = prev.pieces.findIndex(p => p.r === r && p.c === c)
        if (idx === -1) return null
        const target = prev.pieces[idx]
        if (!target || target.kind === 'cross') return null
        const nextRot = ((target.rot + 1) %
          (target.kind === 'straight' ? 2 : 4)) as 0 | 1 | 2 | 3
        synth.rotateTrack()
        // Move adjusted piece to end so hint treats newly corrected pieces as most recent
        const others = prev.pieces.filter((_, i) => i !== idx)
        return {pieces: [...others, {...target, rot: nextRot}]}
      })
    },
    [updateBoardWithHistory],
  )

  const handleCellClick = useCallback(
    (r: number, c: number) => {
      if (!init) return
      const existing = board.pieces.find(p => p.r === r && p.c === c)

      if (existing) {
        setSelectedCell({r, c})
        if (tool === 'erase') {
          handleCellRemove(r, c)
          return
        }
        handleRotateCell(r, c)
        return
      }

      if (tool === 'erase') {
        setSelectedCell(null)
        return
      }

      const kind: PieceKind = tool
      const avail = remaining[kind]
      if (avail <= 0) {
        synth.fail()
        setEmptyFlash(kind)
        window.setTimeout(() => setEmptyFlash(null), 400)
        setBanner({
          kind: 'info',
          text: `NO ${kind.toUpperCase()} PIECES LEFT IN SUPPLY`,
        })
        return
      }

      const rot = suggestRotation(r, c, kind, board.pieces, init.puzzle)
      updateBoardWithHistory(prev => {
        if (prev.pieces.some(p => p.r === r && p.c === c)) return null
        synth.placeTrack()
        return {pieces: [...prev.pieces, {r, c, kind, rot}]}
      })
      setSelectedCell({r, c})
    },
    [
      board.pieces,
      handleCellRemove,
      handleRotateCell,
      init,
      remaining,
      tool,
      updateBoardWithHistory,
    ],
  )

  const handleHint = useCallback(async () => {
    if (!init || isSimulating || isHintLoading) return
    if (hintCooldownSec > 0) {
      setBanner({
        kind: 'info',
        text: `HINT COOLDOWN: WAIT ${hintCooldownSec}S`,
      })
      return
    }
    const snapshot = board
    clearSimTimer()
    setActiveFrame(null)
    setIsHintLoading(true)
    setFailAt(null)

    try {
      const res = await fetch('/api/hint', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({board: snapshot, devSeed}),
      })
      if (res.status === 429) {
        const errData = (await res.json().catch(() => ({}))) as {
          retryAfterMs?: number
        }
        const waitMs = errData.retryAfterMs ?? HINT_COOLDOWN_MS
        startHintCooldown(waitMs)
        setBanner({
          kind: 'info',
          text: `HINT COOLDOWN: WAIT ${Math.ceil(waitMs / 1000)}S`,
        })
        return
      }
      if (!res.ok) {
        setBanner({kind: 'fail', text: 'COULD NOT LOAD HINT'})
        return
      }
      const hint = (await res.json()) as HintResult
      if (hint.alreadyOptimal) {
        setBanner({
          kind: 'info',
          text: 'OPTIMAL ROUTE COMPLETE — PRESS DISPATCH',
        })
        return
      }
      if (!hint.placed) return

      setHistory(h => [...h.slice(-30), snapshot])
      setBoard({pieces: hint.pieces})
      setSelectedCell({r: hint.placed.r, c: hint.placed.c})
      synth.placeTrack()
      startHintCooldown(HINT_COOLDOWN_MS)

      const cellName = coordLabel(hint.placed.r, hint.placed.c)
      setBanner({
        kind: 'info',
        text: hint.clearedWrong
          ? `CLEARED WRONG TRACKS · HINT AT ${cellName}`
          : `HINT: PLACED ${hint.placed.kind.toUpperCase()} AT ${cellName}`,
      })
    } catch {
      setBanner({kind: 'fail', text: 'NETWORK ERROR FETCHING HINT'})
    } finally {
      setIsHintLoading(false)
    }
  }, [
    board,
    clearSimTimer,
    devSeed,
    hintCooldownSec,
    init,
    isHintLoading,
    isSimulating,
    startHintCooldown,
  ])

  const handleDispatch = useCallback(() => {
    if (!init) return
    if (isSimulating) {
      clearSimTimer()
      setIsSimulating(false)
      setActiveFrame(null)
      return
    }

    clearSimTimer()
    setBanner(null)
    setFailAt(null)

    const candidateElapsedMs =
      runStartRef.current !== null
        ? Math.max(100, Math.round(performance.now() - runStartRef.current))
        : Math.max(100, elapsedMs)

    const outcome = simulate(init.puzzle, board)
    setIsSimulating(true)

    let idx = 0
    const step = () => {
      if (idx >= outcome.frames.length) {
        simTimerRef.current = null
        setIsSimulating(false)

        if (outcome.status === 'WIN') {
          if (outcome.isOptimal) {
            synth.win()
            runStartRef.current = null
            setTimerRunning(false)
            setElapsedMs(candidateElapsedMs)
            fetch('/api/submit', {
              method: 'POST',
              headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({
                board,
                elapsedMs: candidateElapsedMs,
                devSeed,
              }),
            })
              .then(r => r.json())
              .then((data: SubmitResponse) => {
                if (data.ok) {
                  setReport(data)
                  setInit(prev =>
                    prev
                      ? {
                          ...prev,
                          bestRecordMs: data.bestRecordMs,
                          recordHolder: data.recordHolder,
                          streak: data.streak,
                          userDaily: {
                            ...prev.userDaily,
                            completed: true,
                            bestTimeMs:
                              prev.userDaily.bestTimeMs === null
                                ? data.elapsedMs
                                : Math.min(
                                    prev.userDaily.bestTimeMs,
                                    data.elapsedMs,
                                  ),
                            bestTiles: data.tileCount,
                            ticks: data.ticks,
                          },
                        }
                      : prev,
                  )
                } else {
                  setBanner({
                    kind: 'fail',
                    text: data.error ?? 'SUBMISSION REJECTED',
                  })
                }
              })
              .catch(() => {
                setBanner({
                  kind: 'fail',
                  text: 'NETWORK ERROR SAVING RESULT',
                })
              })
          } else {
            synth.suboptimal()
            setBanner({
              kind: 'suboptimal',
              text: `SUBOPTIMAL: ${outcome.tileCount}P / ${outcome.ticks}T · TARGET ${init.puzzle.optimalTiles}P / ${init.puzzle.optimalTicks}T`,
            })
            returnTrainsToStart(
              outcome.frames.length > 1 ? outcome.frames[0] : undefined,
            )
          }
        } else {
          synth.fail()
          setBanner({kind: 'fail', text: outcome.message})
          setFailAt(outcome.at)
          returnTrainsToStart(
            outcome.frames.length > 1 ? outcome.frames[0] : undefined,
          )
        }
        return
      }

      setActiveFrame(outcome.frames[idx] ?? null)
      if (idx > 0) synth.tick()
      idx++
      simTimerRef.current = window.setTimeout(step, 340)
    }

    simTimerRef.current = window.setTimeout(step, 40)
  }, [
    board,
    clearSimTimer,
    devSeed,
    elapsedMs,
    init,
    isSimulating,
    returnTrainsToStart,
  ])

  const handleUndo = useCallback(() => {
    if (history.length === 0 || isSimulating) return
    const prev = history[history.length - 1]
    if (!prev) return
    clearSimTimer()
    setActiveFrame(null)
    setHistory(h => h.slice(0, -1))
    setBoard(prev)
    setBanner(null)
    setFailAt(null)
  }, [clearSimTimer, history, isSimulating])

  // Keyboard shortcuts: Shift+D dev seeds, plus Play editing controls
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.shiftKey && e.key.toLowerCase() === 'd') {
        setDevSeed(prev => (prev === undefined ? 0 : (prev + 1) % 30))
        return
      }
      if (screen !== 'play' || report !== null) return

      const lower = e.key.toLowerCase()
      if (lower === '1') setTool('straight')
      else if (lower === '2') setTool('curve')
      else if (lower === '3') setTool('switch')
      else if (lower === '4') setTool('cross')
      else if (lower === 'e') setTool('erase')
      else if (lower === 'h' && !isSimulating && !isHintLoading) {
        void handleHint()
      } else if (
        lower === 'r' &&
        selectedCell &&
        !isSimulating &&
        !isHintLoading
      ) {
        handleRotateCell(selectedCell.r, selectedCell.c)
      } else if (lower === 'z' && !isSimulating && !isHintLoading) {
        handleUndo()
      } else if (
        (e.key === 'Backspace' || e.key === 'Delete') &&
        selectedCell &&
        !isSimulating &&
        !isHintLoading
      ) {
        handleCellRemove(selectedCell.r, selectedCell.c)
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        handleDispatch()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    handleCellRemove,
    handleDispatch,
    handleHint,
    handleRotateCell,
    handleUndo,
    isHintLoading,
    isSimulating,
    report,
    screen,
    selectedCell,
  ])

  const handleShare = async () => {
    if (!init || !report || shared) return
    const res = await fetch('/api/share', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        elapsedMs: report.elapsedMs,
        tiles: report.tileCount,
        optimalTiles: init.puzzle.optimalTiles,
        ticks: report.ticks,
        streak: report.streak.current,
        beatPercent: report.beatPercent,
        edition: init.puzzle.edition,
        puzzleId: init.puzzle.id,
        devSeed,
      }),
    })
    if (res.ok) setShared(true)
  }

  if (!init) {
    return (
      <div className='h-dvh max-h-[600px] flex items-center justify-center text-xs font-bold tracking-widest uppercase'>
        LOADING DISPATCH...
      </div>
    )
  }

  if (screen === 'instructions') {
    return (
      <InstructionsPage
        timerActive={runStartRef.current !== null && report === null}
        onClose={() => setScreen(returnScreen)}
      />
    )
  }

  if (screen === 'start') {
    const excessCount = totalSupply - init.puzzle.optimalTiles
    return (
      <div className='h-dvh max-h-[600px] flex flex-col justify-between p-6 max-w-md mx-auto'>
        <div className='border-t-4 border-[#111111] pt-4'>
          <div className='flex items-center gap-2 mb-2.5'>
            <span className='w-7 h-7 rounded-full bg-[#D9381E] text-[#F5F2EB] font-extrabold text-sm flex items-center justify-center'>
              A
            </span>
            <span className='w-7 h-7 rounded-full bg-[#0057B8] text-[#F5F2EB] font-extrabold text-sm flex items-center justify-center'>
              B
            </span>
            <span className='text-2xl font-extrabold tracking-tight'>
              SINGLE-TRACK
            </span>
          </div>
          <p className='text-sm text-[#5A5750] font-medium'>
            Build the fixed optimal route from a limited piece supply—in the
            least amount of time.
          </p>
        </div>

        <div className='border-y border-[#111111] py-3.5 space-y-2 text-xs font-bold tracking-wider uppercase tabular-nums'>
          <div className='flex justify-between'>
            <span>EDITION #{String(init.puzzle.edition).padStart(3, '0')}</span>
            <span>{init.puzzle.name}</span>
          </div>
          <div className='flex justify-between text-[#5A5750]'>
            <span>
              OPTIMAL: {init.puzzle.optimalTiles} PIECES &middot;{' '}
              {init.puzzle.optimalTicks} TICKS
            </span>
            <span>
              SUPPLY: {totalSupply} ({excessCount} EXCESS)
            </span>
          </div>
          <div className='flex justify-between text-[#5A5750]'>
            <span>
              RECORD:{' '}
              {init.bestRecordMs !== null
                ? formatDuration(init.bestRecordMs)
                : '--.-S'}
            </span>
            <span>STREAK: {init.streak.current} DAYS</span>
          </div>
          {init.userDaily.bestTimeMs !== null && (
            <div className='flex justify-between text-[#111111] pt-1 border-t border-[#DDD8CE]'>
              <span>YOUR BEST TIME</span>
              <span>{formatDuration(init.userDaily.bestTimeMs)}</span>
            </div>
          )}
        </div>

        <div className='space-y-2'>
          <button
            type='button'
            onClick={startPlayRun}
            className='w-full py-3.5 bg-[#111111] text-[#F5F2EB] font-extrabold tracking-widest uppercase text-sm active:opacity-80'
          >
            {init.userDaily.completed ? 'BEAT YOUR TIME' : 'START DISPATCH'}
          </button>
          <button
            type='button'
            onClick={() => {
              setReturnScreen('start')
              setScreen('instructions')
            }}
            className='w-full py-2.5 border-2 border-[#111111] text-[#111111] font-extrabold tracking-widest uppercase text-xs active:opacity-80'
          >
            INSTRUCTIONS / HOW TO PLAY
          </button>
        </div>
      </div>
    )
  }

  const isExactCount = totalUsed === init.puzzle.optimalTiles
  const isOverOptimal = totalUsed > init.puzzle.optimalTiles

  return (
    <div className='h-dvh max-h-[600px] flex flex-col justify-between max-w-md mx-auto px-3 py-2 relative'>
      {/* Top HUD */}
      <header className='h-10 flex items-center justify-between border-b-2 border-[#111111] text-xs font-extrabold tracking-wider uppercase tabular-nums shrink-0'>
        <div>
          #{String(init.puzzle.edition).padStart(3, '0')} &middot; OPT{' '}
          {init.puzzle.optimalTiles}P
        </div>
        <div className='px-2 py-0.5 bg-[#111111] text-[#F5F2EB] text-sm tracking-widest'>
          {formatDuration(elapsedMs)}
        </div>
        <div className='flex items-center gap-1.5'>
          <button
            type='button'
            onClick={() => {
              setReturnScreen('play')
              setScreen('instructions')
            }}
            className='px-2 py-1 border border-[#111111]'
            aria-label='Instructions'
            title='Instructions'
          >
            ?
          </button>
          <button
            type='button'
            onClick={() => {
              synth.muted = !muted
              setMuted(!muted)
            }}
            className='px-2 py-1 border border-[#111111]'
            aria-label='Toggle Audio'
          >
            {muted ? 'MUTE' : 'SFX'}
          </button>
          <button
            type='button'
            onClick={() => {
              clearSimTimer()
              setIsSimulating(false)
              setBoard({pieces: []})
              setHistory([])
              setSelectedCell(null)
              setBanner(null)
              setFailAt(null)
              setActiveFrame(null)
            }}
            className='px-2 py-1 border border-[#111111]'
          >
            CLR
          </button>
        </div>
      </header>

      {/* Route Target Status Strip */}
      <div className='h-6 flex items-center justify-between text-[11px] font-extrabold tracking-wider uppercase tabular-nums shrink-0'>
        <div
          className={
            isExactCount
              ? 'text-[#15803D]'
              : isOverOptimal
                ? 'text-[#B45309]'
                : 'text-[#5A5750]'
          }
        >
          USED: {totalUsed} / {init.puzzle.optimalTiles} OPT (
          {init.puzzle.optimalTicks}T)
        </div>
        <div className='text-[#5A5750]'>
          EXCESS LEFT: {Math.max(0, totalSupply - totalUsed)}
        </div>
      </div>

      {/* Center Canvas */}
      <main className='flex-1 flex flex-col items-center justify-center relative min-h-0'>
        <TransitBoard
          puzzle={init.puzzle}
          board={board}
          activeFrame={activeFrame}
          failAt={failAt}
          selectedCell={selectedCell}
          isSimulating={isSimulating || isHintLoading}
          showOnboardingHint={
            !init.userDaily.completed && board.pieces.length === 0
          }
          onCellClick={handleCellClick}
          onCellRemove={handleCellRemove}
        />
        {banner && (
          <div
            className={`mt-1.5 px-2.5 py-0.5 text-[11px] font-extrabold tracking-wider uppercase text-center ${
              banner.kind === 'fail'
                ? 'bg-[#FF2A2A] text-[#F5F2EB]'
                : banner.kind === 'suboptimal'
                  ? 'bg-[#D97706] text-[#F5F2EB]'
                  : 'bg-[#111111] text-[#F5F2EB]'
            }`}
          >
            {banner.text}
          </div>
        )}
      </main>

      {/* Piece Supply Dock & Bottom Controls */}
      <footer className='space-y-1.5 border-t-2 border-[#111111] pt-1.5 shrink-0'>
        {/* Piece Inventory Row */}
        <div className='grid grid-cols-4 gap-1.5 tabular-nums'>
          {PIECE_KINDS.map(kind => {
            const active = tool === kind
            const left = remaining[kind]
            const total = init.puzzle.supply[kind]
            const flashed = emptyFlash === kind
            return (
              <button
                key={kind}
                type='button'
                disabled={isSimulating}
                onClick={() => setTool(kind)}
                className={`flex items-center justify-between px-2 py-1 border-2 transition-colors ${
                  flashed
                    ? 'border-[#FF2A2A] bg-[#FF2A2A] text-[#F5F2EB]'
                    : active
                      ? 'border-[#111111] bg-[#111111] text-[#F5F2EB]'
                      : 'border-[#111111] bg-[#F5F2EB] text-[#111111]'
                } ${left === 0 && !active ? 'opacity-45' : ''}`}
              >
                <div className='flex items-center gap-1'>
                  <span className='bg-[#F5F2EB] border border-[#111111] p-0.5 flex items-center justify-center'>
                    <PieceIcon
                      kind={kind}
                      rot={kind === 'straight' ? 1 : 0}
                      className='w-5 h-5'
                    />
                  </span>
                  <span className='text-[10px] font-extrabold tracking-wider'>
                    {PIECE_LABELS[kind]}
                  </span>
                </div>
                <div className='text-right leading-tight'>
                  <div className='text-xs font-extrabold'>{left}</div>
                  <div className='text-[9px] opacity-70'>/{total}</div>
                </div>
              </button>
            )
          })}
        </div>

        {/* Action Row */}
        <div className='flex items-center gap-1.5 pb-0.5'>
          <button
            type='button'
            disabled={
              isSimulating ||
              isHintLoading ||
              !selectedPiece ||
              selectedPiece.kind === 'cross'
            }
            onClick={() =>
              selectedPiece &&
              handleRotateCell(selectedPiece.r, selectedPiece.c)
            }
            className='h-10 px-2.5 border-2 border-[#111111] text-[11px] font-extrabold uppercase disabled:opacity-30'
            title='Rotate selected piece (R)'
          >
            ROT
          </button>
          <button
            type='button'
            disabled={isSimulating || isHintLoading}
            onClick={() => setTool('erase')}
            className={`h-10 px-2.5 border-2 border-[#111111] text-[11px] font-extrabold uppercase ${
              tool === 'erase'
                ? 'bg-[#FF2A2A] text-[#F5F2EB] border-[#FF2A2A]'
                : 'bg-[#F5F2EB] text-[#111111]'
            }`}
            title='Erase piece (E or Right-Click)'
          >
            DEL
          </button>
          <button
            type='button'
            disabled={history.length === 0 || isSimulating || isHintLoading}
            onClick={handleUndo}
            className='h-10 px-2.5 border-2 border-[#111111] text-[11px] font-extrabold uppercase disabled:opacity-30'
            title='Undo (Z)'
          >
            UNDO
          </button>
          <button
            type='button'
            disabled={isSimulating || isHintLoading || hintCooldownSec > 0}
            onClick={() => {
              void handleHint()
            }}
            className='h-10 px-2 border-2 border-[#111111] bg-[#EFECE3] text-[#111111] text-[11px] font-extrabold uppercase whitespace-nowrap tabular-nums disabled:opacity-40'
            title='Place 1 correct track piece (H, 10s cooldown)'
          >
            {isHintLoading
              ? '...'
              : hintCooldownSec > 0
                ? `HINT ${hintCooldownSec}S`
                : 'HINT'}
          </button>
          <button
            type='button'
            disabled={isHintLoading && !isSimulating}
            onClick={handleDispatch}
            className='flex-1 h-10 bg-[#111111] text-[#F5F2EB] text-xs font-extrabold tracking-widest uppercase disabled:opacity-60'
          >
            {isSimulating ? 'STOP' : 'DISPATCH'}
          </button>
        </div>
      </footer>

      {/* Dispatch Report End-State Card */}
      {report && (
        <div className='absolute inset-0 bg-[#F5F2EB]/95 flex items-center justify-center p-5'>
          <div className='w-full border-4 border-[#111111] bg-[#F5F2EB] p-5 space-y-4'>
            <div className='border-b-2 border-[#111111] pb-2'>
              <div className='text-xl font-extrabold tracking-tight uppercase'>
                {report.isNewRecord
                  ? 'NEW SUBREDDIT RECORD!'
                  : report.isBestPersonal
                    ? 'NEW PERSONAL BEST!'
                    : 'OPTIMAL ROUTE CLEARED'}
              </div>
              <div className='text-xs font-bold text-[#5A5750] uppercase'>
                {init.puzzle.name} &middot; {report.tileCount}/
                {init.puzzle.optimalTiles} PIECES &middot; {report.ticks} TICKS
              </div>
            </div>

            <div className='grid grid-cols-3 gap-2 text-center tabular-nums border-b border-[#DDD8CE] pb-3'>
              <div>
                <div className='text-[10px] font-bold text-[#5A5750]'>
                  YOUR TIME
                </div>
                <div className='text-xl font-extrabold'>
                  {formatDuration(report.elapsedMs)}
                </div>
              </div>
              <div>
                <div className='text-[10px] font-bold text-[#5A5750]'>
                  RECORD
                </div>
                <div className='text-xl font-extrabold'>
                  {formatDuration(report.bestRecordMs)}
                </div>
              </div>
              <div>
                <div className='text-[10px] font-bold text-[#5A5750]'>BEAT</div>
                <div className='text-xl font-extrabold'>
                  {report.beatPercent}%
                </div>
              </div>
            </div>

            {report.unlockedFlair && (
              <div className='text-xs font-extrabold bg-[#111111] text-[#F5F2EB] px-3 py-1.5 uppercase text-center'>
                FLAIR UNLOCKED: {report.unlockedFlair}
              </div>
            )}

            <button
              type='button'
              onClick={() => {
                void handleShare()
              }}
              disabled={shared}
              className='w-full py-3 bg-[#111111] text-[#F5F2EB] text-xs font-extrabold tracking-widest uppercase disabled:opacity-60'
            >
              {shared ? 'SHARED \u2713' : 'SHARE TO COMMENTS'}
            </button>

            <div className='grid grid-cols-2 gap-2'>
              <button
                type='button'
                onClick={startPlayRun}
                className='w-full py-2.5 border-2 border-[#111111] text-xs font-extrabold tracking-widest uppercase'
              >
                PLAY AGAIN
              </button>
              <button
                type='button'
                onClick={() => {
                  resetRunState(false)
                  setScreen('start')
                }}
                className='w-full py-2.5 border-2 border-[#111111] text-xs font-extrabold tracking-widest uppercase'
              >
                MAIN MENU
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
