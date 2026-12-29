/**
 * ScheduleMatrixView — Pure helper tests
 * Point 85: Time Planning tabular view
 */

import { describe, it, expect } from 'vitest';
import {
  addMinutesToTime,
  calculateRoundTime,
  buildConflictCells,
  buildRoundTimeMap,
  filterRoundRowsBySession,
  getSessionForTime,
  getSessionSquads,
  getSessionVisibleColumns,
  getAvailableSessions,
  buildDisciplineLaneMap,
  buildSquadDisciplineOptions,
  getLaneCellSquads,
  buildCompetitionConflictCells,
  buildMatrixRoundRows,
} from '../../pages/TimePlanning/scheduleMatrixUtils';

describe('lane-specific matrix assignments', () => {
  const memberships = [
    { squadName: 'Rot', session: 1, lane: 1, disciplineId: 10, competitionId: 1, competitionName: 'WK A' },
    { squadName: 'Rot', session: 1, lane: 2, disciplineId: 10, competitionId: 2, competitionName: 'WK B' },
    { squadName: 'Blau', session: 1, lane: 2, disciplineId: 10, competitionId: 2, competitionName: 'WK B' },
  ];

  it('projects coupled squads to every applicable lane and retains collisions', () => {
    const assignments = [
      { squadName: 'Rot', round: 1, disciplineId: 10 },
      { squadName: 'Blau', round: 1, disciplineId: 10 },
    ];
    expect(getLaneCellSquads(assignments, memberships, 1, 1, 10, 1)).toEqual(['Rot']);
    expect(getLaneCellSquads(assignments, memberships, 1, 2, 10, 1)).toEqual(['Rot', 'Blau']);
    expect(getLaneCellSquads(assignments, memberships, 1, 2, 10, 2)).toEqual([]);
  });

  it('only treats concurrent disciplines as conflicts for the same competition', () => {
    const assignments = [
      { squadName: 'Rot', round: 1, disciplineId: 10 },
      { squadName: 'Rot', round: 1, disciplineId: 20 },
    ];
    const separate = [
      memberships[0],
      { ...memberships[1], disciplineId: 20 },
    ];
    expect(buildCompetitionConflictCells(assignments, separate, () => 1).size).toBe(0);
    const sameCompetition = [...separate, { ...memberships[0], disciplineId: 20 }];
    expect(buildCompetitionConflictCells(assignments, sameCompetition, () => 1))
      .toEqual(new Set(['10_1_1_1', '20_1_1_1']));
  });

  it('derives sessions from squad competitions when wizard slot offsets differ from clock gaps', () => {
    const groups = [
      { session: 1, competitions: [], startTime: '08:00', startDate: null, squads: [{ name: 'Rot', participantCount: 5, competitions: [] }] },
      { session: 2, competitions: [], startTime: '12:00', startDate: null, squads: [{ name: 'Blau', participantCount: 5, competitions: [] }] },
    ];
    const assignments = [
      { squadName: 'Rot', round: 1, disciplineId: 10 },
      { squadName: 'Rot', round: 2, disciplineId: 10 },
      { squadName: 'Blau', round: 3, disciplineId: 10 },
      { squadName: 'Blau', round: 4, disciplineId: 10 },
    ];
    const links = [
      { ...memberships[0], squadName: 'Rot' },
      { ...memberships[1], session: 2, squadName: 'Blau' },
    ];
    const rows = buildMatrixRoundRows(4, groups,
      { exerciseDurationMinutes: 3, rotationIntervalMinutes: 20, breakBetweenDevicesMinutes: 0, warmupDurationMinutes: 0 },
      '08:00', assignments, links);
    expect(rows.map(row => row.sessionInfo?.session)).toEqual([1, 1, 2, 2]);
    expect(rows.map(row => row.roundTime)).toEqual(['08:00', '08:15', '12:00', '12:15']);
  });

  it('does not guess the session of a squad eligible for the same apparatus in two sessions', () => {
    const groups = [
      { session: 1, competitions: [], startTime: '08:00', startDate: null, squads: [] },
      { session: 2, competitions: [], startTime: '12:00', startDate: null, squads: [] },
    ];
    const rows = buildMatrixRoundRows(1, groups,
      { exerciseDurationMinutes: 3, rotationIntervalMinutes: 20, breakBetweenDevicesMinutes: 0, warmupDurationMinutes: 0 },
      '08:00', [{ squadName: 'Rot', round: 1, disciplineId: 10 }],
      [memberships[0], { ...memberships[1], session: 2 }]);
    expect(rows[0].sessionInfo).toBeNull();
  });

  it('resolves an ambiguous squad when another assignment anchors the same slot', () => {
    const groups = [
      { session: 1, competitions: [], startTime: '08:00', startDate: null, squads: [] },
      { session: 2, competitions: [], startTime: '12:00', startDate: null, squads: [] },
    ];
    const rows = buildMatrixRoundRows(1, groups,
      { exerciseDurationMinutes: 3, rotationIntervalMinutes: 20, breakBetweenDevicesMinutes: 0, warmupDurationMinutes: 0 },
      '08:00', [
        { squadName: 'Rot', round: 1, disciplineId: 10 },
        { squadName: 'Blau', round: 1, disciplineId: 20 },
      ], [
        memberships[0], { ...memberships[0], session: 2 },
        { ...memberships[2], disciplineId: 20 },
      ]);
    expect(rows[0].sessionInfo?.session).toBe(1);
  });

  it('keeps contradictory assignments unassigned rather than choosing a session', () => {
    const groups = [
      { session: 1, competitions: [], startTime: '08:00', startDate: null, squads: [] },
      { session: 2, competitions: [], startTime: '12:00', startDate: null, squads: [] },
    ];
    const rows = buildMatrixRoundRows(1, groups,
      { exerciseDurationMinutes: 3, rotationIntervalMinutes: 20, breakBetweenDevicesMinutes: 0, warmupDurationMinutes: 0 },
      '08:00', [
        { squadName: 'Rot', round: 1, disciplineId: 10 },
        { squadName: 'Blau', round: 1, disciplineId: 20 },
      ], [
        memberships[0], { ...memberships[2], session: 2, disciplineId: 20 },
      ]);
    expect(rows[0]).toMatchObject({ sessionInfo: null, ambiguous: true });
  });

  it('retains rows when filtering a single session without a start time', () => {
    const rows = buildMatrixRoundRows(2,
      [{ session: 1, competitions: [], startTime: null, startDate: null, squads: [] }],
      { exerciseDurationMinutes: 3, rotationIntervalMinutes: 20, breakBetweenDevicesMinutes: 0, warmupDurationMinutes: 0 },
      null);
    expect(filterRoundRowsBySession(rows, '1')).toHaveLength(2);
  });
});

