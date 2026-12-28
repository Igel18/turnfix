import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EventStaff from '../../pages/EventStaff';

const t = (key: string) => key;
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t }) }));
vi.mock('../../contexts/EventContext', () => ({ useEvent: () => ({ selectedEvent: { int_eventid: 42 } }) }));
vi.mock('../../components/templates/EventManagementTemplate', () => ({
  EventManagementTemplate: ({ children, showAddButton, onAdd, addButtonText }: {
    children: React.ReactNode; showAddButton: boolean; onAdd: () => void; addButtonText: string;
  }) => <><header>{showAddButton && <button onClick={onAdd}>{addButtonText}</button>}</header>{children}</>,
  UnifiedActionButtons: ({ onEdit, onDelete, editTitle, deleteTitle }: {
    onEdit: () => void; onDelete: () => void; editTitle: string; deleteTitle: string;
  }) => <><button onClick={onEdit} title={editTitle}>{editTitle}</button><button onClick={onDelete} title={deleteTitle}>{deleteTitle}</button></>,
}));

const staff = [{
  int_veranstaltungen_mitarbeiterid: 9, int_personenid: 7, var_aufgabe: 'Help',
  tfx_personen: { int_personenid: 7, var_vorname: 'Alex', var_nachname: 'Test', tfx_verein: { var_name: 'Club A' } },
  tfx_aufgaben: [{ int_veranstaltungen_mitarbeiter_aufgabenid: 4, var_bezeichnung: 'Judge', int_aufgabentypid: null }],
  tfx_manuelle_aufgaben: [],
}];
const types = [{ int_aufgabentypid: 1, var_wa_nr: '22', var_bezeichnung: 'Judge', var_statistik_kategorie: 'judge' }];

afterEach(() => vi.unstubAllGlobals());

describe('event staff page', () => {
  it('shows imported duties and saves an edited task for the selected event', async () => {
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (options?.method === 'PUT') return { ok: true };
      if (url === '/api/event-staff/42') return { ok: true, json: async () => ({ staff }) };
      if (url === '/api/event-staff/task-types') return { ok: true, json: async () => ({ types }) };
      if (url.startsWith('/api/persons')) return { ok: true, json: async () => ({ persons: [], pagination: { hasMore: false } }) };
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MemoryRouter><EventStaff /></MemoryRouter>);
    expect(await screen.findByText('Club A')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'eventStaff.title (1)' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'eventStaff.taskTypes' })).not.toBeInTheDocument();
    expect(screen.getByText('Judge (eventStaff.importedTask)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'eventStaff.edit' }));
    expect(screen.getByRole('dialog', { name: 'eventStaff.edit' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('eventStaff.task'), { target: { value: 'Lead' } });
    fireEvent.click(screen.getByRole('button', { name: 'eventStaff.save' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/event-staff/42/9', expect.objectContaining({
      method: 'PUT', body: JSON.stringify({ task: 'Lead', manualTypeIds: [], importedTypes: [] }),
    })));
  });

  it('adds an existing person through the standard dialog', async () => {
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (options?.method === 'POST') return { ok: true };
      if (url === '/api/event-staff/42') return { ok: true, json: async () => ({ staff }) };
      if (url === '/api/event-staff/task-types') return { ok: true, json: async () => ({ types }) };
      if (url.startsWith('/api/persons')) return { ok: true, json: async () => ({
        persons: [{ int_personenid: 8, var_vorname: 'Robin', var_nachname: 'Test' }], pagination: { hasMore: false },
      }) };
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MemoryRouter><EventStaff /></MemoryRouter>);
    await screen.findByText('Club A');
    fireEvent.click(screen.getByRole('button', { name: 'eventStaff.add' }));
    expect(screen.getByRole('dialog', { name: 'eventStaff.add' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'eventStaff.save' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('eventStaff.person'), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText('eventStaff.task'), { target: { value: 'Help' } });
    fireEvent.click(screen.getByRole('button', { name: 'eventStaff.save' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/event-staff/42', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ personId: 8, task: 'Help', manualTypeIds: [] }),
    })));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows an import conflict instead of reporting success', async () => {
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (options?.method === 'POST') return { ok: false, json: async () => ({ error: 'Vereinskennung mehrdeutig' }) };
      if (url === '/api/event-staff/42') return { ok: true, json: async () => ({ staff }) };
      if (url === '/api/event-staff/task-types') return { ok: true, json: async () => ({ types }) };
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

  it('resolves import conflicts and resubmits the selected task type', async () => {
    let uploads = 0;
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (options?.method === 'POST') {
        uploads++;
        if (uploads === 1) return { ok: false, json: async () => ({
          code: 'TASK_MAPPING_REQUIRED', tasks: [{ number: '22', name: 'Judge', candidateIds: [1] }],
        }) };
        return { ok: true, json: async () => ({ persons: 1, tasks: 1 }) };
      }
      if (url === '/api/event-staff/42') return { ok: true, json: async () => ({ staff }) };
      if (url === '/api/event-staff/task-types') return { ok: true, json: async () => ({ types }) };
      if (url.startsWith('/api/persons')) return { ok: true, json: async () => ({ persons: [], pagination: { hasMore: false } }) };
      throw new Error(`Unexpected request ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MemoryRouter><EventStaff /></MemoryRouter>);
    await screen.findByText('Club A');
    fireEvent.change(screen.getByLabelText('eventStaff.import'), { target: { files: [new File(['test'], 'staff.xlsx')] } });
    const select = await screen.findByLabelText('22 · Judge');
    fireEvent.change(select, { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'eventStaff.continueImport' }));
    await waitFor(() => expect(uploads).toBe(2));
    const body = fetchMock.mock.calls.filter(call => call[1]?.method === 'POST')[1][1]?.body as FormData;
    expect(JSON.parse(String(body.get('mappings')))).toEqual([{ number: '22', name: 'Judge', typeId: 1 }]);
  });
});
