import type { TFunction } from 'i18next';
import type { MatrixData, SessionGroup, TimeSettings } from './TimePlanning.types';
import { buildMatrixRoundRows, filterRoundRowsBySession, getAvailableSessions, getDisciplineLanes, getLaneCellSquads, getSessionVisibleColumns, getUnresolvedMatrixAssignments } from './scheduleMatrixUtils';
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
  const allRows = buildMatrixRoundRows(totalRounds, sessionGroups ?? [], timeSettings, baseStartTime,
    matrixData?.assignments, matrixData?.laneMemberships);
  if (matrixData && getUnresolvedMatrixAssignments(matrixData, allRows,
    getAvailableSessions(sessionGroups, matrixData.sessionDisciplineIds)).length) {
    window.alert(t('timePlanning.matrix.unassignedExportError'));
    return;
  }
  try {
    const { default: jsPDF } = await import('jspdf');
    const { setupPDFWithHeaderFooter, getContentArea, getUnifiedTableStyles } = await import('@/utils/pdfUtils');
    const { default: autoTable } = await import('jspdf-autotable');
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const contentArea = getContentArea(doc.internal.pageSize.width, doc.internal.pageSize.height);

    const rows = filterRoundRowsBySession(
      allRows,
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
      const sessions = getAvailableSessions(sessionGroups, matrixData?.sessionDisciplineIds);
      const sessionNumber = selectedSession ? Number(selectedSession)
        : section.sessionInfo?.session ?? (sessions.length === 1 ? sessions[0] : null);
      const visibleColumns = getSessionVisibleColumns(columns, matrixData?.sessionDisciplineIds, sessionNumber)
        .filter(column => column.kind !== 'pause' || !section.sessionInfo);
      const lanesFor = (id: number) => getDisciplineLanes(matrixData?.sessionLaneDisciplineIds, sessionNumber, id);
      const head = [
        [
          { content: t('timePlanning.matrix.time'), rowSpan: 2 },
          ...visibleColumns.map(column => column.kind === 'pause'
            ? { content: column.label, rowSpan: 2 }
            : { content: column.shortName || column.name, colSpan: Math.max(lanesFor(column.id).length, 1) }),
        ],
        visibleColumns.flatMap(column => {
          if (column.kind === 'pause') return [];
          const lanes = lanesFor(column.id);
          return lanes.length ? lanes.map(lane => `${t('timePlanning.laneLabel')} ${lane}`) : [t('timePlanning.matrix.noLane')];
        }),
      ];
      const body = section.rows.map(row => [
        row.roundTime,
        ...visibleColumns.flatMap(column => {
          if (column.kind === 'pause') return [''];
          const lanes = lanesFor(column.id);
          if (!lanes.length || sessionNumber === null || !matrixData) return [''];
          return lanes.map(lane => {
            const names = getLaneCellSquads(matrixData.assignments, matrixData.laneMemberships ?? [],
              sessionNumber, lane, column.id, row.round);
            const competitions = Array.from(new Set((matrixData.laneMemberships ?? [])
              .filter(member => member.session === sessionNumber && member.lane === lane &&
                member.disciplineId === column.id && names.includes(member.squadName))
              .map(member => member.competitionName)));
            const content = [...names, ...competitions].join('\n');
            return pdfSquadCell(content, names.length === 1
              ? matrixData.squadStyles?.find(squad => squad.name === names[0]) : undefined);
          });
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