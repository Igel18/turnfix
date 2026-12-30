import { useEffect, useState } from 'react';
import { API_BASE_URL, type JudgeStation } from '../JuryPortal.types';

function isJudgeStation(value: unknown): value is JudgeStation {
  if (!value || typeof value !== 'object') return false;
  const station = value as Record<string, unknown>;
  const isNullableString = (item: unknown) => item === null || typeof item === 'string';
  return Number.isInteger(station.round) && Number.isInteger(station.lane) &&
    Number.isInteger(station.disciplineId) && isNullableString(station.disciplineName) &&
    typeof station.stale === 'boolean' && Array.isArray(station.judges) &&
    station.judges.every((judge: unknown) => {
      if (!judge || typeof judge !== 'object') return false;
      const person = judge as Record<string, unknown>;
      return Number.isInteger(person.staffId) && isNullableString(person.firstName) &&
        isNullableString(person.lastName) && isNullableString(person.club);
    });
}

export function useJudgeAssignments(eventId: number | null) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ eventId: number | null; stations: JudgeStation[]; error: boolean; loading: boolean }>({
    eventId: null, stations: [], error: false, loading: false,
  });

  useEffect(() => {
    if (!eventId) {
      setState({ eventId: null, stations: [], error: false, loading: false });
      return;
    }
    let active = true;
    setState({ eventId, stations: [], error: false, loading: true });
    (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/judge-assignments/${eventId}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload: { stations?: unknown } = await response.json();
        if (!Array.isArray(payload.stations) || !payload.stations.every(isJudgeStation)) {
          throw new Error('Invalid judge assignments response');
        }
        if (active) setState({ eventId, stations: payload.stations, error: false, loading: false });
      } catch (error) {
        console.error('Failed to load judge assignments:', error);
        if (active) setState({ eventId, stations: [], error: true, loading: false });
      }
    })();
    return () => { active = false; };
  }, [eventId, version]);

  return {
    ...state,
    loading: state.eventId !== eventId || state.loading,
    retry: () => setVersion(value => value + 1),
  };
}
