import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import TimePlanningRotation, { type TimePlanningRotationRef } from '@/pages/TimePlanningRotation';
import { buildBahnenForRound } from '@/pages/useTimePlanningRotationModel';
import { getRotationRoundFromSessionFilter } from '@/pages/TimePlanning/rotationUtils';
import { apiPut } from '@/utils/api';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        'timePlanning.session': 'Session',
        'common.all': 'All',
        'timePlanning.competitionSingle': 'Competition',
        'timePlanning.competitions': 'Competitions',
        'timePlanning.participants': 'Participants',
        'timePlanning.laneLabel': 'Lane',
        'timePlanning.laneDetails': 'Lane details',
        'timePlanning.unassignedCompetitions': 'Unassigned competitions',
        'timePlanning.noUnassignedCompetitions': 'No unassigned competitions',
        'timePlanning.noLanesYet': 'No lanes yet',
        'timePlanning.selectLaneFirst': 'Select lane first',
        'timePlanning.noCompetitionsOnLane': 'No competitions on lane',
        'timePlanning.squad': 'Squad',
        'timePlanning.squads': 'Squads',
        'timePlanning.lanesTitle': 'Lanes',
      }
      return map[key] ?? key
    },
  }),
}));

vi.mock('@/utils/api', () => ({
  apiPut: vi.fn().mockResolvedValue({ success: true }),
  invalidateCache: vi.fn(),
}));

const competitions = [
  { id: 101, name: 'WK Eins', round: 1, participantCount: 10, int_bahn: 1 },
  { id: 102, name: 'WK Zwei', round: 2, participantCount: 12, int_bahn: 1 },
  { id: 103, name: 'WK Offen', round: 2, participantCount: 4, int_bahn: null },
  { id: 104, name: 'WK Vier', round: 1, participantCount: 6, int_bahn: 2 },
];

const squads = [
  { name: 'Riege 1', participantCount: 10, competitionId: 101, competitionIds: [101] },
  { name: 'Riege 2', participantCount: 12, competitionId: 102, competitionIds: [102] },
  { name: 'Riege 3', participantCount: 4, competitionId: 103, competitionIds: [103] },
];

const devices = [{ name: 'Boden' }, { name: 'Sprung' }];

const renderRotation = (selectedRound: number | null, onSelectedRoundChange = vi.fn()) =>
  render(
    <TimePlanningRotation
      eventId="1"
      selectedRound={selectedRound}
      onSelectedRoundChange={onSelectedRoundChange}
      competitions={competitions}
      squads={squads}
      devices={devices}
    />
  );

describe('getRotationRoundFromSessionFilter', () => {
  it('maps "all sessions" to null and a chosen session to its number', () => {
    expect(getRotationRoundFromSessionFilter('')).toBeNull();
    expect(getRotationRoundFromSessionFilter('2')).toBe(2);
  });

  it('treats an invalid value as all sessions', () => {
    expect(getRotationRoundFromSessionFilter('abc')).toBeNull();
    expect(getRotationRoundFromSessionFilter('0')).toBeNull();
  });
});

describe('buildBahnenForRound without a round', () => {
  it('keeps lanes separate for each round and retains competitions and squads', () => {
    const bahnen = buildBahnenForRound(competitions, squads, null);

    expect(bahnen.map(b => [b.round, b.bahnNumber])).toEqual([[1, 1], [1, 2], [2, 1]]);
    expect(bahnen[0].competitions.map(c => c.competition.id)).toEqual([101]);
    expect(bahnen[2].competitions[0].squads.map(s => s.name)).toEqual(['Riege 2']);
    expect(bahnen[1].competitions.map(c => c.competition.id)).toEqual([104]);
  });

  it('still limits the lanes to one round when a round is given', () => {
    const bahnen = buildBahnenForRound(competitions, squads, 2);
    expect(bahnen.map(b => b.bahnNumber)).toEqual([1]);
    expect(bahnen[0].competitions.map(c => c.competition.id)).toEqual([102]);
  });
});

