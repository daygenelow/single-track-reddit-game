import type React from 'react'
import {ObstacleIcon, PieceIcon, StationIcon, TrainIcon} from './PieceIcon.tsx'

interface Props {
  timerActive: boolean
  onClose: () => void
}

export const InstructionsPage: React.FC<Props> = ({timerActive, onClose}) => {
  return (
    <div className='h-dvh max-h-[600px] flex flex-col max-w-md mx-auto px-4 py-3 bg-[#F5F2EB]'>
      {/* Header */}
      <header className='flex items-center justify-between border-b-2 border-[#111111] pb-2 shrink-0'>
        <div className='flex items-center gap-2'>
          <span className='px-1.5 py-0.5 bg-[#111111] text-[#F5F2EB] text-[10px] font-extrabold tracking-widest uppercase'>
            MANUAL
          </span>
          <h1 className='text-sm font-extrabold tracking-wider uppercase'>
            HOW TO PLAY SINGLE-TRACK
          </h1>
        </div>
        {timerActive && (
          <span className='text-[10px] font-extrabold text-[#D9381E] tracking-wider uppercase'>
            TIMER LIVE
          </span>
        )}
      </header>

      {/* Scrollable Body */}
      <div className='flex-1 overflow-y-auto py-3 pr-1 space-y-3 text-xs leading-relaxed'>
        {/* Objective */}
        <section className='border border-[#111111] bg-[#EFECE3] p-3 space-y-2'>
          <h2 className='font-extrabold tracking-wider uppercase text-[11px]'>
            1. THE OBJECTIVE: OPTIMAL ROUTE IN MINIMUM TIME
          </h2>
          <p className='text-[#2B2925]'>
            Route <span className='font-extrabold text-[#D9381E]'>Train A</span>{' '}
            and <span className='font-extrabold text-[#0057B8]'>Train B</span>{' '}
            from their starting locomotives to their matching{' '}
            <span className='font-extrabold'>Stations</span> without colliding
            or derailing.
          </p>
          <div className='grid grid-cols-2 gap-1.5 border border-[#111111] bg-[#F5F2EB] p-2 text-[10px] font-extrabold uppercase'>
            <div className='flex items-center gap-1.5'>
              <TrainIcon line='A' dir='E' className='w-7 h-7 shrink-0' />
              <span>START: TRAIN</span>
            </div>
            <div className='flex items-center gap-1.5'>
              <StationIcon line='A' className='w-7 h-7 shrink-0' />
              <span>END: STATION</span>
            </div>
            <div className='flex items-center gap-1.5'>
              <ObstacleIcon kind='water' className='w-7 h-7 shrink-0' />
              <span>WATER (BLOCKED)</span>
            </div>
            <div className='flex items-center gap-1.5'>
              <ObstacleIcon kind='park' className='w-7 h-7 shrink-0' />
              <span>TREES (BLOCKED)</span>
            </div>
          </div>
          <p className='text-[#2B2925]'>
            Each puzzle has a{' '}
            <span className='font-extrabold'>fixed optimal route</span> (target
            pieces &amp; ticks) and gives you a{' '}
            <span className='font-extrabold'>
              set supply of pieces with some excess decoys
            </span>
            . Figure out the right combination of pieces—leaving excess pieces
            unused—as fast as possible!
          </p>
        </section>

        {/* Track Pieces */}
        <section className='border border-[#111111] p-3 space-y-2'>
          <h2 className='font-extrabold tracking-wider uppercase text-[11px]'>
            2. TRACK PIECES &amp; SMART SWITCHES
          </h2>
          <div className='grid grid-cols-1 gap-2'>
            <div className='flex items-center gap-2.5'>
              <div className='w-9 h-9 border border-[#111111] bg-[#F5F2EB] flex items-center justify-center shrink-0'>
                <PieceIcon kind='straight' rot={1} className='w-7 h-7' />
              </div>
              <div>
                <div className='font-extrabold uppercase text-[11px]'>
                  STRAIGHT
                </div>
                <div className='text-[#5A5750] text-[11px]'>
                  Connects two opposite edges (N–S or E–W).
                </div>
              </div>
            </div>

            <div className='flex items-center gap-2.5'>
              <div className='w-9 h-9 border border-[#111111] bg-[#F5F2EB] flex items-center justify-center shrink-0'>
                <PieceIcon kind='curve' rot={1} className='w-7 h-7' />
              </div>
              <div>
                <div className='font-extrabold uppercase text-[11px]'>
                  CURVE
                </div>
                <div className='text-[#5A5750] text-[11px]'>
                  Turns trains 90&deg; around corners. Rotate to fit!
                </div>
              </div>
            </div>

            <div className='flex items-center gap-2.5'>
              <div className='w-9 h-9 border border-[#111111] bg-[#F5F2EB] flex items-center justify-center shrink-0'>
                <PieceIcon kind='switch' rot={0} className='w-7 h-7' />
              </div>
              <div>
                <div className='font-extrabold uppercase text-[11px]'>
                  SMART T-SWITCH
                </div>
                <div className='text-[#5A5750] text-[11px]'>
                  3-way merge/split junction. Trains{' '}
                  <span className='font-bold text-[#111111]'>
                    automatically take the right direction
                  </span>{' '}
                  toward their matching station when connected!
                </div>
              </div>
            </div>

            <div className='flex items-center gap-2.5'>
              <div className='w-9 h-9 border border-[#111111] bg-[#F5F2EB] flex items-center justify-center shrink-0'>
                <PieceIcon kind='cross' rot={0} className='w-7 h-7' />
              </div>
              <div>
                <div className='font-extrabold uppercase text-[11px]'>
                  4-WAY CROSS
                </div>
                <div className='text-[#5A5750] text-[11px]'>
                  Trains pass straight across. Both trains on it at the same
                  tick still collide!
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Controls */}
        <section className='border border-[#111111] p-3 space-y-1.5'>
          <h2 className='font-extrabold tracking-wider uppercase text-[11px]'>
            3. CONTROLS, HINTS &amp; SHORTCUTS
          </h2>
          <ul className='space-y-1 text-[#2B2925] text-[11px]'>
            <li>
              <span className='font-extrabold'>Place:</span> Pick a piece in the
              tray and tap any empty cell (auto-aligns to adjacent tracks).
            </li>
            <li>
              <span className='font-extrabold'>Rotate:</span> Tap a placed piece
              on the board (or press{' '}
              <kbd className='px-1 border border-[#111111] font-bold'>R</kbd>)
              to rotate 90&deg;.
            </li>
            <li>
              <span className='font-extrabold'>Hint:</span> Tap{' '}
              <span className='font-bold'>HINT</span> (or press{' '}
              <kbd className='px-1 border border-[#111111] font-bold'>H</kbd>)
              to place 1 correct piece touching your last correct piece (10s
              cooldown between hints). If no correct pieces are on the board,
              wrong tracks are cleared and a starting terminal piece is placed.
            </li>
            <li>
              <span className='font-extrabold'>Remove:</span> Use{' '}
              <span className='font-bold'>DEL</span> or{' '}
              <span className='font-bold'>Right-Click</span> a piece to return
              it to your supply.
            </li>
            <li className='text-[#5A5750]'>
              Keys:{' '}
              <kbd className='px-1 border border-[#111111] font-bold'>1-4</kbd>{' '}
              pieces &middot;{' '}
              <kbd className='px-1 border border-[#111111] font-bold'>E</kbd>{' '}
              erase &middot;{' '}
              <kbd className='px-1 border border-[#111111] font-bold'>Z</kbd>{' '}
              undo &middot;{' '}
              <kbd className='px-1 border border-[#111111] font-bold'>H</kbd>{' '}
              hint &middot;{' '}
              <kbd className='px-1 border border-[#111111] font-bold'>
                Space
              </kbd>{' '}
              dispatch.
            </li>
          </ul>
        </section>

        {/* Optimal Check */}
        <section className='border border-[#111111] p-3 space-y-1'>
          <h2 className='font-extrabold tracking-wider uppercase text-[11px]'>
            4. SUBOPTIMAL VS. OPTIMAL DISPATCH
          </h2>
          <p className='text-[#2B2925] text-[11px]'>
            Using excess pieces or taking extra ticks may reach the stations,
            but will flag as{' '}
            <span className='font-bold text-[#B45309]'>SUBOPTIMAL</span>. Only
            the{' '}
            <span className='font-bold'>optimal piece &amp; tick target</span>{' '}
            stops the clock and sets your record!
          </p>
        </section>
      </div>

      {/* Footer CTA */}
      <footer className='pt-2 border-t-2 border-[#111111] shrink-0'>
        <button
          type='button'
          onClick={onClose}
          className='w-full py-3 bg-[#111111] text-[#F5F2EB] text-xs font-extrabold tracking-widest uppercase active:opacity-80'
        >
          {timerActive ? 'BACK TO DISPATCH' : 'GOT IT — BACK TO START'}
        </button>
      </footer>
    </div>
  )
}
