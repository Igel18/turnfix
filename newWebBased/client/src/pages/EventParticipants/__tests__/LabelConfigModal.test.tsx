import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LabelConfigEditor, LabelConfigModal } from '../components/LabelConfigModal'
import { apiGet, apiPost, apiPut } from '@/utils/api'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/components/UnifiedModal', () => ({ default: ({ children }: { children: React.ReactNode }) => children }))
vi.mock('@/utils/api', () => ({
  apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), invalidateCache: vi.fn(),
}))

const config = {
  rows: 7, columns: 2, width: 99.1, height: 38.1,
  marginLeft: 4.65, marginRight: 4.65, marginTop: 15.15, marginBottom: 15.15,
  gapX: 2.5, gapY: 0, offsetX: 0, offsetY: 0, showBorders: false,
}
const profiles = [{ id: 5, name: 'Printer', config }, { id: 6, name: 'Other', config: { ...config, rows: 6 } }]
const design = { id: 1, name: 'Standard', layout: { format: { width: 99.1, height: 38.1 }, mode: 'flow', fields: [] } }
const second = { ...design, id: 2, name: 'Custom', layout: { ...design.layout, mode: 'free' } }

describe('label profile selection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(apiGet).mockImplementation((path: string) => Promise.resolve(
      path.endsWith('/label-templates') ? profiles : path.endsWith('/label-designs') ? [design, second] : { templateId: 6, designId: 2 },
    ))
  })

  it('preselects saved defaults and allows temporary changes for printing', async () => {
    const print = vi.fn()
    render(<LabelConfigModal isOpen onClose={vi.fn()} onPrint={print} onTestPrint={vi.fn()} participantCount={2} />)
    await waitFor(() => expect(screen.getByLabelText('eventParticipants.labelConfig.template')).toHaveValue('6'))
    expect(screen.getByLabelText('labelDesign.select')).toHaveValue('2')
    expect(screen.queryByLabelText('eventParticipants.labelConfig.rows')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/eventParticipants.labelConfig.width/)).not.toBeInTheDocument()
    expect(screen.queryByText('eventParticipants.labelConfig.preset.a4-2x7')).not.toBeInTheDocument()
    expect(screen.getByLabelText('eventParticipants.labelConfig.sortBy')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('eventParticipants.labelConfig.template'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('labelDesign.select'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'eventParticipants.labelConfig.generatePDF' }))
    expect(print).toHaveBeenCalledWith(expect.objectContaining({ rows: 7, design }))
    expect(apiPut).not.toHaveBeenCalled()
  })

  it('offers cancel and save actions after the format fields in management mode', async () => {
    const close = vi.fn()
    render(<LabelConfigEditor isOpen management initialTemplateId={5} onClose={close} />)
    await screen.findByDisplayValue('Printer')
    const cancel = screen.getByRole('button', { name: 'common.cancel' })
    const save = screen.getByRole('button', { name: 'common.save' })
    expect(cancel.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(cancel)
    expect(close).toHaveBeenCalledOnce()
  })

  it('edits only the profile opened by the list', async () => {
    vi.mocked(apiPut).mockImplementation(async (_path, payload) => ({ id: 5, ...payload }))
    const saved = vi.fn()
    render(<LabelConfigEditor isOpen management initialTemplateId={5} onSaved={saved} />)
    await waitFor(() => expect(screen.getByLabelText('eventParticipants.labelConfig.templateName')).toHaveValue('Printer'))
    expect(screen.queryByLabelText('eventParticipants.labelConfig.template')).not.toBeInTheDocument()
    fireEvent.change(document.getElementById('label-offsetX')!, { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }))
    await waitFor(() => expect(apiPut).toHaveBeenCalledWith('/configuration/label-templates/5', {
      name: 'Printer', config: { ...config, offsetX: 1 },
    }))
    expect(saved).toHaveBeenCalledOnce()
  })

  it('creates a profile without saving print-only settings', async () => {
    vi.mocked(apiPost).mockImplementation(async (_path, payload) => ({ id: 12, ...payload }))
    render(<LabelConfigEditor isOpen management initialTemplateId={null} />)
    await waitFor(() => expect(screen.getByLabelText('eventParticipants.labelConfig.template')).toBeEnabled())
    fireEvent.change(screen.getByLabelText('eventParticipants.labelConfig.templateName'), { target: { value: 'New' } })
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalled())
    expect(vi.mocked(apiPost).mock.calls[0][1].config).not.toHaveProperty('startRow')
  })

  it('blocks printing if the default profile is missing', async () => {
    vi.mocked(apiGet).mockImplementation((path: string) => Promise.resolve(
      path.endsWith('/label-templates') ? [] : path.endsWith('/label-designs') ? [design] : { templateId: null, designId: 1 },
    ))
    render(<LabelConfigModal isOpen onClose={vi.fn()} onPrint={vi.fn()} onTestPrint={vi.fn()} participantCount={2} />)
    await screen.findByRole('alert')
    expect(screen.getByRole('button', { name: 'eventParticipants.labelConfig.generatePDF' })).toBeDisabled()
  })
})
