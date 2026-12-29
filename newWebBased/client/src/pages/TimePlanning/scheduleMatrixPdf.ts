import type { TFunction } from 'i18next';
import type { MatrixData, SessionGroup, TimeSettings } from './TimePlanning.types';
import { buildDisciplineLaneMap, buildRoundTimeMap, calculateRoundTime, filterRoundRowsBySession, getSessionForTime, getSessionVisibleColumns } from './scheduleMatrixUtils';
import type { AnyColumn } from './matrixColumnHelpers';
import { pdfSquadCell } from '@/utils/pdfSquadColors';

interface ScheduleMatrixPdfOptions {
  eventId: string;
  totalRounds: number;
  columns: AnyColumn[];
  matrixData: MatrixData | null;
  baseStartTime: string | null;
  timeSettings: TimeSettings;
  selectedEvent?: Record<string, unknown> | null;
  sessionGroups?: SessionGroup[];
  selectedSession?: string;
  t: TFunction;
}

export async function printScheduleMatrixPdf({
  eventId,
  totalRounds,
  columns,
  matrixData,
  baseStartTime,
  timeSettings,
  selectedEvent,
  sessionGroups,
  selectedSession = '',
  t,
}: ScheduleMatrixPdfOptions): Promise<void> {
  try {
    const { default: jsPDF } = await import('jspdf');
    const { setupPDFWithHeaderFooter, getContentArea, getUnifiedTableStyles } = await import('@/utils/pdfUtils');
    const { default: autoTable } = await import('jspdf-autotable');
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const contentArea = getContentArea(doc.internal.pageSize.width, doc.internal.pageSize.height);

    const startTime = baseStartTime || '09:00';
    const interval = timeSettings.rotationIntervalMinutes;
    const roundTimeMap = buildRoundTimeMap(
      totalRounds,
      sessionGroups ?? [],
      timeSettings.exerciseDurationMinutes,
      interval,
    );
    const getRoundTime = (round: number) =>
      roundTimeMap.get(round) ?? calculateRoundTime(startTime, round, interval);
    const rows = filterRoundRowsBySession(
      Array.from({ length: totalRounds }, (_, index) => {
        const round = index + 1;
        const roundTime = getRoundTime(round);
        return { round, roundTime, sessionInfo: getSessionForTime(roundTime, sessionGroups ?? []) };
      }),
      selectedSession,
    );
    const sections: Array<{ sessionInfo: (typeof rows)[number]['sessionInfo']; rows: typeof rows }> = [];
    for (const row of rows) {
      const last = sections[sections.length - 1];
      if (last && last.sessionInfo?.session === row.sessionInfo?.session) last.rows.push(row);
      else sections.push({ sessionInfo: row.sessionInfo, rows: [row] });
    }

    if (sections.length === 0) doc.text(t('timePlanning.noData'), 14, contentArea.startY + 5);
    sections.forEach((section, index) => {
      if (index > 0) doc.addPage();
      const sessionNumber = selectedSession ? Number(selectedSession) : section.sessionInfo?.session ?? null;
      const visibleColumns = getSessionVisibleColumns(columns, matrixData?.sessionDisciplineIds, sessionNumber)
        .filter(column => column.kind !== 'pause' || !section.sessionInfo);
      const laneMap = buildDisciplineLaneMap(matrixData?.sessionLaneDisciplineIds, sessionNumber);
      const head = [[t('timePlanning.matrix.time'), ...visibleColumns.map(column => {
        if (column.kind === 'pause') return column.label;
        const lanes = laneMap.get(column.id);
        return [
          lanes?.length ? `${t('timePlanning.laneLabel')} ${lanes.join('/')}` : '',
          column.shortName || column.name,
          column.shortName && column.name !== column.shortName ? column.name : '',
        ].filter(Boolean).join('\n');
      })]];
      const body = section.rows.map(row => [
        row.roundTime,
        ...visibleColumns.map(column => {
          if (column.kind === 'pause') return '';
          const name = matrixData?.assignments.find(assignment =>
            assignment.disciplineId === column.id && assignment.round === row.round,
          )?.squadName || '';
          return pdfSquadCell(name, matrixData?.squadStyles?.find(squad => squad.name === name));
        }),
      ]);
      if (section.sessionInfo) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(`${t('timePlanning.round')} ${section.sessionInfo.session}  |  ${t('timePlanning.startTime')}: ${section.sessionInfo.startTime}`, 14, contentArea.startY + 5);
      }
      autoTable(doc, {
        ...getUnifiedTableStyles(),
        startY: contentArea.startY + (section.sessionInfo ? 9 : 0),
        head,
        body,
        horizontalPageBreak: true,
        horizontalPageBreakRepeat: 0,
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 22 } },
        margin: { top: contentArea.startY, bottom: 25, left: 14, right: 14 },
      });
    });
    setupPDFWithHeaderFooter(doc, selectedEvent as any, t('timePlanning.matrix.printTitle'));
    doc.save(`zeitplan-tabelle-${eventId}.pdf`);
  } catch (error) {
    console.error('[ScheduleMatrixView] PDF print failed', error);
    window.alert(t('timePlanning.matrix.exportError'));
  }
}