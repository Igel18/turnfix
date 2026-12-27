import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { EventSelector } from '@/components/EventSelector';
import EventSearchPalette from '@/components/EventSearchPalette';

const event = { int_eventid: 1, var_eventname: 'Test' };
const context = { selectedEvent: event, selectedCompetition: null, selectedSquad: null };
vi.mock('@/contexts/EventContext', () => ({
  useEvent: () => context,
  useOptionalEvent: () => context,
}));
vi.mock('@/utils/api', () => ({ apiGet: vi.fn().mockResolvedValue({ events: [], pagination: { hasMore: false } }) }));
vi.mock('@/hooks/useEventSquads', () => ({
  useEventSquads: () => ({
    squads: [{ name: 'Rote Riege', backgroundColor: '#ff0000', textColor: '#ffffff' }],
    error: false,
    retry: vi.fn(),
  }),
}));
vi.mock('@/hooks/useEventSearch', () => ({
  useEventSearch: () => ({
    results: [{ id: 'Rote Riege', type: 'squad', title: 'Riege Rote Riege', navigationPath: '/squads', prefillSearch: 'Rote Riege' }],
    isLoading: false,
  }),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe('squad colors in event search', () => {
  it('colors a squad result in the event selector', async () => {
    render(<MemoryRouter><EventSelector /></MemoryRouter>);
    await userEvent.type(screen.getByPlaceholderText(/Suche in/), 'Ro');
    expect(screen.getByText('Riege Rote Riege')).toHaveStyle({ backgroundColor: '#ff0000', color: '#ffffff' });
  });

  it('colors a squad result in the search palette', async () => {
    render(<MemoryRouter><EventSearchPalette open onClose={vi.fn()} /></MemoryRouter>);
    await userEvent.type(screen.getByPlaceholderText(/suchen/), 'Ro');
    expect(screen.getByText('Riege Rote Riege')).toHaveStyle({ backgroundColor: '#ff0000', color: '#ffffff' });
  });
});
