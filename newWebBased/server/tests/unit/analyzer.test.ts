/**
 * Unit Tests – Event Analyzer Route
 *
 * Tests the exported check functions using a mock Prisma client
 * (no real database connection required).
 *
 * Covers:
 *   1. checkMissingStartNumbers     – ok / warning
 *   2. checkCompetitionsWithoutDisciplines – ok / error
 *   3. checkDisciplinesWithoutMaxScore     – ok / warning
 *   4. checkGenderAgeMismatch       – ok / error
 *   5. checkParticipantsWithoutSquad – ok / warning
 *   6. checkMissingScoreDetails     – ok / info
 *   7. checkSquadCombination        – ok / warning variants
 *   8. checkDuplicateTopPlacements  – ok / info
 *   9. checkFormulaFieldsMissing   – ok / warning
 *  10. HTTP endpoint structure & 400 on invalid eventId
 */

import { describe, it, expect, jest, beforeEach } from '@jest/globals'
import express from 'express'
import request from 'supertest'

// ============================================================================
// Mock prisma lib before any import that transitively loads it
// ============================================================================

const mockQueryRawUnsafe = jest.fn<() => Promise<any[]>>()

jest.mock('../../src/lib/prisma', () => ({
  __esModule: true,
  default: {
    $queryRawUnsafe: mockQueryRawUnsafe,
  },
}))

jest.mock('../../src/utils/debug', () => ({
  isDebug: () => false,
}))

const mockLoadEffectiveScores = jest.fn<() => Promise<any[]>>()

jest.mock('../../src/utils/effectiveScoreLoader', () => ({
  loadEffectiveDisciplineScores: (...args: unknown[]) => (mockLoadEffectiveScores as any)(...args),
}))

// Import AFTER mocks are registered
const {
  checkMissingStartNumbers,
  checkCompetitionsWithoutDisciplines,
  checkDisciplinesWithoutMaxScore,
  checkGenderAgeMismatch,
  checkParticipantsWithoutSquad,
  checkMissingScoreDetails,
  checkSquadCombination,
  checkDuplicateTopPlacements,
  checkFormulaFieldsMissing,
  checkMissingStartTimes,
  checkScheduleMatrixIncomplete,
  checkParticipantsWithoutCompetition,
  checkCompetitionsWithoutParticipants,
  checkCompetitionsWithoutRound,
} = require('../../src/routes/analyzer') as typeof import('../../src/routes/analyzer')

// Also import the router so we can test the HTTP layer
const analyzerRouter = require('../../src/routes/analyzer').default as typeof import('../../src/routes/analyzer').default

// ============================================================================
// Helpers
// ============================================================================

/** Return a mock that yields rows in sequence (used for multi-query checks) */
function mockSequential(...results: any[][]) {
  results.forEach(rows => mockQueryRawUnsafe.mockResolvedValueOnce(rows))
}

// ============================================================================
// Tests – checkMissingStartNumbers
// ============================================================================

describe('checkMissingStartNumbers', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when count = 0', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([{ c: 0 }])
    const result = await checkMissingStartNumbers(1)
    expect(result.id).toBe('missing_start_numbers')
    expect(result.status).toBe('ok')
    expect(result.affectedCount).toBe(0)
  })

  it('returns warning with affected count when participants lack start numbers', async () => {
    mockSequential(
      [{ c: 3 }],
      [
        { id: 10, label: 'Max Mustermann' },
        { id: 11, label: 'Anna Schmidt' },
      ],
    )
    const result = await checkMissingStartNumbers(1)
    expect(result.status).toBe('warning')
    expect(result.affectedCount).toBe(3)
    expect(result.details).toHaveLength(2)
    expect(result.details[0].label).toBe('Max Mustermann')
  })

  it('includes quickActionId', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([{ c: 0 }])
    const result = await checkMissingStartNumbers(1)
    expect(result.quickActionId).toBe('generate_start_numbers')
  })

  it('targets /event-participants action route', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([{ c: 0 }])
    const result = await checkMissingStartNumbers(1)
    expect(result.actionRoute).toBe('/event-participants')
  })
})

// ============================================================================
// Tests – checkCompetitionsWithoutDisciplines
// ============================================================================

