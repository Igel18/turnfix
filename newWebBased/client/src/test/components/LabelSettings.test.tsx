import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import LabelSettings from '@/pages/LabelSettings'
import { apiDelete, apiGet, apiPut } from '@/utils/api'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, values?: { name?: string }) => values?.name ? `${key}:${values.name}` : key }),
}))
vi.mock('@/components/UnifiedPageHeader', () => ({
  default: ({ title, customBelowActions, showFilters, onToggleFilters, filterOptions }: {
    title: string; customBelowActions: React.ReactNode; showFilters: boolean; onToggleFilters: () => void
    filterOptions: Array<{ value: string; label: string; selectedValue: string; options: Array<{ value: string; label: string }>; onChange: (value: string) => void }>
  }) => <header><h1>{title}</h1>{customBelowActions}<button onClick={onToggleFilters}>filters</button>
    {showFilters && filterOptions.map(filter => <label key={filter.value}>{filter.label}
      <select value={filter.selectedValue} onChange={event => filter.onChange(event.target.value)}>
        <option value="">all</option>{filter.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select></label>)}</header>,
}))
vi.mock('@/pages/EventParticipants/hooks/useLabelPrinting', () => ({
  useLabelPrinting: () => ({ generateLabelTestPDF: vi.fn() }),
}))
vi.mock('@/pages/EventParticipants/components/LabelConfigModal', () => ({
  LabelConfigEditor: ({ initialTemplateId }: { initialTemplateId: number | null }) => <div>profile editor {initialTemplateId ?? 'new'}</div>,
}))
vi.mock('@/pages/LabelDesignManager', () => ({
  default: ({ initialDesignId, format, onDirtyChange }: {
    initialDesignId: number | null; format: { width: number; height: number }; onDirtyChange: (dirty: boolean) => void
  }) => <button onClick={() => onDirtyChange(true)}>design editor {initialDesignId ?? 'new'} {format.width}x{format.height}</button>,
}))
vi.mock('@/utils/api', () => ({
  apiGet: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn(), invalidateCache: vi.fn(),
}))

const profiles = [
  { id: 1, name: 'A', config: { width: 48.5, height: 16.9 } },
  { id: 2, name: 'B', config: { width: 99.1, height: 38.1 } },
]
const designs = [
  { id: 10, name: 'Design A', layout: { format: { width: 48.5, height: 16.9 } } },
  { id: 11, name: 'Design B', layout: { format: { width: 70, height: 30 } } },
]
let selected: { templateId: number | null; designId: number | null }
let currentProfiles: typeof profiles

describe('label settings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    selected = { templateId: 1, designId: 10 }
    currentProfiles = profiles
    vi.mocked(apiGet).mockImplementation((path: string) => Promise.resolve(
      path.endsWith('label-preferences') ? selected : path.endsWith('label-templates') ? currentProfiles : designs,
    ))
    vi.mocked(apiPut).mockImplementation(async (_path, payload) => {
      selected = { ...selected, ...payload }
      return selected
    })
  })

  it.each(['template', 'design'] as const)('filters %s by default and format and clears filters on close', async kind => {
      render(<MemoryRouter><LabelSettings kind={kind} /></MemoryRouter>)
      const first = kind === 'template' ? 'A' : 'Design A'
      const second = kind === 'template' ? 'B' : 'Design B'
      await screen.findByText(first)
      fireEvent.click(screen.getByRole('button', { name: 'filters' }))
      fireEvent.change(screen.getByRole('combobox', { name: 'labelSettings.default' }), { target: { value: 'other' } })
      expect(screen.queryByText(first)).not.toBeInTheDocument()
      expect(screen.getByText(second)).toBeInTheDocument()
      fireEvent.change(screen.getByRole('combobox', { name: 'labelSettings.default' }), { target: { value: '' } })
      fireEvent.change(screen.getByLabelText('labelSettings.format'), { target: { value: '48.5 × 16.9 mm' } })
      expect(screen.getByText(first)).toBeInTheDocument()
      expect(screen.queryByText(second)).not.toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'filters' }))
      expect(screen.getByText(second)).toBeInTheDocument()
  })

  it('shows only formats with the standard add action and persists a changed default', async () => {
    render(<MemoryRouter><LabelSettings kind="template" /></MemoryRouter>)
    const first = await screen.findByRole('radio', { name: 'labelSettings.setDefaultFor:A' })
    expect(screen.getByRole('columnheader', { name: 'labelSettings.name' }).parentElement?.parentElement).toHaveClass('bg-gray-50')
    expect(apiGet).not.toHaveBeenCalledWith('/configuration/label-designs')
    expect(first).toBeChecked()
    fireEvent.click(screen.getByTestId('action-add'))
    expect(screen.getByText('profile editor new')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }))
    fireEvent.click(screen.getByRole('radio', { name: 'labelSettings.setDefaultFor:B' }))
    await waitFor(() => expect(apiPut).toHaveBeenCalledWith('/configuration/label-preferences', { templateId: 2 }))
    expect(screen.getByRole('radio', { name: 'labelSettings.setDefaultFor:B' })).toBeChecked()
    expect(screen.queryByText('Design A')).not.toBeInTheDocument()
  })

  it('deletes only after confirmation and reloads the replacement default', async () => {
    vi.mocked(apiDelete).mockImplementation(async () => {
      currentProfiles = [profiles[1]]
      selected = { ...selected, templateId: 2 }
      return { success: true }
    })
    render(<MemoryRouter><LabelSettings kind="template" /></MemoryRouter>)
    const row = (await screen.findByText('A')).closest('tr')!
    fireEvent.click(within(row).getByTitle('common.delete'))
    expect(apiDelete).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'common.delete' }))
    await waitFor(() => expect(apiDelete).toHaveBeenCalledWith('/configuration/label-templates/1'))
    await waitFor(() => expect(screen.getByRole('radio', { name: 'labelSettings.setDefaultFor:B' })).toBeChecked())
    expect(screen.queryByText('A')).not.toBeInTheDocument()
  })

  it('preserves an unmatched reference format and confirms discarding edits', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<MemoryRouter><LabelSettings kind="design" /></MemoryRouter>)
    const row = (await screen.findByText('Design B')).closest('tr')!
    expect(screen.queryByText('A')).not.toBeInTheDocument()
    expect(screen.getByTestId('action-add')).toBeEnabled()
    fireEvent.click(within(row).getByTitle('common.edit'))
    const editor = screen.getByRole('button', { name: 'design editor 11 70x30' })
    expect(screen.getByLabelText('labelSettings.format')).toHaveValue('original')
    fireEvent.click(editor)
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }))
    expect(confirm).toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    confirm.mockRestore()
  })

  it('creates designs with the selected default format and persists their default independently', async () => {
    render(<MemoryRouter><LabelSettings kind="design" /></MemoryRouter>)
    await screen.findByText('Design A')
    fireEvent.click(screen.getByTestId('action-add'))
    expect(screen.getByRole('button', { name: 'design editor new 48.5x16.9' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }))
    fireEvent.click(screen.getByRole('radio', { name: 'labelSettings.setDefaultFor:Design B' }))
    await waitFor(() => expect(apiPut).toHaveBeenCalledWith('/configuration/label-preferences', { designId: 11 }))
  })

  it('disables adding a design without formats and links to format management', async () => {
    currentProfiles = []
    selected.templateId = null
    render(<MemoryRouter><LabelSettings kind="design" /></MemoryRouter>)
    await screen.findByText('Design A')
    expect(screen.getByTestId('action-add')).toBeDisabled()
    expect(screen.getByRole('link', { name: 'labelSettings.formatsTitle' })).toHaveAttribute('href', '/label-formats')
  })
})
