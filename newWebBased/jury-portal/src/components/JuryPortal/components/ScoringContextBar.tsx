import React from 'react';
import type { Squad } from '../JuryPortal.types';
import { SquadName } from './SquadName';

interface ScoringContextBarProps {
  durchgang: number | null;
  squadName: string | undefined;
  squadColors?: Pick<Squad, 'backgroundColor' | 'textColor'> | null;
  bahn: number | null;
  judgeName?: string;
  compact?: boolean;
}

interface ContextEntry {
  key: string;
  label: string;
  value: string;
}

const ScoringContextBar: React.FC<ScoringContextBarProps> = ({ durchgang, squadName, squadColors, bahn, judgeName, compact = false }) => {
  const entries: ContextEntry[] = [
    judgeName && { key: 'judge', label: 'Kampfrichter', value: judgeName },
    durchgang !== null && { key: 'durchgang', label: 'Durchgang', value: String(durchgang) },
    squadName && { key: 'squad', label: 'Riege', value: squadName },
    bahn !== null && { key: 'bahn', label: 'Bahn', value: String(bahn) },
  ].filter(Boolean) as ContextEntry[];

  return (
    <div className={compact ? 'contents' : 'flex flex-1 min-w-0 flex-wrap items-center justify-end gap-1.5 text-xs sm:gap-2 sm:text-sm'}>
      {entries.map(entry => (
        <div
          key={entry.key}
          data-testid={`context-${entry.key}`}
          className={`flex min-w-0 max-w-full items-baseline rounded-full bg-blue-500/60 py-1 text-blue-50 ${
            compact ? 'gap-1 px-2 text-xs' : 'gap-1.5 px-3 text-xs sm:text-sm'
          }`}
        >
          <span className="text-[10px] uppercase tracking-wide text-blue-200">{entry.label}</span>
          <span className="min-w-0 break-words font-semibold">
            {entry.key === 'squad' ? <SquadName name={entry.value} colors={squadColors} /> : entry.value}
          </span>
        </div>
      ))}
    </div>
  );
};

export default ScoringContextBar;
