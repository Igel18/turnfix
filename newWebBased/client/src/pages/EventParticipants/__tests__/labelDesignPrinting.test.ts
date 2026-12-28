import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useLabelPrinting } from '../hooks/useLabelPrinting'
import type { LabelConfig } from '../components/LabelConfigModal'
import type { Participant } from '../EventParticipants.types'

const { documentMock } = vi.hoisted(() => ({
  documentMock: {
    setFontSize: vi.fn(), setLineWidth: vi.fn(), setDrawColor: vi.fn(), rect: vi.fn(),
    setFillColor: vi.fn(), setTextColor: vi.fn(), setFont: vi.fn(), getTextWidth: vi.fn((text: string) => text.length),
    text: vi.fn(), addPage: vi.fn(), save: vi.fn(),
  },
}))
vi.mock('jspdf', () => ({ default: vi.fn(function () { return documentMock }) }))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))

const participant: Participant = {
  id: 1, firstname: 'Alex', lastname: 'Muster', club: 'Club A', clubId: 1,
  gender: 'male', birthYear: 2010, age: 16, squad_name: 'Riege A',
  startet_nicht: false, bol_ak: false, isInEvent: true, assignedCompetitions: [1], startNumber: 23,
}
const config: LabelConfig = {
  rows: 7, columns: 2, width: 90, height: 35, marginTop: 10, marginLeft: 10,
  marginRight: 10, marginBottom: 10, gapX: 0, gapY: 0, offsetX: 0, offsetY: 0,
  showBorders: false, startRow: 1, startColumn: 1, sortBy: 'squad',
}

describe('label design PDF integration', () => {
  beforeEach(() => vi.clearAllMocks())

  it('keeps the previous output for the standard flow design', () => {
    const { result } = renderHook(() => useLabelPrinting({
      participants: [participant], competitions: [{ id: 1, name: 'Wettkampf' }], eventId: '1',
    }))
    result.current.generateLabelsPDF(config)
    const previous = documentMock.text.mock.calls.map(call => [...call])
    vi.clearAllMocks()
    result.current.generateLabelsPDF({
      ...config, design: { id: 1, name: 'Standard', layout: { mode: 'flow', format: { width: 48.5, height: 16.9 }, fields: [] } },
    })
    expect(documentMock.text.mock.calls).toEqual(previous)
    expect(documentMock.text.mock.calls.map(call => call[0])).toEqual(['Alex Muster #23', 'Club A', 'Wettkampf', 'Riege A'])
  })

  it('uses the selected custom design rather than the hardcoded fields', () => {
    const { result } = renderHook(() => useLabelPrinting({
      participants: [participant], competitions: [{ id: 1, name: 'Wettkampf' }], eventId: '1',
    }))
    result.current.generateLabelsPDF({
      ...config, design: { id: 2, name: 'Custom', layout: {
        mode: 'free', format: { width: 90, height: 35 },
        fields: [{ id: 'club', type: 'club', x: 0.1, y: 0.2, width: 0.8, height: 0.2, fontSize: 8, bold: false, align: 'left', text: '' }],
      } },
    })
    expect(documentMock.text.mock.calls.map(call => call[0])).toEqual(['Club A'])
    expect(documentMock.text.mock.calls[0][1]).toBe(19)
  })
})