// ── addMinutesToTime ──────────────────────────────────────────────────────────

describe('addMinutesToTime', () => {
  it('adds minutes within same hour', () => {
    expect(addMinutesToTime('09:00', 15)).toBe('09:15');
  });

  it('crosses an hour boundary', () => {
    expect(addMinutesToTime('09:50', 20)).toBe('10:10');
  });

  it('works with zero minutes', () => {
    expect(addMinutesToTime('08:30', 0)).toBe('08:30');
  });

  it('wraps past midnight', () => {
    expect(addMinutesToTime('23:50', 15)).toBe('00:05');
  });

  it('pads single-digit hours and minutes', () => {
    expect(addMinutesToTime('00:00', 5)).toBe('00:05');
    expect(addMinutesToTime('00:00', 65)).toBe('01:05');
  });

  it('handles exactly 60 minutes', () => {
    expect(addMinutesToTime('08:00', 60)).toBe('09:00');
  });

  it('handles large minute values', () => {
    expect(addMinutesToTime('10:00', 120)).toBe('12:00');
  });
});

// ── calculateRoundTime ────────────────────────────────────────────────────────

describe('calculateRoundTime', () => {
  const BASE = '09:00';
  const INTERVAL = 20;

  it('round 1 equals the base start time', () => {
    expect(calculateRoundTime(BASE, 1, INTERVAL)).toBe('09:00');
  });

  it('round 2 is baseTime + one interval', () => {
    expect(calculateRoundTime(BASE, 2, INTERVAL)).toBe('09:20');
  });

  it('round 3 is baseTime + two intervals', () => {
    expect(calculateRoundTime(BASE, 3, INTERVAL)).toBe('09:40');
  });

  it('increments correctly with 30-minute interval', () => {
    expect(calculateRoundTime('08:00', 1, 30)).toBe('08:00');
    expect(calculateRoundTime('08:00', 2, 30)).toBe('08:30');
    expect(calculateRoundTime('08:00', 3, 30)).toBe('09:00');
  });

  it('wraps past midnight correctly', () => {
    expect(calculateRoundTime('23:30', 2, 45)).toBe('00:15');
  });

  it('handles interval of 0 (all rounds same time)', () => {
    expect(calculateRoundTime('10:00', 5, 0)).toBe('10:00');
  });
});

