/**
 * Scoring View for the Jury Portal.
 * 
 * The main scoring interface with split-view layout:
 * - Left sidebar: scrollable participant list with progress
 * - Right panel: score input (formula or simple) with navigation
 */

import React from 'react';
import { Users, Trophy, Check, Hourglass, ChevronDown, ChevronUp } from 'lucide-react';
import { MISSING_ICON_EMOJI } from '../../../utils/iconUtils';
// TODO (Tech Debt): StatusBadge removed from participant sidebar because the participant status
// in tfx_wertungen is NOT device-specific — one participant has one status across all disciplines.
// Once the DB is extended to store per-device/per-discipline statuses, StatusBadge from
// @turnfix/shared can be re-added here with the device-scoped status value.
// import { StatusBadge } from '@turnfix/shared';
import { normalizeScoreInput, getScorePlaceholder, formatScore } from '../../../utils/scoreFormatter';
import { containsScoreLetters, SCORE_LETTERS_ERROR } from '@turnfix/shared/dist/scoreFormatter';
import { getRotationSections } from '../../../utils/rotationHelpers';
import { 
  applyBuiltInFormula, 
  detectFormulaType, 
  normalizeValueForCalculation,
  resolveScoringInputMode, 
  BuiltInFormulaInput,
  LinkedFormulaInput,
  ApparatusMetadataEditor,
  type ApparatusMetadataLabels,
} from '@turnfix/shared';
import type { Participant, Device, Squad, DisciplineField, JuryStatus, RotationDevice } from '../JuryPortal.types';
import { API_BASE_URL } from '../JuryPortal.types';
import ScoringContextBar from './ScoringContextBar';
import { activateCardWithKeyboard } from '../../../utils/cardKeyboard';

const hasStoredScore = (value: number | null | undefined): value is number =>
  value !== null && value !== undefined;

const apparatusLabels: ApparatusMetadataLabels = {
  open: 'Gerätedaten', title: 'Teilnehmer und Gerät', status: 'Gerätestatus',
  noStatus: 'Kein Gerätestatus', exerciseLevel: 'Übungsstufe', notes: 'Übungsaufzeichnung',
  noExercise: 'Keine Übungsstufe', noExercises: 'Für dieses Gerät ist keine Übungsstufe hinterlegt.',
  previousExercise: 'bisherige Zuordnung', previousProgramWarning: 'Diese Übung gehört nicht zum aktuellen Programm', maxScore: 'Maximalpunktzahl',
  showExercise: 'Übung anzeigen', noExerciseImage: 'Für diese Übung ist kein Bild hinterlegt.',
  exerciseTitle: 'Übung', retry: 'Erneut laden',
  materialNotes: 'Allgemeine Hinweise', materialErrors: 'Fehlerkategorien', materialDescription: 'Übungsbeschreibung',
  materialHeads: 'Wertungsköpfe', materialDocuments: 'Übungsdokumente',
  materialEmpty: 'Keine weiteren Übungsinformationen hinterlegt.', materialLoading: 'Übungsinformationen werden geladen …',
  materialLoadError: 'Übungsinformationen konnten nicht geladen werden.', materialFileError: 'Ein Bild konnte nicht geladen werden.',
  elementNumber: 'Nr.', elementContent: 'Übungsinhalt', elementValue: 'Wert D', elementFaults: 'Fehlerhinweise',
  elementDeduction: 'Abzug', elementSmall: 'k', elementMedium: 'm', elementLarge: 'g', elementSum: 'Summe D',
  save: 'Speichern', saving: 'Speichert …', close: 'Schließen', loading: 'Gerätedaten werden geladen …',
  loadError: 'Gerätedaten konnten nicht geladen werden.',
  saveError: 'Gerätedaten konnten nicht gespeichert werden.',
  conflict: 'Die Daten oder Wettkampfeinstellungen wurden zwischenzeitlich geändert. Bitte schließen und erneut öffnen.',
  discard: 'Ungespeicherte Änderungen verwerfen?',
  attachments: 'Anlagen', upload: 'Datei hinzufügen', deleteAttachment: 'Löschen',
  deleteConfirm: 'Diese Anlage endgültig löschen?', attachmentError: 'Anlagen konnten nicht verarbeitet werden.',
  uploadTooLarge: 'Die Datei darf höchstens 50 MiB groß sein.',
  saveFirst: 'Bitte zuerst die Gerätedaten speichern oder verwerfen.',
  deletionPending: 'Die Datei wird im Hintergrund gelöscht.',
};

