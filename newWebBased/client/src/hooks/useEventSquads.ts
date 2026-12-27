import { useEffect, useState } from 'react';
import { apiGet } from '@/utils/api';

export interface EventSquad {
  name: string;
  backgroundColor?: string | null;
  textColor?: string | null;
}

interface SquadState {
  eventId: string | null;
  squads: EventSquad[];
  loading: boolean;
  error: boolean;
}

export function useEventSquads(eventId: string | null | undefined) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<SquadState>({
    eventId: null, squads: [], loading: false, error: false,
  });

  useEffect(() => {
    if (!eventId) return;
    let active = true;
    setState({ eventId, squads: [], loading: true, error: false });
    apiGet(`/squad-management?eventId=${encodeURIComponent(eventId)}&_t=${Date.now()}`)
      .then(data => {
        if (!Array.isArray(data?.squads)) throw new Error('Invalid squad list response');
        if (active) setState({ eventId, squads: data.squads, loading: false, error: false });
      })
      .catch(error => {
        console.error('Failed to load event squads:', error);
        if (active) setState({ eventId, squads: [], loading: false, error: true });
      });
    return () => { active = false; };
  }, [eventId, attempt]);

  const current = state.eventId === eventId
    ? state
    : { eventId: eventId ?? null, squads: [], loading: Boolean(eventId), error: false };
  return { ...current, retry: () => setAttempt(value => value + 1) };
}
