import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SquadWizardModal } from '@/pages/SquadManagement/components/SquadWizardModal';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const api = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}));
vi.mock('@/utils/api', () => api);

describe('Squad wizard properties', () => {
  it('creates an empty squad with its area, number and colors', async () => {
    api.apiGet.mockImplementation(async (url: string) => url.startsWith('/areas')
      ? { areas: [{ int_bereicheid: 2, var_name: 'Female' }] }
      : { participants: [] });
    api.apiPost.mockResolvedValue({});
    const onDone = vi.fn().mockResolvedValue(undefined);
    render(<SquadWizardModal isOpen mode="create" eventId="4" onDone={onDone} onClose={vi.fn()} />);

    await screen.findByRole('option', { name: 'Female' });
    const nameInput = screen.getByPlaceholderText('squadManagement.createModal.placeholder');
    expect(nameInput).toHaveAttribute('maxLength', '100');
    fireEvent.change(nameInput, { target: { value: 'Riege Gelb' } });
    fireEvent.change(screen.getByLabelText('squadManagement.wizard.number'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('squadManagement.wizard.area'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'squadManagement.wizard.backgroundColor' }));
    fireEvent.change(screen.getByLabelText('squadManagement.wizard.backgroundColor', { selector: 'input[type="color"]' }), { target: { value: '#ff0202' } });
    fireEvent.click(screen.getByRole('button', { name: 'squadManagement.wizard.next' }));
    fireEvent.click(await screen.findByRole('button', { name: 'squadManagement.wizard.save' }));

    await waitFor(() => expect(api.apiPost).toHaveBeenCalledWith('/squad-management/create', {
      eventId: 4, name: 'Riege Gelb', number: 3, areaId: 2, backgroundColor: '#ff0202', textColor: null,
    }));
    expect(onDone).toHaveBeenCalled();
  });

  it('updates colors even when the squad name is unchanged', async () => {
    api.apiGet.mockImplementation(async (url: string) => url.startsWith('/areas')
      ? { areas: [] }
      : { participants: [] });
    api.apiPut.mockResolvedValue({});
    const squad = {
      id: 'rot', name: 'rot', eventId: 4, participantCount: 0,
      participants: [], competitions: [], backgroundColor: '#112233', textColor: '#ffffff',
    };
    render(<SquadWizardModal isOpen mode="edit" squad={squad} eventId="4" onDone={vi.fn()} onClose={vi.fn()} />);
    await screen.findByRole('option', { name: 'squadManagement.wizard.noArea' });
    fireEvent.change(screen.getByLabelText('squadManagement.wizard.backgroundColor', { selector: 'input[type="color"]' }), { target: { value: '#abcdef' } });
    fireEvent.click(screen.getByRole('button', { name: 'squadManagement.wizard.next' }));
    fireEvent.click(await screen.findByRole('button', { name: 'squadManagement.wizard.save' }));
    await waitFor(() => expect(api.apiPut).toHaveBeenCalledWith('/squad-management/update', {
      eventId: 4, oldSquadName: 'rot', newSquadName: 'rot', number: null, areaId: null,
      backgroundColor: '#abcdef', textColor: '#ffffff',
    }));
  });
});
