import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GymnetDisciplineMappingModal from '@/components/GymnetDisciplineMappingModal';

vi.mock('react-i18next', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});

afterEach(() => vi.unstubAllGlobals());

describe('GymNet discipline mapping editor', () => {
  it('loads, edits and saves multiple IDs and numbers', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ wedDisIDs: ['1731'], wedDisNrs: ['160', '269'] }) })
      .mockResolvedValueOnce({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<GymnetDisciplineMappingModal discipline={{ id: 7, name: 'Sprung' }} onClose={onClose} />);
    const input = await screen.findByDisplayValue('1731');
    await user.clear(input);
    await user.type(input, '1731, 2000');
    await user.click(screen.getByRole('button', { name: 'common.save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenLastCalledWith('/api/disciplines/7/gymnet-mapping', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ wedDisIDs: ['1731', '2000'], wedDisNrs: ['160', '269'] }),
    }));
  });

  it('shows conflicts and permits corrections', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ wedDisIDs: [], wedDisNrs: [] }) })
      .mockResolvedValueOnce({ ok: false, status: 409 })
      .mockResolvedValueOnce({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<GymnetDisciplineMappingModal discipline={{ id: 7, name: 'Sprung' }} onClose={onClose} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'common.save' })).toBeEnabled());
    await user.type(screen.getByLabelText('wedDisID'), '1731');
    await user.click(screen.getByRole('button', { name: 'common.save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('disciplines.gymnet.conflict');
    await user.clear(screen.getByLabelText('wedDisID'));
    await user.type(screen.getByLabelText('wedDisID'), '1732');
    await user.click(screen.getByRole('button', { name: 'common.save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('does not allow saving empty mappings if loading fails', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false });
    vi.stubGlobal('fetch', fetchMock);
    render(<GymnetDisciplineMappingModal discipline={{ id: 7, name: 'Sprung' }} onClose={vi.fn()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('disciplines.gymnet.loadError');
    expect(screen.getByRole('button', { name: 'common.save' })).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
