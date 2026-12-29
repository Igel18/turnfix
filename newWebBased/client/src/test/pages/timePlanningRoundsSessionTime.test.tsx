import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import TimePlanningRounds from '@/pages/TimePlanningRounds'
import { apiPut } from '@/utils/api'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/contexts/EventContext', () => ({ useEvent: () => ({ selectedEvent: { int_eventid: 1 } }) }))
vi.mock('@/hooks/useEventSquads', () => ({ useEventSquads: () => ({ squads: [], loading: false, error: false }) }))
vi.mock('@/utils/api', () => ({ apiPost: vi.fn(), apiPut: vi.fn(), invalidateCache: vi.fn() }))
vi.mock('@/components/templates/EventManagementTemplate', () => ({
  EventManagementTemplate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
vi.mock('@/pages/TimePlanning/components', () => ({
  SessionsView: ({ onEditSessionTimes }: { onEditSessionTimes: (session: number) => void }) =>
    <><button onClick={() => onEditSessionTimes(2)}>edit empty session</button>
      <button onClick={() => onEditSessionTimes(3)}>edit populated session</button></>,
  TimeSettingsModal: () => null, HelpPanels: () => null, EditCompetitionModal: () => null,
  TimePlanningWizard: () => null, TimePlanningFilters: () => null,
}))
vi.mock('@/pages/TimePlanning/components/SquadStartDeviceEditor', () => ({ default: () => null }))
vi.mock('@/pages/TimePlanning/hooks', () => ({
  useDragDrop: () => ({}), useTimeCalculation: () => ({ addMinutesToTime: vi.fn() }),
  useCalculateDeviceSchedule: () => ({ calculateDeviceSchedule: vi.fn() }),
  useExportTimeplan: () => ({ exportTimeplan: vi.fn() }),
  useTimePlanningData: () => ({
    loading: false, competitions: [{ id: 1 }], squads: [], squadDisciplines: [],
    sessionGroups: [
      { session: 2, competitions: [], startTime: null, squads: [] },
      { session: 3, competitions: [{ id: 1, warmupTime: '09:30' }], startTime: null, squads: [] },
    ],
    extraRounds: [2], setExtraRounds: vi.fn(), disciplineCache: { current: {} },
    groupCompetitionsBySessions: vi.fn(), refetch: vi.fn(),
  }),
  useTimePlanningPageFilters: () => ({
    filteredCompetitions: [{ id: 1 }], filteredSquads: [],
    filteredSessionGroups: [{ session: 2, competitions: [], squads: [] }],
  }),
}))

describe('session start times', () => {
  it('explains that squads are needed for time planning when none are assigned', () => {
    render(<MemoryRouter><TimePlanningRounds /></MemoryRouter>)
    expect(screen.getByText('timePlanning.squadAssignmentRequired')).toBeInTheDocument()
  })

  it('explains why an empty session cannot be saved', () => {
    render(<MemoryRouter><TimePlanningRounds /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'edit empty session' }))
    const dialog = screen.getByRole('dialog', { name: 'timePlanning.editSessionTimes' })
    expect(within(dialog).getByText('timePlanning.sessionNeedsCompetition')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('timePlanning.startTime'), { target: { value: '10:00' } })
    expect(within(dialog).getByRole('button', { name: 'common.save' })).toBeDisabled()
  })

  it('saves a start time when a competition is present', async () => {
    render(<MemoryRouter><TimePlanningRounds /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'edit populated session' }))
    const dialog = screen.getByRole('dialog', { name: 'timePlanning.editSessionTimes' })
    const save = within(dialog).getByRole('button', { name: 'common.save' })
    expect(save).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('timePlanning.startTime'), { target: { value: '10:00' } })
    expect(save).toBeEnabled()
    fireEvent.click(save)
    await waitFor(() => expect(apiPut).toHaveBeenCalledWith('/competitions/1', {
      startTime: '10:00', warmupTime: '09:30',
    }))
  })
})
