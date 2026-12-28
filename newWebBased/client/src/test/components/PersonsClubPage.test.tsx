import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PersonsUnified from '../../pages/PersonsUnified';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../components/UnifiedModal', () => ({
  default: ({ children, isOpen }: { children: React.ReactNode; isOpen: boolean }) => isOpen ? children : null,
  UnifiedConfirmModal: () => null,
}));
vi.mock('../../components/DatabaseManagementTemplate', () => ({
  DatabaseManagementTemplate: ({ data, renderTableRow }: {
    data: Array<{ int_personenid: number }>;
    renderTableRow: (person: { int_personenid: number }) => React.ReactNode;
  }) => <table><tbody>{data.map(renderTableRow)}</tbody></table>,
}));

afterEach(() => vi.unstubAllGlobals());

describe('person club page', () => {
  it('shows the club and sends a cleared club association when editing', async () => {
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (options?.method === 'PUT') return { ok: true };
      if (url.startsWith('/api/persons')) return {
        ok: true,
        json: async () => ({ persons: [{
          int_personenid: 7, var_vorname: 'Anna', var_nachname: 'Test',
          int_vereineid: 42, verein_name: 'Club A',
        }] }),
      };
      if (url.startsWith('/api/clubs')) return {
        ok: true,
        json: async () => ({ clubs: [{ int_vereineid: 42, var_name: 'Club A' }], pagination: { hasMore: false } }),
      };
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<PersonsUnified />);
    expect(await screen.findByText('Club A')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('persons.editPerson'));
    const select = screen.getByLabelText('persons.club.label');
    await waitFor(() => expect(select).toHaveValue('42'));
    fireEvent.change(select, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('persons.gymnetId.label'), { target: { value: '000100' } });
    fireEvent.click(screen.getByRole('button', { name: 'persons.form.save' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/persons/7', expect.objectContaining({
      method: 'PUT',
      body: expect.stringContaining('"int_vereineid":null'),
    })));
    expect(fetchMock).toHaveBeenCalledWith('/api/persons/7', expect.objectContaining({
      body: expect.stringContaining('"var_gymnet_id":"000100"'),
    }));
  });
});