// ── buildConflictCells ────────────────────────────────────────────────────────

describe('buildConflictCells', () => {
  it('returns empty set when there are no assignments', () => {
    const result = buildConflictCells([]);
    expect(result.size).toBe(0);
  });

  it('returns empty set when every squad appears only once per round', () => {
    const assignments = [
      { disciplineId: 1, round: 1, squadName: 'wBlu' },
      { disciplineId: 2, round: 1, squadName: 'wRot' },
      { disciplineId: 1, round: 2, squadName: 'wRot' },
      { disciplineId: 2, round: 2, squadName: 'wBlu' },
    ];
    expect(buildConflictCells(assignments).size).toBe(0);
  });

  it('detects a squad assigned to two disciplines in the same round', () => {
    const assignments = [
      { disciplineId: 1, round: 1, squadName: 'wBlu' },
      { disciplineId: 2, round: 1, squadName: 'wBlu' }, // conflict
    ];
    const result = buildConflictCells(assignments);
    expect(result.has('1_1')).toBe(true);
    expect(result.has('2_1')).toBe(true);
    expect(result.size).toBe(2);
  });

  it('detects a squad assigned to three disciplines in the same round', () => {
    const assignments = [
      { disciplineId: 1, round: 2, squadName: 'wBlu' },
      { disciplineId: 2, round: 2, squadName: 'wBlu' },
      { disciplineId: 3, round: 2, squadName: 'wBlu' },
    ];
    const result = buildConflictCells(assignments);
    expect(result.has('1_2')).toBe(true);
    expect(result.has('2_2')).toBe(true);
    expect(result.has('3_2')).toBe(true);
    expect(result.size).toBe(3);
  });

  it('does not flag the same squad in different rounds', () => {
    const assignments = [
      { disciplineId: 1, round: 1, squadName: 'wBlu' },
      { disciplineId: 2, round: 2, squadName: 'wBlu' }, // different round — no conflict
    ];
    expect(buildConflictCells(assignments).size).toBe(0);
  });

  it('only flags the conflicting squad, not others in the same round', () => {
    const assignments = [
      { disciplineId: 1, round: 1, squadName: 'wBlu' },
      { disciplineId: 2, round: 1, squadName: 'wBlu' }, // conflict
      { disciplineId: 3, round: 1, squadName: 'wRot' }, // no conflict
    ];
    const result = buildConflictCells(assignments);
    expect(result.has('1_1')).toBe(true);
    expect(result.has('2_1')).toBe(true);
    expect(result.has('3_1')).toBe(false);
  });

  it('handles multiple conflicting squads in the same round independently', () => {
    const assignments = [
      { disciplineId: 1, round: 1, squadName: 'wBlu' },
      { disciplineId: 2, round: 1, squadName: 'wBlu' }, // wBlu conflict
      { disciplineId: 3, round: 1, squadName: 'wRot' },
      { disciplineId: 4, round: 1, squadName: 'wRot' }, // wRot conflict
    ];
    const result = buildConflictCells(assignments);
    expect(result.has('1_1')).toBe(true);
    expect(result.has('2_1')).toBe(true);
    expect(result.has('3_1')).toBe(true);
    expect(result.has('4_1')).toBe(true);
    expect(result.size).toBe(4);
  });

  it('ignores assignments with empty squadName', () => {
    const assignments = [
      { disciplineId: 1, round: 1, squadName: '' },
      { disciplineId: 2, round: 1, squadName: '' },
    ];
    expect(buildConflictCells(assignments).size).toBe(0);
  });

  it('handles conflicts across multiple rounds independently', () => {
    const assignments = [
      { disciplineId: 1, round: 1, squadName: 'wBlu' },
      { disciplineId: 2, round: 1, squadName: 'wBlu' }, // conflict round 1
      { disciplineId: 1, round: 2, squadName: 'wRot' },
      { disciplineId: 2, round: 2, squadName: 'wRot' }, // conflict round 2
      { disciplineId: 3, round: 3, squadName: 'wGrn' }, // no conflict
    ];
    const result = buildConflictCells(assignments);
    expect(result.has('1_1')).toBe(true);
    expect(result.has('2_1')).toBe(true);
    expect(result.has('1_2')).toBe(true);
    expect(result.has('2_2')).toBe(true);
    expect(result.has('3_3')).toBe(false);
    expect(result.size).toBe(4);
  });
});

