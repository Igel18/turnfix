import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useTeams } from '@/pages/Teams/hooks/useTeams';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe('Team competition loading', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('loads all event competitions with their types and numbers for the team form', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => url.startsWith('/api/competitions')
        ? [
            { id: 1, number: '101', name: 'Turnen', competitionType: 1 },
            { id: 2, number: '102', name: 'Turnen', competitionType: 1 },
            { id: 3, number: '103', name: 'Einzel', competitionType: 0 }
          ]
        : url.startsWith('/api/clubs') ? { clubs: [] }
          : url.startsWith('/api/squad-management?') ? { squads: [{ name: 'A' }, { name: 'B' }, { name: 'virtual', isVirtual: true }] }
            : { teams: [] }
    }));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useTeams('42'));
    await waitFor(() => expect(result.current.competitions).toHaveLength(3));
    expect(result.current.competitions.map(c => c.number)).toEqual(['101', '102', '103']);
    await waitFor(() => expect(result.current.squads).toEqual([{ name: 'A' }, { name: 'B' }]));
    expect(fetchMock).toHaveBeenCalledWith('/api/competitions?eventId=42&limit=1000');
    expect(fetchMock.mock.calls.some(([url]) => /^\/api\/squad-management\?eventId=42/.test(url))).toBe(true);
  });

  it('saves the selected squad when creating a team', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => url.startsWith('/api/teams')
        ? url === '/api/teams' ? { id: 9 } : { teams: [] }
        : url.startsWith('/api/competitions') ? [] : url.startsWith('/api/clubs') ? { clubs: [] } : { squads: [] }
    }));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useTeams('42'));
    await waitFor(() => expect(result.current.competitions).toBeDefined());
    await result.current.saveTeam(
      { clubId: '1', competitionId: '2', number: '3', riege: 'B', startNumber: '' },
      null
    );
    const createCall = fetchMock.mock.calls.find(([url]) => url === '/api/teams');
    expect(JSON.parse(createCall?.[1]?.body as string)).toMatchObject({ riege: 'B' });
  });

  it('saves the selected squad when editing a team', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => url.startsWith('/api/teams') ? { teams: [] } : { squads: [] }
    }));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useTeams('42'));
    await result.current.saveTeam(
      { clubId: '1', competitionId: '2', number: '3', riege: 'C', startNumber: '' },
      {
        id: 9, name: 'TV - Team 3', clubId: 1, clubName: 'TV',
        competitionId: 2, competitionName: 'Team', number: 3, riege: null,
        startNumber: null, memberCount: 0
      }
    );
    const updateCall = fetchMock.mock.calls.find(([url]) => url === '/api/teams/9');
    expect(JSON.parse(updateCall?.[1]?.body as string)).toMatchObject({ riege: 'C' });
  });
});
