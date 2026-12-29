import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import TimePlanningRotationOverview from '@/pages/TimePlanningRotationOverview'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        'timePlanning.session': 'Session',
        'timePlanning.rotationMatrix': 'Rotation matrix',
        'timePlanning.laneLabel': 'Lane',
        'timePlanning.competitionSingle': 'Competition',
        'timePlanning.competitions': 'Competitions',
        'timePlanning.squad': 'Squad',
        'timePlanning.squads': 'Squads',
        'timePlanning.rotations': 'Rotations',
        'timePlanning.rotationNumber': 'Rotation No.',
        'timePlanning.noLanesYet': 'No lanes yet',
        'timePlanning.noCompetitionsOnLane': 'No competitions on lane',
        'timePlanning.noStartDeviceSelected': 'No start device selected',
      }
      return map[key] ?? key
    },
  }),
}))

describe('TimePlanningRotationOverview', () => {
  const devices = [{ name: 'Boden' }, { name: 'Sprung' }]

  it('renders each squad once and follows the saved matrix instead of generating rotations', () => {
    const props = {
      selectedRound: 1,
      devices,
      competitions: [
        { id: 11, name: 'WK A', round: 1, participantCount: 1, int_bahn: 1 },
        { id: 12, name: 'WK B', round: 1, participantCount: 1, int_bahn: 1 },
      ],
      squads: [{ name: 'Rot', participantCount: 2, competitionIds: [11, 12] }],
      matrixData: {
        disciplines: [{ id: 1, name: 'Boden', shortName: '' }, { id: 2, name: 'Sprung', shortName: '' }],
        availableDisciplines: [], squads: ['Rot'], maxRound: 1,
        assignments: [{ disciplineId: 2, round: 1, squadName: 'Rot', isFirstDevice: false }],
        laneMemberships: [
          { session: 1, lane: 1, disciplineId: 2, squadName: 'Rot', competitionId: 11, competitionName: 'WK A' },
          { session: 1, lane: 1, disciplineId: 2, squadName: 'Rot', competitionId: 12, competitionName: 'WK B' },
        ],
      },
    }
    const { rerender } = render(<TimePlanningRotationOverview {...props} />)
    expect(screen.getAllByRole('columnheader', { name: 'Rot' })).toHaveLength(1)
    expect(screen.getByRole('table')).toHaveTextContent('Sprung')
    expect(screen.getByRole('table')).not.toHaveTextContent('Boden')
    rerender(<TimePlanningRotationOverview {...props} matrixData={{
      ...props.matrixData,
      assignments: [{ disciplineId: 1, round: 1, squadName: 'Rot', isFirstDevice: false }],
      laneMemberships: [{ ...props.matrixData.laneMemberships[0], disciplineId: 1 }],
    }} />)
    expect(screen.getByRole('table')).toHaveTextContent('Boden')
    expect(screen.getByRole('table')).not.toHaveTextContent('Sprung')
  })

  it('uses the disciplines of each lane rather than the first session', () => {
    render(
      <TimePlanningRotationOverview
        devices={devices}
        matrixData={{
          disciplines: [{ id: 1, name: 'Boden', shortName: '' }, { id: 2, name: 'Reck', shortName: '' }],
          availableDisciplines: [], squads: ['Riege A', 'Riege B'], maxRound: 2,
          assignments: [
            { disciplineId: 1, round: 1, squadName: 'Riege A', isFirstDevice: false },
            { disciplineId: 2, round: 2, squadName: 'Riege B', isFirstDevice: false },
          ],
          laneMemberships: [
            { session: 1, lane: 1, disciplineId: 1, squadName: 'Riege A', competitionId: 11, competitionName: 'WK R1' },
            { session: 2, lane: 1, disciplineId: 2, squadName: 'Riege B', competitionId: 22, competitionName: 'WK R2' },
          ],
        }}
        sessionGroups={[
          { session: 1, competitions: [], startTime: '09:00', startDate: null, squads: [{ name: 'Riege A', participantCount: 1, competitions: [] }] },
          { session: 2, competitions: [], startTime: '09:03', startDate: null, squads: [{ name: 'Riege B', participantCount: 1, competitions: [] }] },
        ]}
        competitions={[
          { id: 11, name: 'WK R1', round: 1, participantCount: 1, int_bahn: 1 },
          { id: 22, name: 'WK R2', round: 2, participantCount: 1, int_bahn: 1 },
        ]}
        squads={[
          { name: 'Riege A', participantCount: 1, competitionIds: [11] },
          { name: 'Riege B', participantCount: 1, competitionIds: [22] },
        ]}
      />,
    )
    expect(screen.getAllByRole('table')[0]).toHaveTextContent('Boden')
    expect(screen.getAllByRole('table')[0]).not.toHaveTextContent('Reck')
    expect(screen.getAllByRole('table')[1]).toHaveTextContent('Reck')
    expect(screen.getAllByRole('table')[1]).not.toHaveTextContent('Boden')
  })

  it('shows all sessions by default and keeps identically numbered lanes separate', () => {
    render(
      <TimePlanningRotationOverview
        devices={devices}
        competitions={[
          { id: 11, name: 'WK R1', round: 1, participantCount: 1, int_bahn: 1 },
          { id: 22, name: 'WK R2', round: 2, participantCount: 1, int_bahn: 1 },
        ]}
        squads={[
          { name: 'Riege A', participantCount: 1, competitionIds: [11] },
          { name: 'Riege B', participantCount: 1, competitionIds: [22] },
        ]}
      />,
    )
    expect(screen.getByText('Session 1')).toBeInTheDocument()
    expect(screen.getByText('Session 2')).toBeInTheDocument()
    expect(screen.getAllByText(/Lane 1/)).toHaveLength(2)
    expect(screen.getByRole('columnheader', { name: 'Riege A' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Riege B' })).toBeInTheDocument()
  })

  it('displays configured squad colors in rotation headers', () => {
    render(
      <TimePlanningRotationOverview
        selectedRound={1}
        devices={devices}
        competitions={[{ id: 11, name: 'WK', round: 1, participantCount: 1, int_bahn: 1 }]}
        squads={[{ name: 'rot', participantCount: 1, competitionIds: [11], backgroundColor: '#ff0000', textColor: '#ffffff' }]}
      />,
    )
    expect(screen.getByRole('columnheader', { name: 'rot' })).toHaveStyle({
      backgroundColor: '#ff0000', color: '#ffffff',
    })
  })

  it('uses the selected round without rendering a round selector', () => {
    const onSelectedRoundChange = vi.fn()

    render(
      <TimePlanningRotationOverview
        selectedRound={1}
        onSelectedRoundChange={onSelectedRoundChange}
        devices={devices}
        competitions={[
          { id: 11, name: 'WK R1', round: 1, participantCount: 10, int_bahn: 1 },
          { id: 22, name: 'WK R2', round: 2, participantCount: 8, int_bahn: 2 },
        ]}
        squads={[
          { name: 'wA', participantCount: 10, competitionIds: [11] },
          { name: 'wB', participantCount: 8, competitionIds: [22] },
        ]}
      />,
    )

    expect(screen.getByText(/session\s+1/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /session\s+2/i })).not.toBeInTheDocument()
    expect(onSelectedRoundChange).not.toHaveBeenCalled()
  })

  it('shows overview cards for all event lanes in selected round, including empty lanes', () => {
    render(
      <TimePlanningRotationOverview
        selectedRound={2}
        devices={devices}
        competitions={[
          { id: 101, name: 'WK Lane1 Round1', round: 1, participantCount: 12, int_bahn: 1 },
          { id: 202, name: 'WK Lane2 Round2', round: 2, participantCount: 7, int_bahn: 2 },
        ]}
        squads={[
          { name: 'wA', participantCount: 12, competitionIds: [101] },
          { name: 'wB', participantCount: 7, competitionIds: [202] },
        ]}
      />,
    )

    expect(screen.getByText(/lane\s+1/i)).toBeInTheDocument()
    expect(screen.getByText(/lane\s+2/i)).toBeInTheDocument()
    expect(screen.getByText('No competitions on lane')).toBeInTheDocument()
  })
})