describe('checkCompetitionsWithoutDisciplines', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when all competitions have disciplines', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([])
    const result = await checkCompetitionsWithoutDisciplines(1)
    expect(result.status).toBe('ok')
    expect(result.affectedCount).toBe(0)
  })

  it('returns error when competitions lack disciplines', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([
      { id: 5, label: 'Gerätvierkampf männlich' },
    ])
    const result = await checkCompetitionsWithoutDisciplines(1)
    expect(result.status).toBe('error')
    expect(result.affectedCount).toBe(1)
    expect(result.severity).toBe('error')
    expect(result.details[0].label).toBe('Gerätvierkampf männlich')
  })
})

// ============================================================================
// Tests – checkDisciplinesWithoutMaxScore
// ============================================================================

describe('checkDisciplinesWithoutMaxScore', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when all disciplines have max score', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([])
    const result = await checkDisciplinesWithoutMaxScore(1)
    expect(result.status).toBe('ok')
  })

  it('returns warning when disciplines miss max score', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([
      { id: 1, label: 'Boden (WK1)' },
      { id: 2, label: 'Reck (WK1)' },
    ])
    const result = await checkDisciplinesWithoutMaxScore(1)
    expect(result.status).toBe('warning')
    expect(result.affectedCount).toBe(2)
    expect(result.severity).toBe('warning')
  })
})

// ============================================================================
// Tests – checkGenderAgeMismatch
// ============================================================================

describe('checkGenderAgeMismatch', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when no mismatches', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([{ c: 0 }])
    const result = await checkGenderAgeMismatch(1)
    expect(result.status).toBe('ok')
    expect(result.id).toBe('gender_age_mismatch')
  })

  it('returns error and details when mismatches found', async () => {
    mockSequential(
      [{ c: 2 }],
      [
        { id: 20, label: 'Max Müller → WK Damen' },
        { id: 21, label: 'Lisa Lang → WK Herren' },
      ],
    )
    const result = await checkGenderAgeMismatch(1)
    expect(result.status).toBe('error')
    expect(result.affectedCount).toBe(2)
    expect(result.severity).toBe('error')
    expect(result.details).toHaveLength(2)
  })

  it('normalizes reversed birth-year bounds (yer_von/yer_bis) in SQL', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([{ c: 0 }])
    await checkGenderAgeMismatch(1)

    const calls = mockQueryRawUnsafe.mock.calls as any[]
    const firstQuery = String(calls[0]?.[0] || '')
    expect(firstQuery).toContain('LEAST(wk.yer_von, COALESCE(wk.yer_bis, wk.yer_von))')
    expect(firstQuery).toContain('GREATEST(wk.yer_von, COALESCE(wk.yer_bis, wk.yer_von))')
  })
})

// ============================================================================
// Tests – checkParticipantsWithoutSquad
// ============================================================================

describe('checkParticipantsWithoutSquad', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when all participants have a squad', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([{ c: 0 }])
    const result = await checkParticipantsWithoutSquad(1)
    expect(result.status).toBe('ok')
    expect(result.category).toBe('squads')
  })

  it('returns warning when participants lack squads', async () => {
    mockSequential([{ c: 5 }], [{ id: 30, label: 'Paul Braun' }])
    const result = await checkParticipantsWithoutSquad(1)
    expect(result.status).toBe('warning')
    expect(result.affectedCount).toBe(5)
    expect(result.actionRoute).toBe('/squads')
  })
})

// ============================================================================
// Tests – checkMissingScoreDetails
// ============================================================================

describe('checkMissingScoreDetails', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when all scores are captured', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([{ c: 0 }])
    const result = await checkMissingScoreDetails(1)
    expect(result.status).toBe('ok')
    expect(result.category).toBe('capture')
  })

  it('returns info severity when scores are missing', async () => {
    mockSequential([{ c: 7 }], [{ id: 40, label: 'Jana Vogt' }])
    const result = await checkMissingScoreDetails(1)
    expect(result.status).toBe('info')
    expect(result.severity).toBe('info')
    expect(result.affectedCount).toBe(7)
  })
})

// ============================================================================
// Tests – checkSquadCombination
// ============================================================================

describe('checkSquadCombination', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when no squads defined (nothing to generate)', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([{ squad_count: 0 }])
    const result = await checkSquadCombination(1)
    expect(result.status).toBe('ok')
    expect(result.quickActionId).toBe('generate_squad_combination')
  })

  it('returns ok when squads exist and combinations are generated', async () => {
    mockSequential(
      [{ squad_count: 3 }],
      [{ c: 9 }], // 9 combination rows exist
    )
    const result = await checkSquadCombination(1)
    expect(result.status).toBe('ok')
    expect(result.affectedCount).toBe(0)
  })

  it('returns warning when squads exist but combinations not generated', async () => {
    mockSequential(
      [{ squad_count: 3 }],
      [{ c: 0 }], // no combination rows
    )
    const result = await checkSquadCombination(1)
    expect(result.status).toBe('warning')
    expect(result.affectedCount).toBe(3)
  })
})

