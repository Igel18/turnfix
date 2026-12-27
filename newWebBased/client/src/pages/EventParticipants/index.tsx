/**
 * Event Participants Page - Main Component
 * Point 122: Refactored with Separation of Concerns
 * 
 * This component orchestrates the participant management for events.
 * All business logic, validation, and UI components are extracted to separate files.
 */

import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Users } from 'lucide-react';
import { TagIcon } from '@heroicons/react/24/outline';
import type { ExportMenuItem } from '@/components/ui/ExportMenu';

// Context & Hooks
import { useEvent } from '@/contexts/EventContext';
import { usePagination } from '@/hooks/usePagination';
import { useFilterPanel } from '@/hooks';
import { useEventSquads } from '@/hooks/useEventSquads';
import { SquadLoadError } from '@/components/SquadLoadError';
import { useTableSort } from '@/components/SortableTableHeader';

// Local Hooks & Types
import { useParticipants, useLabelPrinting } from './hooks';
import type { Participant, EditParticipantData } from './EventParticipants.types';

// Components
import { EventManagementTemplate } from '@/components/templates/EventManagementTemplate';
import SmartPagination from '@/components/SmartPagination';
import UnifiedModal, { UnifiedConfirmModal } from '@/components/UnifiedModal';
import {
  ParticipantTable,
  ParticipantFilters,
  EditParticipantForm,
  AddParticipantModal,
  LabelConfigModal,
} from './components';

// Utilities
import { addPDFHeaderFooter, getUnifiedTableStyles, createPDFDocument } from '@/utils/pdfUtils';
import { getUnifiedParticipantHeaderLabels } from '@/utils/headerLabels';
import autoTable from 'jspdf-autotable';
import { pdfSquadCell } from '@/utils/pdfSquadColors';

/**
 * Main EventParticipants Component
 */
