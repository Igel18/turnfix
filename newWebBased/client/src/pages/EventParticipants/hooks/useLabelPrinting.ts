/**
 * Label Printing Hook
 * Point 131: Extracted from EventParticipants for SoC
 * 
 * Handles PDF generation for participant labels with configurable layout
 */

import jsPDF from 'jspdf';
import { useTranslation } from 'react-i18next';
import { pdfColors, pdfFonts } from '@/utils/pdfStyles';
import type { Participant } from '../EventParticipants.types';
import type { LabelConfig } from '../components/LabelConfigModal';
import type { EventSquad } from '@/hooks/useEventSquads';
import { getPdfSquadColors } from '@/utils/pdfSquadColors';
import type { LabelDesignLayout, LabelFieldType } from '../labelDesign';

interface UseLabelPrintingProps {
  participants: Participant[];
  competitions: Array<{ id: number; name: string; number?: string }>;
  eventId: string;
  squads?: EventSquad[];
}

/**
 * Calculates the number of label positions to skip at the start of the first page.
 * @param startRow - 1-based start row
 * @param startColumn - 1-based start column
 * @param columns - total columns per page
 */
export function calcLabelStartOffset(startRow: number, startColumn: number, columns: number): number {
  return (startRow - 1) * columns + (startColumn - 1);
}

/**
 * Calculates how many pages are needed to print `participantCount` labels given the config.
 * @param participantCount - number of labels to print
 * @param config - label layout config
 */
export function calcLabelPagesNeeded(
  participantCount: number,
  config: Pick<LabelConfig, 'rows' | 'columns' | 'startRow' | 'startColumn'>
): number {
  if (participantCount <= 0) return 0;
  const labelsPerPage = config.rows * config.columns;
  const skipped = calcLabelStartOffset(config.startRow, config.startColumn, config.columns);
  const availableOnFirstPage = labelsPerPage - skipped;
  if (availableOnFirstPage >= participantCount) return 1;
  return 1 + Math.ceil((participantCount - availableOnFirstPage) / labelsPerPage);
}

/**
 * Resolves and normalizes squad label for printing.
 * Handles mixed payloads (squad_name vs squadName) and whitespace-only values.
 */
export function getParticipantSquadLabel(participant: Participant): string {
  const anyParticipant = participant as Participant & {
    squadName?: string | null;
  };

  const rawSquad = anyParticipant.squad_name ?? anyParticipant.squadName ?? '';
  return String(rawSquad).trim();
}

/**
 * Sorts participants by: 1. Squad name, 2. Club name.
 */
export function sortParticipantsForLabels(participants: Participant[], sortBy: 'squad' | 'club' = 'squad'): Participant[] {
  return [...participants].sort((a, b) => {
    const squadA = getParticipantSquadLabel(a).toLowerCase();
    const squadB = getParticipantSquadLabel(b).toLowerCase();
    const squadOrder = squadA.localeCompare(squadB, 'de');
    const clubOrder = (a.club || '').toLowerCase().localeCompare((b.club || '').toLowerCase(), 'de');
    return sortBy === 'club' ? clubOrder || squadOrder : squadOrder || clubOrder;
  });
}

export function getLabelPosition(config: LabelConfig, row: number, column: number) {
  return {
    x: config.marginLeft + config.offsetX + column * (config.width + config.gapX),
    y: config.marginTop + config.offsetY + row * (config.height + config.gapY),
  };
}

export function drawDesignedLabel(
  doc: jsPDF, layout: LabelDesignLayout, bounds: { x: number; y: number; width: number; height: number },
  values: Record<LabelFieldType, string>, squad?: EventSquad,
): boolean {
  let hasSmallText = false;
  for (const field of layout.fields) {
    let text = field.type === 'text' ? field.text : values[field.type];
    if (!text) continue;
    const x = bounds.x + field.x * bounds.width;
    const y = bounds.y + field.y * bounds.height;
    const width = field.width * bounds.width;
    const height = field.height * bounds.height;
    if (height * 72 / 25.4 * 0.8 < 4) {
      hasSmallText = true;
      continue;
    }
    const colors = field.type === 'squad' ? getPdfSquadColors(squad) : null;
    if (colors?.fillColor) {
      doc.setFillColor(...colors.fillColor);
      doc.rect(x, y, width, height, 'F');
    }
    const [red, green, blue] = colors?.textColor ?? pdfColors.text.primary;
    doc.setTextColor(red, green, blue);
    doc.setFont(field.bold ? pdfFonts.tableHeader.family : pdfFonts.tableBody.family, field.bold ? 'bold' : 'normal');
    let fontSize = Math.min(field.fontSize, height * 72 / 25.4 * 0.8);
    doc.setFontSize(fontSize);
    const measuredWidth = doc.getTextWidth(text);
    if (measuredWidth > width) fontSize *= width / measuredWidth;
    if (fontSize < 6) hasSmallText = true;
    doc.setFontSize(Math.max(fontSize, 4));
    if (doc.getTextWidth(text) > width) {
      const characters = Array.from(text);
      while (characters.length > 0 && doc.getTextWidth(`${characters.join('')}...`) > width) characters.pop();
      text = doc.getTextWidth('...') <= width ? `${characters.join('')}...` : '';
      hasSmallText = true;
    }
    if (text) {
      const textX = field.align === 'center' ? x + width / 2 : field.align === 'right' ? x + width : x;
      doc.text(text, textX, y + height * 0.78, { align: field.align });
    }
  }
  return hasSmallText;
}