// ============================================================================
// Tests – checkDuplicateTopPlacements
// ============================================================================

describe('checkDuplicateTopPlacements', () => {
  beforeEach(() => {
    mockQueryRawUnsafe.mockReset()
    mockLoadEffectiveScores.mockReset()
  })

  const competition = (id: number, name: string, extra: object = {}) => ({
    id, name, sort_asc: false, drop_worst: false, drop_count: 0, ...extra,
  })
  const starters = (...pairs: Array<[number, number]>) =>
    pairs.map(([wertungenId, competitionId]) => ({ int_wertungenid: wertungenId, int_wettkaempfeid: competitionId }))
  const score = (wertungenId: number, effectiveScore: number | null, disciplineId = 1) =>
    ({ wertungenId, competitionId: 50, participantId: wertungenId, disciplineId, rawScore: effectiveScore, effectiveScore })

  it('returns ok when no tied top-3 placements', async () => {
    mockSequential([competition(50, 'WK Herren')], starters([1, 50], [2, 50]))
    mockLoadEffectiveScores.mockResolvedValueOnce([score(1, 10), score(2, 9)])
    const result = await checkDuplicateTopPlacements(1)
    expect(result.status).toBe('ok')
    expect(result.category).toBe('results')
  })

  it('returns ok without competitions and does not load scores', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([])
    const result = await checkDuplicateTopPlacements(1)
    expect(result.status).toBe('ok')
    expect(mockLoadEffectiveScores).not.toHaveBeenCalled()
  })

  it('returns info when tied placements exist', async () => {
    mockSequential([competition(50, 'WK Herren')], starters([1, 50], [2, 50], [3, 50]))
    mockLoadEffectiveScores.mockResolvedValueOnce([score(1, 10), score(2, 10), score(3, 5)])
    const result = await checkDuplicateTopPlacements(1)
    expect(result.status).toBe('info')
    expect(result.severity).toBe('info')
    expect(result.affectedCount).toBe(1)
    expect(result.details).toEqual([{ id: 50, label: 'WK Herren – Platz 1' }])
    expect(result.actionRoute).toBe('/results')
  })

  it('treats totals that differ only by floating-point summation order as tied', async () => {
    mockSequential([competition(50, 'WK Damen')], starters([1, 50], [2, 50]))
    mockLoadEffectiveScores.mockResolvedValueOnce([
      ...[13.35, 14.15, 12.1, 12.6].map((value, index) => score(1, value, index + 1)),
      ...[14.3, 10.5, 14, 13.4].map((value, index) => score(2, value, index + 1)),
    ])
    const result = await checkDuplicateTopPlacements(1)
    expect(result.affectedCount).toBe(1)
  })

  it('uses the effective scores, ignores ties below place 3 and absent starters', async () => {
    mockSequential([competition(50, 'WK Damen')], starters([1, 50], [2, 50], [3, 50], [4, 50], [5, 50], [6, 50]))
    mockLoadEffectiveScores.mockResolvedValueOnce([
      score(1, 9), score(2, 8), score(3, 7), score(4, 5), score(5, 5),
      score(7, 9), // wertung 7 is not an active starter
    ])
    const result = await checkDuplicateTopPlacements(1)
    expect(result.status).toBe('ok')
  })

  it('applies sort direction and Streichwertung of the competition', async () => {
    mockSequential(
      [competition(50, 'WK Zeit', { sort_asc: true }), competition(51, 'WK Streich', { drop_worst: true, drop_count: 1 })],
      starters([1, 50], [2, 50], [3, 51], [4, 51]),
    )
    mockLoadEffectiveScores.mockResolvedValueOnce([
      score(1, 9), score(2, 12),
      { ...score(3, 10, 1), competitionId: 51 }, { ...score(3, 1, 2), competitionId: 51 },
      { ...score(4, 10, 1), competitionId: 51 }, { ...score(4, 9, 2), competitionId: 51 },
    ])
    const result = await checkDuplicateTopPlacements(1)
    expect(result.details).toEqual([{ id: 51, label: 'WK Streich – Platz 1' }])
  })
})

// ============================================================================
// Tests – checkFormulaFieldsMissing
// ============================================================================

