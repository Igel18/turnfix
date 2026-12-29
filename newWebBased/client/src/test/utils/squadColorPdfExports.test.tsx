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
    internal: { pageSize: { width: 297, height: 210 } },
    getTextWidth: vi.fn(() => 5), splitTextToSize: vi.fn((text: string) => [text]),
    lastAutoTable: { finalY: 80 },
  };
  return { doc, autoTable: vi.fn(), header: vi.fn(), setup: vi.fn() };
});

vi.mock('jspdf', () => ({ default: vi.fn().mockImplementation(() => mocks.doc) }));
vi.mock('jspdf-autotable', () => ({ default: mocks.autoTable }));
vi.mock('@/utils/pdfUtils', () => ({
  setupPDFWithHeaderFooter: mocks.setup,
  getContentArea: () => ({ startY: 40 }),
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
  it('does not export a matrix with unresolved assignments', async () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    await printScheduleMatrixPdf({
      eventId: '1', totalRounds: 1, baseStartTime: '09:00', columns: [],
      matrixData: {
        disciplines: [], availableDisciplines: [], squads: ['Rot'], maxRound: 1,
        sessionDisciplineIds: { '1': [1], '2': [1] },
        assignments: [{ disciplineId: 1, round: 1, squadName: 'Rot', isFirstDevice: false }],
        laneMemberships: [
          { squadName: 'Rot', session: 1, lane: 1, disciplineId: 1, competitionId: 1, competitionName: 'A' },
          { squadName: 'Rot', session: 2, lane: 1, disciplineId: 1, competitionId: 2, competitionName: 'B' },
        ],
      },
      sessionGroups: [
        { session: 1, competitions: [], startTime: '09:00', startDate: null, squads: [] },
        { session: 2, competitions: [], startTime: '10:00', startDate: null, squads: [] },
      ],
      timeSettings: { exerciseDurationMinutes: 3, rotationIntervalMinutes: 20, breakBetweenDevicesMinutes: 0, warmupDurationMinutes: 0 },
      t,
    });
    expect(alert).toHaveBeenCalledWith('timePlanning.matrix.unassignedExportError');
    expect(mocks.doc.save).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('colors only the squad cells in the schedule matrix', async () => {
    const matrixData: MatrixData = {
      disciplines: [], availableDisciplines: [], squads: ['Rot', 'Ohne'], maxRound: 2,
      squadStyles: [red],
      sessionDisciplineIds: { '1': [1] },
      sessionLaneDisciplineIds: { '1': { '1': [1], '2': [1] } },
      laneMemberships: [
        { squadName: 'Rot', session: 1, lane: 1, disciplineId: 1, competitionId: 1, competitionName: 'WK A' },
        { squadName: 'Ohne', session: 1, lane: 1, disciplineId: 1, competitionId: 1, competitionName: 'WK A' },
        { squadName: 'Rot', session: 1, lane: 2, disciplineId: 1, competitionId: 2, competitionName: 'WK B' },
      ],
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
    expect(options.body[0][1]).toEqual({ ...redCell, content: 'Rot\nWK A' });
    expect(options.body[0][2]).toEqual({ ...redCell, content: 'Rot\nWK B' });
    expect(options.body[1][1]).toBe('Ohne\nWK A');
    expect(options.head[0][1].colSpan).toBe(2);
    expect(mocks.doc.save).toHaveBeenCalledWith('zeitplan-tabelle-1.pdf');
  });

  it('exports each session with only its own disciplines and honors the session filter', async () => {
      const matrixData: MatrixData = {
        disciplines: [], availableDisciplines: [], squads: ['Rot', 'Blau'], maxRound: 4,
        squadStyles: [red, blue], sessionDisciplineIds: { '1': [1], '2': [2] },
        sessionLaneDisciplineIds: { '1': { '1': [1] }, '2': { '2': [2] } },
        laneMemberships: [
          { squadName: 'Rot', session: 1, lane: 1, disciplineId: 1, competitionId: 1, competitionName: 'WK A' },
          { squadName: 'Blau', session: 2, lane: 2, disciplineId: 2, competitionId: 2, competitionName: 'WK B' },
        ],
        assignments: [
          { disciplineId: 1, round: 1, squadName: 'Rot', isFirstDevice: true },
          { disciplineId: 2, round: 3, squadName: 'Blau', isFirstDevice: true },
        ],
      };
      const groups = [
        { session: 1, competitions: [], startTime: '09:00', startDate: null, squads: [{ name: 'Rot', participantCount: 1, competitions: [] }] },
        { session: 2, competitions: [], startTime: '10:00', startDate: null, squads: [{ name: 'Blau', participantCount: 1, competitions: [] }] },
      ];
      const options = {
        eventId: '1', totalRounds: 4, matrixData, baseStartTime: '09:00',
        columns: [
          { kind: 'discipline' as const, id: 1, name: 'Boden', shortName: 'BO' },
          { kind: 'discipline' as const, id: 2, name: 'Reck', shortName: 'RE' },
        ],
        sessionGroups: groups,
        timeSettings: { exerciseDurationMinutes: 30, rotationIntervalMinutes: 20, breakBetweenDevicesMinutes: 0, warmupDurationMinutes: 0 },
        t,
      };
      await printScheduleMatrixPdf(options);
      expect(mocks.autoTable).toHaveBeenCalledTimes(2);
      expect(mocks.autoTable.mock.calls[0][1].head).toEqual([[{ content: 'timePlanning.matrix.time', rowSpan: 2 }, { content: 'BO', colSpan: 1 }], ['timePlanning.laneLabel 1']]);
      expect(mocks.autoTable.mock.calls[0][1].body).toEqual([['09:00', { ...redCell, content: 'Rot\nWK A' }], ['09:30', '']]);
      expect(mocks.autoTable.mock.calls[1][1].head).toEqual([[{ content: 'timePlanning.matrix.time', rowSpan: 2 }, { content: 'RE', colSpan: 1 }], ['timePlanning.laneLabel 2']]);
      expect(mocks.autoTable.mock.calls[1][1].body).toEqual([['10:00', { ...blueCell, content: 'Blau\nWK B' }], ['10:30', '']]);
      expect(mocks.autoTable.mock.calls[1][1].horizontalPageBreak).toBe(true);
      expect(mocks.setup).toHaveBeenCalledTimes(1);
      expect(mocks.setup.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.autoTable.mock.invocationCallOrder[1]);
      vi.clearAllMocks();
      await printScheduleMatrixPdf({ ...options, selectedSession: '2' });
      expect(mocks.autoTable).toHaveBeenCalledTimes(1);
      expect(mocks.autoTable.mock.calls[0][1].head).toEqual([[{ content: 'timePlanning.matrix.time', rowSpan: 2 }, { content: 'RE', colSpan: 1 }], ['timePlanning.laneLabel 2']]);
      expect(mocks.autoTable.mock.calls[0][1].body).toEqual([['10:00', { ...blueCell, content: 'Blau\nWK B' }], ['10:30', '']]);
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
      width: 48, height: 34, marginTop: 10, marginBottom: 10, marginLeft: 10, marginRight: 10, gapX: 0, gapY: 0, offsetX: 0, offsetY: 0, sortBy: 'squad', showBorders: false,
    });
    expect(mocks.doc.setFillColor).toHaveBeenCalledWith(255, 0, 0);
    expect(mocks.doc.rect).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), expect.any(Number), expect.any(Number), 'F');
    expect(mocks.doc.setTextColor).toHaveBeenCalledWith(255, 255, 255);
    expect(mocks.doc.setTextColor).toHaveBeenLastCalledWith(0, 0, 0);
  });

  it('uses the same measured positions for the test page and participant labels across pages', () => {
    const participants = Array.from({ length: 4 }, (_, index) => ({
      id: index + 1, firstname: 'A', lastname: String(index), club: 'Club',
      squad_name: '', assignedCompetitions: [], startNumber: null,
    })) as Participant[];
    const { result } = renderHook(() => useLabelPrinting({ participants, competitions: [], eventId: '1' }));
    const config = {
      rows: 2, columns: 2, width: 50, height: 20,
      marginTop: 10, marginBottom: 10, marginLeft: 10, marginRight: 10,
      gapX: 3, gapY: 4, offsetX: 1, offsetY: 2,
      startRow: 1, startColumn: 2, sortBy: 'squad' as const, showBorders: true,
    };
    result.current.generateLabelTestPDF(config);
    expect(mocks.doc.rect.mock.calls).toEqual([
      [11, 12, 50, 20], [64, 12, 50, 20], [11, 36, 50, 20], [64, 36, 50, 20],
    ]);
    vi.clearAllMocks();
    result.current.generateLabelsPDF(config);
    expect(mocks.doc.rect.mock.calls).toEqual([
      [64, 12, 50, 20], [11, 36, 50, 20], [64, 36, 50, 20], [11, 12, 50, 20],
    ]);
    expect(mocks.doc.addPage).toHaveBeenCalledTimes(1);
  });

  it('fits a long squad name on the label instead of overflowing its edge', () => {
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => {});
    const name = 'Lange Riege '.repeat(8);
    mocks.doc.getTextWidth.mockImplementation((text: string) => text.length > 25 ? 500 : 5);
    const participants = [{
      id: 1, firstname: 'Anna', lastname: 'A', club: 'Verein',
      squad_name: name, assignedCompetitions: [], startNumber: null,
    }] as Participant[];
    const { result } = renderHook(() => useLabelPrinting({
      participants, competitions: [], eventId: '1', squads: [{ ...red, name: name.trim() }],
    }));
    result.current.generateLabelsPDF({
      rows: 16, columns: 4, startRow: 1, startColumn: 1,
      width: 48, height: 17, marginTop: 10, marginBottom: 10, marginLeft: 10, marginRight: 10, gapX: 0, gapY: 0, offsetX: 0, offsetY: 0, sortBy: 'squad', showBorders: false,
    });
    expect(mocks.doc.setFontSize).toHaveBeenCalledWith(4);
    expect(mocks.doc.text).toHaveBeenCalledWith(`${name.trim().slice(0, 22)}...`, expect.any(Number), expect.any(Number));
    expect(alert).toHaveBeenCalledOnce();
    alert.mockRestore();
    mocks.doc.getTextWidth.mockReturnValue(5);
  });
});
