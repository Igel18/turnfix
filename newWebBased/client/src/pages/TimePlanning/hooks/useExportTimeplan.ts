/**
 * useExportTimeplan hook
 * Point 124: Separation of Concerns
 *
 * Encapsulates the PDF export logic for the time planning page.
 */

import { useCallback } from 'react';
import { TFunction } from 'i18next';
import type { SessionGroup, Squad } from '../TimePlanning.types';
import type { EventSquad } from '@/hooks/useEventSquads';
import { pdfSquadCell } from '@/utils/pdfSquadColors';

interface UseExportTimeplanProps {
  selectedEvent: any;
  eventId: string | null | undefined;
  sessionGroups: SessionGroup[];
  squads: Squad[];
  squadColors: EventSquad[];
  squadColorsLoading?: boolean;
  squadColorsError?: boolean;
  t: TFunction;
}

export function useExportTimeplan({
  selectedEvent,
  eventId,
  sessionGroups,
  squads,
  squadColors,
  squadColorsLoading,
  squadColorsError,
  t,
}: UseExportTimeplanProps) {
  const exportTimeplan = useCallback(async () => {
    if (!selectedEvent || !eventId) {
      alert(t('timePlanning.selectEventFirst'));
      return;
    }
    if (squadColorsLoading || squadColorsError) {
      alert(t(squadColorsError ? 'eventParticipants.editParticipant.squadsError' : 'eventParticipants.editParticipant.loadingSquads'));
      return;
    }

    try {
      const { default: jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');
      const { setupPDFWithHeaderFooter, addPDFHeaderFooter, getUnifiedTableStyles } = await import('../../../utils/pdfUtils');

      const doc = new jsPDF('landscape', 'mm', 'a4');
      setupPDFWithHeaderFooter(doc, selectedEvent, t('timePlanning.title'));

      let startY = 40;

      sessionGroups.forEach(sessionGroup => {
        if (startY > 160) {
          doc.addPage();
          startY = 20;
        }

        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text(
          `${t('timePlanning.round')} ${sessionGroup.session}` +
            (sessionGroup.startTime ? ` - ${t('timePlanning.startTime')}: ${sessionGroup.startTime}` : ''),
          14,
          startY
        );
        startY += 8;

        const tableData = sessionGroup.competitions.flatMap(comp => {
          const compSquads = squads.filter(
            s => s.competitionIds?.includes(comp.id)
          );
          const participantCount = compSquads.reduce((sum, s) => sum + (s.participantCount || 0), 0);
          const coloredCells = compSquads.map(squad =>
            pdfSquadCell(squad.name, squadColors.find(color => color.name === squad.name)),
          );
          const squadCells = coloredCells.some(cell => typeof cell !== 'string')
            ? coloredCells
            : [compSquads.map(squad => squad.name).join(', ') || '-'];
          return squadCells.map((squadCell, index) => [
            index === 0 ? comp.number || '-' : '',
            index === 0 ? comp.name : '',
            index === 0 ? comp.int_bahn?.toString() || '-' : '',
            squadCell,
            index === 0 ? participantCount.toString() : '',
            index === 0 ? comp.warmupTime || '-' : '',
            index === 0 ? comp.startTime || '-' : '',
          ]);
        });

        autoTable(doc, {
          head: [[
            t('timePlanning.number'),
            t('common.competition'),
            'Bahn',
            t('timePlanning.squads'),
            t('timePlanning.participants'),
            t('timePlanning.warmupTime'),
            t('timePlanning.startTime'),
          ]],
          body: tableData,
          ...getUnifiedTableStyles(),
          startY,
          margin: { left: 14, right: 14 },
        });

        startY = (doc as any).lastAutoTable.finalY + 12;
      });

      addPDFHeaderFooter({ doc, event: selectedEvent, documentTitle: t('timePlanning.title') });
      doc.save(`zeitplan-${eventId}-${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (error) {
      console.error('Error exporting timeplan:', error);
      alert(t('common.error') + ': ' + (error as Error).message);
    }
  }, [selectedEvent, eventId, sessionGroups, squads, squadColors, squadColorsLoading, squadColorsError, t]);

  return { exportTimeplan };
}
