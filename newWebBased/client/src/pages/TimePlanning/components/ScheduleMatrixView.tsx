/**
 * ScheduleMatrixView — Zeitplan-Tabelle (Schedule Matrix)
 * Point 85: Time Planning tabular view
 *
 * Columns = disciplines and lanes, Rows = rotation slots, Cells = squad dropdowns.
 * Lane membership is derived from each squad's competition assignments.
 *
 * Column order is persisted in localStorage per eventId (no schema change needed).
 */

import { useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { GripVertical } from 'lucide-react';
import type { SessionGroup, TimeSettings } from '../TimePlanning.types';
import {
  buildCompetitionConflictCells,
  buildMatrixRoundRows,
  getUnresolvedMatrixAssignments,
  filterRoundRowsBySession,
  getSessionVisibleColumns,
  getAvailableSessions,
} from '../scheduleMatrixUtils';
import { printScheduleMatrixPdf } from '../scheduleMatrixPdf';
import { ScheduleAssignmentTable } from './ScheduleAssignmentTable';
import { useScheduleMatrixState } from '../hooks/useScheduleMatrixState';

// ── Component ─────────────────────────────────────────────────────────────────

interface ScheduleMatrixViewProps {
  eventId: string;
  timeSettings: TimeSettings;
  /** Earliest competition start time (HH:MM) used as round-1 anchor. Falls back to '09:00'. */
  baseStartTime: string | null;
  /** The selected event (used for PDF header/footer). */
  selectedEvent?: {
    int_eventid?: number;
    var_eventname?: string;
    dat_eventstartdate?: string;
    dat_eventenddate?: string;
    var_location?: string;
    status?: string;
  } | null;
  /** Callback to register the printMatrix function with the parent (for header button). */
  onRegisterPrint?: (fn: () => Promise<void>) => void;
  /** Session groups for visual Durchgang separators and per-session interval calculation. */
  sessionGroups?: SessionGroup[];
  /** Filtered groups for squad visibility while retaining all groups for session boundaries. */
  visibleSessionGroups?: SessionGroup[];
  selectedSession?: string;
}

export function ScheduleMatrixView({
  eventId,
  timeSettings,
  baseStartTime,
  selectedEvent,
  onRegisterPrint,
  sessionGroups,
  visibleSessionGroups,
  selectedSession = '',
}: ScheduleMatrixViewProps) {
  const { t } = useTranslation();
  const {
    loading,
    loadError,
    matrixData,
    localMaxRound,
    setLocalMaxRound,
    savingCell,
    saveError,
    setSaveError,
    localColumns,
    dragColKey,
    dragOverColKey,
    handleCellChange,
    handleColDragStart,
    handleColDragOver,
    handleColDrop,
    handleColDragEnd,
    handleAddColumn,
    handleRemoveLastColumn,
    handleRemoveUnlinkedColumn,
    isDisciplineRemovable,
    removePauseFromStored,
    discColumnsCount,
    availableForPicker,
  } = useScheduleMatrixState(eventId);

  // ── printMatrix — defined here (before early returns) to satisfy Rules of Hooks ──
  const printMatrix = useCallback(() => printScheduleMatrixPdf({
    eventId,
    totalRounds: localMaxRound,
    columns: localColumns,
    matrixData,
    baseStartTime,
    timeSettings,
    selectedEvent,
    sessionGroups,
    selectedSession,
    t,
  }), [eventId, localMaxRound, localColumns, matrixData, baseStartTime, timeSettings, selectedEvent, sessionGroups, selectedSession, t]);

  // Register print function with parent so the header button can trigger it
  useEffect(() => {
    onRegisterPrint?.(printMatrix);
  }, [printMatrix, onRegisterPrint]);

  // ── Render ───────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="text-center py-10 text-gray-500">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2" />
        {t('timePlanning.loading')}
      </div>
    );
  }

  if (loadError || !matrixData) return <p role="alert" className="text-red-700">{t('timePlanning.matrix.loadError')}</p>;

  const intervalMinutes = timeSettings.rotationIntervalMinutes;
  const effectiveSelectedSession = selectedSession ? Number(selectedSession) : null;

  // Per-session rotation intervals based on max squad size × exercise duration.
  // Falls back to the fixed rotationIntervalMinutes when no sessionGroups are available.
  const allRoundRows = buildMatrixRoundRows(localMaxRound, sessionGroups ?? [], timeSettings, baseStartTime,
    matrixData.assignments, matrixData.laneMemberships);

  const filteredRoundRows = filterRoundRowsBySession(allRoundRows, selectedSession);

  const activeSessionForColumns = effectiveSelectedSession;
  const activeColumns = getSessionVisibleColumns(
    localColumns,
    matrixData.sessionDisciplineIds,
    activeSessionForColumns,
  );
  const sessions = getAvailableSessions(sessionGroups, matrixData.sessionDisciplineIds);
  const sessionForRound = (round: number) =>
    allRoundRows.find(row => row.round === round)?.sessionInfo?.session ??
      (sessions.length === 1 ? sessions[0] : null);
  const memberships = matrixData.laneMemberships ?? [];
  const conflictCells = buildCompetitionConflictCells(matrixData.assignments, memberships, sessionForRound);
  const unassigned = getUnresolvedMatrixAssignments(matrixData, allRoundRows, sessions);

  if (discColumnsCount === 0 && availableForPicker.length === 0) {
    return (
      <div className="bg-white rounded-lg border p-8 text-center text-gray-500">
        {t('timePlanning.matrix.noDisciplines')}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
      {/* Info strip */}
      <div className="px-4 py-3 bg-blue-50 border-b border-blue-100 text-sm text-blue-700 flex items-center gap-3">
        <span>{t('timePlanning.matrix.info', { interval: intervalMinutes })}</span>
        <span className="text-blue-400 text-xs flex items-center gap-1">
          <GripVertical className="w-3 h-3" />
          {t('timePlanning.matrix.dragHint')}
        </span>
      </div>
      <p className="px-4 py-2 text-xs text-gray-600">{t('timePlanning.matrix.coupledLanes')}</p>

      {/* Save error */}
      {saveError && (
        <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-sm text-red-700 flex items-center justify-between">
          <span>{saveError}</span>
          <button onClick={() => setSaveError(null)} className="ml-3 text-red-400 hover:text-red-600">✕</button>
        </div>
      )}
      {unassigned.length > 0 && (
        <div role="alert" className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-sm text-amber-900">
          <p>{t('timePlanning.matrix.unassignedWarning')}</p>
          <ul className="list-disc ml-5">
            {unassigned.map(assignment => (
              <li key={`${assignment.disciplineId}_${assignment.round}_${assignment.squadName}`}>
                {assignment.squadName} – {matrixData.disciplines.find(item => item.id === assignment.disciplineId)?.name}
                {' '}({t('timePlanning.rotationNumber')} {assignment.round})
              </li>
            ))}
          </ul>
        </div>
      )}

      <ScheduleAssignmentTable
        matrixData={matrixData}
        localColumns={localColumns}
        activeColumns={activeColumns}
        roundRows={filteredRoundRows}
        selectedSession={effectiveSelectedSession}
        sessionGroups={visibleSessionGroups ?? sessionGroups}
        dragColKey={dragColKey}
        dragOverColKey={dragOverColKey}
        onColumnDragStart={handleColDragStart}
        onColumnDragOver={handleColDragOver}
        onColumnDrop={handleColDrop}
        onColumnDragEnd={handleColDragEnd}
        isDisciplineRemovable={isDisciplineRemovable}
        onRemoveDiscipline={handleRemoveUnlinkedColumn}
        onRemovePause={removePauseFromStored}
        savingCell={savingCell}
        conflictCells={conflictCells}
        onCellChange={handleCellChange}
      />

      {/* Row + Column controls */}
      <div className="px-4 py-3 border-t bg-gray-50 flex flex-wrap items-center gap-3">
        <button
          onClick={() => setLocalMaxRound(prev => prev + 1)}
          className="inline-flex items-center px-3 py-1.5 text-sm border border-gray-300 rounded-lg text-gray-700 bg-white hover:bg-gray-50 transition-colors"
        >
          + {t('timePlanning.matrix.addRow')}
        </button>
        {localMaxRound > 1 && (
          <button
            onClick={() => setLocalMaxRound(prev => prev - 1)}
            className="inline-flex items-center px-3 py-1.5 text-sm border border-red-200 rounded-lg text-red-600 bg-white hover:bg-red-50 transition-colors"
          >
            − {t('timePlanning.matrix.removeRow')}
          </button>
        )}
        <span className="text-xs text-gray-400">
          {t('timePlanning.matrix.rowsInfo', { count: localMaxRound })}
        </span>

        {/* Divider */}
        <span className="h-4 border-l border-gray-300 mx-1" />

        {/* Column controls */}
        {availableForPicker.length > 0 && (
          <select
            value=""
            onChange={e => handleAddColumn(e.target.value)}
            className="text-sm border border-gray-300 rounded-lg px-2 py-1.5 bg-white text-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
          >
            <option value="">+ {t('timePlanning.matrix.addColumn')}</option>
            {availableForPicker.map(d => (
              <option key={d.id} value={d.id}>
                {d.name}{d.shortName ? ` (${d.shortName})` : ''}
              </option>
            ))}
          </select>
        )}
        {discColumnsCount > 1 && (
          <button
            onClick={handleRemoveLastColumn}
            className="inline-flex items-center px-3 py-1.5 text-sm border border-red-200 rounded-lg text-red-600 bg-white hover:bg-red-50 transition-colors"
          >
            − {t('timePlanning.matrix.hideColumn')}
          </button>
        )}
        <span className="text-xs text-gray-400 ml-auto">
          {t('timePlanning.matrix.columnsInfo', { count: localColumns.length })}
        </span>
      </div>
    </div>
  );
}
