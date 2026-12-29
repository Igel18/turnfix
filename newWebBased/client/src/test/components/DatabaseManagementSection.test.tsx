import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { DatabaseManagementSection } from '@/pages/ManagementCenter/components/DatabaseManagementSection'
import { getDatabaseManagementActions, INITIAL_STATISTICS } from '@/pages/ManagementCenter/ManagementCenter.constants'
import { useManagementStatistics } from '@/pages/ManagementCenter/hooks/useManagementStatistics'
import { apiGet } from '@/utils/api'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/utils/api', () => ({ apiGet: vi.fn() }))

describe('database management groups', () => {
  it('groups all existing links and opens each section independently', () => {
    render(<MemoryRouter><DatabaseManagementSection statistics={INITIAL_STATISTICS} isCollapsed={false} onToggle={vi.fn()} /></MemoryRouter>)
    const people = screen.getByText('managementCenter.databaseManagement.groups.people.title').closest('details')!
    const disciplines = screen.getByText('managementCenter.databaseManagement.groups.disciplines.title').closest('details')!
    const resources = screen.getByText('managementCenter.databaseManagement.groups.resources.title').closest('details')!
    expect(people).not.toHaveAttribute('open')
    fireEvent.click(within(people).getByText('managementCenter.databaseManagement.groups.people.title'))
    expect(people).toHaveAttribute('open')
    expect(disciplines).not.toHaveAttribute('open')
    fireEvent.click(within(disciplines).getByText('managementCenter.databaseManagement.groups.disciplines.title'))
    fireEvent.click(within(resources).getByText('managementCenter.databaseManagement.groups.resources.title'))
    expect(within(people).getByRole('link', { name: /managementCenter.databaseManagement.clubs.title/ })).toHaveAttribute('href', '/clubs')
    expect(within(people).getByRole('link', { name: /managementCenter.databaseManagement.staffTaskTypes.title/ })).toHaveAttribute('href', '/staff-task-types')
    expect(within(disciplines).getByRole('link', { name: /managementCenter.databaseManagement.disciplines.title/ })).toHaveAttribute('href', '/disciplines')
    expect(within(resources).getByRole('link', { name: /managementCenter.databaseManagement.labelFormats.title/ })).toHaveAttribute('href', '/label-formats')
    expect(within(resources).getByRole('link', { name: /managementCenter.databaseManagement.labelDesigns.title/ })).toHaveAttribute('href', '/label-designs')
    expect(screen.getAllByRole('link')).toHaveLength(getDatabaseManagementActions(INITIAL_STATISTICS).length)
  })

  it('loads the label counts and shows them on their respective tiles', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => ({
      ok: true,
      json: async () => path === '/api/event-staff/task-types' ? { types: [] } : { pagination: { total: 0 } },
    })))
    vi.mocked(apiGet).mockImplementation(async path => {
      if (path === '/configuration/label-templates') return [{ id: 1 }, { id: 2 }]
      if (path === '/configuration/label-designs') return [{ id: 3 }]
      return { count: 0 }
    })
    const { result } = renderHook(() => useManagementStatistics())
    await waitFor(() => expect(result.current.loading).toBe(false))
    const actions = getDatabaseManagementActions(result.current)
    expect(actions.find(action => action.href === '/label-formats')?.count).toBe(2)
    expect(actions.find(action => action.href === '/label-designs')?.count).toBe(1)
    vi.unstubAllGlobals()
  })

  it('shows each count only in the icon badge, including staff task types', () => {
    const statistics = { ...INITIAL_STATISTICS, loading: false, totalStaffTaskTypes: 129, totalStatuses: 10 }
    render(<MemoryRouter><DatabaseManagementSection statistics={statistics} isCollapsed={false} onToggle={vi.fn()} /></MemoryRouter>)
    fireEvent.click(screen.getByText('managementCenter.databaseManagement.groups.people.title'))
    fireEvent.click(screen.getByText('managementCenter.databaseManagement.groups.resources.title'))

    const taskTypes = screen.getByRole('link', { name: /managementCenter.databaseManagement.staffTaskTypes.title/ })
    const statuses = screen.getByRole('link', { name: /managementCenter.databaseManagement.statusManagement.title/ })
    expect(within(taskTypes).getByText('129')).toHaveClass('rounded-full')
    expect(within(statuses).getByText('10')).toHaveClass('rounded-full')
    expect(within(statuses).queryByText('Statuses: 10')).not.toBeInTheDocument()
  })

  it('loads the staff task type count and does not report zero on errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async (path: string) => ({
      ok: true,
      json: async () => path === '/api/event-staff/task-types'
        ? { types: [{ id: 1 }, { id: 2 }, { id: 3 }] }
        : { pagination: { total: 0 } },
    })))
    vi.mocked(apiGet).mockImplementation(async path => {
      if (path.startsWith('/configuration/label-')) return []
      return { count: 0 }
    })
    const { result, unmount } = renderHook(() => useManagementStatistics())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.totalStaffTaskTypes).toBe(3)
    unmount()

    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      if (path === '/api/event-staff/task-types') throw new Error('Unavailable')
      return { ok: true, json: async () => ({ pagination: { total: 0 } }) }
    }))
    const failed = renderHook(() => useManagementStatistics())
    await waitFor(() => expect(failed.result.current.loading).toBe(false))
    expect(failed.result.current.totalStaffTaskTypes).toBeUndefined()
    expect(consoleError).toHaveBeenCalled()
    consoleError.mockRestore()
    vi.unstubAllGlobals()
  })
})
