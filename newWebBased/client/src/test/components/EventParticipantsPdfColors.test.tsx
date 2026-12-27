import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import EventParticipants from '@/pages/EventParticipants';

const mocks = vi.hoisted(() => ({
  autoTable: vi.fn(),
  squadState: {
    squads: [{ name: 'Rot', backgroundColor: '#ff0000', textColor: '#ffffff' }],
    loading: false, error: false, retry: vi.fn(),
  },
  doc: {
    internal: { pageSize: { getWidth: () => 297, getHeight: () => 210 }, getNumberOfPages: () => 1 },
    setPage: vi.fn(), save: vi.fn(),
  },
}));

vi.mock('jspdf-autotable', () => ({ default: mocks.autoTable }));
vi.mock('@/utils/pdfUtils', () => ({
  createPDFDocument: () => ({ doc: mocks.doc }),
  getUnifiedTableStyles: () => ({}),
  addPDFHeaderFooter: vi.fn(),
}));
vi.mock('@/contexts/EventContext', () => ({ useEvent: () => ({ selectedEvent: { int_eventid: 1 } }) }));
vi.mock('@/hooks/useEventSquads', () => ({
  useEventSquads: () => mocks.squadState,
}));
vi.mock('@/pages/EventParticipants/hooks', () => ({
  useParticipants: () => ({
    allParticipants: [
      { id: 1, firstname: 'Anna', lastname: 'A', club: 'Verein', age: 12, gender: 'female', assignedCompetitions: [], squad_name: 'Rot', isInEvent: true },
      { id: 2, firstname: 'Bea', lastname: 'B', club: 'Verein', age: 12, gender: 'female', assignedCompetitions: [], squad_name: 'Ohne', isInEvent: true },
    ],
    competitions: [], clubs: [],
    removeParticipantFromEvent: vi.fn(), updateParticipantStatus: vi.fn(), updateParticipantDetails: vi.fn(),
  }),
  useLabelPrinting: () => ({ generateLabelsPDF: vi.fn() }),
}));
vi.mock('@/components/templates/EventManagementTemplate', () => ({
  EventManagementTemplate: ({ onExportPDF }: { onExportPDF: () => void }) =>
    <button onClick={onExportPDF}>Export PDF</button>,
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('exports configured squad colors and leaves uncolored squads unchanged', () => {
  render(<MemoryRouter><EventParticipants /></MemoryRouter>);
  fireEvent.click(screen.getByText('Export PDF'));
  const rows = mocks.autoTable.mock.calls[0][1].body;
  expect(rows[0][6]).toEqual({
    content: 'Rot', styles: { fillColor: [255, 0, 0], textColor: [255, 255, 255] },
  });
  expect(rows[1][6]).toBe('Ohne');
  expect(mocks.doc.save).toHaveBeenCalled();
});

it('blocks participant PDF export when squad colors could not be loaded', () => {
  mocks.autoTable.mockClear();
  mocks.squadState.error = true;
  const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
  render(<MemoryRouter><EventParticipants /></MemoryRouter>);
  fireEvent.click(screen.getByText('Export PDF'));
  expect(alert).toHaveBeenCalledWith('eventParticipants.editParticipant.squadsError');
  expect(mocks.autoTable).not.toHaveBeenCalled();
  mocks.squadState.error = false;
  alert.mockRestore();
});
