import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LiveScoreUpdates from '@/components/LiveScoreUpdates';

const socket = vi.hoisted(() => ({ on: vi.fn(), off: vi.fn(), emit: vi.fn(), connected: false }));
vi.mock('@/utils/socket', () => ({ default: () => socket }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/hooks/useEventSquads', () => ({
  useEventSquads: () => ({
    squads: [{ name: 'rot', backgroundColor: '#ff0000', textColor: '#ffffff' }],
    error: false,
    retry: vi.fn(),
  }),
}));

describe('live score squad colors', () => {
  it('displays the configured colors for a squad in a live score update', () => {
    render(<LiveScoreUpdates eventId={4} />);
    const handler = socket.on.mock.calls.find(([event]) => event === 'score-updated')?.[1];
    expect(handler).toBeDefined();
    act(() => handler({ firstname: 'Anna', lastname: 'Test', squadName: 'rot', score: 10 }));
    expect(screen.getByText('rot')).toHaveStyle({ backgroundColor: '#ff0000', color: '#ffffff' });
  });
});
