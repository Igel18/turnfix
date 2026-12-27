import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ParticipantStatusManagement } from '@/pages/ParticipantStatusManagement';

vi.mock('@/contexts/EventContext', () => ({
  useEvent: () => ({ selectedEvent: { int_eventid: 1 } }),
  useOptionalEvent: () => ({ selectedEvent: { int_eventid: 1 } }),
}));
vi.mock('@/utils/socket', () => ({ default: () => ({ emit: vi.fn(), on: vi.fn(), off: vi.fn() }) }));
vi.mock('@/utils/api', () => ({
  apiGet: vi.fn((url: string) => Promise.resolve(url.includes('statuses') ? [] : {
    participants: [{
      wertungenId: 1, participantId: 1, firstName: 'Anna', lastName: 'Test',
      riege: 'Rot', competitionName: 'Wettkampf', statusName: 'Bereit', statusColor: '#00ff00',
    }],
  })),
  apiRequest: vi.fn(),
}));
vi.mock('@/hooks/useEventSquads', () => ({
  useEventSquads: () => ({
    squads: [{ name: 'Rot', backgroundColor: '#ff0000', textColor: '#ffffff' }],
    error: false,
    retry: vi.fn(),
  }),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('colors the squad independently of the participant status', async () => {
  render(<MemoryRouter><ParticipantStatusManagement /></MemoryRouter>);
  const squad = await screen.findByText('Rot');
  expect(squad).toHaveStyle({ backgroundColor: '#ff0000', color: '#ffffff' });
  expect(screen.getByText('Bereit')).toBeInTheDocument();
});
