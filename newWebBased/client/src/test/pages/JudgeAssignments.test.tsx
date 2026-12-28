import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import jsPDF from 'jspdf';
import JudgeAssignments from '../../pages/JudgeAssignments';
import * as pdf from '../../pages/judgeAssignmentsPdf';

const t = (key: string) => key;
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t }) }));
vi.mock('../../contexts/EventContext', () => ({
  useEvent: () => ({ selectedEvent: { int_eventid: 42 } }),
  useOptionalEvent: () => ({ selectedEvent: { int_eventid: 42 } }),
}));
vi.mock('../../utils/api', () => ({ apiGet: () => Promise.resolve({ build: { gitHash: 'test' } }) }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(conflict = false) {
  const judge = { id: 11, staffId: 9, firstName: 'Alex', lastName: 'Test', club: 'Club A' };
  const stations = [
    { round: 1, lane: 1, disciplineId: 1, disciplineName: 'Floor', stale: false, judges: [judge] },
    { round: 1, lane: 2, disciplineId: 1, disciplineName: 'Floor', stale: false, judges: [] as typeof judge[] },
    { round: 1, lane: 3, disciplineId: 2, disciplineName: 'Vault', stale: true, judges: [{ ...judge, id: 12 }] },
    { round: 2, lane: 1, disciplineId: 2, disciplineName: 'Vault', stale: false, judges: [] as typeof judge[] },
  ];
  const staff = [{
    int_veranstaltungen_mitarbeiterid: 9, var_aufgabe: null,
    tfx_personen: { var_vorname: 'Alex', var_nachname: 'Test', tfx_verein: { var_name: 'Club A' } },
    tfx_aufgaben: [],
  }];
  const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
    if (options?.method === 'POST') {
      if (conflict) return { ok: false, status: 409 };
      const body = JSON.parse(String(options.body));
      const station = stations.find(item => item.round === body.round && item.lane === body.lane && item.disciplineId === body.disciplineId);
      if (!station) throw new Error('Station not found');
      station.judges.push({ ...judge, id: 13 });
      return { ok: true };
    }
    if (options?.method === 'PUT') {
      if (conflict) return { ok: false, status: 409 };
      const body = JSON.parse(String(options.body));
      const id = Number(url.split('/').pop());
      const existing = stations.flatMap(item => item.judges).find(item => item.id === id);
      const target = stations.find(item => item.round === body.round && item.lane === body.lane && item.disciplineId === body.disciplineId);
      if (!existing || !target) throw new Error('Assignment or station not found');
      for (const station of stations) station.judges = station.judges.filter(item => item.id !== id);
      target.judges.push(existing);
      return { ok: true };
    }
    if (options?.method === 'DELETE') {
      const id = Number(url.split('/').pop());
      for (const station of stations) station.judges = station.judges.filter(item => item.id !== id);
      return { ok: true };
    }
    if (url === '/api/judge-assignments/42') return {
      ok: true,
      json: async () => structuredClone({ rounds: [1, 2], stations, unassignedCompetitions: [{ id: 4, round: 1, name: 'No lane', number: null }] }),
    };
    if (url === '/api/event-staff/42') return { ok: true, json: async () => ({ staff }) };
    throw new Error(`Unexpected request ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<MemoryRouter><JudgeAssignments /></MemoryRouter>);
  return fetchMock;
}

describe('judge assignments page', () => {
  it('adds an assignment from the standard page action', async () => {
    const fetchMock = setup();
    expect(screen.queryByRole('link', { name: 'judgeAssignments.manageStaff' })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'judgeAssignments.addAssignment' }));
    const dialog = screen.getByRole('dialog', { name: 'judgeAssignments.addAssignment' });
    expect(within(dialog).getByRole('button', { name: 'common.save' })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('judgeAssignments.people'), { target: { value: '9' } });
    fireEvent.change(within(dialog).getByLabelText('judgeAssignments.stations'), { target: { value: '1:2:1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'common.save' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/judge-assignments/42', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ staffId: 9, disciplineId: 1, round: 1, lane: 2 }),
    })));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('allows the same person on another lane and removes an assignment', async () => {
    const fetchMock = setup();
    expect(await screen.findByRole('status')).toHaveTextContent('No lane');
    fireEvent.click(screen.getByRole('button', { name: /Floor.*judgeAssignments.lane 2/ }));
    fireEvent.click(screen.getByRole('button', { name: 'judgeAssignments.assignPerson' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/judge-assignments/42', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ staffId: 9, disciplineId: 1, round: 1, lane: 2 }),
    })));
    const assigned = screen.getByRole('region', { name: 'judgeAssignments.assigned' });
    const remove = await within(assigned).findByRole('button', { name: 'judgeAssignments.removePerson' });
    fireEvent.click(remove);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'judgeAssignments.remove' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/judge-assignments/42/13', { method: 'DELETE' }));
    await waitFor(() => expect(within(assigned).queryByRole('button', { name: 'judgeAssignments.removePerson' })).not.toBeInTheDocument());
  });

  it('shows stale assignments as removable but prevents adding staff and switches rounds', async () => {
    const fetchMock = setup();
    fireEvent.click(await screen.findByRole('button', { name: /Vault.*judgeAssignments.lane 3/ }));
    expect(screen.getByRole('alert')).toHaveTextContent('judgeAssignments.staleHelp');
    fireEvent.click(screen.getByRole('button', { name: 'judgeAssignments.removePerson' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'judgeAssignments.remove' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/judge-assignments/42/12', { method: 'DELETE' }));
    expect(await screen.findByRole('button', { name: 'judgeAssignments.assignPerson' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('judgeAssignments.round'), { target: { value: '2' } });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Vault.*judgeAssignments.lane 1/ }));
    expect(screen.getByRole('button', { name: 'judgeAssignments.assignPerson' })).toBeEnabled();
  });

  it('reports an assignment conflict without showing a successful assignment', async () => {
    setup(true);
    fireEvent.click(await screen.findByRole('button', { name: /Floor.*judgeAssignments.lane 2/ }));
    fireEvent.click(screen.getByRole('button', { name: 'judgeAssignments.assignPerson' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('judgeAssignments.conflict');
    expect(within(screen.getByRole('region', { name: 'judgeAssignments.assigned' }))
      .queryByRole('button', { name: 'judgeAssignments.removePerson' })).not.toBeInTheDocument();
  });

  it('filters stations and people using the column searches, and retains them after assignment', async () => {
    setup();
    const stationSearch = await screen.findByPlaceholderText('judgeAssignments.searchStations');
    fireEvent.change(stationSearch, { target: { value: 'Floor' } });
    expect(screen.queryByRole('button', { name: /Vault.*judgeAssignments.lane 3/ })).not.toBeInTheDocument();
    const peopleSearch = screen.getByPlaceholderText('judgeAssignments.searchPeople');
    fireEvent.change(peopleSearch, { target: { value: 'absent' } });
    expect(screen.queryByText('Alex Test')).not.toBeInTheDocument();
    fireEvent.change(peopleSearch, { target: { value: 'Alex' } });
    fireEvent.click(screen.getByRole('button', { name: /Floor.*judgeAssignments.lane 2/ }));
    fireEvent.click(screen.getByRole('button', { name: 'judgeAssignments.assignPerson' }));
    await screen.findByRole('button', { name: 'judgeAssignments.removePerson' });
    expect(screen.getByPlaceholderText('judgeAssignments.searchStations')).toHaveValue('Floor');
    expect(screen.getByPlaceholderText('judgeAssignments.searchPeople')).toHaveValue('Alex');
  });

  it('filters stations by lane and clears the filter when the panel closes', async () => {
    setup();
    await screen.findByRole('button', { name: /Floor.*judgeAssignments.lane 1/ });
    fireEvent.click(screen.getByRole('button', { name: 'common.filter' }));
    fireEvent.change(screen.getByLabelText('judgeAssignments.lane'), { target: { value: '2' } });
    expect(screen.queryByRole('button', { name: /Floor.*judgeAssignments.lane 1/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Floor.*judgeAssignments.lane 2/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'common.filter' }));
    expect(screen.getByRole('button', { name: /Floor.*judgeAssignments.lane 1/ })).toBeInTheDocument();
  });

  it('exports the complete event, not only the selected round', async () => {
    const doc = new jsPDF();
    const save = vi.spyOn(doc, 'save').mockReturnValue(doc);
    const create = vi.spyOn(pdf, 'createJudgeAssignmentsPdf').mockReturnValue(doc);
    setup();
    fireEvent.change(await screen.findByLabelText('judgeAssignments.round'), { target: { value: '2' } });
    fireEvent.click(screen.getByTestId('action-export'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'common.exportPdf' }));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      rounds: [1, 2], stations: expect.arrayContaining([expect.objectContaining({ round: 1 }), expect.objectContaining({ round: 2 })]),
    }), expect.objectContaining({ int_eventid: 42 }), t);
    expect(save).toHaveBeenCalledWith('judge-assignments-42.pdf');
  });

  it('reports PDF creation errors', async () => {
    vi.spyOn(pdf, 'createJudgeAssignmentsPdf').mockImplementation(() => { throw new Error('PDF failed'); });
    setup();
    fireEvent.click(await screen.findByTestId('action-export'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'common.exportPdf' }));
    expect(screen.getByRole('alert')).toHaveTextContent('judgeAssignments.pdf.error');
  });

  it('moves an existing assignment through the edit dialog', async () => {
    const fetchMock = setup();
    fireEvent.click(await screen.findByRole('button', { name: /Floor.*judgeAssignments.lane 1/ }));
    fireEvent.click(screen.getByRole('button', { name: 'judgeAssignments.editPerson' }));
    const dialog = screen.getByRole('dialog', { name: 'judgeAssignments.editAssignment' });
    fireEvent.change(within(dialog).getByLabelText('judgeAssignments.stations'), { target: { value: '2:1:2' } });
    fireEvent.click(screen.getByRole('button', { name: 'common.save' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/judge-assignments/42/11', expect.objectContaining({
      method: 'PUT', body: JSON.stringify({ staffId: 9, disciplineId: 2, round: 2, lane: 1 }),
    })));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByLabelText('judgeAssignments.round')).toHaveValue('2'));
    expect(screen.getByRole('button', { name: 'judgeAssignments.removePerson' })).toBeInTheDocument();
  });

  it('keeps the edit dialog open when moving an assignment conflicts', async () => {
    const fetchMock = setup(true);
    fireEvent.click(await screen.findByRole('button', { name: /Floor.*judgeAssignments.lane 1/ }));
    fireEvent.click(screen.getByRole('button', { name: 'judgeAssignments.editPerson' }));
    const dialog = screen.getByRole('dialog', { name: 'judgeAssignments.editAssignment' });
    fireEvent.change(within(dialog).getByLabelText('judgeAssignments.stations'), { target: { value: '2:1:2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'common.save' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('judgeAssignments.conflict');
    expect(within(dialog).getByLabelText('judgeAssignments.stations')).toHaveValue('2:1:2');
    expect(fetchMock).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'DELETE' }));
  });
});