// ── buildRoundTimeMap ─────────────────────────────────────────────────────────

// Helper: create a minimal squad object for test inputs
const squad = (name: string, participantCount: number) => ({
  name,
  participantCount,
  competitions: [],
  competitionIds: [],
});

describe('buildRoundTimeMap', () => {
  it('returns empty map when sessionGroups is empty', () => {
    const result = buildRoundTimeMap(5, [], 3, 20);
    expect(result.size).toBe(0);
  });

  it('returns empty map when no session has a startTime', () => {
    const sg = [{ session: 1, startTime: null, squads: [squad('wBlu', 5)] }];
    const result = buildRoundTimeMap(3, sg, 3, 20);
    expect(result.size).toBe(0);
  });

  it('single session: interval = maxParticipants × exerciseDuration', () => {
    // 6 participants × 3 min = 18 min interval
    const sg = [{ session: 1, startTime: '09:00', squads: [squad('wBlu', 6), squad('wRot', 4)] }];
    const result = buildRoundTimeMap(3, sg, 3, 20);
    expect(result.get(1)).toBe('09:00');
    expect(result.get(2)).toBe('09:18'); // +18 min
    expect(result.get(3)).toBe('09:36'); // +36 min
  });

  it('single session with one squad: covers all rounds', () => {
    // 5 participants × 3 min = 15 min interval
    const sg = [{ session: 1, startTime: '08:00', squads: [squad('wGrn', 5)] }];
    const result = buildRoundTimeMap(4, sg, 3, 20);
    expect(result.get(1)).toBe('08:00');
    expect(result.get(2)).toBe('08:15');
    expect(result.get(3)).toBe('08:30');
    expect(result.get(4)).toBe('08:45');
  });

  it('two sessions: each session uses its own interval and start time', () => {
    // Session 1: 6 participants × 3 min = 18 min, starts 09:00, window = 3h = 180 min → 10 rounds
    // Session 2: 4 participants × 3 min = 12 min, starts 12:00
    const sg = [
      { session: 1, startTime: '09:00', squads: [squad('wBlu', 6)] },
      { session: 2, startTime: '12:00', squads: [squad('wRot', 4)] },
    ];
    // 180 min / 18 min = 10 rounds in session 1
    const result = buildRoundTimeMap(14, sg, 3, 20);
    expect(result.get(1)).toBe('09:00');
    expect(result.get(2)).toBe('09:18');
    expect(result.get(10)).toBe('11:42'); // 09:00 + 9×18min = 09:00 + 162min = 11:42
    // Session 2 starts at round 11
    expect(result.get(11)).toBe('12:00');
    expect(result.get(12)).toBe('12:12'); // +12 min
    expect(result.get(14)).toBe('12:36'); // +36 min
  });

  it('two sessions: session with no squads falls back to 1×exerciseDuration', () => {
    const sg = [
      { session: 1, startTime: '09:00', squads: [] },               // no squads → maxPart=1 → interval=3
      { session: 2, startTime: '09:30', squads: [squad('wBlu', 5)] }, // 5×3=15
    ];
    // Session 1: 30 min / 3 = 10 rounds; but totalRounds=4 so session 1 gets 4 (min of window and total remaining)
    const result = buildRoundTimeMap(4, sg, 3, 20);
    // Actually 30 min / 3 = 10 rounds → session 1 gets min(10, 4) = 4... all go to session 1
    expect(result.get(1)).toBe('09:00');
    expect(result.get(2)).toBe('09:03');
    expect(result.get(3)).toBe('09:06');
    expect(result.get(4)).toBe('09:09');
  });

  it('falls back to fallbackInterval when squads have 0 participants', () => {
    // participantCount=0 → maxParticipants=1 (Math.max(1,...)), interval = 1×3 = 3
    const sg = [{ session: 1, startTime: '10:00', squads: [squad('wBlu', 0)] }];
    const result = buildRoundTimeMap(2, sg, 3, 20);
    expect(result.get(1)).toBe('10:00');
    expect(result.get(2)).toBe('10:03'); // 1×3 = 3 min interval
  });

  it('covers exactly totalRounds even if computed session capacity exceeds it', () => {
    const sg = [{ session: 1, startTime: '09:00', squads: [squad('wBlu', 3)] }]; // interval=9
    const result = buildRoundTimeMap(3, sg, 3, 20);
    expect(result.size).toBe(3);
    expect(result.get(3)).toBe('09:18');
  });
});