interface ScoringViewProps {
  // Data
  participants: Participant[];
  currentParticipant: Participant | undefined;
  currentParticipantIndex: number;
  selectedDevice: Device | null;
  selectedSquad: Squad | null;
  disciplineFields: DisciplineField[];
  loadedJuryResults: Record<string, number>;
  score: string;
  loading: boolean;
  statuses: JuryStatus[];
  squadStatusId: number | null;
  /** Durchgang and Bahn numbers shown in the context bar (null = not applicable) */
  durchgangNumber?: number | null;
  bahnNumber?: number | null;
  judgeName?: string;
  /** Devices of the squad in rotation order, shown with done/current/next state */
  rotation?: RotationDevice[];
  completedDisciplineIds?: number[];

  // Handlers
  onParticipantSelect: (index: number) => void;
  onScoreChange: (score: string) => void;
  onSquadStatusChange: (statusId: number) => void;
  onCalculationComplete: (calculatedScore: number | null, fieldValues: Record<string, number>) => void;
  onScoreSubmit: () => void;
  onDeviceComplete: () => void;
  onBack: () => void;
  getScoreValidation: (scoreValue: string) => { isValid: boolean; message: string };
}

const ScoringView: React.FC<ScoringViewProps> = ({
  participants,
  currentParticipant,
  currentParticipantIndex,
  selectedDevice,
  selectedSquad,
  disciplineFields,
  loadedJuryResults,
  score,
  loading,
  statuses,
  squadStatusId,
  durchgangNumber = null,
  bahnNumber = null,
  judgeName,
  rotation = [],
  completedDisciplineIds = [],
  onParticipantSelect,
  onScoreChange,
  onCalculationComplete,
  onScoreSubmit,
  onDeviceComplete,
  onSquadStatusChange,
  onBack,
  getScoreValidation,
}) => {
  const completedCount = participants.filter(p => hasStoredScore(p.currentScore)).length;
  const progressPercent = participants.length ? (completedCount / participants.length) * 100 : 0;

  return (
    <div className="h-screen bg-gray-50 flex flex-col overflow-hidden">
      {/* Header */}
      <ScoringHeader
        onBack={onBack}
        onDeviceComplete={onDeviceComplete}
        rotation={rotation}
        completedDisciplineIds={completedDisciplineIds}
        durchgang={durchgangNumber}
        squadName={selectedSquad?.name}
        squadColors={selectedSquad}
        bahn={bahnNumber}
        judgeName={judgeName}
        currentDevice={selectedDevice}
        currentDisciplineId={selectedDevice?.disciplineId ?? null}
      />

      {/* Main Content: Split View */}
      <div className="flex-1 flex flex-col sm:flex-row overflow-hidden">
        {/* Left Sidebar: Participants List */}
        <ParticipantSidebar
          participants={participants}
          currentParticipantIndex={currentParticipantIndex}
          selectedDevice={selectedDevice}
          completedCount={completedCount}
          progressPercent={progressPercent}
          statuses={statuses}
          squadStatusId={squadStatusId}
          onParticipantSelect={onParticipantSelect}
          onSquadStatusChange={onSquadStatusChange}
        />

        {/* Right Panel: Score Input */}
        <ScoreInputPanel
          currentParticipant={currentParticipant}
          currentParticipantIndex={currentParticipantIndex}
          participantCount={participants.length}
          selectedDevice={selectedDevice}
          disciplineFields={disciplineFields}
          loadedJuryResults={loadedJuryResults}
          score={score}
          loading={loading}
          statuses={statuses}
          onScoreChange={onScoreChange}
          onCalculationComplete={onCalculationComplete}
          onScoreSubmit={onScoreSubmit}
          onParticipantSelect={onParticipantSelect}
          getScoreValidation={getScoreValidation}
        />
      </div>
    </div>
  );
};

