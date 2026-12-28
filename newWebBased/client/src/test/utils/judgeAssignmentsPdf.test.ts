import { describe, expect, it } from 'vitest';
import { createJudgeAssignmentsPdf, type PlanningData } from '@/pages/judgeAssignmentsPdf';

const event = {
  int_eventid: 42, var_eventname: 'Competition', dat_eventstartdate: '2026-01-01',
  dat_eventenddate: '2026-01-01', var_location: 'Hall', status: 'active' as const,
};
const labels: Record<string, string> = {
  'judgeAssignments.title': 'Judges',
  'judgeAssignments.round': 'Round',
  'judgeAssignments.lane': 'Lane',
  'judgeAssignments.discipline': 'Apparatus',
  'judgeAssignments.stale': 'No longer scheduled',
  'judgeAssignments.noClub': 'No club',
  'judgeAssignments.noJudges': 'No judges',
  'judgeAssignments.noStations': 'No stations',
  'judgeAssignments.pdf.noLane': 'Missing lane',
};
const t = (key: string) => labels[key] ?? key;

describe('judge assignment PDF', () => {
  it('includes all rounds, additional lanes, stale assignments and competitions without a lane', () => {
    const data: PlanningData = {
      rounds: [2, 1, 3],
      stations: [
        ...[1, 2, 3, 4].map(lane => ({
          round: 1, lane, disciplineId: 1, disciplineName: 'Floor', stale: lane === 4,
          judges: [{ id: lane, staffId: lane, firstName: `Judge${lane}`, lastName: 'Test', club: lane === 4 ? null : 'Club A' }],
        })),
        { round: 2, lane: 1, disciplineId: 2, disciplineName: 'Vault', stale: false, judges: [] },
      ],
      unassignedCompetitions: [
        { id: 8, round: 1, name: 'Unplanned', number: '99' },
        { id: 9, round: 3, name: 'Only unplanned', number: null },
      ],
    };
    const doc = createJudgeAssignmentsPdf(data, event, t);
    const content = doc.output();
    expect(doc.internal.getNumberOfPages()).toBe(4);
    for (const text of ['Round 1', 'Round 2', 'Round 3', 'Lane 4', 'Floor', 'Vault',
      'Judge1 Test', 'Judge4 Test', 'Club A', 'No club', 'No longer scheduled',
      'No judges', 'Missing lane', 'Unplanned', 'Only unplanned', 'No stations']) {
      expect(content).toContain(text);
    }
  });

  it('retains all judges when one station spans multiple pages', () => {
    const judges = Array.from({ length: 100 }, (_, index) => ({
      id: index + 1, staffId: index + 1, firstName: `Judge${index + 1}`, lastName: 'Test', club: 'Club',
    }));
    const doc = createJudgeAssignmentsPdf({
      rounds: [1],
      stations: [{ round: 1, lane: 1, disciplineId: 1, disciplineName: 'Floor', stale: false, judges }],
      unassignedCompetitions: [],
    }, event, t);
    const content = doc.output();
    expect(doc.internal.getNumberOfPages()).toBeGreaterThan(1);
    for (const judge of judges) expect(content).toContain(`${judge.firstName} Test`);
  });
});