export function useLabelPrinting({ participants, competitions, eventId, squads = [] }: UseLabelPrintingProps) {
  const { t } = useTranslation();
  const generateLabelTestPDF = (config: LabelConfig) => {
    const doc = new jsPDF('p', 'mm', 'a4');
    doc.setFontSize(6);
    doc.setLineWidth(0.1);
    for (let row = 0; row < config.rows; row++) {
      for (let column = 0; column < config.columns; column++) {
        const { x, y } = getLabelPosition(config, row, column);
        doc.rect(x, y, config.width, config.height);
        doc.text(`${row + 1}/${column + 1}`, x + 1, y + 3);
      }
    }
    doc.save(`label-test-${eventId}.pdf`);
  };

  const generateLabelsPDF = (config: LabelConfig) => {
    const doc = new jsPDF('p', 'mm', 'a4');

    const labelWidth = config.width;
    const labelHeight = config.height;

    let currentRow = 0;
    let currentCol = 0;
    let hasSmallText = false;

    // Apply start offset for 48c: skip already-used label positions on first page
    const startOffset = calcLabelStartOffset(config.startRow, config.startColumn, config.columns);
    if (startOffset > 0) {
      for (let i = 0; i < startOffset; i++) {
        currentCol++;
        if (currentCol >= config.columns) {
          currentCol = 0;
          currentRow++;
          if (currentRow >= config.rows) {
            currentRow = 0;
          }
        }
      }
    }

    // Sort participants by squad, then club.
    const sortedParticipants = sortParticipantsForLabels(participants, config.sortBy);

    const participantsWithoutSquad = sortedParticipants.filter((p) => getParticipantSquadLabel(p) === '');
    if (participantsWithoutSquad.length > 0) {
      const preview = participantsWithoutSquad
        .slice(0, 5)
        .map((p) => `${p.firstname} ${p.lastname}`)
        .join(', ');
      console.warn(
        `[LabelPrint] ${participantsWithoutSquad.length} Teilnehmende ohne Riege. Beispiele: ${preview}`
      );
    }

    sortedParticipants.forEach((participant, index) => {
      // Check if we need a new page
      if (index > 0 && currentRow === 0 && currentCol === 0) {
        doc.addPage();
      }

      // Calculate position
      const { x, y } = getLabelPosition(config, currentRow, currentCol);

      // Draw border if enabled
      if (config.showBorders) {
        doc.setDrawColor(...pdfColors.line.light);
        doc.setLineWidth(0.1);
        doc.rect(x, y, labelWidth, labelHeight);
      }

      // Add participant information
      const name = `${participant.firstname} ${participant.lastname}`;
      const club = participant.club;
      const startNumber = participant.startNumber ? `#${participant.startNumber}` : '';

      // Get competition names for this participant
      const participantCompetitions = competitions
        .filter((comp) => participant.assignedCompetitions.includes(comp.id))
        .map((comp) => (comp.number ? `${comp.number} ${comp.name}` : comp.name))
        .join(', ');

      // Get squad information
      const squadInfo = getParticipantSquadLabel(participant);

      if (config.design?.layout.mode === 'free') {
        const values: Record<LabelFieldType, string> = {
          nameAndNumber: `${name}${startNumber ? ` ${startNumber}` : ''}`,
          name, startNumber, club, competition: participantCompetitions, squad: squadInfo, text: '',
        };
        hasSmallText = drawDesignedLabel(doc, config.design.layout,
          { x, y, width: labelWidth, height: labelHeight }, values,
          squads.find(squad => squad.name === squadInfo)) || hasSmallText;
      } else {
      const lines = [
        { text: `${name}${startNumber ? ` ${startNumber}` : ''}`, size: 10, bold: true, squad: false },
        { text: club, size: 8, bold: false, squad: false },
        { text: participantCompetitions, size: 7, bold: false, squad: false },
        { text: squadInfo, size: 7, bold: false, squad: true },
      ].filter(line => line.text);
      const lineHeight = (labelHeight - 2) / lines.length;
      const textWidth = labelWidth - 4;
      lines.forEach((line, lineIndex) => {
        const lineTop = y + 1 + lineIndex * lineHeight;
        const colors = line.squad ? getPdfSquadColors(squads.find(squad => squad.name === squadInfo)) : null;
        if (colors?.fillColor) {
          doc.setFillColor(...colors.fillColor);
          doc.rect(x + 2, lineTop, textWidth, lineHeight, 'F');
        }
        const [red, green, blue] = colors?.textColor ?? pdfColors.text.primary;
        doc.setTextColor(red, green, blue);
        doc.setFont(line.bold ? pdfFonts.tableHeader.family : pdfFonts.tableBody.family, line.bold ? 'bold' : 'normal');
        let fontSize = Math.min(line.size, lineHeight * 72 / 25.4 * 0.8);
        doc.setFontSize(fontSize);
        const measuredWidth = doc.getTextWidth(line.text);
        if (measuredWidth > textWidth) fontSize *= textWidth / measuredWidth;
        if (fontSize < 6) hasSmallText = true;
        doc.setFontSize(Math.max(fontSize, 4));
        let text = line.text;
        if (doc.getTextWidth(text) > textWidth) {
          const characters = Array.from(text);
          while (characters.length > 0 && doc.getTextWidth(`${characters.join('')}...`) > textWidth) characters.pop();
          text = `${characters.join('')}...`;
          hasSmallText = true;
        }
        doc.text(text, x + 2, lineTop + lineHeight * 0.78);
      });
      }

      // Move to next position
      currentCol++;
      if (currentCol >= config.columns) {
        currentCol = 0;
        currentRow++;
        if (currentRow >= config.rows) {
          currentRow = 0;
        }
      }
    });

    // Generate filename with timestamp
    const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
    const filename = `participant-labels-${eventId}-${timestamp}.pdf`;

    doc.save(filename);
    if (hasSmallText) alert(t('eventParticipants.labelTextTooSmall'));
  };

  return {
    generateLabelsPDF,
    generateLabelTestPDF,
  };
}