// ─── Sub-Components ────────────────────────────────────────────────────────────

interface ScoringHeaderProps {
  onBack: () => void;
  onDeviceComplete: () => void;
  durchgang: number | null;
  squadName: string | undefined;
  squadColors: Squad | null;
  bahn: number | null;
  judgeName?: string;
  rotation: RotationDevice[];
  completedDisciplineIds: number[];
  currentDevice: Device | null;
  currentDisciplineId: number | null;
}

const ScoringHeader: React.FC<ScoringHeaderProps> = ({
  onBack,
  onDeviceComplete,
  durchgang,
  squadName,
  squadColors,
  bahn,
  judgeName,
  rotation,
  completedDisciplineIds,
  currentDevice,
  currentDisciplineId,
}) => {
  const [expanded, setExpanded] = React.useState(false);
  const detailsId = React.useId();
  const currentName = currentDevice?.name ?? rotation.find(device => device.disciplineId === currentDisciplineId)?.name;

  return (
    <div data-testid="scoring-header" className={`scoring-header bg-blue-600 text-white px-3 sm:px-6 flex-shrink-0 ${expanded ? 'py-3 sm:py-4' : 'py-2'}`}>
      <div className="max-w-7xl mx-auto">
        <div className={`flex flex-wrap items-center gap-y-1 ${expanded ? 'gap-x-3' : 'gap-x-2'}`}>
          <button
            onClick={onBack}
            className={`min-h-[44px] min-w-[44px] shrink-0 text-blue-100 hover:text-white text-sm ${expanded ? 'sm:text-base' : ''}`}
          >
            ← Zurück
          </button>
          {!expanded && (
            <div className="flex min-w-0 max-w-full items-center gap-1 rounded-lg bg-white px-2 py-1 text-blue-900">
              {currentDevice?.iconPath && (
                <img src={currentDevice.iconPath} alt="" className="h-6 w-6 shrink-0 object-contain" />
              )}
              <div className="min-w-0">
                <span className="block text-[10px] uppercase leading-tight text-blue-700">Aktuelles Gerät</span>
                <h1 className="break-words text-sm font-bold leading-tight">{currentName ?? 'Kein Gerät ausgewählt'}</h1>
              </div>
            </div>
          )}
          <ScoringContextBar durchgang={durchgang} squadName={squadName} squadColors={squadColors} bahn={bahn} judgeName={judgeName} compact={!expanded} />
          <button
            type="button"
            aria-label={expanded ? 'Geräteübersicht einklappen' : 'Geräteübersicht ausklappen'}
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => setExpanded(value => !value)}
            className="ml-auto inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded px-2 text-sm font-medium hover:bg-blue-700"
          >
            <span>Details</span>
            {expanded ? <ChevronUp aria-hidden="true" className="h-5 w-5" /> : <ChevronDown aria-hidden="true" className="h-5 w-5" />}
          </button>
        </div>
        <div id={detailsId} hidden={!expanded}>
          <DeviceRotationProgress
            rotation={rotation}
            completedDisciplineIds={completedDisciplineIds}
            currentDevice={currentDevice}
            currentDisciplineId={currentDisciplineId}
          />
          <div className="mt-3 flex justify-end">
            <button
              onClick={onDeviceComplete}
              className="min-h-[44px] bg-green-600 hover:bg-green-700 px-3 py-1.5 sm:px-4 sm:py-2 rounded text-white font-medium text-xs sm:text-base"
            >
              Gerät abschließen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface DeviceRotationProgressProps {
  rotation: RotationDevice[];
  completedDisciplineIds: number[];
  currentDevice: Device | null;
  currentDisciplineId: number | null;
}

export const DeviceRotationProgress: React.FC<DeviceRotationProgressProps> = ({
  rotation,
  completedDisciplineIds,
  currentDevice,
  currentDisciplineId,
}) => {
  const { completed, current, upcoming, earlierOpen } = getRotationSections(
    rotation,
    currentDisciplineId,
    completedDisciplineIds
  );
  const currentName = currentDevice?.name ?? current?.name;

  return (
    <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-3 sm:gap-2" data-testid="rotation-status">
      <RotationSection label="Abgeschlossen" emptyText="Noch keine Geräte abgeschlossen">
        {completed.map(device => (
          <span
            key={device.disciplineId}
            data-testid={`rotation-device-${device.disciplineId}`}
            data-state="done"
            className="inline-flex items-center gap-1 rounded-full bg-blue-800/60 px-2 py-0.5 text-xs text-blue-100 line-through decoration-blue-200"
          >
            <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            {device.name}
          </span>
        ))}
      </RotationSection>

      <RotationSection label="Aktuelles Gerät">
        {currentName ? (
          <div
            data-testid={currentDisciplineId !== null ? `rotation-device-${currentDisciplineId}` : undefined}
            data-state="current"
            aria-current="step"
            className="flex min-h-10 items-center justify-center gap-2 rounded-lg border-2 border-yellow-300 bg-white px-2 py-1 text-blue-900 shadow-sm sm:min-h-12"
          >
            {currentDevice?.iconPath ? (
              <img src={currentDevice.iconPath} alt={`${currentName} icon`} className="h-7 w-7 object-contain sm:h-8 sm:w-8" />
            ) : (
              <span aria-hidden="true" className="text-xl sm:text-2xl">{MISSING_ICON_EMOJI}</span>
            )}
            <h1 className="text-sm font-bold sm:text-base">{currentName}</h1>
          </div>
        ) : (
          <p className="rounded-lg bg-blue-500/60 px-3 py-2 text-center text-xs text-blue-100">
            Kein Gerät ausgewählt
          </p>
        )}
      </RotationSection>

      <RotationSection label="Nächste Geräte">
        <div className="max-h-20 w-full space-y-1 overflow-y-auto">
          {upcoming.length > 0 ? (
            <ol aria-label={current ? 'Geplante nächste Geräte' : 'Offene Geräte in geplanter Reihenfolge'} className="space-y-0.5">
              {upcoming.map((device, index) => (
                <li
                  key={device.disciplineId}
                  data-testid={`rotation-device-${device.disciplineId}`}
                  data-state="upcoming"
                  className={`flex items-center gap-2 rounded-lg px-2 py-0.5 text-xs ${
                    current && index === 0 && device.round !== null
                      ? 'bg-orange-400 font-semibold text-blue-950'
                      : 'bg-blue-500/70 text-blue-50'
                  }`}
                >
                  <Hourglass aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 flex-1">{device.name}</span>
                  <span className="shrink-0">
                    {current && index === 0 && device.round !== null && 'Als Nächstes · '}
                    {device.round !== null ? `Runde ${device.round}` : 'Reihenfolge offen'}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <span className="text-xs text-blue-200">Keine weiteren Geräte</span>
          )}
          {earlierOpen.length > 0 && (
            <div>
              <p className="mb-1 text-xs text-blue-200">Vorherige Geräte noch offen</p>
              <ul className="space-y-0.5">
                {earlierOpen.map(device => (
                  <li
                    key={device.disciplineId}
                    data-testid={`rotation-device-${device.disciplineId}`}
                    data-state="upcoming"
                    className="flex items-center gap-2 rounded-lg bg-blue-500/70 px-2 py-0.5 text-xs text-blue-50"
                  >
                    <Hourglass aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0 flex-1">{device.name}</span>
                    <span className="shrink-0">
                      {device.round !== null ? `Runde ${device.round}` : 'Reihenfolge offen'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </RotationSection>
    </div>
  );
};

interface RotationSectionProps {
  label: string;
  emptyText?: string;
  children?: React.ReactNode;
}

const RotationSection: React.FC<RotationSectionProps> = ({ label, emptyText, children }) => (
  <section className="min-w-0 rounded-lg bg-blue-700/40 p-1.5 sm:p-2">
    <h2 className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-blue-100">{label}</h2>
    <div className="flex min-h-7 flex-wrap items-center gap-1">
      {React.Children.count(children) > 0
        ? children
        : <span className="text-xs text-blue-200">{emptyText}</span>}
    </div>
  </section>
);

interface ParticipantSidebarProps {
  participants: Participant[];
  currentParticipantIndex: number;
  selectedDevice: Device | null;
  completedCount: number;
  progressPercent: number;
  statuses: JuryStatus[];
  squadStatusId: number | null;
  onParticipantSelect: (index: number) => void;
  onSquadStatusChange: (statusId: number) => void;
}

const ParticipantSidebar: React.FC<ParticipantSidebarProps> = ({
  participants,
  currentParticipantIndex,
  selectedDevice,
  completedCount,
  progressPercent,
  statuses,
  squadStatusId,
  onParticipantSelect,
  onSquadStatusChange,
}) => (
  <div className="w-full max-h-48 sm:max-h-none sm:w-2/5 lg:w-1/3 bg-white border-b sm:border-b-0 sm:border-r border-gray-300 flex flex-col">
    <div className="p-2 sm:p-4 border-b border-gray-200 bg-gray-50 flex-shrink-0">
      <h2 className="text-base sm:text-lg font-semibold text-gray-900">Teilnehmer ({participants.length})</h2>
      {/* Progress Bar */}
      <div className="mt-2 sm:mt-3">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-medium text-gray-700">Fortschritt</span>
          <span className="text-xs text-gray-500">
            {completedCount} / {participants.length}
          </span>
        </div>
        <div
          className="w-full bg-gray-200 rounded-full h-2"
          role="progressbar"
          aria-label="Teilnehmerfortschritt"
          aria-valuemin={0}
          aria-valuemax={Math.max(participants.length, 1)}
          aria-valuenow={completedCount}
        >
          <div
            className="bg-green-600 h-2 rounded-full transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          ></div>
        </div>
      </div>

      {/* Status Selector */}
      <div className="px-2 sm:px-4 py-2 sm:py-3 border-b border-gray-200">
        <label htmlFor="jury-status" className="block text-xs font-medium text-gray-700 mb-1">Status</label>
        <select
          id="jury-status"
          value={squadStatusId ?? ''}
          onChange={(e) => {
            const statusId = parseInt(e.target.value, 10);
            if (!isNaN(statusId)) {
              onSquadStatusChange(statusId);
            }
          }}
          className="w-full min-h-[44px] px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        >
          <option value="">Status wählen</option>
          {statuses.map((status) => (
            <option key={status.id} value={status.id}>
              {status.name}
            </option>
          ))}
        </select>
      </div>
    </div>

    {/* Scrollable Participants List */}
    <div className="flex-1 overflow-y-auto overflow-x-hidden">
      {participants.length === 0 ? (
        <div className="p-4 sm:p-8 text-center text-gray-500">
          <Users className="w-8 h-8 sm:w-12 sm:h-12 mx-auto mb-2 opacity-50" />
          <p className="text-sm sm:text-base">Keine Teilnehmer gefunden</p>
        </div>
      ) : (
        <div className="divide-y divide-gray-100">
          {participants.map((participant, index) => (
            <div
              key={participant.id}
              role="button"
              tabIndex={0}
              aria-current={index === currentParticipantIndex ? 'true' : undefined}
              className={`p-3 sm:p-4 cursor-pointer transition-all active:scale-98 ${
                index === currentParticipantIndex
                  ? 'bg-blue-50 border-l-4 border-blue-600 shadow-sm'
                  : hasStoredScore(participant.currentScore)
                    ? 'bg-green-50 hover:bg-green-100 active:bg-green-200'
                    : 'hover:bg-gray-50 active:bg-gray-100'
              }`}
              onClick={() => onParticipantSelect(index)}
              onKeyDown={activateCardWithKeyboard}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center space-x-2">
                    <span className={`inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-xs sm:text-sm font-bold flex-shrink-0 ${
                      index === currentParticipantIndex
                        ? 'bg-blue-600 text-white'
                        : hasStoredScore(participant.currentScore)
                          ? 'bg-green-600 text-white'
                          : 'bg-gray-200 text-gray-700'
                    }`}>
                      {participant.startNumber}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm sm:text-base font-semibold truncate ${
                        index === currentParticipantIndex ? 'text-blue-900' : 'text-gray-900'
                      }`}>
                        {participant.name}
                      </p>
                      <p className="text-xs text-gray-500 truncate">{participant.clubName}</p>
                    </div>
                  </div>
                </div>

                <div className="text-right flex-shrink-0">
                  {hasStoredScore(participant.currentScore) ? (
                    <div className="flex flex-col items-end">
                      <span className="text-base sm:text-lg font-bold text-green-700">
                        {formatScore(
                          selectedDevice?.var_formel && detectFormulaType(selectedDevice.var_formel) === 'variable'
                            ? applyBuiltInFormula(selectedDevice.var_formel, participant.currentScore)
                            : participant.currentScore,
                          selectedDevice?.int_berechnung
                        )}
                      </span>
                      {selectedDevice?.var_formel && detectFormulaType(selectedDevice.var_formel) === 'variable' && (
                        <span className="text-xs text-gray-400">
                          (Eingabe: {formatScore(participant.currentScore, selectedDevice?.int_berechnung)})
                        </span>
                      )}
                      <span className="text-xs text-green-600">✓</span>
                    </div>
                  ) : index === currentParticipantIndex ? (
                    <span className="text-xs sm:text-sm font-medium text-blue-600">→</span>
                  ) : (
                    <span className="text-xs text-gray-400">-</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  </div>
);

interface ScoreInputPanelProps {
  currentParticipant: Participant | undefined;
  currentParticipantIndex: number;
  participantCount: number;
  selectedDevice: Device | null;
  disciplineFields: DisciplineField[];
  loadedJuryResults: Record<string, number>;
  score: string;
  loading: boolean;
  statuses: JuryStatus[];
  onScoreChange: (score: string) => void;
  onCalculationComplete: (calculatedScore: number | null, fieldValues: Record<string, number>) => void;
  onScoreSubmit: () => void;
  onParticipantSelect: (index: number) => void;
  getScoreValidation: (scoreValue: string) => { isValid: boolean; message: string };
}

const ScoreInputPanel: React.FC<ScoreInputPanelProps> = ({
  currentParticipant,
  currentParticipantIndex,
  participantCount,
  selectedDevice,
  disciplineFields,
  loadedJuryResults,
  score,
  loading,
  statuses,
  onScoreChange,
  onCalculationComplete,
  onScoreSubmit,
  onParticipantSelect,
  getScoreValidation,
}) => {
  const [resolvedFormula, setResolvedFormula] = React.useState<string>(selectedDevice?.var_formel || '');
  const [formulaLoading, setFormulaLoading] = React.useState(false);
  const [rejectedInput, setRejectedInput] = React.useState(false);

  React.useEffect(() => {
    setRejectedInput(false);
  }, [currentParticipantIndex, selectedDevice?.disciplineId]);

  const handleScoreChange = (value: string) => {
    const rejected = containsScoreLetters(value);
    setRejectedInput(rejected);
    if (!rejected) onScoreChange(value);
  };

  // Focus the score input whenever the active participant changes
  const simpleInputRef = React.useRef<HTMLInputElement>(null);
  const builtInInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    // Small delay to allow React to finish rendering the updated UI
    const timer = setTimeout(() => {
      if (simpleInputRef.current) {
        simpleInputRef.current.focus();
      } else if (builtInInputRef.current) {
        builtInInputRef.current.focus();
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [currentParticipantIndex]);

  React.useEffect(() => {
    let isActive = true;

    const loadLinkedFormula = async () => {
      if (!selectedDevice) {
        if (isActive) {
          setResolvedFormula('');
          setFormulaLoading(false);
        }
        return;
      }

      if (!selectedDevice.int_formelid) {
        if (isActive) {
          setResolvedFormula(selectedDevice.var_formel || '');
          setFormulaLoading(false);
        }
        return;
      }

      try {
        if (isActive) {
          setFormulaLoading(true);
        }
        const response = await fetch(`/api/formulas/${selectedDevice.int_formelid}`);
        const formulaData = await response.json();
        const linkedFormula = formulaData?.var_formel || selectedDevice.var_formel || '';
        if (isActive) {
          setResolvedFormula(linkedFormula);
        }
      } catch (error) {
        if (isActive) {
          setResolvedFormula(selectedDevice.var_formel || '');
        }
      } finally {
        if (isActive) {
          setFormulaLoading(false);
        }
      }
    };

    loadLinkedFormula();

    return () => {
      isActive = false;
    };
  }, [selectedDevice?.disciplineId, selectedDevice?.int_formelid, selectedDevice?.var_formel]);

  const inputMode = resolveScoringInputMode({
    formula: resolvedFormula,
    formulaId: selectedDevice?.int_formelid || null
  });

  const validation = rejectedInput
    ? { isValid: false, message: SCORE_LETTERS_ERROR }
    : getScoreValidation(score);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto flex flex-col bg-gradient-to-br from-gray-50 to-blue-50 p-2 sm:p-4">
      {currentParticipant ? (
        <div className="w-full max-w-xl mx-auto my-auto">
          <div className="bg-white rounded-lg sm:rounded-xl shadow-lg p-3 sm:p-5">
            {/* Participant Info */}
            <div className="text-center mb-2 sm:mb-3">
              <div className="inline-flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-blue-600 text-white text-lg sm:text-xl font-bold mb-1">
                {currentParticipant.startNumber}
              </div>
              <h2 className="text-base sm:text-xl font-bold text-gray-900 mb-0.5">{currentParticipant.name}</h2>
              <p className="text-xs sm:text-sm text-gray-600">{currentParticipant.club}</p>
              {currentParticipant.wertungenId && !currentParticipant.evaluationIssue && selectedDevice?.disciplineId && (
                <div className="mt-2">
                  <ApparatusMetadataEditor key={`${currentParticipant.wertungenId}-${selectedDevice.disciplineId}`} evaluationId={currentParticipant.wertungenId}
                    disciplineId={selectedDevice.disciplineId} apiBaseUrl={API_BASE_URL}
                    statuses={statuses} labels={apparatusLabels} />
                </div>
              )}
            </div>

            {/* Score Input Section */}
            <div className="space-y-2">
              {resolvedFormula && inputMode !== 'simple' && (
                <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
                  <div className="text-xs font-semibold text-purple-700 uppercase tracking-wide">Geräte-Formel</div>
                  <div className="text-lg font-mono text-purple-900 mt-1">{resolvedFormula}</div>
                  {selectedDevice?.var_einheit && (
                    <div className="text-xs text-purple-700 mt-1">Einheit: {selectedDevice.var_einheit}</div>
                  )}
                </div>
              )}

              {inputMode === 'linkedFormula' ? (
                formulaLoading && !resolvedFormula ? (
                  <div className="text-center text-sm text-gray-500 py-6">Formel wird geladen...</div>
                ) : (
                  <LinkedFormulaInput
                    key={`formula-p${currentParticipant?.id ?? currentParticipantIndex}`}
                    formula={resolvedFormula}
                    decimals={selectedDevice?.int_berechnung || 2}
                    disciplineFields={disciplineFields
                      .filter(f => !f.isEndValue && !f.isStartValue)
                      .map(f => ({ id: f.id, name: f.name }))}
                    disableMissingFields
                    rejectLetters
                    onRejectedInputChange={setRejectedInput}
                    initialValues={loadedJuryResults}
                    onScoreChange={(calculatedScore, fieldValues) => {
                      onCalculationComplete(calculatedScore, fieldValues);
                    }}
                    disabled={loading}
                    autoFocusFirst={true}
                  />
                )
              ) : inputMode === 'builtInFormula' ? (
                <BuiltInFormulaInput
                  inputRef={builtInInputRef}
                  formula={resolvedFormula}
                  variable="x"
                  value={score}
                  calculatedResult={
                    score.trim() !== '' && detectFormulaType(resolvedFormula) === 'variable'
                      ? applyBuiltInFormula(resolvedFormula, parseFloat(normalizeValueForCalculation(score)) || 0)
                      : null
                  }
                  decimalPlaces={selectedDevice?.int_berechnung || 2}
                  unit={selectedDevice?.var_einheit || ''}
                  maxScore={selectedDevice?.maxScore}
                  placeholder={getScorePlaceholder(selectedDevice?.int_berechnung || 2)}
                  onChange={handleScoreChange}
                  onBlur={() => {
                    const normalized = normalizeScoreInput(score, selectedDevice?.int_berechnung || 2);
                    if (normalized !== score) {
                      onScoreChange(normalized);
                    }
                  }}
                  validation={validation}
                  variant="jury"
                  autoFocus={true}
                  disabled={loading}
                  showFormulaDisplay={false}
                />
              ) : (
                <div className={validation.isValid ? '' : 'mb-6'}>
                  <label htmlFor="jury-score" className="block text-xs font-medium text-gray-700 mb-1 text-center">
                    Wertung eingeben
                    {selectedDevice?.maxScore && selectedDevice.maxScore > 0 && (
                      <span className="ml-2 text-blue-600">
                        (max. {selectedDevice.maxScore.toFixed(2)})
                      </span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      id="jury-score"
                      ref={simpleInputRef}
                      type="text"
                      inputMode="decimal"
                      value={score}
                      onChange={(e) => handleScoreChange(e.target.value)}
                      aria-invalid={!validation.isValid}
                      onBlur={(e) => {
                        const normalized = normalizeScoreInput(e.target.value, selectedDevice?.int_berechnung || 2);
                        if (normalized !== e.target.value) {
                          onScoreChange(normalized);
                        }
                      }}
                      placeholder={getScorePlaceholder(selectedDevice?.int_berechnung || 2)}
                      className={`w-full text-3xl sm:text-4xl text-center p-2 sm:p-3 border-3 rounded-lg focus:outline-none font-bold transition-colors ${
                        validation.isValid
                          ? 'border-gray-300 focus:border-blue-500 text-blue-900 bg-blue-50'
                          : 'border-red-300 focus:border-red-500 text-red-900 bg-red-50'
                      }`}
                      autoFocus
                    />
                    {!validation.isValid && (
                      <div role="alert" className="absolute left-0 right-0 mt-1 text-xs text-red-600 bg-red-100 border border-red-200 rounded px-2 py-1 text-center z-10">
                        ⚠️ {validation.message}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-col space-y-1.5">
                <button
                  onClick={onScoreSubmit}
                  disabled={score.trim() === '' || loading || rejectedInput}
                  className="w-full min-h-[44px] bg-green-600 text-white py-2 sm:py-3 px-4 rounded-lg text-sm sm:text-lg font-bold hover:bg-green-700 active:bg-green-800 disabled:opacity-50 disabled:cursor-not-allowed shadow-md transition-all transform active:scale-98"
                >
                  {loading ? '💾 Speichert...' : '✓ Bewertung speichern'}
                </button>

                {/* Navigation Buttons */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => {
                      if (currentParticipantIndex > 0) {
                        onParticipantSelect(currentParticipantIndex - 1);
                      }
                    }}
                    disabled={currentParticipantIndex <= 0}
                    className="min-h-[44px] px-2 sm:px-3 py-1.5 sm:py-2 bg-gray-500 text-white rounded-md hover:bg-gray-600 active:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed font-medium text-xs"
                  >
                    ← Vorheriger
                  </button>
                  <button
                    onClick={() => {
                      if (currentParticipantIndex < participantCount - 1) {
                        onParticipantSelect(currentParticipantIndex + 1);
                      }
                    }}
                    disabled={currentParticipantIndex >= participantCount - 1}
                    className="min-h-[44px] px-2 sm:px-3 py-1.5 sm:py-2 bg-gray-500 text-white rounded-md hover:bg-gray-600 active:bg-gray-700 disabled:opacity-30 disabled:cursor-not-allowed font-medium text-xs"
                  >
                    Nächster →
                  </button>
                </div>

                {/* Context Info */}
                <div className="text-center text-xs text-gray-500 pt-0.5">
                  <p>Teilnehmer {currentParticipantIndex + 1} von {participantCount}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="text-center text-gray-500">
          <Trophy className="w-12 h-12 sm:w-16 sm:h-16 mx-auto mb-4 opacity-50" />
          <p className="text-base sm:text-xl">Wählen Sie einen Teilnehmer aus der Liste</p>
        </div>
      )}
    </div>
  );
};

export default ScoringView;
