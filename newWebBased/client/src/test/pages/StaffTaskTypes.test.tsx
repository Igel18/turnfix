import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import StaffTaskTypes from '@/pages/StaffTaskTypes'
import { invalidateCache } from '@/utils/api'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/components/UnifiedPageHeader', () => ({
  default: ({ title, onAdd, addLabel, searchTerm, onSearchChange, showFilters, onToggleFilters, filterOptions }: {
    title: string; onAdd?: () => void; addLabel: string; searchTerm: string; onSearchChange: (value: string) => void
    showFilters: boolean; onToggleFilters: () => void
    filterOptions: Array<{ label: string; selectedValue: string; options: Array<{ value: string; label: string }>; onChange: (value: string) => void }>
  }) => <header><h1>{title}</h1><input aria-label="search" value={searchTerm} onChange={event => onSearchChange(event.target.value)} />
    <button onClick={onToggleFilters}>filters</button>
    {showFilters && filterOptions.map(filter => <label key={filter.label}>{filter.label}
      <select value={filter.selectedValue} onChange={event => filter.onChange(event.target.value)}>
        <option value="">all</option>{filter.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select></label>)}
    {onAdd && <button onClick={onAdd}>{addLabel}</button>}</header>,
}))
vi.mock('@/utils/api', () => ({ invalidateCache: vi.fn() }))

const original = { int_aufgabentypid: 1, var_wa_nr: '2400', var_bezeichnung: 'Helfer', var_statistik_kategorie: 'helper' }

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})
afterEach(() => vi.unstubAllGlobals())

describe('staff task types', () => {
  it('filters types by category and clears the filter when closed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ types: [
      original, { ...original, int_aufgabentypid: 2, var_bezeichnung: 'Büro', var_statistik_kategorie: 'office' },
    ] }) })))
    render(<StaffTaskTypes />)
    await screen.findByText('Helfer')
    fireEvent.click(screen.getByRole('button', { name: 'filters' }))
    fireEvent.change(screen.getByLabelText('eventStaff.statisticsCategory'), { target: { value: 'office' } })
    expect(screen.queryByText('Helfer')).not.toBeInTheDocument()
    expect(screen.getByText('Büro')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'filters' }))
    expect(screen.getByText('Helfer')).toBeInTheDocument()
  })

  it('returns to the first page when a category filter changes', async () => {
    const types = Array.from({ length: 11 }, (_, index) => ({
      ...original, int_aufgabentypid: index + 1, var_bezeichnung: `Typ ${String(index).padStart(2, '0')}`,
      var_statistik_kategorie: index === 0 ? 'office' : 'helper',
    }))
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ types }) })))
    render(<StaffTaskTypes />)
    await screen.findByText('Typ 00')
    fireEvent.click(screen.getByRole('button', { name: 'filters' }))
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    expect(screen.queryByText('Typ 00')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('eventStaff.statisticsCategory'), { target: { value: 'office' } })
    expect(await screen.findByText('Typ 00')).toBeInTheDocument()
  })
  it('creates and edits types through the standard dialogs', async () => {
    let types = [original]
    const fetchMock = vi.fn(async (_url: string, options?: RequestInit) => {
      if (options?.method === 'POST') {
        const body = JSON.parse(String(options.body))
        types = [...types, { int_aufgabentypid: 2, var_wa_nr: body.number, var_bezeichnung: body.name, var_statistik_kategorie: body.category }]
        return { ok: true }
      }
      if (options?.method === 'PUT') {
        const body = JSON.parse(String(options.body))
        types = types.map(type => type.int_aufgabentypid === 1 ? { ...type, var_statistik_kategorie: body.category } : type)
        return { ok: true }
      }
      return { ok: true, json: async () => ({ types }) }
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<StaffTaskTypes />)
    await screen.findByText('Helfer')
    fireEvent.click(screen.getByRole('button', { name: 'eventStaff.addTaskType' }))
    const add = screen.getByRole('dialog', { name: 'eventStaff.addTaskType' })
    fireEvent.change(within(add).getByLabelText('eventStaff.taskNumber'), { target: { value: '2401' } })
    fireEvent.change(within(add).getByLabelText('eventStaff.taskTypeName'), { target: { value: 'Büro' } })
    fireEvent.change(within(add).getByLabelText('eventStaff.statisticsCategory'), { target: { value: 'office' } })
    fireEvent.click(within(add).getByRole('button', { name: 'common.save' }))
    await screen.findByText('Büro')
    expect(fetchMock).toHaveBeenCalledWith('/api/event-staff/task-types', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ number: '2401', name: 'Büro', category: 'office' }),
    }))
    fireEvent.click(screen.getByRole('button', { name: 'common.edit: Helfer' }))
    const edit = screen.getByRole('dialog', { name: 'eventStaff.editTaskType' })
    fireEvent.change(within(edit).getByLabelText('eventStaff.statisticsCategory'), { target: { value: 'judge' } })
    fireEvent.click(within(edit).getByRole('button', { name: 'common.save' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/event-staff/task-types/1', expect.objectContaining({
      method: 'PUT', body: JSON.stringify({ number: '2400', name: 'Helfer', category: 'judge' }),
    })))
    await screen.findByText('eventStaff.categories.judge')
    expect(invalidateCache).toHaveBeenCalledWith('/statistics')
  })

  it('keeps the form open and reports duplicate types', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options?: RequestInit) => options?.method
      ? { ok: false, status: 409 }
      : { ok: true, json: async () => ({ types: [original] }) }))
    render(<StaffTaskTypes />)
    await screen.findByText('Helfer')
    fireEvent.click(screen.getByRole('button', { name: 'common.edit: Helfer' }))
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('eventStaff.taskTypeDuplicate')
    expect(screen.getByRole('dialog', { name: 'eventStaff.editTaskType' })).toBeInTheDocument()
  })

  it('reports load failures and allows retrying', async () => {
    let attempts = 0
    vi.stubGlobal('fetch', vi.fn(async () => ++attempts === 1
      ? { ok: false, status: 500 }
      : { ok: true, json: async () => ({ types: [original] }) }))
    render(<StaffTaskTypes />)
    expect(await screen.findByText('eventStaff.taskTypeLoadError')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'eventStaff.reload' }))
    await screen.findByText('Helfer')
    fireEvent.change(screen.getByRole('textbox', { name: 'search' }), { target: { value: 'absent' } })
    expect(screen.getByText('eventStaff.noTaskTypes')).toBeInTheDocument()
  })
})