describe('checkFormulaFieldsMissing', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when each linked formula symbol has an enabled DB input field', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([
      { id: 10, label: 'WK 1 – Boden', formula: 'A + B', input_field_count: 2 },
    ])
    const result = await checkFormulaFieldsMissing(1)
    expect(result.id).toBe('formula_fields_missing')
    expect(result.status).toBe('ok')
    expect(result.affectedCount).toBe(0)
  })

  it('warns when formula symbols have no matching enabled DB field', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([
      { id: 10, label: 'WK 1 – Boden', formula: 'A + B + C', input_field_count: 2 },
    ])
    const result = await checkFormulaFieldsMissing(1)
    expect(result.status).toBe('warning')
    expect(result.severity).toBe('warning')
    expect(result.affectedCount).toBe(1)
    expect(result.details).toEqual([{ id: 10, label: 'WK 1 – Boden – fehlende DB-Felder: C' }])
    expect(result.actionRoute).toBe('/disciplines')
  })

  it('uses a field count that excludes disabled, final and starting fields', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([])
    await checkFormulaFieldsMissing(1)
    const query = String((mockQueryRawUnsafe.mock.calls as any[])[0]?.[0] || '')
    expect(query).toContain('df.bol_enabled')
    expect(query).toContain('df.bol_endwert')
    expect(query).toContain('df.bol_ausgangswert')
  })
})

// ============================================================================
// Tests – checkMissingStartTimes (Point 110i)
// ============================================================================

describe('checkMissingStartTimes', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when all competitions have a start time', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([])
    const result = await checkMissingStartTimes(1)
    expect(result.id).toBe('schedule_missing_start_times')
    expect(result.status).toBe('ok')
    expect(result.affectedCount).toBe(0)
    expect(result.category).toBe('schedule')
  })

  it('returns info when competitions lack start time', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([
      { id: 5, label: 'Gerätvierkampf männlich' },
      { id: 6, label: 'Pflicht Damen P4' },
    ])
    const result = await checkMissingStartTimes(1)
    expect(result.status).toBe('info')
    expect(result.severity).toBe('info')
    expect(result.affectedCount).toBe(2)
    expect(result.details).toHaveLength(2)
    expect(result.details[0].label).toBe('Gerätvierkampf männlich')
    expect(result.actionRoute).toBe('/time-planning')
  })

  it('limits details to 5', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([
      { id: 1, label: 'A' }, { id: 2, label: 'B' }, { id: 3, label: 'C' },
      { id: 4, label: 'D' }, { id: 5, label: 'E' }, { id: 6, label: 'F' },
    ])
    const result = await checkMissingStartTimes(1)
    expect(result.affectedCount).toBe(6)
    expect(result.details).toHaveLength(5)
  })
})

// ============================================================================
// Tests – checkScheduleMatrixIncomplete (Point 122i)
// ============================================================================

describe('checkScheduleMatrixIncomplete', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when matrix not yet generated (handled by other check)', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([{ c: 0 }]) // generatedCount = 0
    const result = await checkScheduleMatrixIncomplete(1)
    expect(result.id).toBe('schedule_matrix_incomplete')
    expect(result.status).toBe('ok')
    expect(result.category).toBe('schedule')
    expect(result.affectedCount).toBe(0)
  })

  it('returns ok when matrix is complete (expected == actual)', async () => {
    mockSequential(
      [{ c: 9 }],                        // matrix generated (9 rows)
      [{ expected: 9, actual: 9 }],      // fully complete
    )
    const result = await checkScheduleMatrixIncomplete(1)
    expect(result.status).toBe('ok')
    expect(result.affectedCount).toBe(0)
  })

  it('returns warning when matrix is incomplete', async () => {
    mockSequential(
      [{ c: 6 }],                        // matrix partially generated
      [{ expected: 9, actual: 6 }],      // 3 missing
      [                                  // detail rows
        { id: 1, label: 'Riege A → Boden' },
        { id: 2, label: 'Riege A → Reck' },
        { id: 3, label: 'Riege B → Pferd' },
      ],
    )
    const result = await checkScheduleMatrixIncomplete(1)
    expect(result.status).toBe('warning')
    expect(result.severity).toBe('warning')
    expect(result.affectedCount).toBe(3)
    expect(result.details).toHaveLength(3)
    expect(result.details[0].label).toBe('Riege A → Boden')
    expect(result.actionRoute).toBe('/time-planning')
  })

  it('returns ok when actual > expected (surplus rows from old config)', async () => {
    mockSequential(
      [{ c: 12 }],
      [{ expected: 9, actual: 12 }],
    )
    const result = await checkScheduleMatrixIncomplete(1)
    expect(result.status).toBe('ok')
    expect(result.affectedCount).toBe(0)
  })
})

