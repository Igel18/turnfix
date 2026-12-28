import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { addPDFHeaderFooter, getUnifiedTableStyles, PDF_CONFIG } from '@/utils/pdfUtils';

export interface Judge {
  id: number;
  staffId: number;
  firstName: string | null;
  lastName: string | null;
  club: string | null;
}

export interface Station {
  round: number;
  lane: number;
  disciplineId: number;
  disciplineName: string | null;
  stale: boolean;
  judges: Judge[];
}

export interface PlanningData {
  rounds: number[];
  stations: Station[];
  unassignedCompetitions: Array<{ id: number; round: number; name: string | null; number: string | null }>;
}

export const personName = (first: string | null, last: string | null) => [first, last].filter(Boolean).join(' ');

type PdfEvent = NonNullable<Parameters<typeof addPDFHeaderFooter>[0]['event']>;

export function createJudgeAssignmentsPdf(
  data: PlanningData,
  event: PdfEvent,
  t: (key: string) => string,
): jsPDF {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  let firstTable = true;

  for (const round of [...data.rounds].sort((a, b) => a - b)) {
    const stations = data.stations.filter(station => station.round === round);
    const lanes = [...new Set(stations.map(station => station.lane))].sort((a, b) => a - b);
    const laneGroups: number[][] = [];
    for (let index = 0; index < lanes.length; index += 3) laneGroups.push(lanes.slice(index, index + 3));
    if (!laneGroups.length) laneGroups.push([]);

    laneGroups.forEach((group, groupIndex) => {
      if (!firstTable) doc.addPage();
      firstTable = false;
      const groupStations = stations.filter(station => group.includes(station.lane));
      const disciplines = [...new Map(groupStations.map(station => [station.disciplineId, station])).values()]
        .sort((a, b) => (a.disciplineName ?? '').localeCompare(b.disciplineName ?? '') || a.disciplineId - b.disciplineId);
      const columnCount = Math.max(group.length, 1) + 1;
      const body: Array<Array<string | { content: string; colSpan: number; styles?: { fillColor: [number, number, number] } }>> = [];
      if (groupIndex === 0) {
        for (const competition of data.unassignedCompetitions.filter(item => item.round === round)) {
          const name = [competition.number, competition.name].filter(Boolean).join(' ') || `#${competition.id}`;
          body.push([{ content: `${t('judgeAssignments.pdf.noLane')}: ${name}`, colSpan: columnCount,
            styles: { fillColor: [255, 244, 221] } }]);
        }
      }
      for (const discipline of disciplines) {
        body.push([
          discipline.disciplineName || `${t('judgeAssignments.discipline')} ${discipline.disciplineId}`,
          ...group.map(lane => {
            const station = groupStations.find(item => item.disciplineId === discipline.disciplineId && item.lane === lane);
            if (!station) return '';
            const judges = station.judges.map(judge => {
              const name = personName(judge.firstName, judge.lastName) || `#${judge.staffId}`;
              return `${name} (${judge.club || t('judgeAssignments.noClub')})`;
            });
            return [station.stale ? t('judgeAssignments.stale') : '', ...(judges.length ? judges : [t('judgeAssignments.noJudges')])]
              .filter(Boolean).join('\n');
          }),
        ]);
      }
      if (!disciplines.length) body.push([{ content: t('judgeAssignments.noStations'), colSpan: columnCount }]);
      autoTable(doc, {
        ...getUnifiedTableStyles(),
        startY: PDF_CONFIG.margins.header + 2,
        margin: { top: PDF_CONFIG.margins.header + 2, bottom: PDF_CONFIG.margins.footer, left: 10, right: 10 },
        head: [[`${t('judgeAssignments.round')} ${round}`, ...(group.length
          ? group.map(lane => `${t('judgeAssignments.lane')} ${lane}`)
          : [t('judgeAssignments.discipline')])]],
        body,
        styles: { ...getUnifiedTableStyles().styles, cellWidth: 'auto', overflow: 'linebreak' },
        columnStyles: { 0: { cellWidth: 42, fontStyle: 'bold' } },
      });
    });
  }

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let page = 1; page <= doc.internal.getNumberOfPages(); page++) {
    doc.setPage(page);
    addPDFHeaderFooter({ doc, event, documentTitle: t('judgeAssignments.title'), pageWidth, pageHeight });
  }
  return doc;
}
