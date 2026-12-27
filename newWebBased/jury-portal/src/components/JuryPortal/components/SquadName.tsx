import React from 'react';
import type { Squad } from '../JuryPortal.types';

type SquadColors = Pick<Squad, 'backgroundColor' | 'textColor'>;

export const SquadName: React.FC<{ name: string; colors?: SquadColors | null }> = ({ name, colors }) => (
  <span
    className={colors?.backgroundColor || colors?.textColor ? 'rounded px-2 py-1' : undefined}
    style={{ backgroundColor: colors?.backgroundColor ?? undefined, color: colors?.textColor ?? undefined }}
  >
    {name}
  </span>
);