// ============================================================================
// Tests – checkParticipantsWithoutCompetition
// ============================================================================

describe('checkParticipantsWithoutCompetition', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when all participants have a competition', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([{ c: 0 }])
    const result = await checkParticipantsWithoutCompetition(1)
    expect(result.id).toBe('participants_without_competition')
    expect(result.status).toBe('ok')
    expect(result.category).toBe('setup')
  })

  it('returns error when participants have no competition', async () => {
    mockSequential(
      [{ c: 2 }],
      [
        { id: 100, label: 'Max Mustermann' },
        { id: 101, label: 'Anna Schmidt' },
      ],
    )
    const result = await checkParticipantsWithoutCompetition(1)
    expect(result.status).toBe('error')
    expect(result.severity).toBe('error')
    expect(result.affectedCount).toBe(2)
    expect(result.details).toHaveLength(2)
    expect(result.actionRoute).toBe('/event-participants')
  })
})

// ============================================================================
// Tests – checkCompetitionsWithoutParticipants
// ============================================================================

describe('checkCompetitionsWithoutParticipants', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when all competitions have participants', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([])
    const result = await checkCompetitionsWithoutParticipants(1)
    expect(result.id).toBe('competitions_without_participants')
    expect(result.status).toBe('ok')
    expect(result.category).toBe('setup')
  })

  it('returns warning when a competition has no participants', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([
      { id: 7, label: 'Pflicht Damen P5' },
    ])
    const result = await checkCompetitionsWithoutParticipants(1)
    expect(result.status).toBe('warning')
    expect(result.severity).toBe('warning')
    expect(result.affectedCount).toBe(1)
    expect(result.details[0].label).toBe('Pflicht Damen P5')
    expect(result.actionRoute).toBe('/event-participants')
  })
})

// ============================================================================
// Tests – checkCompetitionsWithoutRound
// ============================================================================

describe('checkCompetitionsWithoutRound', () => {
  beforeEach(() => { mockQueryRawUnsafe.mockReset() })

  it('returns ok when all competitions have a round (Durchgang) set', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([])
    const result = await checkCompetitionsWithoutRound(1)
    expect(result.id).toBe('competitions_without_round')
    expect(result.status).toBe('ok')
    expect(result.category).toBe('schedule')
  })

  it('returns info when competitions have no round configured', async () => {
    mockQueryRawUnsafe.mockResolvedValueOnce([
      { id: 3, label: 'Gerätvierkampf' },
    ])
    const result = await checkCompetitionsWithoutRound(1)
    expect(result.status).toBe('info')
    expect(result.severity).toBe('info')
    expect(result.affectedCount).toBe(1)
    expect(result.actionRoute).toBe('/time-planning')
  })
})

// ============================================================================
// Tests – HTTP endpoint
// ============================================================================

describe('GET /event/:eventId (HTTP layer)', () => {
  let app: express.Application

  beforeEach(() => {
    mockQueryRawUnsafe.mockReset()
    app = express()
    app.use(express.json())
    app.use('/analyzer', analyzerRouter)
  })

  it('returns 400 for non-numeric eventId', async () => {
    const res = await request(app).get('/analyzer/event/abc')
    expect(res.status).toBe(400)
    expect(res.body.error).toBeDefined()
  })

  it('returns response with checks array and summary object', async () => {
    // 14 checks × 1-2 queries each – return empty array for all
    // (arrays use .length for count; c-based checks use [0]?.c ?? 0 = 0)
    mockQueryRawUnsafe.mockResolvedValue([])

    const res = await request(app).get('/analyzer/event/1')
    expect(res.status).toBe(200)
    expect(Array.isArray(res.body.checks)).toBe(true)
    expect(res.body.checks).toHaveLength(14)
    expect(typeof res.body.summary).toBe('object')
    expect(typeof res.body.summary.total).toBe('number')
    expect(res.body.summary.total).toBe(14)
  })

  it('summary correctly sums ok/warning/error/info from checks', async () => {
    // Return empty arrays → all 14 checks should be ok
    mockQueryRawUnsafe.mockResolvedValue([])

    const res = await request(app).get('/analyzer/event/1')
    expect(res.status).toBe(200)
    const { summary } = res.body
    expect(summary.ok).toBe(summary.total)
    expect(summary.errors).toBe(0)
    expect(summary.warnings).toBe(0)
    expect(summary.infos).toBe(0)
  })
})
