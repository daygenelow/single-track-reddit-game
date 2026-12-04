import {context, createServer, reddit, redis} from '@devvit/web/server'
import express from 'express'
import {getDailyPuzzle, getUtcDateKey} from '../shared/puzzle.ts'
import {formatDuration, hashBoard, simulate} from '../shared/sim.ts'
import type {
  BoardState,
  InitResponse,
  SubmitResponse,
  UserDailyState,
  UserStreak,
} from '../shared/types.ts'

const app = express()
app.use(express.json())

const DEFAULT_DAILY: UserDailyState = {
  completed: false,
  bestTimeMs: null,
  bestTiles: null,
  ticks: null,
  shared: false,
  gridHash: null,
}

const DEFAULT_STREAK: UserStreak = {
  current: 0,
  best: 0,
  lastPlayedDate: null,
}

function flairForStreak(streak: number): string | null {
  if (streak >= 14) return 'Chief Rail Architect'
  if (streak >= 7) return 'Line Dispatcher'
  if (streak >= 3) return 'Transit Commuter'
  return null
}

function parseDailyState(raw: string | undefined | null): UserDailyState {
  if (!raw) return {...DEFAULT_DAILY}
  const parsed = JSON.parse(raw) as Partial<UserDailyState>
  return {
    ...DEFAULT_DAILY,
    ...parsed,
  }
}

app.get('/api/init', async (req, res) => {
  try {
    const devSeed =
      req.query.devSeed !== undefined ? Number(req.query.devSeed) : undefined
    const date = getUtcDateKey()
    const puzzle = getDailyPuzzle(date, devSeed)
    const user = await reddit.getCurrentUser()
    const userId = user?.id ?? 'anon'
    const username = user?.username ?? 'commuter'

    const scope = `${date}:${puzzle.id}`
    const bestTimeKey = `st:daily:${scope}:best_time_ms`
    const holderKey = `st:daily:${scope}:record_holder`
    const playsKey = `st:daily:${scope}:plays`
    const userDailyKey = `st:user:${userId}:daily:${scope}`
    const streakKey = `st:user:${userId}:streak`

    const [bestTimeRaw, recordHolder, playsRaw, dailyRaw, streakRaw] =
      await Promise.all([
        redis.get(bestTimeKey),
        redis.get(holderKey),
        redis.get(playsKey),
        redis.get(userDailyKey),
        redis.get(streakKey),
      ])

    const payload: InitResponse = {
      puzzle,
      bestRecordMs: bestTimeRaw ? Number(bestTimeRaw) : null,
      recordHolder: recordHolder ?? null,
      totalPlays: playsRaw ? Number(playsRaw) : 0,
      userDaily: parseDailyState(dailyRaw),
      streak: streakRaw ? JSON.parse(streakRaw) : {...DEFAULT_STREAK},
      username,
      isModOrDev: Boolean(context.subredditName),
    }

    res.json(payload)
  } catch (err) {
    console.error('Init error:', err)
    res.status(500).json({error: 'Failed to initialize dispatch.'})
  }
})

