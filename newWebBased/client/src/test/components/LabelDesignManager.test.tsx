import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LabelDesignManager from '@/pages/LabelDesignManager'
import { apiGet, apiPost, apiPut } from '@/utils/api'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/utils/api', () => ({
  apiGet: vi.fn(), apiPost: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn(), invalidateCache: vi.fn(),
}))

const initial = {
  id: 1, name: 'Standard', layout: {
    format: { width: 48.5, height: 16.9 }, mode: 'flow',
    fields: [{ id: 'name', type: 'nameAndNumber', x: 0.04, y: 0.06, width: 0.92, height: 0.22, fontSize: 10, bold: true, align: 'left', text: '' }],
  },
}

describe('label design management', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(apiGet).mockResolvedValue([initial])
  })

  it('places cancel and save after the editor in a management dialog', async () => {
    const close = vi.fn()
    render(<LabelDesignManager format={{ width: 48.5, height: 16.9 }} initialDesignId={1} onClose={close} />)
    await screen.findByRole('textbox', { name: 'labelDesign.name' })
    const cancel = screen.getByRole('button', { name: 'common.cancel' })
    const save = screen.getByRole('button', { name: 'common.save' })
    expect(screen.getByRole('group', { name: 'labelDesign.preview' }).compareDocumentPosition(cancel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(cancel.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(cancel)
    expect(close).toHaveBeenCalledOnce()
  })

  it('creates a design using the selected format and saves positioned fields', async () => {
    vi.mocked(apiPost).mockImplementation(async (_path, payload) => ({ id: 2, ...payload }))
    render(<LabelDesignManager format={{ width: 99.1, height: 38.1 }} />)
    await screen.findByRole('textbox', { name: 'labelDesign.name' })
    fireEvent.click(screen.getByRole('button', { name: 'labelDesign.newDesign' }))
    fireEvent.change(screen.getByLabelText('labelDesign.name'), { target: { value: 'My design' } })
    fireEvent.click(screen.getByRole('button', { name: '+ labelDesign.fields.club' }))
    fireEvent.change(screen.getByLabelText('labelDesign.properties.x'), { target: { value: '0.08' } })
    fireEvent.click(screen.getByRole('button', { name: 'labelDesign.saveNew' }))
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith('/configuration/label-designs', expect.objectContaining({
      name: 'My design',
      layout: expect.objectContaining({
        format: { width: 99.1, height: 38.1 }, mode: 'free',
        fields: [expect.objectContaining({ type: 'club', x: 0.08 })],
      }),
    })))
    expect(await screen.findByRole('status')).toHaveTextContent('labelDesign.saved')
  })

  it('does not save fields extending outside the label', async () => {
    render(<LabelDesignManager format={{ width: 48.5, height: 16.9 }} />)
    await screen.findByRole('textbox', { name: 'labelDesign.name' })
    fireEvent.click(screen.getByRole('button', { name: '+ labelDesign.fields.squad' }))
    fireEvent.change(screen.getByLabelText('labelDesign.properties.x'), { target: { value: '0.9' } })
    expect(screen.getByRole('button', { name: 'labelDesign.save' })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent('labelDesign.invalidLayout')
    expect(apiPut).not.toHaveBeenCalled()
  })

  it('blocks saving until the label format is available', async () => {
    render(<LabelDesignManager format={{ width: NaN, height: NaN }} />)
    await screen.findByRole('textbox', { name: 'labelDesign.name' })
    expect(screen.getByRole('button', { name: 'labelDesign.save' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'labelDesign.saveNew' })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent('labelDesign.invalidFormat')
  })

  it('prevents editing fields while saving, so a response cannot discard later edits', async () => {
    let finishSave!: (value: typeof initial) => void
    vi.mocked(apiPut).mockImplementation(() => new Promise(resolve => { finishSave = resolve }))
    render(<LabelDesignManager format={{ width: 48.5, height: 16.9 }} />)
    await screen.findByRole('textbox', { name: 'labelDesign.name' })
    fireEvent.click(screen.getByRole('button', { name: '+ labelDesign.fields.club' }))
    fireEvent.click(screen.getByRole('button', { name: 'labelDesign.save' }))
    expect(screen.getByLabelText('labelDesign.properties.x')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'labelDesign.removeField' })).toBeDisabled()
    finishSave(initial)
    await screen.findByRole('status')
  })
})
