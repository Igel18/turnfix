import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useAutoAssign } from '@/pages/SquadManagement/hooks/useAutoAssign'
import { apiPost } from '@/utils/api'

vi.mock('@/utils/api', () => ({ apiGet: vi.fn(), apiPost: vi.fn().mockResolvedValue({}) }))

describe('automatic squad assignment', () => {
  it('submits the colors of the selected proposal', async () => {
    const { result } = renderHook(() => useAutoAssign())
    await act(() => result.current.applyProposal(42, {
      id: 1,
      squads: [{
        name: 'mSchwarz', colorName: 'Schwarz', backgroundColor: '#000000', textColor: '#ffffff',
        genderGroup: 'male', ageCategory: null, isBreak: false,
        participants: [{ id: 7, firstname: '', lastname: '', club: '', clubId: 1, gender: 'male', age: null, birthYear: null }],
      }],
      stats: { totalSquads: 1, totalParticipants: 1, avgParticipantsPerSquad: 1, minParticipantsPerSquad: 1, maxParticipantsPerSquad: 1, breakSquads: 0, genderDistribution: {} },
    }))
    expect(apiPost).toHaveBeenCalledWith('/squad-management/auto-assign/apply', {
      eventId: 42, clearExisting: true,
      squads: [{ name: 'mSchwarz', participantIds: [7], backgroundColor: '#000000', textColor: '#ffffff' }],
    })
  })
})