describe('TimePlanningRotation with all rounds', () => {
  it('retains a manually added lane when switching to all sessions', () => {
    const ref = createRef<TimePlanningRotationRef>();
    const props = { eventId: '1', competitions, squads, devices };
    const { rerender } = render(<TimePlanningRotation {...props} ref={ref} selectedRound={2} />);
    act(() => ref.current?.addBahn());
    expect(screen.getByRole('button', { name: /lane\s+2/i })).toBeInTheDocument();
    rerender(<TimePlanningRotation {...props} ref={ref} selectedRound={null} />);
    expect(screen.getAllByRole('button', { name: /lane\s+2/i })).toHaveLength(2);
  });

  it('keeps lanes with the same number separate by session', async () => {
    renderRotation(null);
    const laneCards = screen.getAllByRole('button', { name: /lane\s+1/i });
    expect(laneCards).toHaveLength(2);
    const first = laneCards.find(card => within(card).queryByText('Session 1'))!;
    const second = laneCards.find(card => within(card).queryByText('Session 2'))!;
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    fireEvent.click(first);
    expect(screen.getByText('WK Eins')).toBeInTheDocument();
    expect(screen.queryByText('WK Zwei')).not.toBeInTheDocument();
    fireEvent.click(second);
    await waitFor(() => expect(screen.getByText('WK Zwei')).toBeInTheDocument());
    expect(screen.queryByText('WK Eins')).not.toBeInTheDocument();
  });

  it('does not silently move a competition to a lane in another session', async () => {
    vi.mocked(apiPut).mockClear();
    renderRotation(null);
    const laneCards = screen.getAllByRole('button', { name: /lane\s+1/i });
    const first = laneCards.find(card => within(card).queryByText('Session 1'))!;
    fireEvent.dragStart(screen.getByText('WK Offen').closest('[draggable]')!);
    fireEvent.drop(first);
    expect(apiPut).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('timePlanning.crossSessionLaneError');
  });

  it('saves a move to a lane in the same session', async () => {
    vi.mocked(apiPut).mockClear();
    renderRotation(null);
    const laneCards = screen.getAllByRole('button', { name: /lane\s+1/i });
    const second = laneCards.find(card => within(card).queryByText('Session 2'))!;
    fireEvent.dragStart(screen.getByText('WK Offen').closest('[draggable]')!);
    fireEvent.drop(second);
    await waitFor(() => expect(apiPut).toHaveBeenCalledWith('/time-planning/competition/103/bahn', { bahn: 1 }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('lists the lanes and the unassigned competitions of every round', () => {
    renderRotation(null);

    expect(screen.getAllByRole('button', { name: /lane\s+1/i })).toHaveLength(2);
    expect(screen.getByRole('button', { name: /lane\s+2/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Unassigned competitions (1)' })).toBeInTheDocument();
    expect(screen.getByText('WK Offen')).toBeInTheDocument();
  });

  it('shows separate counts for same-numbered lanes', () => {
    renderRotation(null);

    const laneCards = screen.getAllByRole('button', { name: /lane\s+1/i });
    expect(within(laneCards[0]).getByText('10')).toBeInTheDocument();
    expect(within(laneCards[1]).getByText('12')).toBeInTheDocument();
  });

  it('does not reset the selection to a single round', async () => {
    const onSelectedRoundChange = vi.fn();
    renderRotation(null, onSelectedRoundChange);

    fireEvent.click(screen.getByRole('button', { name: /lane\s+2/i }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Competitions (Lane 2)' })).toBeInTheDocument());
    expect(onSelectedRoundChange).not.toHaveBeenCalled();
  });

  it('shows only that round and still labels its competitions with the round', () => {
    renderRotation(2);

    expect(screen.queryByText('WK Eins')).not.toBeInTheDocument();
    expect(screen.getByText('WK Zwei')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /lane\s+2/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Session 1')).not.toBeInTheDocument();
    expect(screen.getAllByText('Session 2').length).toBeGreaterThan(1);
  });
});

describe('TimePlanningRotation rounds on lanes and in the header', () => {
  it('shows the rounds of the competitions on each lane card', () => {
    renderRotation(null);

    const laneCards = screen.getAllByRole('button', { name: /lane\s+1/i });
    expect(within(laneCards[0]).getByText('Session 1')).toBeInTheDocument();
    expect(within(laneCards[1]).getByText('Session 2')).toBeInTheDocument();
    expect(within(screen.getByRole('button', { name: /lane\s+2/i })).getByText('Session 1')).toBeInTheDocument();
  });

  it('shows only the selected round on the lane cards', () => {
    renderRotation(2);

    expect(within(screen.getByRole('button', { name: /lane\s+1/i })).getByText('Session 2')).toBeInTheDocument();
  });

  it('shows only the rounds that are present on the lane', () => {
    render(
      <TimePlanningRotation
        eventId="1"
        selectedRound={null}
        competitions={[{ id: 1, name: 'WK', round: 1, participantCount: 1, int_bahn: 1 }]}
        squads={[]}
        devices={devices}
      />
    );
    const lane = screen.getByRole('button', { name: /lane\s+1/i });
    expect(within(lane).queryByText('Session 2')).not.toBeInTheDocument();
    expect(within(lane).getByText('Session 1')).toBeInTheDocument();
  });

  it('names the active round in a header line', () => {
    const { unmount } = renderRotation(null);
    expect(screen.getByTestId('rotation-round-label')).toHaveTextContent('All Session');
    unmount();

    renderRotation(2);
    expect(screen.getByTestId('rotation-round-label')).toHaveTextContent('Session 2');
  });
});
