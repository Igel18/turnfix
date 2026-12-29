import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ScheduleAssignmentTable } from '../components/ScheduleAssignmentTable'
import type { MatrixData } from '../TimePlanning.types'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key === 'timePlanning.round' ? 'Durchgang' : key,
  }),
}))

const matrixData = {
  disciplines: [{ id: 1, name: 'Boden', shortName: 'BO' }],
  availableDisciplines: [],
  assignments: [],
  squads: ['Riege A', 'Riege B'],
  sessionDisciplineIds: { '1': [1], '2': [1] },
  maxRound: 3,
} as unknown as MatrixData

describe('ScheduleAssignmentTable grouped layout', () => {
  it('shows separate lane cells and the competitions of each assigned squad', () => {
    const column = { kind: 'discipline' as const, id: 1, name: 'Boden', shortName: 'BO' }
    const onCellChange = vi.fn()
    render(<ScheduleAssignmentTable
      matrixData={{
        ...matrixData,
        assignments: [
          { disciplineId: 1, round: 1, squadName: 'Rot', isFirstDevice: false },
          { disciplineId: 1, round: 1, squadName: 'Blau', isFirstDevice: false },
        ],
        sessionLaneDisciplineIds: { '1': { '1': [1], '2': [1] } },
        laneMemberships: [
          { squadName: 'Rot', session: 1, lane: 1, disciplineId: 1, competitionId: 1, competitionName: 'WK A' },
          { squadName: 'Blau', session: 1, lane: 2, disciplineId: 1, competitionId: 2, competitionName: 'WK B' },
        ],
      }}
      localColumns={[column]} activeColumns={[column]}
      roundRows={[{ round: 1, roundTime: '09:00', sessionInfo: { session: 1, startTime: '09:00' } }]}
      selectedSession={1} dragColKey={null} dragOverColKey={null}
      onColumnDragStart={vi.fn()} onColumnDragOver={vi.fn()} onColumnDrop={vi.fn()} onColumnDragEnd={vi.fn()}
      isDisciplineRemovable={() => false} onRemoveDiscipline={vi.fn()} onRemovePause={vi.fn()}
      savingCell={null} conflictCells={new Set()} onCellChange={onCellChange}
    />)
    expect(screen.getByText('timePlanning.laneLabel 1')).toBeInTheDocument()
    expect(screen.getByText('timePlanning.laneLabel 2')).toBeInTheDocument()
    const cells = screen.getAllByRole('combobox')
    expect(cells[0]).toHaveValue('Rot')
    expect(cells[1]).toHaveValue('Blau')
    expect(screen.getByText('WK A')).toBeInTheDocument()
    expect(screen.getByText('WK B')).toBeInTheDocument()
    fireEvent.change(cells[0], { target: { value: '' } })
    expect(onCellChange).toHaveBeenCalledWith(1, 1, '', ['Rot'], 1, 1,
      { confirmedStartDeviceSquads: [], confirmedLinkedLanes: [] })
  })

  it('lets the user select either squad in an occupied lane', () => {
    const column = { kind: 'discipline' as const, id: 1, name: 'Boden', shortName: 'BO' }
    const onCellChange = vi.fn()
    render(<ScheduleAssignmentTable
      matrixData={{
        ...matrixData,
        assignments: [
          { disciplineId: 1, round: 1, squadName: 'Rot', isFirstDevice: false },
          { disciplineId: 1, round: 1, squadName: 'Blau', isFirstDevice: false },
        ],
        sessionLaneDisciplineIds: { '1': { '1': [1] } },
        laneMemberships: [
          { squadName: 'Rot', session: 1, lane: 1, disciplineId: 1, competitionId: 1, competitionName: 'WK A' },
          { squadName: 'Blau', session: 1, lane: 1, disciplineId: 1, competitionId: 2, competitionName: 'WK B' },
        ],
      }}
      localColumns={[column]} activeColumns={[column]}
      roundRows={[{ round: 1, roundTime: '09:00', sessionInfo: { session: 1, startTime: '09:00' } }]}
      selectedSession={1} dragColKey={null} dragOverColKey={null}
      onColumnDragStart={vi.fn()} onColumnDragOver={vi.fn()} onColumnDrop={vi.fn()} onColumnDragEnd={vi.fn()}
      isDisciplineRemovable={() => false} onRemoveDiscipline={vi.fn()} onRemovePause={vi.fn()}
      savingCell={null} conflictCells={new Set()} onCellChange={onCellChange}
    />)
    const select = screen.getByRole('combobox')
    expect(select).toBeEnabled()
    expect(screen.getByText('Rot, Blau')).toBeInTheDocument()
    fireEvent.change(select, { target: { value: 'Rot' } })
    expect(onCellChange).toHaveBeenCalledWith(1, 1, 'Rot', ['Rot', 'Blau'], 1, 1,
      { confirmedStartDeviceSquads: [], confirmedLinkedLanes: [] })
  })

  it('requires confirmation before removing a start device shared with another lane', () => {
    const column = { kind: 'discipline' as const, id: 1, name: 'Boden', shortName: 'BO' }
    const onCellChange = vi.fn()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(<ScheduleAssignmentTable
      matrixData={{
        ...matrixData,
        assignments: [
          { disciplineId: 1, round: 1, squadName: 'Rot', isFirstDevice: false },
          { disciplineId: 1, round: 1, squadName: 'Blau', isFirstDevice: true },
        ],
        sessionLaneDisciplineIds: { '1': { '1': [1], '2': [1] } },
        laneMemberships: [
          { squadName: 'Rot', session: 1, lane: 1, disciplineId: 1, competitionId: 1, competitionName: 'WK A' },
          { squadName: 'Blau', session: 1, lane: 1, disciplineId: 1, competitionId: 2, competitionName: 'WK B' },
          { squadName: 'Blau', session: 1, lane: 2, disciplineId: 1, competitionId: 3, competitionName: 'WK C' },
        ],
      }}
      localColumns={[column]} activeColumns={[column]}
      roundRows={[{ round: 1, roundTime: '09:00', sessionInfo: { session: 1, startTime: '09:00' } }]}
      selectedSession={1} dragColKey={null} dragOverColKey={null}
      onColumnDragStart={vi.fn()} onColumnDragOver={vi.fn()} onColumnDrop={vi.fn()} onColumnDragEnd={vi.fn()}
      isDisciplineRemovable={() => false} onRemoveDiscipline={vi.fn()} onRemovePause={vi.fn()}
      savingCell={null} conflictCells={new Set()} onCellChange={onCellChange}
    />)
    const select = screen.getAllByRole('combobox')[0]
    fireEvent.change(select, { target: { value: 'Rot' } })
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('timePlanning.matrix.confirmLinkedLanes'))
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('timePlanning.matrix.confirmRemoveStartDevice'))
    expect(onCellChange).not.toHaveBeenCalled()
    fireEvent.change(select, { target: { value: 'Rot' } })
    expect(onCellChange).toHaveBeenCalledWith(1, 1, 'Rot', ['Rot', 'Blau'], 1, 1,
      { confirmedStartDeviceSquads: ['Blau'], confirmedLinkedLanes: [2] })
    confirm.mockRestore()
  })

  it('shows squad colors without hiding conflict warnings', () => {
    const column = { kind: 'discipline' as const, id: 1, name: 'Boden', shortName: 'BO' }
    const props = {
      matrixData: {
        ...matrixData,
        assignments: [{ disciplineId: 1, round: 1, squadName: 'Riege A', isFirstDevice: false }],
        sessionLaneDisciplineIds: { '1': { '1': [1] } },
        laneMemberships: [{ squadName: 'Riege A', session: 1, lane: 1, disciplineId: 1, competitionId: 1, competitionName: 'WK' }],
        squadStyles: [{ name: 'Riege A', backgroundColor: '#123456', textColor: '#ffffff' }],
      },
      localColumns: [column],
      activeColumns: [column],
      roundRows: [{ round: 1, roundTime: '09:00', sessionInfo: null }],
      selectedSession: 1,
      dragColKey: null,
      dragOverColKey: null,
      onColumnDragStart: vi.fn(),
      onColumnDragOver: vi.fn(),
      onColumnDrop: vi.fn(),
      onColumnDragEnd: vi.fn(),
      isDisciplineRemovable: () => false,
      onRemoveDiscipline: vi.fn(),
      onRemovePause: vi.fn(),
      savingCell: null,
      onCellChange: vi.fn(),
    }
    const { rerender } = render(<ScheduleAssignmentTable {...props} conflictCells={new Set()} />)
    expect(screen.getByRole('combobox')).toHaveStyle({ backgroundColor: '#123456', color: '#ffffff' })
    expect(screen.getByRole('option', { name: 'Riege A' })).toHaveStyle({ backgroundColor: '#123456', color: '#ffffff' })

    rerender(<ScheduleAssignmentTable {...props} conflictCells={new Set(['1_1_1_1'])} />)
    expect(screen.getByRole('combobox')).not.toHaveStyle({ backgroundColor: '#123456' })
    expect(screen.getByRole('combobox')).toHaveAttribute('title', 'timePlanning.matrix.conflictTooltip')
  })

  it('renders each Durchgang in its own rounded table block with independent round rows', () => {
    render(
      <ScheduleAssignmentTable
        matrixData={matrixData}
        localColumns={[{ kind: 'discipline', id: 1, name: 'Boden', shortName: 'BO' }]}
        activeColumns={[{ kind: 'discipline', id: 1, name: 'Boden', shortName: 'BO' }]}
        roundRows={[
          { round: 1, roundTime: '09:00', sessionInfo: { session: 1, startTime: '09:00' } },
          { round: 2, roundTime: '09:20', sessionInfo: { session: 1, startTime: '09:00' } },
          { round: 3, roundTime: '10:00', sessionInfo: { session: 2, startTime: '10:00' } },
        ]}
        selectedSession={null}
        sessionGroups={[
          { session: 1, competitions: [], startTime: '09:00', startDate: null, squads: [{ name: 'Riege A' } as any] },
          { session: 2, competitions: [], startTime: '10:00', startDate: null, squads: [{ name: 'Riege B' } as any] },
        ]}
        dragColKey={null}
        dragOverColKey={null}
        onColumnDragStart={vi.fn()}
        onColumnDragOver={vi.fn()}
        onColumnDrop={vi.fn()}
        onColumnDragEnd={vi.fn()}
        isDisciplineRemovable={() => false}
        onRemoveDiscipline={vi.fn()}
        onRemovePause={vi.fn()}
        savingCell={null}
        conflictCells={new Set()}
        onCellChange={vi.fn()}
      />,
    )

    const groups = screen.getAllByTestId('schedule-session-group')
    expect(groups).toHaveLength(2)
    expect(groups[0].className).toContain('rounded-lg')
    expect(within(groups[0]).getByRole('heading', { name: 'Durchgang 1' })).toBeInTheDocument()
    expect(within(groups[0]).getByText('09:00')).toBeInTheDocument()
    expect(within(groups[0]).getByText('09:20')).toBeInTheDocument()
    expect(within(groups[1]).getByRole('heading', { name: 'Durchgang 2' })).toBeInTheDocument()
    expect(within(groups[1]).getByText('10:00')).toBeInTheDocument()
    expect(groups[0].querySelector('table')).not.toBe(groups[1].querySelector('table'))
  })
})