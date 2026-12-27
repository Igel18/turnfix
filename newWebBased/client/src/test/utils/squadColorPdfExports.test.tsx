import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { TFunction } from 'i18next';
import { printScheduleMatrixPdf } from '@/pages/TimePlanning/scheduleMatrixPdf';
import { useExportTimeplan } from '@/pages/TimePlanning/hooks/useExportTimeplan';
import { useLabelPrinting } from '@/pages/EventParticipants/hooks/useLabelPrinting';
import type { Participant } from '@/pages/EventParticipants/EventParticipants.types';
import type { MatrixData, Competition } from '@/pages/TimePlanning/TimePlanning.types';

const mocks = vi.hoisted(() => {
  const doc = {
    setFillColor: vi.fn(), setTextColor: vi.fn(), setDrawColor: vi.fn(),
    setFontSize: vi.fn(), setFont: vi.fn(), setLineWidth: vi.fn(),
    rect: vi.fn(), text: vi.fn(), addPage: vi.fn(), save: vi.fn(),
    getTextWidth: vi.fn(() => 5), splitTextToSize: vi.fn((text: string) => [text]),
    lastAutoTable: { finalY: 80 },
  };
  return { doc, autoTable: vi.fn(), header: vi.fn() };
});

vi.mock('jspdf', () => ({ default: vi.fn().mockImplementation(() => mocks.doc) }));
vi.mock('jspdf-autotable', () => ({ default: mocks.autoTable }));
vi.mock('@/utils/pdfUtils', () => ({
  setupPDFWithHeaderFooter: () => ({ startY: 40 }),
  getUnifiedTableStyles: () => ({}),
  addPDFHeaderFooter: mocks.header,
}));

const t = ((key: string) => key) as TFunction;
const red = { name: 'Rot', backgroundColor: '#ff0000', textColor: '#ffffff' };
const blue = { name: 'Blau', backgroundColor: '#0000ff', textColor: '#ffffff' };
const redCell = { content: 'Rot', styles: { fillColor: [255, 0, 0], textColor: [255, 255, 255] } };
const blueCell = { content: 'Blau', styles: { fillColor: [0, 0, 255], textColor: [255, 255, 255] } };

beforeEach(() => vi.clearAllMocks());

describe('squad colors in PDF exports', () => {
  it('colors only the squad cells in the schedule matrix', async () => {
    const matrixData: MatrixData = {
      disciplines: [], availableDisciplines: [], squads: ['Rot', 'Ohne'], maxRound: 2,
      squadStyles: [red],
      assignments: [
        { disciplineId: 1, round: 1, squadName: 'Rot', isFirstDevice: true },
        { disciplineId: 1, round: 2, squadName: 'Ohne', isFirstDevice: false },
      ],
    };
    await printScheduleMatrixPdf({
      eventId: '1', totalRounds: 2, matrixData, baseStartTime: '09:00',
      columns: [{ kind: 'discipline', id: 1, name: 'Boden', shortName: 'BO' }],
      timeSettings: { exerciseDurationMinutes: 3, rotationIntervalMinutes: 20, breakBetweenDevicesMinutes: 0, warmupDurationMinutes: 0 },
      t,
    });
    const options = mocks.autoTable.mock.calls[0][1];
    expect(options.body[0][1]).toEqual(redCell);
    expect(options.body[1][1]).toBe('Ohne');
    expect(mocks.doc.save).toHaveBeenCalledWith('zeitplan-tabelle-1.pdf');
  });

  it('preserves every squad and competition count in the time plan', async () => {
    const competition: Competition = {
      id: 1, name: 'Wettkampf', number: '1', round: 1, int_bahn: 2, startTime: '09:00',
      startDate: null, warmupTime: null, warmupDate: null, disciplineCount: 1, participantCount: 5,
    };
    const squads = [
      { name: 'Rot', competitionIds: [1], participantCount: 2, competitions: [] },
      { name: 'Blau', competitionIds: [1], participantCount: 3, competitions: [] },
    ];
    const { result, rerender } = renderHook(({ colors }) => useExportTimeplan({
      eventId: '1', selectedEvent: { int_eventid: 1 }, squads, squadColors: colors, t,
      sessionGroups: [{ session: 1, competitions: [competition], startTime: '09:00', startDate: null, squads }],
    }), { initialProps: { colors: [red, blue] } });

    await result.current.exportTimeplan();
    let rows = mocks.autoTable.mock.calls[0][1].body;
    expect(rows).toEqual([
      ['1', 'Wettkampf', '2', redCell, '5', '-', '09:00'],
      ['', '', '', blueCell, '', '', ''],
    ]);

    vi.clearAllMocks();
    rerender({ colors: [] });
    await result.current.exportTimeplan();
    rows = mocks.autoTable.mock.calls[0][1].body;
    expect(rows).toEqual([['1', 'Wettkampf', '2', 'Rot, Blau', '5', '-', '09:00']]);
  });

  it('does not export a time plan while squad colors failed to load', async () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const { result } = renderHook(() => useExportTimeplan({
      eventId: '1', selectedEvent: { int_eventid: 1 }, squads: [], squadColors: [],
      squadColorsError: true, sessionGroups: [], t,
    }));
    await result.current.exportTimeplan();
    expect(alert).toHaveBeenCalledWith('eventParticipants.editParticipant.squadsError');
    expect(mocks.doc.save).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('colors labels and restores normal text for the next participant', () => {
    const participants = [
      { id: 1, firstname: 'Anna', lastname: 'A', club: 'Verein', squad_name: 'Rot', assignedCompetitions: [], startNumber: null },
      { id: 2, firstname: 'Bea', lastname: 'B', club: 'Verein', squad_name: 'Zweit', assignedCompetitions: [], startNumber: null },
    ] as Participant[];
    const { result } = renderHook(() => useLabelPrinting({ participants, competitions: [], eventId: '1', squads: [red] }));
    result.current.generateLabelsPDF({
      rows: 8, columns: 4, startRow: 1, startColumn: 1,
      width: 48, height: 34, marginTop: 10, marginBottom: 10, marginLeft: 10, marginRight: 10, showBorders: false,
    });
    expect(mocks.doc.setFillColor).toHaveBeenCalledWith(255, 0, 0);
    expect(mocks.doc.rect).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), expect.any(Number), 3, 'F');
    expect(mocks.doc.setTextColor).toHaveBeenCalledWith(255, 255, 255);
    expect(mocks.doc.setTextColor).toHaveBeenLastCalledWith(0, 0, 0);
  });

  it('fits a long squad name on the label instead of overflowing its edge', () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const name = 'Lange Riege '.repeat(8);
    mocks.doc.getTextWidth.mockReturnValueOnce(500);
    const participants = [{
      id: 1, firstname: 'Anna', lastname: 'A', club: 'Verein',
      squad_name: name, assignedCompetitions: [], startNumber: null,
    }] as Participant[];
    const { result } = renderHook(() => useLabelPrinting({
      participants, competitions: [], eventId: '1', squads: [{ ...red, name: name.trim() }],
    }));
    result.current.generateLabelsPDF({
      rows: 16, columns: 4, startRow: 1, startColumn: 1,
      width: 48, height: 17, marginTop: 10, marginBottom: 10, marginLeft: 10, marginRight: 10, showBorders: false,
    });
    expect(mocks.doc.setFontSize).toHaveBeenCalledWith(expect.closeTo(0.609, 2));
    expect(mocks.doc.text).toHaveBeenCalledWith(name.trim(), expect.any(Number), expect.any(Number));
    expect(alert).toHaveBeenCalledOnce();
    alert.mockRestore();
  });
});
