import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useSquads } from '@/pages/SquadManagement/hooks/useSquads';

const api = vi.hoisted(() => ({
  apiGet: vi.fn().mockResolvedValue({ squads: [] }),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));

vi.mock('@/utils/api', () => api);
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe('squad deletion conflicts', () => {
  it.each([
    ['SQUAD_HAS_DEVICES', 'squadManagement.messages.deleteBlockedByDevices'],
    ['SQUAD_CONCURRENT_CHANGE', 'squadManagement.messages.deleteConcurrentChange'],
  ])('shows the corresponding message for %s', async (code, message) => {
    api.apiDelete.mockRejectedValueOnce({ response: { status: 409, data: { code } } });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { result } = renderHook(() => useSquads('4'));
      await act(async () => { await result.current.requestDeleteSquad('rot'); });
      await act(async () => {
        await expect(result.current.confirmDeleteSquad()).rejects.toThrow(message);
      });
      expect(api.apiDelete).toHaveBeenCalledWith('/squad-management/delete?squadName=rot&eventId=4');
    } finally {
      consoleError.mockRestore();
    }
  });
});
