import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiGet, apiPut, invalidateCache } from '@/utils/api';
import type { MatrixData } from '../TimePlanning.types';
import {
  addDisciplineColumn,
  buildColumnList,
  consolidateColumns,
  parseStoredColumns,
  removeDisciplineColumn,
  removeLastDisciplineColumn,
  reorderColumns,
  serializeColumns,
  type DisciplineColumn,
  type StoredColumn,
} from '../matrixColumnHelpers';
const columnStorageKey = (eventId: string) => `schedule-matrix-cols-${eventId}`;

export function useScheduleMatrixState(eventId: string) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [matrixData, setMatrixData] = useState<MatrixData | null>(null);
  const [localMaxRound, setLocalMaxRound] = useState(1);
  const [storedColumns, setStoredColumns] = useState<StoredColumn[]>([]);
  const [savingCell, setSavingCell] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [dragColKey, setDragColKey] = useState<string | null>(null);
  const [dragOverColKey, setDragOverColKey] = useState<string | null>(null);

  const localColumns = useMemo(
    () => buildColumnList(storedColumns, matrixData?.disciplines ?? []),
    [storedColumns, matrixData],
  );

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      invalidateCache(`/time-planning/matrix?eventId=${eventId}`);
      const data: MatrixData = await apiGet(`/time-planning/matrix?eventId=${eventId}`);
      setMatrixData(data);
      setLocalMaxRound(Math.max(data.maxRound, 1));

      let stored = parseStoredColumns(localStorage.getItem(columnStorageKey(eventId)));
      if (stored.length === 0) {
        stored = data.disciplines.map(discipline => ({ t: 'd' as const, id: discipline.id }));
      } else {
        stored = consolidateColumns(stored, data.disciplines);
      }
      setStoredColumns(stored);
    } catch (error) {
      console.error('[ScheduleMatrixView] Failed to load matrix data', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    if (eventId) void loadMatrix();
  }, [eventId, loadMatrix]);

  const handleCellChange = async (
    disciplineId: number, round: number, squadName: string,
    previousSquadNames: string[], session: number, lane: number,
    confirmation: { confirmedStartDeviceSquads: string[]; confirmedLinkedLanes: number[] },
  ) => {
    const cellKey = `${disciplineId}_${round}_${session}_${lane}`;
    setSavingCell(cellKey);
    setSaveError(null);

    try {
      await apiPut('/time-planning/matrix/lane-cell', {
        eventId: parseInt(eventId),
        disciplineId,
        round,
        session,
        lane,
        previousSquadName: previousSquadNames[0] ?? '',
        previousSquadNames,
        squadName,
        ...confirmation,
      });
      invalidateCache(`/time-planning/matrix?eventId=${eventId}`);
      await loadMatrix();
    } catch (error) {
      console.error('[ScheduleMatrixView] Failed to save cell', error);
      const response = (error as { response?: { status?: number; data?: { code?: string } } }).response;
      const key = response?.data?.code === 'STATUS_IN_USE' ? 'timePlanning.matrix.statusInUse'
        : response?.data?.code === 'START_DEVICE_IN_USE' ? 'timePlanning.matrix.startDeviceInUse'
        : response?.data?.code === 'AMBIGUOUS_SESSION' ? 'timePlanning.matrix.ambiguousSession'
        : response?.status === 409 ? 'timePlanning.matrix.laneConflict' : 'timePlanning.matrix.saveError';
      setSaveError(t(key));
      invalidateCache(`/time-planning/matrix?eventId=${eventId}`);
      await loadMatrix();
    } finally {
      setSavingCell(null);
    }
  };

  const handleColDragStart = (event: React.DragEvent, key: string) => {
    setDragColKey(key);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleColDragOver = (event: React.DragEvent, key: string) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDragOverColKey(key);
  };

  const handleColDrop = (event: React.DragEvent, targetKey: string) => {
    event.preventDefault();
    if (!dragColKey || dragColKey === targetKey) {
      setDragColKey(null);
      setDragOverColKey(null);
      return;
    }

    const findStoredColumnIndex = (key: string): number => {
      if (key.startsWith('d|')) {
        const id = parseInt(key.slice(2));
        return storedColumns.findIndex(column => column.t === 'd' && column.id === id);
      }
      if (key.startsWith('p|')) {
        const id = key.slice(2);
        return storedColumns.findIndex(column => column.t === 'p' && column.id === id);
      }
      return -1;
    };
    const fromIndex = findStoredColumnIndex(dragColKey);
    const toIndex = findStoredColumnIndex(targetKey);
    if (fromIndex === -1 || toIndex === -1) {
      setDragColKey(null);
      setDragOverColKey(null);
      return;
    }

    setStoredColumns(previous => {
      const next = reorderColumns(previous, fromIndex, toIndex);
      localStorage.setItem(columnStorageKey(eventId), serializeColumns(next));
      return next;
    });
    setDragColKey(null);
    setDragOverColKey(null);
  };

  const handleColDragEnd = () => {
    setDragColKey(null);
    setDragOverColKey(null);
  };

  const handleAddColumn = (disciplineIdValue: string) => {
    const disciplineId = parseInt(disciplineIdValue);
    if (!disciplineId) return;
    setStoredColumns(previous => {
      const next = addDisciplineColumn(previous, disciplineId);
      localStorage.setItem(columnStorageKey(eventId), serializeColumns(next));
      return next;
    });
  };

  const handleRemoveLastColumn = () => {
    setStoredColumns(previous => {
      const next = removeLastDisciplineColumn(previous);
      localStorage.setItem(columnStorageKey(eventId), serializeColumns(next));
      return next;
    });
  };

  const handleRemoveUnlinkedColumn = (disciplineId: number) => {
    setStoredColumns(previous => {
      const next = removeDisciplineColumn(previous, disciplineId);
      localStorage.setItem(columnStorageKey(eventId), serializeColumns(next));
      return next;
    });
  };

  const discColumnsCount = localColumns.filter(column => column.kind === 'discipline').length;
  const shownDisciplineIds = new Set(
    localColumns.filter((column): column is DisciplineColumn => column.kind === 'discipline').map(column => column.id),
  );
  const availableForPicker = (matrixData?.availableDisciplines ?? [])
    .filter(discipline => !shownDisciplineIds.has(discipline.id));
  const unlinkedDisciplineIds = new Set((matrixData?.availableDisciplines ?? []).map(discipline => discipline.id));
  const isDisciplineRemovable = (column: DisciplineColumn) =>
    unlinkedDisciplineIds.has(column.id) || /^pause/i.test(column.name);

  const removePauseFromStored = (pauseId: string) => {
    setStoredColumns(previous => {
      const next = previous.filter(column => !(column.t === 'p' && column.id === pauseId));
      localStorage.setItem(columnStorageKey(eventId), serializeColumns(next));
      return next;
    });
  };

  return {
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
    loadMatrix,
  };
}