describe('session time filtering', () => {
  const sessionGroups = [
    { session: 1, startTime: '09:00', squads: [] },
    { session: 2, startTime: '10:00', squads: [] },
    { session: 3, startTime: '11:00', squads: [] },
  ];

  it('assigns rows to half-open session windows using each next start as the end', () => {
    expect(getSessionForTime('09:45', sessionGroups)?.session).toBe(1);
    expect(getSessionForTime('10:00', sessionGroups)?.session).toBe(2);
    expect(getSessionForTime('10:59', sessionGroups)?.session).toBe(2);
    expect(getSessionForTime('11:00', sessionGroups)?.session).toBe(3);
    expect(getSessionForTime('08:59', sessionGroups)).toBeNull();
  });

  it('filters all matrix rows to only the selected session', () => {
    const rows = [
      { round: 1, roundTime: '09:00', sessionInfo: { session: 1, startTime: '09:00' } },
      { round: 2, roundTime: '09:30', sessionInfo: { session: 1, startTime: '09:00' } },
      { round: 3, roundTime: '10:00', sessionInfo: { session: 2, startTime: '10:00' } },
      { round: 4, roundTime: '10:30', sessionInfo: { session: 2, startTime: '10:00' } },
      { round: 5, roundTime: '11:00', sessionInfo: { session: 3, startTime: '11:00' } },
    ];

    expect(filterRoundRowsBySession(rows, '2').map(row => row.round)).toEqual([3, 4]);
    expect(filterRoundRowsBySession(rows, '').map(row => row.round)).toEqual([1, 2, 3, 4, 5]);
  });

  it('stops the first session at the next session start instead of showing its later rows', () => {
    const groups = [
      { session: 1, startTime: '09:00', squads: [squad('A', 2)] },
      { session: 2, startTime: '10:00', squads: [squad('B', 2)] },
    ];
    const roundTimeMap = buildRoundTimeMap(5, groups, 15, 20);
    const rows = Array.from({ length: 5 }, (_, index) => {
      const round = index + 1;
      const roundTime = roundTimeMap.get(round)!;
      return { round, roundTime, sessionInfo: getSessionForTime(roundTime, groups) };
    });

    expect(rows.map(row => [row.roundTime, row.sessionInfo?.session])).toEqual([
      ['09:00', 1],
      ['09:30', 1],
      ['10:00', 2],
      ['10:30', 2],
      ['11:00', 2],
    ]);
    expect(filterRoundRowsBySession(rows, '1').map(row => row.round)).toEqual([1, 2]);
    expect(filterRoundRowsBySession(rows, '2').map(row => row.round)).toEqual([3, 4, 5]);
  });
})

