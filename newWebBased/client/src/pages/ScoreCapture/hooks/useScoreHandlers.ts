/**
 * useScoreHandlers Hook
 * Point 123: Separation of Concerns - UI Event Handlers
 * 
 * Bundles all handler functions for ScoreCapture:
 * - Score change handlers (matrix updates + auto-save)
 * - Squad/Discipline selection handlers (with context sync)
 * - Export handlers (CSV)
 */

import { useRef } from 'react';
import { fieldScoreKey } from '../utils/scoreKeys';
import { useEvent } from '@/contexts/EventContext';
import { exportToCSV, getScoreCaptureCSVData } from '@/utils/csvExport';
import type { 
  Participant, 
  Discipline, 
  DisciplineField, 
  Squad
} from '@/types/ScoreCapture.types';interface UseScoreHandlersProps {
  eventId: string | null;
  competitionId: string | null;
  scoreMatrix: {[key: string]: string};
  setScoreMatrix: (matrix: {[key: string]: string} | ((prev: {[key: string]: string}) => {[key: string]: string})) => void;
  disciplineFields: DisciplineField[];
  saveFieldScore: (participantId: number, field: DisciplineField, overrideFieldValue?: string | number) => Promise<void>;
  participants: Participant[];
  disciplines: Discipline[];
  squads: Squad[];
  activeDiscipline: number | string | '';
  setActiveDiscipline: (value: number | string | '') => void;
  selectedEvent: any | null;
}

interface UseScoreHandlersReturn {
  handleScoreChange: (participantId: number, disciplineId: number | string, value: string) => void;
  handleFieldScoreChange: (participantId: number, fieldId: number, value: string) => void;
  cancelFieldScoreSave: (participantId: number, fieldId: number) => void;
  handleSquadChange: (squadName: string) => void;
  handleDisciplineChange: (disciplineValue: number | string) => void;
  handleExportCSV: () => void;
}

export function useScoreHandlers({
  scoreMatrix,
  setScoreMatrix,
  disciplineFields,
  saveFieldScore,
  participants,
  disciplines,
  squads,
  activeDiscipline,
  setActiveDiscipline,
  selectedEvent
}: UseScoreHandlersProps): UseScoreHandlersReturn {
  const { setSelectedSquad, setSelectedDiscipline } = useEvent();
  const fieldSaveTimeouts = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  // Handle simple score change (just update matrix)
  const handleScoreChange = (participantId: number, disciplineId: number | string, value: string) => {
    const key = `${participantId}-${disciplineId}`;
    setScoreMatrix(prev => ({
      ...prev,
      [key]: value
    }));
  };

  // Handle field score change (update matrix + debounced auto-save)
  const handleFieldScoreChange = (participantId: number, fieldId: number, value: string) => {
    const key = fieldScoreKey(participantId, fieldId);
    setScoreMatrix(prev => ({
      ...prev,
      [key]: value
    }));
    
    // Auto-save after a short delay (debounced per participant+field, so other fields keep their save)
    const pendingSaves = fieldSaveTimeouts.current;
    clearTimeout(pendingSaves.get(key));
    pendingSaves.set(key, setTimeout(() => {
      pendingSaves.delete(key);
      if (value && value.trim() !== '') {
        const field = disciplineFields.find(f => f.id === fieldId);
        if (field) {
          console.log(`Auto-saving field score: participant=${participantId}, field=${fieldId}, value=${value}`);
          saveFieldScore(participantId, field, value);
        }
      }
    }, 1000)); // Save 1 second after user stops typing
  };

  const cancelFieldScoreSave = (participantId: number, fieldId: number) => {
    const key = fieldScoreKey(participantId, fieldId);
    clearTimeout(fieldSaveTimeouts.current.get(key));
    fieldSaveTimeouts.current.delete(key);
  };

  // Handle squad selection change (update context)
  const handleSquadChange = (squadName: string) => {
    // Store in context
    if (squadName) {
      const selectedSquadData = squads.find(s => s.name === squadName);
      if (selectedSquadData) {
        setSelectedSquad({
          squad_name: selectedSquadData.name,
          participant_count: selectedSquadData.participant_count,
          individual_count: 0,
          group_count: 0,
          team_count: 0
        });
      }
    } else {
      setSelectedSquad(null);
    }

    // Reset discipline when squad changes
    if (activeDiscipline) {
      setActiveDiscipline('');
      setSelectedDiscipline(null);
    }
  };

  // Handle discipline selection change (update context)
  const handleDisciplineChange = (disciplineValue: number | string) => {
    setActiveDiscipline(disciplineValue);
    const discipline = disciplines.find(d => 
      d.int_disziplinid === disciplineValue || d.var_name === disciplineValue
    );
    if (discipline) {
      setSelectedDiscipline(discipline);
    }
  };

  // Handle CSV export
  const handleExportCSV = () => {
    if (!selectedEvent) {
      console.error('No event selected for export');
      return;
    }

    // Generate and download CSV
    exportToCSV(getScoreCaptureCSVData(participants, disciplines, scoreMatrix));
  };

  return {
    handleScoreChange,
    handleFieldScoreChange,
    cancelFieldScoreSave,
    handleSquadChange,
    handleDisciplineChange,
    handleExportCSV
  };
}
