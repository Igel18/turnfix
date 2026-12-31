import React from 'react';
import { useTranslation } from 'react-i18next';
import { MIN_COMPETITION_AGE, MAX_COMPETITION_AGE } from '@turnfix/shared';
import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { debugInfo } from '../utils/debug';
import { BlueInfoBox } from '@/components/InfoBoxes';
import UnifiedModal from './UnifiedModal';
import type { CompetitionFormModalProps } from './CompetitionFormModal.types';
import {
  useCompetitionFormDisciplines,
  getDisciplineGenderLabel,
  type DisciplineFilterMode,
} from './useCompetitionFormDisciplines';

const FILTER_MODES: readonly DisciplineFilterMode[] = ['competition', 'all'];
const DEFAULT_FILTER_MODE: DisciplineFilterMode = 'competition';

const CompetitionFormModal: React.FC<CompetitionFormModalProps> = ({
  isOpen,
  onClose,
  editingCompetition,
  formData,
  setFormData,
  onSubmit,
  loading,
  bulkMaxScore,
  setBulkMaxScore,
  handleBulkMaxScore: _handleBulkMaxScore,
}) => {
  const { t } = useTranslation();

  const {
    disciplines,
    areas,
    disciplineGroups,
    selectedDisciplineGroup,
    filteredDisciplines,
    displayedDisciplines,
    showIncompatibleMessage,
    disciplineSearch,
    setDisciplineSearch,
    showSelectedOnly,
    setShowSelectedOnly,
    disciplineFilterMode,
    setDisciplineFilterMode,
    handleDisciplineGroupChange,
    handleDisciplineToggle,
    handleSelectAllVisible,
    handleDeselectAllVisible,
    handleBulkSelectGroup,
  } = useCompetitionFormDisciplines({ isOpen, formData, setFormData, bulkMaxScore });

  const getGenderText = (maleAllowed: boolean, femaleAllowed: boolean) =>
    getDisciplineGenderLabel(maleAllowed, femaleAllowed, {
      both: t('competitionForm.disciplines.genderCompatibility.both'),
      male: t('competitionForm.disciplines.genderCompatibility.male'),
      female: t('competitionForm.disciplines.genderCompatibility.female'),
    });

  return (
    <UnifiedModal
      isOpen={isOpen}
      onClose={onClose}
      title={editingCompetition ? t('competitionForm.title.edit') : t('competitionForm.title.create')}
      size="4xl"
      showFooter={false}
      fullHeight
    >
      <form onSubmit={onSubmit} className="space-y-6">
            {/* Debug Info */}
            {debugInfo(
              <div className="bg-blue-50 border border-blue-200 p-3 rounded text-sm">
                <strong>🔧 Debug Info:</strong><br/>
                • Form Number: "<span className="font-mono text-blue-700">{formData.number || 'EMPTY'}</span>"<br/>
                • Form Name: "<span className="font-mono text-blue-700">{formData.name || 'EMPTY'}</span>"<br/>
                • Age From: <span className="font-mono text-blue-700">{formData.ageFrom}</span> | Age To: <span className="font-mono text-blue-700">{formData.ageTo}</span><br/>
                • Mode: {editingCompetition ? 
                  <span className="text-green-600">EDITING (ID: {editingCompetition.id}, Number: "{editingCompetition.number || 'NULL'}")</span> : 
                  <span className="text-orange-600">CREATING NEW</span>
                }
              </div>
            )}

            {/* Basic Information Section */}
            <div className="bg-gray-50 p-4 rounded-lg">
              <div className="flex items-center mb-4">
                <h3 className="text-lg font-semibold text-gray-900">📋 {t('competitionForm.basicInfo.title')}</h3>
              </div>
              <BlueInfoBox>{t('competitionForm.basicInfo.description')}</BlueInfoBox>
              
              <div className="grid gap-4 md:grid-cols-2 mt-4">
                <div className="bg-yellow-50 border border-yellow-200 p-3 rounded">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    🔢 {t('competitionForm.fields.number.label')}
                  </label>
                  <input
                    type="text"
                    value={formData.number || ''}
                    onChange={(e) => {
                      const value = e.target.value;
                      if (value.length <= 5) {
                        setFormData(prev => ({ ...prev, number: value }));
                      }
                    }}
                    placeholder={t('competitionForm.fields.number.placeholder')}
                    maxLength={5}
                    className="w-full px-3 py-2 border border-yellow-300 rounded-lg focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
                  />
                  <p className="text-xs text-yellow-700 mt-1">{t('competitionForm.fields.number.description')} ({(formData.number || '').length}/5)</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    📝 {t('competitionForm.fields.name.label')} *
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder={t('competitionForm.fields.name.placeholder')}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">{t('competitionForm.fields.name.description')}</p>
                </div>
              </div>
              
              <div className="mt-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  📄 {t('competitionForm.fields.description.label')}
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  placeholder={t('competitionForm.fields.description.placeholder')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  rows={2}
                />
                <p className="text-xs text-gray-500 mt-1">{t('competitionForm.fields.description.description')}</p>
              </div>
            </div>

            {/* Gender, Type and Age Section */}
            <div className="bg-gray-50 p-4 rounded-lg">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">👥 {t('competitionForm.categorySettings.title')}</h3>
              
              <div className="grid gap-4 md:grid-cols-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    🏆 {t('competitionForm.categorySettings.competitionType.label')} *
                  </label>
                  <select
                    value={formData.competitionType}
                    onChange={(e) => setFormData(prev => ({ ...prev, competitionType: parseInt(e.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  >
                    <option value={0}>{t('competitionForm.categorySettings.competitionType.individual')}</option>
                    <option value={1}>{t('competitionForm.categorySettings.competitionType.team')}</option>
                    <option value={2}>{t('competitionForm.categorySettings.competitionType.group')}</option>
                  </select>
                  <p className="text-xs text-gray-500 mt-1">{t('competitionForm.categorySettings.competitionType.description')}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    👥 {t('competitionForm.fields.area.label', 'Bereich')} *
                  </label>
                  <select
                    value={formData.areaId ?? ''}
                    onChange={(e) => {
                      const selectedAreaId = e.target.value ? parseInt(e.target.value) : null;
                      const selectedArea = areas.find(a => a.int_bereicheid === selectedAreaId);
                      // Derive gender from the selected Bereich
                      let derivedGender: 'männlich' | 'weiblich' | 'gemischt' = 'gemischt';
                      if (selectedArea) {
                        const m = selectedArea.bol_maennlich ?? true;
                        const w = selectedArea.bol_weiblich ?? true;
                        if (m && w) derivedGender = 'gemischt';
                        else if (m) derivedGender = 'männlich';
                        else if (w) derivedGender = 'weiblich';
                      }
                      setFormData(prev => ({ ...prev, areaId: selectedAreaId, gender: derivedGender }));
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  >
                    <option value="">{t('competitionForm.fields.area.placeholder', '-- Bereich wählen --')}</option>
                    {areas.map(area => {
                      const m = area.bol_maennlich ?? true;
                      const w = area.bol_weiblich ?? true;
                      const genderLabel = m && w 
                        ? t('competitionForm.fields.gender.options.mixed') 
                        : m 
                        ? t('competitionForm.fields.gender.options.male') 
                        : t('competitionForm.fields.gender.options.female');
                      return (
                        <option key={area.int_bereicheid} value={area.int_bereicheid}>
                          {area.var_name || t('areas.unnamed')} ({genderLabel})
                        </option>
                      );
                    })}
                  </select>
                  <p className="text-xs text-gray-500 mt-1">{t('competitionForm.fields.area.description', 'Der Bereich bestimmt das Geschlecht des Wettkampfs')}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    📅 {t('competitionForm.fields.ageFrom.label')} *
                  </label>
                  <input
                    type="number"
                    min={MIN_COMPETITION_AGE}
                    max={MAX_COMPETITION_AGE}
                    step={1}
                    value={Number.isNaN(formData.ageFrom) ? '' : formData.ageFrom}
                    onChange={(e) => {
                      const newAgeFrom = parseInt(e.target.value);
                      setFormData(prev => ({ 
                        ...prev, 
                        ageFrom: newAgeFrom,
                        // Auto-adjust ageTo if it becomes invalid
                        ageTo: prev.ageTo < newAgeFrom ? newAgeFrom : prev.ageTo
                      }));
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">{t('competitionForm.fields.ageFrom.description')}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    📅 {t('competitionForm.fields.ageTo.label')} (min: {formData.ageFrom} Jahre) *
                  </label>
                  <input
                    type="number"
                    min={formData.ageFrom || MIN_COMPETITION_AGE}
                    max={MAX_COMPETITION_AGE}
                    step={1}
                    value={Number.isNaN(formData.ageTo) ? '' : formData.ageTo || ''}
                    onChange={(e) => setFormData(prev => ({ ...prev, ageTo: parseInt(e.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">{t('competitionForm.fields.ageTo.description')}</p>
                </div>
              </div>
            </div>

            {/* Age Calculation Info */}
            <BlueInfoBox title="Altersberechnung" className="text-sm">
              <p className="text-blue-800">
                📅 <strong>Wichtig:</strong> Das Alter wird basierend auf dem Veranstaltungsdatum berechnet, nicht auf dem heutigen Datum.
                <br />
                🎂 Ein Teilnehmer, der 2005 geboren wurde, wird für eine Veranstaltung 2022 als 17 Jahre alt betrachtet, unabhängig vom aktuellen Alter.
                <br />
                🏆 Dies gewährleistet faire Wettkampfgruppen basierend auf dem Alter des Teilnehmers während der tatsächlichen Veranstaltung.
              </p>
            </BlueInfoBox>

            {/* Competition Settings Section */}
            <div className="bg-gray-50 p-4 rounded-lg">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                ⚙️ {t('competitionForm.competitionSettings.title')}
              </h3>
              <BlueInfoBox>{t('competitionForm.competitionSettings.description')}</BlueInfoBox>
              
              {/* Scheduling Subsection */}
              <div className="mt-4">
                <h4 className="text-md font-medium text-gray-800 mb-3">📅 {t('competitionForm.scheduling.title')}</h4>
                <div className="grid gap-4 md:grid-cols-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      🔄 {t('competitionForm.scheduling.round.label')} *
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={Number.isFinite(formData.round) ? formData.round : ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, round: e.target.value === '' ? Number.NaN : parseInt(e.target.value, 10) }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent invalid:border-red-500 invalid:ring-red-500"
                      required
                    />
                    <p className="text-xs text-gray-500 mt-1">{t('competitionForm.scheduling.round.description')}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      🏃 {t('competitionForm.scheduling.track.label')} *
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={Number.isFinite(formData.track) ? formData.track : ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, track: e.target.value === '' ? Number.NaN : parseInt(e.target.value, 10) }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent invalid:border-red-500 invalid:ring-red-500"
                      required
                    />
                    <p className="text-xs text-gray-500 mt-1">{t('competitionForm.scheduling.track.description')}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      🕐 {t('competitionForm.scheduling.startTime.label')}
                    </label>
                    <input
                      type="time"
                      value={formData.startTime || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, startTime: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <p className="text-xs text-gray-500 mt-1">{t('competitionForm.scheduling.startTime.description')}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      🏃‍♂️ {t('competitionForm.scheduling.warmupTime.label')}
                    </label>
                    <input
                      type="time"
                      value={formData.warmupTime || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, warmupTime: e.target.value }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <p className="text-xs text-gray-500 mt-1">{t('competitionForm.scheduling.warmupTime.description')}</p>
                  </div>
                </div>
              </div>

              {/* Qualification & Scoring Subsection */}
              <div className="mt-6">
                <h4 className="text-md font-medium text-gray-800 mb-3">🏆 {t('competitionForm.qualification.title')}</h4>
                <div className="grid gap-4 md:grid-cols-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      🎯 {t('competitionForm.qualification.qualifiers.label')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="999"
                      value={Number.isFinite(formData.qualifiers) ? formData.qualifiers : ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, qualifiers: e.target.value === '' ? Number.NaN : parseInt(e.target.value, 10) }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <p className="text-xs text-gray-500 mt-1">{t('competitionForm.qualification.qualifiers.description')}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      📊 {t('competitionForm.qualification.evaluations.label')}
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      value={Number.isFinite(formData.evaluations) ? formData.evaluations : ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, evaluations: e.target.value === '' ? Number.NaN : parseInt(e.target.value, 10) }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <p className="text-xs text-gray-500 mt-1">{t('competitionForm.qualification.evaluations.description')}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      🗑️ {t('competitionForm.qualification.dropCount.label')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="5"
                      value={Number.isFinite(formData.dropCount) ? formData.dropCount : ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, dropCount: e.target.value === '' ? Number.NaN : parseInt(e.target.value, 10) }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <p className="text-xs text-gray-500 mt-1">{t('competitionForm.qualification.dropCount.description')}</p>
                  </div>
                </div>
              </div>

              {/* Behavior & Display Subsection */}
              <div className="mt-6">
                <h4 className="text-md font-medium text-gray-800 mb-3">🎛️ {t('competitionForm.behavior.title')}</h4>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-3">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={formData.dropWorstScore}
                        onChange={(e) => setFormData(prev => ({ ...prev, dropWorstScore: e.target.checked }))}
                        className="mr-2 rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">{t('competitionForm.behavior.dropWorstScore.label')}</span>
                    </label>
                    <p className="text-xs text-gray-500 ml-6">{t('competitionForm.behavior.dropWorstScore.description')}</p>

                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={formData.showAgeGroup}
                        onChange={(e) => setFormData(prev => ({ ...prev, showAgeGroup: e.target.checked }))}
                        className="mr-2 rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">{t('competitionForm.behavior.showAgeGroup.label')}</span>
                    </label>
                    <p className="text-xs text-gray-500 ml-6">{t('competitionForm.behavior.showAgeGroup.description')}</p>

                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={formData.isOptionalCompetition}
                        onChange={(e) => setFormData(prev => ({ ...prev, isOptionalCompetition: e.target.checked }))}
                        className="mr-2 rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">{t('competitionForm.behavior.isOptionalCompetition.label')}</span>
                    </label>
                    <p className="text-xs text-gray-500 ml-6">{t('competitionForm.behavior.isOptionalCompetition.description')}</p>

                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={formData.showInfo}
                        onChange={(e) => setFormData(prev => ({ ...prev, showInfo: e.target.checked }))}
                        className="mr-2 rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">{t('competitionForm.behavior.showInfo.label')}</span>
                    </label>
                    <p className="text-xs text-gray-500 ml-6">{t('competitionForm.behavior.showInfo.description')}</p>
                  </div>

                  <div className="space-y-3">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={formData.useCompulsoryProgram}
                        onChange={(e) => setFormData(prev => ({ ...prev, useCompulsoryProgram: e.target.checked }))}
                        className="mr-2 rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">{t('competitionForm.behavior.useCompulsoryProgram.label')}</span>
                    </label>
                    <p className="text-xs text-gray-500 ml-6">{t('competitionForm.behavior.useCompulsoryProgram.description')}</p>

                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={formData.sortAscending}
                        onChange={(e) => setFormData(prev => ({ ...prev, sortAscending: e.target.checked }))}
                        className="mr-2 rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">{t('competitionForm.behavior.sortAscending.label')}</span>
                    </label>
                    <p className="text-xs text-gray-500 ml-6">{t('competitionForm.behavior.sortAscending.description')}</p>

                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={formData.manualSort}
                        onChange={(e) => setFormData(prev => ({ ...prev, manualSort: e.target.checked }))}
                        className="mr-2 rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">{t('competitionForm.behavior.manualSort.label')}</span>
                    </label>
                    <p className="text-xs text-gray-500 ml-6">{t('competitionForm.behavior.manualSort.description')}</p>

                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={formData.useApparatusPoints}
                        onChange={(e) => setFormData(prev => ({ ...prev, useApparatusPoints: e.target.checked }))}
                        className="mr-2 rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">{t('competitionForm.behavior.useApparatusPoints.label')}</span>
                    </label>
                    <p className="text-xs text-gray-500 ml-6">{t('competitionForm.behavior.useApparatusPoints.description')}</p>

                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={formData.showExerciseLevel}
                        onChange={(e) => setFormData(prev => ({ ...prev, showExerciseLevel: e.target.checked }))}
                        className="mr-2 rounded"
                      />
                      <span className="text-sm font-medium text-gray-700">{t('competitionForm.behavior.showExerciseLevel.label')}</span>
                    </label>
                    <p className="text-xs text-gray-500 ml-6">{t('competitionForm.behavior.showExerciseLevel.description')}</p>

                    {/* Age check mode — no DB field, year-only is always the default */}
                    <label className="flex items-center opacity-50 cursor-not-allowed" title={t('competitionForm.behavior.ageCheckByYearOnly.noDbFieldTooltip')}>
                      <input
                        type="checkbox"
                        checked={true}
                        disabled
                        readOnly
                        className="mr-2 rounded cursor-not-allowed"
                      />
                      <span className="text-sm font-medium text-gray-500">{t('competitionForm.behavior.ageCheckByYearOnly.label')}</span>
                    </label>
                    <p className="text-xs text-gray-400 ml-6">{t('competitionForm.behavior.ageCheckByYearOnly.description')}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Discipline Selection Section */}
            <div className="bg-gray-50 p-4 rounded-lg">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">🏅 {t('competitionForm.disciplines.title')}</h3>
              <BlueInfoBox>{t('competitionForm.disciplines.description')}</BlueInfoBox>

              {/* Discipline group filter + bulk max score row */}
              <div className="grid gap-4 md:grid-cols-3 mt-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('competitionForm.disciplines.filterByGroup')}
                  </label>
                  <select
                    value={selectedDisciplineGroup || ''}
                    onChange={(e) => handleDisciplineGroupChange(e.target.value ? parseInt(e.target.value) : null)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                  >
                    <option value="">{t('competitionForm.disciplines.selectGroup')}</option>
                    {disciplineGroups.map(group => (
                      <option key={group.int_disziplinen_gruppenid} value={group.int_disziplinen_gruppenid}>{group.var_name}</option>
                    ))}
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {t('competitionForm.disciplines.bulkMaxScore')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={bulkMaxScore}
                    onChange={(e) => setBulkMaxScore(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                    placeholder="10.0"
                  />
                </div>
                
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleBulkSelectGroup}
                    className="w-full px-4 py-2 bg-blue-500 text-white text-sm rounded-lg hover:bg-blue-600 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                  >
                    {selectedDisciplineGroup 
                      ? t('competitionForm.disciplines.selectGroupAndApply') || 'Gruppe auswählen & Max-Punkte setzen'
                      : t('competitionForm.disciplines.applyToAll')}
                  </button>
                </div>
              </div>

              {/* Incompatible disciplines message */}
              {showIncompatibleMessage && (
                <div className="mt-3 p-3 bg-orange-100 border border-orange-300 rounded-lg">
                  <p className="text-orange-700 text-sm">
                    ⚠️ {t('competitionForm.disciplines.validation.incompatibleRemoved')}
                  </p>
                </div>
              )}

              {/* Search and controls bar */}
              <div className="flex items-center gap-2 mt-4" role="group" aria-label={t('competitionForm.disciplines.filterByGroup')}>
                {FILTER_MODES.map(mode => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDisciplineFilterMode(mode)}
                    aria-pressed={disciplineFilterMode === mode}
                    data-testid={`discipline-filter-mode-${mode}`}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                      disciplineFilterMode === mode
                        ? 'bg-blue-100 border-blue-300 text-blue-800'
                        : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {t(`competitionForm.disciplines.filterMode.${mode}`)}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 mt-2 mb-2">
                <div className="relative flex-1">
                  <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type="text"
                    value={disciplineSearch}
                    onChange={(e) => setDisciplineSearch(e.target.value)}
                    className="w-full pl-9 pr-8 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder={t('competitionForm.disciplines.searchPlaceholder', 'Disziplin suchen...')}
                  />
                  {disciplineSearch && (
                    <button
                      type="button"
                      onClick={() => setDisciplineSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      <XMarkIcon className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowSelectedOnly(!showSelectedOnly)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    showSelectedOnly
                      ? 'bg-blue-100 border-blue-300 text-blue-800'
                      : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {showSelectedOnly 
                    ? t('competitionForm.disciplines.showAll', 'Alle anzeigen')
                    : t('competitionForm.disciplines.showSelected', { count: formData.disciplines.length, defaultValue: `Ausgewählt (${formData.disciplines.length})` })
                  }
                </button>
              </div>

              {/* Select/Deselect all for current filter */}
              {displayedDisciplines.length > 0 && (
                <div className="flex items-center gap-3 mb-2 text-xs">
                  <button
                    type="button"
                    onClick={handleSelectAllVisible}
                    className="text-blue-600 hover:text-blue-800 hover:underline"
                  >
                    {t('competitionForm.disciplines.selectAllVisible', 'Alle sichtbaren auswählen')}
                  </button>
                  <span className="text-gray-300">|</span>
                  <button
                    type="button"
                    onClick={handleDeselectAllVisible}
                    className="text-gray-500 hover:text-gray-700 hover:underline"
                  >
                    {t('competitionForm.disciplines.deselectAllVisible', 'Alle sichtbaren abwählen')}
                  </button>
                  <span className="ml-auto text-gray-400">
                    {displayedDisciplines.length} {t('competitionForm.disciplines.filterStatus.shown', 'angezeigt')}
                    {formData.gender !== 'gemischt' && disciplineFilterMode === DEFAULT_FILTER_MODE && ` · ${t('competitionForm.disciplines.filterStatus.filteredByGender')}`}
                    {selectedDisciplineGroup && ` · ${t('competitionForm.disciplines.filterStatus.filteredByGroup')}`}
                  </span>
                </div>
              )}

              {/* Discipline list (compact checkbox style) */}
              <div className="border border-gray-300 rounded-md max-h-72 overflow-y-auto bg-gray-50">
                {filteredDisciplines.length === 0 ? (
                  <p className="text-gray-500 text-sm p-4">{t('competitionForm.disciplines.noDisciplines', 'Keine Disziplinen verfügbar')}</p>
                ) : displayedDisciplines.length === 0 ? (
                  <p className="text-gray-500 text-sm p-4">
                    {disciplineSearch 
                      ? t('competitionForm.disciplines.noSearchResults', 'Keine Disziplinen gefunden')
                      : t('competitionForm.disciplines.noSelectedDisciplines', 'Keine Disziplinen ausgewählt')
                    }
                  </p>
                ) : (
                  <div className="divide-y divide-gray-200">
                    {displayedDisciplines.map((discipline) => {
                      const isSelected = formData.disciplines.some(d => d.disciplineId === discipline.id);
                      const selectedDiscipline = formData.disciplines.find(d => d.disciplineId === discipline.id);

                      return (
                        <label
                          key={discipline.id}
                          className={`flex items-center gap-3 cursor-pointer px-3 py-2 transition-colors ${
                            isSelected
                              ? 'bg-blue-50 hover:bg-blue-100'
                              : 'hover:bg-white'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleDisciplineToggle(discipline.id)}
                            className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span className="text-sm text-gray-800 flex-1 min-w-0">
                            <span className="font-medium">{discipline.display_name}</span>
                            {discipline.short_name && (
                              <span className="text-gray-400 ml-2 text-xs">[{discipline.short_name}]</span>
                            )}
                            <span className="text-gray-400 ml-2 text-xs">
                              ({getGenderText(discipline.male_allowed, discipline.female_allowed)})
                            </span>
                          </span>
                          {isSelected && (
                            <input
                              type="number"
                              min="0"
                              step="0.1"
                              value={Number.isFinite(selectedDiscipline?.maxScore) ? selectedDiscipline!.maxScore : ''}
                              onChange={(e) => {
                                e.stopPropagation();
                                const maxScore = e.target.value === '' ? Number.NaN : parseFloat(e.target.value);
                                setFormData(prev => ({
                                  ...prev,
                                  disciplines: prev.disciplines.map(d =>
                                    d.disciplineId === discipline.id ? { ...d, maxScore } : d
                                  )
                                }));
                              }}
                              className="w-16 px-2 py-0.5 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-blue-500"
                              placeholder="Max"
                              onClick={(e) => e.stopPropagation()}
                            />
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Selected summary */}
              {formData.disciplines.length > 0 && (
                <div className="mt-2 p-2.5 bg-blue-50 rounded-md border border-blue-200">
                  <p className="text-sm text-blue-800 font-medium">
                    {t('competitionForm.disciplines.selectedCount', { count: formData.disciplines.length, defaultValue: `${formData.disciplines.length} Disziplinen ausgewählt` })}
                  </p>
                  <p className="text-xs text-blue-600 mt-1 line-clamp-2">
                    {formData.disciplines
                      .map(d => disciplines.find(disc => disc.id === d.disciplineId)?.display_name)
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </div>
              )}

              {formData.disciplines.length === 0 && (
                <div className="mt-2 p-3 bg-red-100 border border-red-300 rounded-lg">
                  <p className="text-red-700 text-sm">
                    ⚠️ {t('competitionForm.disciplines.validation.noneSelected')}
                  </p>
                </div>
              )}
            </div>

            {/* Action buttons */}
            <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
              >
                {t('competitionForm.actions.cancel')}
              </button>
              <button
                type="submit"
                disabled={loading || formData.disciplines.length === 0}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                {loading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    {editingCompetition ? t('competitionForm.messages.updating') : t('competitionForm.messages.creating')}
                  </>
                ) : (
                  t('competitionForm.actions.save')
                )}
              </button>
            </div>
          </form>
    </UnifiedModal>
  );
};

export default CompetitionFormModal;
