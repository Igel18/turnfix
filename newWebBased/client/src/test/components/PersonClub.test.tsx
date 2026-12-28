import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PersonFormModal from '../../components/PersonFormModal';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../components/UnifiedModal', () => ({
  default: ({ children }: { children: React.ReactNode }) => children,
}));

function Form({ status }: { status: 'ready' | 'error' }) {
  const [formData, setFormData] = useState({
    var_vorname: 'Anna', var_nachname: 'Test', var_email: '', var_telefon: '', var_fax: '',
    var_adresse: '', var_plz: '', var_ort: '', int_vereineid: '', var_gymnet_id: '',
    dat_geburtstag: '', var_geschlecht: '', var_land: '',
  });
  return <PersonFormModal isOpen onClose={vi.fn()} editingPerson={null} formData={formData}
    setFormData={setFormData} onSubmit={event => event.preventDefault()} clubsStatus={status}
    onRetryClubs={vi.fn()} clubs={[{ int_vereineid: 42, var_name: 'Club A' }]} />;
}

describe('person club selection', () => {
  it('selects and clears an optional club', () => {
    render(<Form status="ready" />);
    const select = screen.getByLabelText('persons.club.label');
    fireEvent.change(select, { target: { value: '42' } });
    expect(select).toHaveValue('42');
    fireEvent.change(select, { target: { value: '' } });
    expect(select).toHaveValue('');
  });

  it('prevents saving when club choices failed to load', () => {
    render(<Form status="error" />);
    expect(screen.getByRole('alert')).toHaveTextContent('persons.club.loadError');
    expect(screen.getByRole('button', { name: 'persons.form.save' })).toBeDisabled();
  });
});