describe('getSessionSquads', () => {
  it('returns only the squads of the current session', () => {
    const result = getSessionSquads(2, [
      { session: 1, squads: [{ name: 'wBlu' } as any] },
      { session: 2, squads: [{ name: 'mRot' } as any, { name: 'mGruen' } as any] },
    ], ['wBlu', 'mRot', 'mGruen']);

    expect(result).toEqual(['mRot', 'mGruen']);
  });

  it('falls back to the global squads when no session match exists', () => {
    expect(getSessionSquads(3, [{ session: 1, squads: [{ name: 'wBlu' } as any] }], ['wBlu', 'mRot'])).toEqual(['wBlu', 'mRot']);
  });
});

describe('getSessionVisibleColumns', () => {
  const columns = [
    { kind: 'discipline', id: 1, name: 'Boden' },
    { kind: 'discipline', id: 2, name: 'Sprung' },
    { kind: 'discipline', id: 3, name: 'Reck' },
  ];

  it('filters visible columns to the current session disciplines', () => {
    const result = getSessionVisibleColumns(columns, { '2': [2, 3] }, 2);

    expect(result).toEqual([
      { kind: 'discipline', id: 2, name: 'Sprung' },
      { kind: 'discipline', id: 3, name: 'Reck' },
    ]);
  });

  it('falls back to all columns when no session mapping exists', () => {
    expect(getSessionVisibleColumns(columns, undefined, 2)).toEqual(columns);
  });
});

describe('getAvailableSessions', () => {
  it('merges sessions from groups and matrix mapping', () => {
    const result = getAvailableSessions(
      [{ session: 3 } as any, { session: 1 } as any],
      { '2': [10], '3': [20] },
    );

    expect(result).toEqual([1, 2, 3]);
  });

  it('returns empty array without input', () => {
    expect(getAvailableSessions(undefined, undefined)).toEqual([]);
  });
});

describe('buildDisciplineLaneMap', () => {
  const laneMapping = {
    '1': {
      '1': [10, 20],
      '2': [30],
    },
    '2': {
      '2': [20],
      '3': [40],
    },
  };

  it('builds lane map for a selected session', () => {
    const result = buildDisciplineLaneMap(laneMapping, 1);

    expect(result.get(10)).toEqual([1]);
    expect(result.get(20)).toEqual([1]);
    expect(result.get(30)).toEqual([2]);
    expect(result.get(40)).toBeUndefined();
  });

  it('merges lanes across sessions when no session is selected', () => {
    const result = buildDisciplineLaneMap(laneMapping, null);

    expect(result.get(20)).toEqual([1, 2]);
    expect(result.get(40)).toEqual([3]);
  });
});

describe('buildSquadDisciplineOptions', () => {
  const squads = [
    { name: 'R1', competitionIds: [10, 20] },
    { name: 'R2', competitionIds: [30] },
  ];

  const competitions = [
    { id: 10, round: 1 },
    { id: 20, round: 2 },
    { id: 30, round: 1 },
  ];

  const disciplineCache = {
    10: [{ int_disziplinenid: 100, var_name: 'Boden', var_kurz1: 'BO' }],
    20: [{ int_disziplinenid: 200, var_name: 'Sprung', var_kurz1: 'SP' }],
    30: [{ int_disziplinenid: 300, var_name: 'Reck', var_kurz1: 'RE' }],
  };

  const fallback = [{ id: 999, name: 'Fallback', shortName: 'FB' }];

  it('filters options by selected session', () => {
    const result = buildSquadDisciplineOptions(
      squads as any,
      competitions as any,
      1,
      disciplineCache,
      fallback,
    );

    expect(result.R1.map(d => d.id)).toEqual([100]);
    expect(result.R2.map(d => d.id)).toEqual([300]);
  });

  it('includes all sessions when session is not selected', () => {
    const result = buildSquadDisciplineOptions(
      squads as any,
      competitions as any,
      null,
      disciplineCache,
      fallback,
    );

    expect(result.R1.map(d => d.id)).toEqual([100, 200]);
  });
});
