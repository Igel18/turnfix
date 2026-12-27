import type { EventSquad } from '@/hooks/useEventSquads';

const COLORED_LABEL_CLASS = 'rounded px-2 py-1';

export function getSquadStyle(squad?: EventSquad) {
  return { backgroundColor: squad?.backgroundColor ?? undefined, color: squad?.textColor ?? undefined };
}

export function SquadLabel({ name, squad }: { name: string; squad?: EventSquad }) {
  const hasColor = Boolean(squad?.backgroundColor || squad?.textColor);
  return (
    <span
      className={hasColor ? COLORED_LABEL_CLASS : undefined}
      style={getSquadStyle(squad)}
    >
      {name}
    </span>
  );
}
