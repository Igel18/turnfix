import { useState } from 'react';
import type { JudgeStation } from '../JuryPortal.types';

interface Props {
  stations: JudgeStation[];
  loading: boolean;
  error: boolean;
  stationLoading: boolean;
  onSelect: (station: JudgeStation, judgeName: string) => void;
  onManual: () => void;
  onBack: () => void;
  onRetry: () => void;
  stationError: string | null;
}

export default function JudgeSelection({ stations, loading, error, stationLoading, onSelect, onManual, onBack, onRetry, stationError }: Props) {
  const [judgeId, setJudgeId] = useState<number | null>(null);
  const validStations = stations.filter(station => !station.stale);
  const judges = Array.from(new Map(validStations.flatMap(station => station.judges)
    .map(judge => [judge.staffId, judge])).values());
  const selected = judges.find(judge => judge.staffId === judgeId);
  const judgeName = (judge: typeof judges[number]) =>
    [judge.firstName, judge.lastName].filter(Boolean).join(' ') || `Kampfrichter ${judge.staffId}`;
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-2xl mx-auto bg-white rounded-lg shadow-lg p-8">
        <button onClick={selected ? () => setJudgeId(null) : onBack} className="min-h-[44px] min-w-[44px] text-blue-600 mb-4">← Zurück</button>
        <h1 className="text-2xl font-bold mb-4">{selected ? 'Einteilung auswählen' : 'Kampfrichter auswählen'}</h1>
        {loading && <p>Lade Kampfrichter-Einteilungen...</p>}
        {error && <div role="alert" className="text-red-700">
          Die Kampfrichter-Einteilungen konnten nicht geladen werden.{' '}
          <button onClick={onRetry} className="min-h-[44px] underline">Erneut versuchen</button>
        </div>}
        {stationError && <p role="alert" className="text-red-700">{stationError}</p>}
        {!loading && !error && stations.some(station => station.stale && station.judges.length > 0) &&
          <p role="alert" className="text-amber-700 mb-4">Nicht mehr gültige Einteilungen werden nicht angezeigt. Bitte die Einteilung in der Verwaltung prüfen.</p>}
        {!loading && !error && !selected && (
          <div className="grid gap-3">
            {judges.map(judge => (
              <button key={judge.staffId} onClick={() => setJudgeId(judge.staffId)}
                className="border rounded-lg p-4 text-left hover:border-blue-500">
                {judgeName(judge)}
                {judge.club && <span className="text-gray-500"> · {judge.club}</span>}
              </button>
            ))}
            {!judges.length && <p>Für diese Veranstaltung sind keine Kampfrichter eingeteilt.</p>}
          </div>
        )}
        {selected && <div className="grid gap-3">
          {validStations.filter(station => station.judges.some(judge => judge.staffId === selected.staffId)).map(station => (
            <button key={`${station.round}-${station.lane}-${station.disciplineId}`} onClick={() => onSelect(station, judgeName(selected))}
              disabled={stationLoading} className="border rounded-lg p-4 text-left hover:border-blue-500 disabled:opacity-50">
              {station.disciplineName || `Gerät ${station.disciplineId}`} · Durchgang {station.round} · Bahn {station.lane}
            </button>
          ))}
        </div>}
        <button onClick={onManual} className="mt-6 min-h-[44px] text-blue-700 underline">Ohne Einteilung fortfahren</button>
      </div>
    </div>
  );
}