export default function EventParticipants() {
  const { t } = useTranslation();
  const labels = getUnifiedParticipantHeaderLabels(t);
  const [searchParams] = useSearchParams();
  const urlEventId = searchParams.get('eventId');

  // Event Context
  const { selectedEvent } = useEvent();
  const eventId = selectedEvent?.int_eventid.toString() || urlEventId;
  const { squads: eventSquads, loading: squadsLoading, error: squadsError, retry: retrySquads } = useEventSquads(eventId);

  // Data Management Hook
  const {
    allParticipants,
    competitions,
    clubs,
    removeParticipantFromEvent,
    updateParticipantStatus,
    updateParticipantDetails,
  } = useParticipants({ eventId });

  // Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [genderFilter, setGenderFilter] = useState('');
  const [competitionFilter, setCompetitionFilter] = useState('');

  const [clubFilter, setClubFilter] = useState('');
  const [ageFilter, setAgeFilter] = useState('');

  // handleResetFilters must be declared before useFilterPanel to avoid TDZ error
  const handleResetFilters = () => {
    setSearchTerm('');
    setGenderFilter('');
    setClubFilter('');
    setAgeFilter('');
    setCompetitionFilter('');
  };

  // useFilterPanel: auto-show when active, reset on close
  const isAnyFilterActive =
    searchTerm !== '' || genderFilter !== '' || clubFilter !== '' ||
    ageFilter !== '' || competitionFilter !== '';
  const { showFilters, toggleFilters } = useFilterPanel(isAnyFilterActive, handleResetFilters);

  // Pre-fill search from ?prefillSearch= URL param (set by EventSearchPalette navigation).
  // useFilterPanel auto-shows the panel when isAnyFilterActive becomes true.
  useEffect(() => {
    const prefill = searchParams.get('prefillSearch');
    if (prefill) {
      setSearchTerm(prefill);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // UI States
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showLabelModal, setShowLabelModal] = useState(false);
  const [pendingDeleteParticipantId, setPendingDeleteParticipantId] = useState<number | null>(null);

  // Pagination Hook
  const pagination = usePagination({
    itemsPerPage: 50,
    resetDependencies: [searchTerm, genderFilter, clubFilter, ageFilter, competitionFilter],
  });

  // Sorting Hook
  const { sortKey, sortDirection, handleSort, sortData } = useTableSort('lastname', 'asc');

  // Filter participants
  const filteredParticipants = useMemo(() => {
    let filtered = allParticipants.filter((p) => p.isInEvent);

    // Search filter
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (p) =>
          p.firstname.toLowerCase().includes(term) ||
          p.lastname.toLowerCase().includes(term) ||
          `${p.firstname} ${p.lastname}`.toLowerCase().includes(term) ||
          p.club.toLowerCase().includes(term)
      );
    }

    // Gender filter
    if (genderFilter) {
      filtered = filtered.filter((p) => p.gender === genderFilter);
    }

    // Club filter
    if (clubFilter) {
      filtered = filtered.filter((p) => p.club === clubFilter);
    }

    // Age filter
    if (ageFilter) {
      const [min, max] = ageFilter.split('-').map((v) => (v === '+' ? 999 : parseInt(v)));
      filtered = filtered.filter((p) => p.age >= min && (max ? p.age <= max : true));
    }

    // Competition filter: show only participants assigned to this competition
    if (competitionFilter) {
      const compId = parseInt(competitionFilter);
      filtered = filtered.filter((p) => p.assignedCompetitions.includes(compId));
    }

    return filtered;
  }, [allParticipants, searchTerm, genderFilter, clubFilter, ageFilter, competitionFilter]);

  // Sort and paginate
  const sortedParticipants = sortData(filteredParticipants);
  const totalParticipants = sortedParticipants.length;
  const totalPages = Math.ceil(totalParticipants / pagination.itemsPerPage);
  const startIndex = (pagination.currentPage - 1) * pagination.itemsPerPage;
  const endIndex = startIndex + pagination.itemsPerPage;
  const paginatedParticipants = sortedParticipants.slice(startIndex, endIndex);

  // Label Printing Hook
  const { generateLabelsPDF, generateLabelTestPDF } = useLabelPrinting({
    participants: filteredParticipants,
    competitions,
    eventId: eventId || '',
    squads: eventSquads,
  });

  // Handlers
  const handleEditParticipant = (participant: Participant) => {
    setSelectedParticipant(participant);
    setShowEditModal(true);
  };

  const handleSaveParticipant = async (data: EditParticipantData) => {
    if (!selectedParticipant) return;

    await updateParticipantDetails(selectedParticipant.id, data);
    setShowEditModal(false);
    setSelectedParticipant(null);
  };

  const handleDeleteParticipant = (participantId: number) => {
    setPendingDeleteParticipantId(participantId);
  };

  const executeDeleteParticipant = async (participantId: number) => {
    await removeParticipantFromEvent(participantId);
  };

  // PDF Export: Participants List (landscape for wider tables)
  const exportParticipantsListPDF = () => {
    if (!selectedEvent) return;
    if (squadsLoading || squadsError) {
      alert(t(squadsError ? 'eventParticipants.editParticipant.squadsError' : 'eventParticipants.editParticipant.loadingSquads'));
      return;
    }

    const { doc } = createPDFDocument('landscape');
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // Build a lookup map: competition ID → "Name (Nr. X)"
    const competitionLabel = (ids: number[]): string => {
      if (!ids || ids.length === 0) return '-';
      return ids
        .map((id) => {
          const comp = competitions.find((c) => c.id === id);
          if (!comp) return '';
          return comp.number ? `${comp.name} (Nr. ${comp.number})` : comp.name;
        })
        .filter(Boolean)
        .join(', ') || '-';
    };

    const tableData = sortedParticipants.map((p) => [
      `${p.firstname} ${p.lastname}`,
      p.startNumber?.toString() || '-',
      p.club,
      p.age.toString(),
      t(`common.gender.${p.gender}`),
      competitionLabel(p.assignedCompetitions),
      pdfSquadCell(p.squad_name || '-', eventSquads.find(squad => squad.name === p.squad_name)),
      p.startet_nicht ? t('eventParticipants.status.notStarting') : t('eventParticipants.status.active'),
    ]);

    autoTable(doc, {
      head: [
        [
          labels.name,
          labels.startNumber,
          labels.club,
          labels.age,
          labels.gender,
          t('eventParticipants.table.competitions'),
          labels.squad,
          labels.status,
        ],
      ],
      body: tableData,
      ...getUnifiedTableStyles(),
      startY: 40,
    });

    // Add header/footer to ALL pages AFTER table generation
    // so that getNumberOfPages() returns the correct final total
    const totalPages = (doc as any).internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      addPDFHeaderFooter({ doc, event: selectedEvent, documentTitle: t('eventParticipants.pageTitle'), pageWidth, pageHeight });
    }

    doc.save(`participants-${eventId}-${new Date().toISOString().split('T')[0]}.pdf`);
  };

  // CSV Export Function
  const exportParticipantsCSV = () => {
    if (!selectedEvent || filteredParticipants.length === 0) {
      alert(t('eventParticipants.messages.noParticipantsToExport'));
      return;
    }

    // CSV Header
    const headers = [
      labels.name,
      labels.startNumber,
      labels.club,
      labels.age,
      labels.gender,
      labels.squad,
      labels.status,
    ].join(',');

    // CSV Rows
    const rows = filteredParticipants.map((p) => [
      `"${p.firstname} ${p.lastname}"`,
      p.startNumber || '',
      `"${p.club}"`,
      p.age,
      t(`common.gender.${p.gender}`),
      `"${p.squad_name || '-'}"`,
      p.startet_nicht ? t('eventParticipants.status.notStarting') : t('eventParticipants.status.active'),
    ].join(','));

    // Combine headers and rows
    const csvContent = [headers, ...rows].join('\n');

    // Create download link
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `participants-${eventId}-${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Handlers for modals
  const handleParticipantAdded = () => {
    // Reload participants after adding new one
    window.location.reload();
  };

  // Render
  const labelExportItems: ExportMenuItem[] =
    filteredParticipants.length > 0
      ? [{ key: 'labels', label: t('eventParticipants.actions.printLabels'), icon: TagIcon, onClick: () => setShowLabelModal(true) }]
      : [];

  return (
    <EventManagementTemplate
      title={t('eventParticipants.pageTitle')}
      subtitle={t('eventParticipants.subtitle')}
      icon={Users}
      showFilters={showFilters}
      onToggleFilters={toggleFilters}
      filterSection={
        <ParticipantFilters
          participants={allParticipants}
          competitions={competitions}
          searchTerm={searchTerm}
          genderFilter={genderFilter}
          clubFilter={clubFilter}
          ageFilter={ageFilter}
          competitionFilter={competitionFilter}
          onSearchChange={setSearchTerm}
          onGenderChange={setGenderFilter}
          onClubChange={setClubFilter}
          onAgeChange={setAgeFilter}
          onCompetitionChange={setCompetitionFilter}
          onReset={handleResetFilters}
        />
      }
      showExportPDF={filteredParticipants.length > 0}
      onExportPDF={exportParticipantsListPDF}
      showExportCSV={filteredParticipants.length > 0}
      onExportCSV={exportParticipantsCSV}
      exportExtras={labelExportItems}
      showAddButton={true}
      addButtonText={t('eventParticipants.addParticipant')}
      onAdd={() => setShowAddModal(true)}
      customActions={undefined}
      viewStorageKey="eventParticipants-view"
      showViewToggle={true}
    >
      {() => (
        <div className="p-6">
          {squadsError && <SquadLoadError onRetry={retrySquads} />}
          <div className="space-y-6">
            {/* Participants Section */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  {t('eventParticipants.title')} ({totalParticipants})
                  {totalPages > 1 && (
                    <span className="text-sm font-normal text-gray-600 ml-2">
                      {t('eventParticipants.pagination.showing')} {startIndex + 1}-
                      {Math.min(endIndex, totalParticipants)} {t('common.of')} {totalParticipants} (
                      {t('eventParticipants.pagination.page')} {pagination.currentPage}{' '}
                      {t('common.of')} {totalPages})
                    </span>
                  )}
                </h3>
              </div>

              <div className="bg-white rounded-lg border">
                <div className="overflow-y-auto">
                  {filteredParticipants.length === 0 ? (
                    <div className="text-center py-12 text-gray-500">
                      <Users className="mx-auto h-12 w-12 mb-4" />
                      <p className="text-lg font-medium mb-2">
                        {t('eventParticipants.empty.title')}
                      </p>
                      <p className="text-sm">{t('eventParticipants.empty.subtitle')}</p>
                    </div>
                  ) : (
                    <ParticipantTable
                      participants={paginatedParticipants}
                      squads={eventSquads}
                      competitions={competitions}
                      sortKey={sortKey || 'lastname'}
                      sortDirection={sortDirection}
                      onSort={handleSort}
                      onEdit={handleEditParticipant}
                      onDelete={handleDeleteParticipant}
                      onToggleStatus={updateParticipantStatus}
                    />
                  )}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <SmartPagination
                    currentPage={pagination.currentPage}
                    totalPages={totalPages}
                    onPageChange={pagination.setCurrentPage}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Edit Participant Modal */}
          {showEditModal && selectedParticipant && (
            <UnifiedModal
              isOpen={showEditModal}
              onClose={() => {
                setShowEditModal(false);
                setSelectedParticipant(null);
              }}
              title={t('eventParticipants.editParticipant.title')}
              size="xl"
              showFooter={false}
            >
              <EditParticipantForm
                participant={selectedParticipant}
                eventId={eventId || ''}
                clubs={clubs}
                competitions={competitions}
                onSave={handleSaveParticipant}
                onCancel={() => {
                  setShowEditModal(false);
                  setSelectedParticipant(null);
                }}
              />
            </UnifiedModal>
          )}

          {/* Add Participant Modal - Point 77: pass competitions for selection */}
          <AddParticipantModal
            isOpen={showAddModal}
            onClose={() => setShowAddModal(false)}
            eventId={eventId || ''}
            competitions={competitions}
            onParticipantAdded={handleParticipantAdded}
          />

          {/* Label Configuration Modal */}
          <LabelConfigModal
            isOpen={showLabelModal}
            onClose={() => setShowLabelModal(false)}
            onPrint={config => {
              if (squadsLoading || squadsError) {
                alert(t(squadsError ? 'eventParticipants.editParticipant.squadsError' : 'eventParticipants.editParticipant.loadingSquads'));
                return;
              }
              generateLabelsPDF(config);
            }}
            onTestPrint={generateLabelTestPDF}
            participantCount={filteredParticipants.length}
          />

          {/* Delete Participant Confirmation */}
          <UnifiedConfirmModal
            isOpen={pendingDeleteParticipantId !== null}
            onClose={() => setPendingDeleteParticipantId(null)}
            onConfirm={() => {
              const id = pendingDeleteParticipantId!;
              setPendingDeleteParticipantId(null);
              executeDeleteParticipant(id);
            }}
            title={t('common.confirmDeleteTitle')}
            message={t('eventParticipants.confirmDelete')}
            confirmLabel={t('common.delete')}
            confirmStyle="danger"
          />
        </div>
      )}
    </EventManagementTemplate>
  );
}
