import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LabelConfigModal } from '../components/LabelConfigModal'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

vi.mock('@/components/UnifiedModal', () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}))

vi.mock('@/utils/api', () => ({
  apiGet: vi.fn((path: string) => Promise.resolve(path.endsWith('/label-templates') ? [] : {})),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
  invalidateCache: vi.fn(),
}))

import { apiGet, apiPost, apiPut } from '@/utils/api'

describe('LabelConfigModal numeric fields', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(apiGet).mockImplementation((path: string) => Promise.resolve(path.endsWith('/label-templates') ? [] : {}))
  })

  it('keeps a cleared value empty, marks it invalid, and blocks printing', async () => {
    const onPrint = vi.fn()
    render(<LabelConfigModal isOpen onClose={vi.fn()} onPrint={onPrint} onTestPrint={vi.fn()} participantCount={10} />)

    const rowsInput = screen.getAllByRole('spinbutton')[0]
    await waitFor(() => expect(rowsInput).toHaveValue(16))
    fireEvent.change(rowsInput, { target: { value: '' } })

    expect(rowsInput).toHaveValue(null)
    expect(rowsInput).toBeInvalid()
    expect(screen.getByRole('button', { name: 'eventParticipants.labelConfig.generatePDF' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'eventParticipants.labelConfig.generatePDF' }))
    expect(onPrint).not.toHaveBeenCalled()

    fireEvent.change(rowsInput, { target: { value: '15' } })
    expect(rowsInput).toHaveValue(15)
    expect(screen.getByRole('button', { name: 'eventParticipants.labelConfig.generatePDF' })).toBeEnabled()
  })

  it('saves a named preset without persisting the current start position', async () => {
    vi.mocked(apiPost).mockImplementation(async (_path, payload) => ({ id: 12, ...payload }))
    render(<LabelConfigModal isOpen onClose={vi.fn()} onPrint={vi.fn()} onTestPrint={vi.fn()} participantCount={2} />)
    await waitFor(() => expect(screen.getByLabelText('eventParticipants.labelConfig.template')).toBeEnabled())
    fireEvent.change(screen.getByLabelText('eventParticipants.labelConfig.template'), { target: { value: 'a4-2x7' } })
    fireEvent.change(screen.getByLabelText('eventParticipants.labelConfig.templateName'), { target: { value: 'Drucker A' } })
    fireEvent.click(screen.getByRole('button', { name: 'eventParticipants.labelConfig.saveNew' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/configuration/label-templates', expect.objectContaining({
      name: 'Drucker A',
      config: expect.objectContaining({ width: 99.1, height: 38.1, gapX: 2.5 }),
    })))
    expect(vi.mocked(apiPost).mock.calls[0][1].config).not.toHaveProperty('startRow')
    await waitFor(() => expect(screen.getByLabelText('eventParticipants.labelConfig.template')).toHaveValue('12'))
  })

  it('blocks printing when the layout does not fit A4 and produces a test page for a valid layout', async () => {
    const onTestPrint = vi.fn()
    render(<LabelConfigModal isOpen onClose={vi.fn()} onPrint={vi.fn()} onTestPrint={onTestPrint} participantCount={2} />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'eventParticipants.labelConfig.testPage' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'eventParticipants.labelConfig.testPage' }))
    expect(onTestPrint).toHaveBeenCalledOnce()
    fireEvent.change(document.getElementById('label-width')!, { target: { value: '100' } })
    expect(screen.getByRole('button', { name: 'eventParticipants.labelConfig.testPage' })).toBeDisabled()
  })

  it('loads and updates an existing database profile without changing legacy settings', async () => {
    const config = {
      rows: 7, columns: 2, width: 99.1, height: 38.1,
      marginLeft: 4.65, marginRight: 4.65, marginTop: 15.15, marginBottom: 15.15,
      gapX: 2.5, gapY: 0, offsetX: 0, offsetY: 0, showBorders: false,
    }
    vi.mocked(apiGet).mockImplementation((path: string) => Promise.resolve(
      path.endsWith('/label-templates') ? [{ id: 5, name: 'Printer', config }] : { printing: { label_rows: 12 } },
    ))
    vi.mocked(apiPut).mockImplementation(async (_path, payload) => ({ id: 5, ...payload }))
    render(<LabelConfigModal isOpen onClose={vi.fn()} onPrint={vi.fn()} onTestPrint={vi.fn()} participantCount={2} />)
    await waitFor(() => expect(screen.getByLabelText('eventParticipants.labelConfig.template')).toHaveValue('5'))
    fireEvent.change(document.getElementById('label-offsetX')!, { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'eventParticipants.labelConfig.saveChanges' }))
    await waitFor(() => expect(apiPut).toHaveBeenCalledWith('/configuration/label-templates/5', {
      name: 'Printer', config: { ...config, offsetX: 1 },
    }))
    await waitFor(() => expect(screen.getByLabelText('eventParticipants.labelConfig.template')).toBeEnabled())
    fireEvent.change(screen.getByLabelText('eventParticipants.labelConfig.template'), { target: { value: '' } })
    expect(screen.getAllByRole('spinbutton')[0]).toHaveValue(12)
  })

  it('disables printing and saving when templates cannot be loaded', async () => {
    vi.mocked(apiGet).mockRejectedValue(new Error('database unavailable'))
    render(<LabelConfigModal isOpen onClose={vi.fn()} onPrint={vi.fn()} onTestPrint={vi.fn()} participantCount={2} />)
    await screen.findByRole('alert')
    expect(screen.getByRole('button', { name: 'eventParticipants.labelConfig.generatePDF' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'eventParticipants.labelConfig.testPage' })).toBeDisabled()
  })
})