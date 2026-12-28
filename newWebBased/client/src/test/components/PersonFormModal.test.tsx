import { render, screen } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import PersonFormModal from '@/components/PersonFormModal';
import de from '@/i18n/locales/de.json';
import en from '@/i18n/locales/en.json';

const formData = {
  var_vorname: '', var_nachname: '', var_email: '', var_telefon: '', var_fax: '',
  var_adresse: '', var_plz: '', var_ort: '', int_vereineid: '', var_gymnet_id: '',
  dat_geburtstag: '', var_geschlecht: '', var_land: '',
};

describe('person form localization', () => {
  it.each([
    ['de', 'Person hinzufügen', 'Vorname', 'Nachname', 'Telefon', 'Adresse', 'PLZ', 'Stadt', 'Speichern'],
    ['en', 'Add Person', 'First Name', 'Last Name', 'Phone', 'Address', 'ZIP Code', 'City', 'Save'],
  ])('renders the form in %s', async (language, title, firstName, lastName, phone, address, zip, city, save) => {
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({
      lng: language, resources: { de: { translation: de }, en: { translation: en } },
      interpolation: { escapeValue: false },
    });
    render(<I18nextProvider i18n={i18n}><PersonFormModal isOpen onClose={vi.fn()} editingPerson={null}
      formData={formData} setFormData={vi.fn()} onSubmit={vi.fn()} clubs={[]} clubsStatus="ready" onRetryClubs={vi.fn()} /></I18nextProvider>);
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
    for (const label of [firstName, lastName, phone, address, zip, city]) {
      expect(screen.getByLabelText(new RegExp(`^${label}`))).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: save })).toBeInTheDocument();
  });
});
