import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EventStaff from '../../pages/EventStaff';

const t = (key: string) => key;
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t }) }));
vi.mock('../../contexts/EventContext', () => ({ useEvent: () => ({ selectedEvent: { int_eventid: 42 } }) }));
vi.mock('../../components/templates/EventManagementTemplate', () => ({
  EventManagementTemplate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../../components/UnifiedModal', () => ({ UnifiedConfirmModal: () => null }));

const staff = [{
  int_veranstaltungen_mitarbeiterid: 9, int_personenid: 7, var_aufgabe: 'Help',
  tfx_personen: { int_personenid: 7, var_vorname: 'Alex', var_nachname: 'Test', tfx_verein: { var_name: 'Club A' } },
  tfx_aufgaben: [{ int_veranstaltungen_mitarbeiter_aufgabenid: 4, var_bezeichnung: 'Judge' }],
}];

afterEach(() => vi.unstubAllGlobals());

describe('event staff page', () => {
  it('shows imported duties and saves an edited task for the selected event', async () => {
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (options?.method === 'PUT') return { ok: true };
      if (url === '/api/event-staff/42') return { ok: true, json: async () => ({ staff }) };
      if (url.startsWith('/api/persons')) return { ok: true, json: async () => ({ persons: [], pagination: { hasMore: false } }) };
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MemoryRouter><EventStaff /></MemoryRouter>);
    expect(await screen.findByText('Club A')).toBeInTheDocument();
    expect(screen.getByText('Judge (eventStaff.importedTask)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'eventStaff.edit' }));
    fireEvent.change(screen.getAllByLabelText('eventStaff.task')[1], { target: { value: 'Lead' } });
    fireEvent.click(screen.getByRole('button', { name: 'eventStaff.save' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/event-staff/42/9', expect.objectContaining({
      method: 'PUT', body: JSON.stringify({ task: 'Lead' }),
    })));
  });

  it('shows an import conflict instead of reporting success', async () => {
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (options?.method === 'POST') return { ok: false, json: async () => ({ error: 'Vereinskennung mehrdeutig' }) };
      if (url === '/api/event-staff/42') return { ok: true, json: async () => ({ staff }) };
      if (url.startsWith('/api/persons')) return { ok: true, json: async () => ({ persons: [], pagination: { hasMore: false } }) };
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MemoryRouter><EventStaff /></MemoryRouter>);
    await screen.findByText('Club A');
    fireEvent.change(screen.getByLabelText('eventStaff.import'), {
      target: { files: [new File(['test'], 'staff.xlsx')] },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Vereinskennung mehrdeutig');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
