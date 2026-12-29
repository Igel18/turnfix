import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import EventImportWizard from '@/pages/Events/components/EventImportWizard'

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/components/WizardModal', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

afterEach(() => vi.restoreAllMocks())

describe('GymNet staff import wizard', () => {
  it('accepts dropped XML and staff files in separate steps and rejects invalid drops', () => {
    render(<EventImportWizard isOpen onClose={vi.fn()} onImportComplete={vi.fn()} venues={[]} />)
    fireEvent.change(screen.getByPlaceholderText('events.import.eventNamePlaceholder'), { target: { value: 'Event' } })
    fireEvent.click(screen.getByRole('button', { name: 'events.importWizard.next' }))

    const xmlDrop = screen.getByText('events.importWizard.fileSelection.addFiles').closest('label')!
    fireEvent.drop(xmlDrop, { dataTransfer: { files: [new File([''], 'wrong.txt')] } })
    expect(screen.getByRole('alert')).toHaveTextContent('events.importWizard.invalidXmlFile')
    fireEvent.drop(xmlDrop, { dataTransfer: { files: [new File([''], 'event.xml')] } })
    expect(screen.getByText(/event.xml/)).toBeInTheDocument()
    expect(screen.queryByText('eventStaff.optionalFile')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'events.importWizard.next' }))

    const staffDrop = screen.getByText('events.importWizard.addStaffFile').closest('label')!
    fireEvent.drop(staffDrop, { dataTransfer: { files: [new File([''], 'wrong.xml')] } })
    expect(screen.getByRole('alert')).toHaveTextContent('events.importWizard.invalidStaffFile')
    expect(screen.getByRole('button', { name: 'events.importWizard.next' })).toBeDisabled()
    fireEvent.drop(staffDrop, { dataTransfer: { files: [new File([''], 'staff.xlsx')] } })
    expect(screen.getByText('staff.xlsx')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'events.importWizard.next' })).toBeEnabled()
  })

  it('preserves a created event when task type loading fails and allows retry', async () => {
    let taskTypeRequests = 0
    const onImportComplete = vi.fn()
    vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      if (input === '/api/events/import-gymnet') return new Response(JSON.stringify({
        success: true, createdEvent: { id: 99, name: 'Event' }, warnings: [], hints: [],
        insertionResults: {
          clubs: { inserted: 0, updated: 0, errors: 0 }, participants: { inserted: 0, updated: 0, errors: 0 },
          competitions: { inserted: 0, updated: 0, errors: 0 }, devices: { inserted: 0, updated: 0, errors: 0 },
          teams: { inserted: 0, members: 0, errors: 0 },
        },
        extractedData: { summary: { clubsCount: 0, competitionsCount: 0, participantsCount: 0, devicesCount: 0, teamsCount: 0 } },
      }), { status: 200 })
      if (input === '/api/event-staff/99/import') return new Response(JSON.stringify({
        code: 'TASK_MAPPING_REQUIRED', tasks: [{ number: '22', name: 'Judge', candidateIds: [1] }],
      }), { status: 409 })
      if (input === '/api/event-staff/task-types') {
        taskTypeRequests++
        return taskTypeRequests === 1
          ? new Response('{}', { status: 500 })
          : new Response(JSON.stringify({ types: [{ int_aufgabentypid: 1, var_wa_nr: '22', var_bezeichnung: 'Judge' }] }), { status: 200 })
      }
      throw new Error(`Unexpected request ${String(input)}`)
    })
    render(<EventImportWizard isOpen onClose={vi.fn()} onImportComplete={onImportComplete} venues={[]} />)
    fireEvent.change(screen.getByPlaceholderText('events.import.eventNamePlaceholder'), { target: { value: 'Event' } })
    fireEvent.click(screen.getByRole('button', { name: 'events.importWizard.next' }))
    fireEvent.change(screen.getByLabelText('events.importWizard.fileSelection.addFiles'), { target: { files: [new File([''], 'event.xml')] } })
    fireEvent.click(screen.getByRole('button', { name: 'events.importWizard.next' }))
    fireEvent.change(screen.getByLabelText('events.importWizard.addStaffFile'), { target: { files: [new File([''], 'staff.xlsx')] } })
    fireEvent.click(screen.getByRole('button', { name: 'events.importWizard.next' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('eventStaff.loadError')
    expect(screen.getByRole('button', { name: 'eventStaff.continueImport' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'eventStaff.reload' }))
    await waitFor(() => expect(screen.getByRole('option', { name: '22 · Judge' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'eventStaff.resolveLater' }))
    expect(onImportComplete).not.toHaveBeenCalled()
  })
})
