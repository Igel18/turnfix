import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ClubImportIds from '../../components/ClubImportIds';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

afterEach(() => vi.unstubAllGlobals());

describe('club import identifiers', () => {
  it('saves string identifiers and displays conflicts returned by the server', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ verID: '', verDTBKennung: '', conflicts: [] }) })
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: true, json: async () => ({
        verID: '00123', verDTBKennung: 'A', conflicts: [{ type: 'verID', value: '00123', clubId: 2, clubName: 'Club B' }],
      }) });
    vi.stubGlobal('fetch', fetchMock);
    render(<ClubImportIds clubId={1} />);
    const id = await screen.findByLabelText('clubs.importIds.verID');
    await waitFor(() => expect(id).toBeEnabled());
    fireEvent.change(id, { target: { value: '00123' } });
    fireEvent.change(screen.getByLabelText('clubs.importIds.verDTBKennung'), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: 'clubs.importIds.save' }));
    await screen.findByText(/Club B/);
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/clubs/1/import-ids', expect.objectContaining({
      method: 'PUT', body: JSON.stringify({ verID: '00123', verDTBKennung: 'A' }),
    }));
    expect(screen.getByRole('alert')).toHaveTextContent('00123');
  });

  it('does not allow saving when loading identifiers fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    render(<ClubImportIds clubId={1} />);
    await screen.findByRole('alert');
    expect(screen.getByRole('button', { name: 'clubs.importIds.save' })).toBeDisabled();
  });
});
