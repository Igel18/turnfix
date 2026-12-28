import React from 'react';
import UnifiedModal from './UnifiedModal';
import { useTranslation } from 'react-i18next';

interface Person {
  int_personenid: number;
  var_vorname: string;
  var_nachname: string;
  var_email?: string;
  var_telefon?: string;
  var_fax?: string;
  var_adresse?: string;
  var_plz?: string;
  var_ort?: string;
}

interface FormData {
  var_vorname: string;
  var_nachname: string;
  var_email: string;
  var_telefon: string;
  var_fax: string;
  var_adresse: string;
  var_plz: string;
  var_ort: string;
  int_vereineid: string;
  var_gymnet_id: string;
  dat_geburtstag: string;
  var_geschlecht: string;
  var_land: string;
}

interface PersonFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingPerson: Person | null;
  formData: FormData;
  setFormData: React.Dispatch<React.SetStateAction<FormData>>;
  onSubmit: (e: React.FormEvent) => void;
  clubs: Array<{ int_vereineid: number; var_name: string }>;
  clubsStatus: 'loading' | 'ready' | 'error';
  onRetryClubs: () => void;
}

const PersonFormModal: React.FC<PersonFormModalProps> = ({
  isOpen,
  onClose,
  editingPerson,
  formData,
  setFormData,
  onSubmit,
  clubs,
  clubsStatus,
  onRetryClubs
}) => {
  const { t } = useTranslation();
  const handleInputChange = (field: keyof FormData, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  return (
    <UnifiedModal
      isOpen={isOpen}
      onClose={onClose}
      title={t(editingPerson ? 'persons.editPerson' : 'persons.addPerson')}
      size="2xl"
      showFooter={false}
    >
      <form onSubmit={onSubmit} className="space-y-4">
          {/* Name fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="person-first-name" className="block text-sm font-medium text-gray-700 mb-1">
                {t('persons.form.firstName')} *
              </label>
              <input
                type="text"
                id="person-first-name"
                value={formData.var_vorname}
                onChange={(e) => handleInputChange('var_vorname', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>
            <div>
              <label htmlFor="person-last-name" className="block text-sm font-medium text-gray-700 mb-1">
                {t('persons.form.lastName')} *
              </label>
              <input
                type="text"
                id="person-last-name"
                value={formData.var_nachname}
                onChange={(e) => handleInputChange('var_nachname', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="person-club" className="block text-sm font-medium text-gray-700 mb-1">
              {t('persons.club.label')}
            </label>
            <select id="person-club" value={formData.int_vereineid} disabled={clubsStatus !== 'ready'}
              onChange={event => handleInputChange('int_vereineid', event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2">
              <option value="">{t('persons.club.none')}</option>
              {clubs.map(club => <option key={club.int_vereineid} value={club.int_vereineid}>{club.var_name}</option>)}
            </select>
            {clubsStatus === 'loading' && <p>{t('persons.club.loading')}</p>}
            {clubsStatus === 'error' && <p role="alert">{t('persons.club.loadError')} <button type="button" onClick={onRetryClubs} className="underline">{t('persons.club.retry')}</button></p>}
          </div>

          <div>
            <label htmlFor="person-gymnet-id" className="block text-sm font-medium text-gray-700 mb-1">
              {t('persons.gymnetId.label')}
            </label>
            <input id="person-gymnet-id" type="text" maxLength={255} value={formData.var_gymnet_id}
              onChange={event => handleInputChange('var_gymnet_id', event.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2" />
            <p className="text-sm text-gray-500">{t('persons.gymnetId.help')}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="text-sm">{t('persons.importFields.birthDate')}
              <input type="date" value={formData.dat_geburtstag}
                onChange={event => handleInputChange('dat_geburtstag', event.target.value)}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm">{t('persons.importFields.gender')}
              <input type="text" maxLength={64} value={formData.var_geschlecht}
                onChange={event => handleInputChange('var_geschlecht', event.target.value)}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm">{t('persons.importFields.country')}
              <input type="text" maxLength={150} value={formData.var_land}
                onChange={event => handleInputChange('var_land', event.target.value)}
                className="block w-full rounded-lg border border-gray-300 px-3 py-2" />
            </label>
          </div>

          {/* Contact fields */}
          <div>
            <label htmlFor="person-email" className="block text-sm font-medium text-gray-700 mb-1">
              {t('persons.form.email')}
            </label>
            <input
              type="email"
              id="person-email"
              value={formData.var_email}
              onChange={(e) => handleInputChange('var_email', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="person-phone" className="block text-sm font-medium text-gray-700 mb-1">
                {t('persons.form.phone')}
              </label>
              <input
                type="tel"
                id="person-phone"
                value={formData.var_telefon}
                onChange={(e) => handleInputChange('var_telefon', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label htmlFor="person-fax" className="block text-sm font-medium text-gray-700 mb-1">
                {t('persons.form.fax')}
              </label>
              <input
                type="tel"
                id="person-fax"
                value={formData.var_fax}
                onChange={(e) => handleInputChange('var_fax', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Address fields */}
          <div>
            <label htmlFor="person-address" className="block text-sm font-medium text-gray-700 mb-1">
              {t('persons.form.address')}
            </label>
            <input
              type="text"
              id="person-address"
              value={formData.var_adresse}
              onChange={(e) => handleInputChange('var_adresse', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="person-zip" className="block text-sm font-medium text-gray-700 mb-1">
                {t('persons.form.zipCode')}
              </label>
              <input
                type="text"
                id="person-zip"
                value={formData.var_plz}
                onChange={(e) => handleInputChange('var_plz', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="person-city" className="block text-sm font-medium text-gray-700 mb-1">
                {t('persons.form.city')}
              </label>
              <input
                type="text"
                id="person-city"
                value={formData.var_ort}
                onChange={(e) => handleInputChange('var_ort', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Form buttons */}
          <div className="flex justify-end space-x-3 pt-6">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500"
            >
              {t('persons.form.cancel')}
            </button>
            <button
              type="submit"
              disabled={clubsStatus !== 'ready'}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              {t('persons.form.save')}
            </button>
          </div>
        </form>
    </UnifiedModal>
  );
};

export default PersonFormModal;