app.post('/api/submit', async (req, res) => {
  try {
    const {board, elapsedMs, devSeed} = req.body as {
      board: BoardState
      elapsedMs: number
      devSeed?: number
    }
    if (!board || !Array.isArray(board.pieces)) {
      return res.status(400).json({ok: false, error: 'Invalid board state.'})
    }
    if (
      typeof elapsedMs !== 'number' ||
      !Number.isFinite(elapsedMs) ||
      elapsedMs <= 0
    ) {
      return res.status(400).json({ok: false, error: 'Invalid elapsed time.'})
    }

    const cleanElapsedMs = Math.max(100, Math.round(elapsedMs))
    const date = getUtcDateKey()
    const puzzle = getDailyPuzzle(date, devSeed)

    const result = simulate(puzzle, board)
    if (result.status !== 'WIN') {
      return res.status(400).json({ok: false, error: result.message})
    }
    if (!result.isOptimal) {
      return res.status(400).json({
        ok: false,
        error: `Route works (${result.tileCount} pieces, ${result.ticks} ticks), but optimal is ${puzzle.optimalTiles} pieces in ${puzzle.optimalTicks} ticks.`,
      })
    }

    const user = await reddit.getCurrentUser()
    const userId = user?.id ?? 'anon'
    const username = user?.username ?? 'commuter'

    const scope = `${date}:${puzzle.id}`
    const bestTimeKey = `st:daily:${scope}:best_time_ms`
    const holderKey = `st:daily:${scope}:record_holder`
    const scoresKey = `st:daily:${scope}:scores`
    const playsKey = `st:daily:${scope}:plays`
    const userDailyKey = `st:user:${userId}:daily:${scope}`
    const streakKey = `st:user:${userId}:streak`

    const [bestTimeRaw, holderRaw, dailyRaw, streakRaw] = await Promise.all([
      redis.get(bestTimeKey),
      redis.get(holderKey),
      redis.get(userDailyKey),
      redis.get(streakKey),
    ])

    let bestRecordMs = bestTimeRaw ? Number(bestTimeRaw) : cleanElapsedMs
    let recordHolder = holderRaw ?? username
    let isNewRecord = false

    if (!bestTimeRaw || cleanElapsedMs < bestRecordMs) {
      bestRecordMs = cleanElapsedMs
      recordHolder = username
      isNewRecord = true
      await Promise.all([
        redis.set(bestTimeKey, String(bestRecordMs)),
        redis.set(holderKey, recordHolder),
      ])
    }

    const prevDaily = parseDailyState(dailyRaw)
    const isFirstSolveToday = !prevDaily.completed

    if (isFirstSolveToday) {
      await redis.incrBy(playsKey, 1)
    }

    const isBestPersonal =
      prevDaily.bestTimeMs === null || cleanElapsedMs < prevDaily.bestTimeMs
    const bestTimeMs =
      prevDaily.bestTimeMs === null
        ? cleanElapsedMs
        : Math.min(prevDaily.bestTimeMs, cleanElapsedMs)

    await redis.zAdd(scoresKey, {member: userId, score: bestTimeMs})

    const [totalScored, slowerOrEqual] = await Promise.all([
      redis.zCard(scoresKey),
      redis.zRange(scoresKey, bestTimeMs, '+inf', {by: 'score'}),
    ])
    const beatPercent =
      totalScored <= 1
        ? 100
        : Math.round(((slowerOrEqual.length - 1) / (totalScored - 1)) * 100)

    const streak: UserStreak = streakRaw
      ? JSON.parse(streakRaw)
      : {...DEFAULT_STREAK}
    const yesterday = getUtcDateKey(-1)
    let unlockedFlair: string | null = null

    if (streak.lastPlayedDate !== date) {
      streak.current =
        streak.lastPlayedDate === yesterday ? streak.current + 1 : 1
      streak.best = Math.max(streak.best, streak.current)
      streak.lastPlayedDate = date
      await redis.set(streakKey, JSON.stringify(streak))

      const flairText = flairForStreak(streak.current)
      if (flairText && user?.username && context.subredditName) {
        try {
          await reddit.setUserFlair({
            subredditName: context.subredditName,
            username: user.username,
            text: flairText,
          })
          unlockedFlair = flairText
        } catch {
          // Graceful fallback in test subreddits without flair permissions
        }
      }
    }

    const nextDaily: UserDailyState = {
      completed: true,
      bestTimeMs,
      bestTiles: result.tileCount,
      ticks: result.ticks,
      shared: prevDaily.shared,
      gridHash: hashBoard(board.pieces),
    }
    await redis.set(userDailyKey, JSON.stringify(nextDaily))

    const payload: SubmitResponse = {
      ok: true,
      elapsedMs: cleanElapsedMs,
      isBestPersonal,
      tileCount: result.tileCount,
      ticks: result.ticks,
      beatPercent: Math.max(1, Math.min(99, beatPercent)),
      bestRecordMs,
      recordHolder,
      isNewRecord,
      streak,
      unlockedFlair,
    }

    res.json(payload)
  } catch (err) {
    console.error('Submit error:', err)
    res.status(500).json({ok: false, error: 'Server validation failed.'})
  }
})

app.post('/api/share', async (req, res) => {
  try {
    const {
      elapsedMs,
      tiles,
      optimalTiles,
      ticks,
      streak,
      beatPercent,
      edition,
      puzzleId,
    } = req.body as {
      elapsedMs: number
      tiles: number
      optimalTiles: number
      ticks: number
      streak: number
      beatPercent: number
      edition: number
      puzzleId?: string
    }
    const date = getUtcDateKey()
    const puzzle = getDailyPuzzle(date)
    const user = await reddit.getCurrentUser()
    const userId = user?.id ?? 'anon'
    const scope = `${date}:${puzzleId ?? puzzle.id}`
    const userDailyKey = `st:user:${userId}:daily:${scope}`
    const dailyRaw = await redis.get(userDailyKey)
    const daily = parseDailyState(dailyRaw)

    if (
      daily.shared &&
      daily.bestTimeMs !== null &&
      elapsedMs >= daily.bestTimeMs
    ) {
      return res.json({ok: true, alreadyShared: true})
    }

    const editionStr = String(edition).padStart(3, '0')
    const timeStr = formatDuration(elapsedMs)
    const text = [
      `**SINGLE-TRACK #${editionStr}** — Optimal Route in **${timeStr}** (${tiles}/${optimalTiles} Pieces)`,
      '```text',
      '[A] ━━━┫━━━ [A]',
      '[B] ━━━╋━━━ [B]',
      '```',
      `Ticks: ${ticks} | Streak: ${streak}d | Faster than ${beatPercent}% of commuters`,
    ].join('\n')

    if (context.postId) {
      await reddit.submitComment({id: context.postId, text})
    }

    daily.shared = true
    await redis.set(userDailyKey, JSON.stringify(daily))
    res.json({ok: true})
  } catch (err) {
    console.error('Share error:', err)
    res.status(500).json({ok: false, error: 'Could not post comment.'})
  }
})

app.post('/internal/on/menu/new-post', async (_req, res) => {
  try {
    const post = await reddit.submitCustomPost({title: context.appSlug})
    res.json({
      showToast: {text: `Post ${post.id} created.`, appearance: 'success'},
      navigateTo: post.url,
    })
  } catch (err) {
    console.error('Menu new-post error:', err)
    res.status(500).json({status: 500, error: String(err)})
  }
})

app.post('/internal/on/app/install', async (_req, res) => {
  try {
    await reddit.submitCustomPost({title: context.appSlug})
    res.json({})
  } catch (err) {
    console.error('App install error:', err)
    res.status(500).json({status: 500, error: String(err)})
  }
})

const server = createServer(app)
server.listen(process.env.PORT ?? 3000)
