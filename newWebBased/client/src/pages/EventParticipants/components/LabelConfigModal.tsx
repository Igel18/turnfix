/**
 * Label Configuration Modal Component
 * Point 131: Extracted from EventParticipants for SoC
 * 
 * Displays a modal to configure label printing settings before generating PDF
 */

import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import UnifiedModal from '@/components/UnifiedModal';
import LocalizedNumberInput from '@/components/ui/LocalizedNumberInput';
import { apiDelete, apiGet, apiPost, apiPut, invalidateCache } from '@/utils/api';
import type { LabelDesign } from '../labelDesign';

const LABEL_NUMERIC_FIELDS = [
  'rows', 'columns', 'width', 'height', 'marginTop', 'marginLeft', 'marginRight', 'marginBottom', 'startRow', 'startColumn',
  'gapX', 'gapY', 'offsetX', 'offsetY',
] as const;

export interface LabelConfig {
  rows: number;
  columns: number;
  width: number;
  height: number;
  marginTop: number;
  marginLeft: number;
  marginRight: number;
  marginBottom: number;
  gapX: number;
  gapY: number;
  offsetX: number;
  offsetY: number;
  showBorders: boolean;
  startRow: number;
  startColumn: number;
  sortBy: 'squad' | 'club';
  design?: LabelDesign;
}

type TemplateConfig = Omit<LabelConfig, 'startRow' | 'startColumn' | 'sortBy' | 'design'>;
interface LabelTemplate {
  id: number;
  name: string;
  config: TemplateConfig;
}

const BUILT_IN_TEMPLATES: Array<{ key: string; config: TemplateConfig }> = [
  {
    key: 'a4-2x7',
    config: { rows: 7, columns: 2, width: 99.1, height: 38.1, marginLeft: 4.65, marginRight: 4.65,
      marginTop: 15.15, marginBottom: 15.15, gapX: 2.5, gapY: 0, offsetX: 0, offsetY: 0, showBorders: false },
  },
  {
    key: 'a4-3x8',
    config: { rows: 8, columns: 3, width: 63.5, height: 33.9, marginLeft: 7.25, marginRight: 7.25,
      marginTop: 12.9, marginBottom: 12.9, gapX: 2.5, gapY: 0, offsetX: 0, offsetY: 0, showBorders: false },
  },
];

interface LabelConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPrint: (config: LabelConfig) => void;
  onTestPrint: (config: LabelConfig) => void;
  participantCount: number;
}

export function LabelConfigModal({ isOpen, onClose, onPrint, onTestPrint, participantCount }: LabelConfigModalProps) {
  const { t } = useTranslation();
  return (
    <UnifiedModal isOpen={isOpen} onClose={onClose} title={t('eventParticipants.labelConfig.title')}
      size="2xl" showFooter={false} fullHeight>
      <LabelConfigEditor isOpen={isOpen} onClose={onClose} onPrint={onPrint}
        onTestPrint={onTestPrint} participantCount={participantCount} />
    </UnifiedModal>
  );
}

export function LabelConfigEditor({ isOpen, onClose, onPrint, onTestPrint, participantCount = 0, management = false, onFormatChange }: {
  isOpen: boolean;
  onClose?: () => void;
  onPrint?: (config: LabelConfig) => void;
  onTestPrint?: (config: LabelConfig) => void;
  participantCount?: number;
  management?: boolean;
  onFormatChange?: (format: { width: number; height: number }) => void;
}) {
  const { t } = useTranslation();
  const [templates, setTemplates] = useState<LabelTemplate[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [legacyConfig, setLegacyConfig] = useState<TemplateConfig | null>(null);
  const [designs, setDesigns] = useState<LabelDesign[]>([]);
  const [designId, setDesignId] = useState('');
  const [config, setConfig] = useState<LabelConfig>({
    rows: 16,
    columns: 4,
    width: 48.5, // mm
    height: 16.9, // mm
    marginTop: 13, // mm
    marginLeft: 8, // mm
    marginRight: 8, // mm
    marginBottom: 13, // mm
    gapX: 0,
    gapY: 0,
    offsetX: 0,
    offsetY: 0,
    showBorders: true,
    startRow: 1,
    startColumn: 1,
    sortBy: 'squad',
  });

  // Load label configuration from server on mount
  useEffect(() => {
    if (isOpen) {
      void loadLabelConfig();
    }
  }, [isOpen]);

  useEffect(() => {
    onFormatChange?.(loaded && !loading
      ? { width: config.width, height: config.height }
      : { width: Number.NaN, height: Number.NaN });
  }, [config.width, config.height, loaded, loading, onFormatChange]);

  const loadLabelConfig = async () => {
    setLoading(true);
    setLoaded(false);
    setError('');
    setSuccess('');
    try {
      invalidateCache('/configuration/label-templates');
      invalidateCache('/configuration');
      invalidateCache('/configuration/label-designs');
      const [serverConfig, loadedTemplates, loadedDesigns]: [{ printing?: Record<string, number | boolean> }, LabelTemplate[], LabelDesign[]] =
        await Promise.all([apiGet('/configuration'), apiGet('/configuration/label-templates'),
          management ? Promise.resolve([]) : apiGet('/configuration/label-designs')]);
      if (!Array.isArray(loadedTemplates)) throw new Error('Invalid template response');
      if (!management && (!Array.isArray(loadedDesigns) || !loadedDesigns.length)) throw new Error('No label designs available');
      const p = serverConfig.printing;
      const legacy: TemplateConfig = {
        rows: Number(p?.label_rows ?? 16),
        columns: Number(p?.label_columns ?? 4),
        width: Number(p?.label_width ?? 48.5),
        height: Number(p?.label_height ?? 16.9),
        marginTop: Number(p?.label_margin_top ?? 13),
        marginLeft: Number(p?.label_margin_left ?? 8),
        marginRight: Number(p?.label_margin_right ?? 8),
        marginBottom: Number(p?.label_margin_bottom ?? 13),
        gapX: 0, gapY: 0, offsetX: 0, offsetY: 0,
        showBorders: p?.label_show_borders === undefined ? true : Boolean(p.label_show_borders),
      };
      setLegacyConfig(legacy);
      setTemplates(loadedTemplates);
      setDesigns(loadedDesigns);
      setDesignId(loadedDesigns[0] ? String(loadedDesigns[0].id) : '');
      const first = loadedTemplates[0];
      setSelectedId(first ? String(first.id) : '');
      setTemplateName(first?.name ?? '');
      setConfig({ ...(first?.config ?? legacy), startRow: 1, startColumn: 1, sortBy: 'squad' });
      setLoaded(true);
    } catch (error) {
      console.error('Failed to load label templates:', error);
      setError(t('eventParticipants.labelConfig.loadError'));
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    const design = designs.find(item => String(item.id) === designId);
    if (!isConfigValid || loading || !loaded || !design) return;
    onPrint?.({ ...config, design });
    onClose?.();
  };

  const selectTemplate = (value: string) => {
    const selected = templates.find(item => String(item.id) === value);
    const builtIn = BUILT_IN_TEMPLATES.find(item => item.key === value);
    const next = selected?.config ?? builtIn?.config ?? legacyConfig;
    if (!next) return;
    setError('');
    setSuccess('');
    setSelectedId(value);
    setTemplateName(selected?.name ?? '');
    setConfig({ ...next, startRow: 1, startColumn: 1, sortBy: 'squad' });
  };

  const saveTemplate = async (update: boolean) => {
    if (!isConfigValid || !templateName.trim() || loading || !loaded || saving) return;
    const { rows, columns, width, height, marginTop, marginLeft, marginRight, marginBottom,
      gapX, gapY, offsetX, offsetY, showBorders } = config;
    const payload = {
      name: templateName.trim(),
      config: { rows, columns, width, height, marginTop, marginLeft, marginRight, marginBottom,
        gapX, gapY, offsetX, offsetY, showBorders },
    };
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const saved: LabelTemplate = update
        ? await apiPut(`/configuration/label-templates/${selectedId}`, payload)
        : await apiPost('/configuration/label-templates', payload);
      setTemplates(previous => [...previous.filter(item => item.id !== saved.id), saved]
        .sort((a, b) => a.name.localeCompare(b.name)));
      setSelectedId(String(saved.id));
      setTemplateName(saved.name);
      invalidateCache('/configuration/label-templates');
    } catch (error) {
      console.error('Failed to save label template:', error);
      setError(t('eventParticipants.labelConfig.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const isStoredTemplate = templates.some(item => String(item.id) === selectedId);
  const saveLegacy = async () => {
    if (!isConfigValid || loading || !loaded || saving) return;
    const { rows, columns, width, height, marginTop, marginLeft, marginRight, marginBottom, showBorders } = config;
    const legacy = { rows, columns, width, height, marginTop, marginLeft, marginRight, marginBottom,
      showBorders, gapX: 0, gapY: 0, offsetX: 0, offsetY: 0 };
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await apiPut('/configuration/label-defaults', legacy);
      setLegacyConfig(legacy);
      invalidateCache('/configuration');
      setSuccess(t('labelSettings.defaultsSaved'));
    } catch (error) {
      console.error('Failed to save label defaults:', error);
      setError(t('labelSettings.defaultsSaveError'));
    } finally {
      setSaving(false);
    }
  };
  const deleteTemplate = async () => {
    if (!isStoredTemplate || saving || !window.confirm(t('eventParticipants.labelConfig.deleteConfirm'))) return;
    setSaving(true);
    setError('');
    try {
      await apiDelete(`/configuration/label-templates/${selectedId}`);
      setTemplates(previous => previous.filter(item => String(item.id) !== selectedId));
      selectTemplate('');
      invalidateCache('/configuration/label-templates');
    } catch (error) {
      console.error('Failed to delete label template:', error);
      setError(t('eventParticipants.labelConfig.deleteError'));
    } finally {
      setSaving(false);
    }
  };

  const updateNumericField = (fieldIndex: number, value: string | number, integer = false) => {
    const field = LABEL_NUMERIC_FIELDS[fieldIndex];
    const parsedValue = typeof value === 'number'
      ? value
      : value === '' ? Number.NaN : integer ? parseInt(value, 10) : parseFloat(value);
    setConfig(prev => ({ ...prev, [field]: parsedValue }));
  };

  const isConfigValid = LABEL_NUMERIC_FIELDS.every(field => Number.isFinite(config[field]))
    && [config.rows, config.columns, config.startRow, config.startColumn].every(Number.isInteger)
    && config.rows >= 1 && config.rows <= 20
    && config.columns >= 1 && config.columns <= 10
    && config.width >= 10 && config.width <= 200
    && config.height >= 10 && config.height <= 100
    && config.marginTop >= 0 && config.marginTop <= 50
    && config.marginLeft >= 0 && config.marginLeft <= 50
    && config.marginRight >= 0 && config.marginRight <= 50
    && config.marginBottom >= 0 && config.marginBottom <= 50
    && config.gapX >= 0 && config.gapX <= 50 && config.gapY >= 0 && config.gapY <= 50
    && config.offsetX >= -20 && config.offsetX <= 20 && config.offsetY >= -20 && config.offsetY <= 20
    && config.marginLeft + config.columns * config.width + (config.columns - 1) * config.gapX + config.marginRight <= 210.0001
    && config.marginTop + config.rows * config.height + (config.rows - 1) * config.gapY + config.marginBottom <= 297.0001
    && config.marginLeft + config.offsetX >= 0 && config.marginTop + config.offsetY >= 0
    && config.marginLeft + config.offsetX + config.columns * config.width + (config.columns - 1) * config.gapX <= 210.0001
    && config.marginTop + config.offsetY + config.rows * config.height + (config.rows - 1) * config.gapY <= 297.0001
    && config.startRow >= 1 && config.startRow <= config.rows
    && config.startColumn >= 1 && config.startColumn <= config.columns;

  return (
      <div className="space-y-4">
        <div className="space-y-2 rounded border p-3">
          <label htmlFor="label-template" className="block font-medium">{t('eventParticipants.labelConfig.template')}</label>
          <select id="label-template" value={selectedId} onChange={event => selectTemplate(event.target.value)} disabled={loading || saving} className="w-full rounded border p-2">
            <option value="">{t('eventParticipants.labelConfig.legacyTemplate')}</option>
            {BUILT_IN_TEMPLATES.map(template => <option key={template.key} value={template.key}>{t(`eventParticipants.labelConfig.preset.${template.key}`)}</option>)}
            {templates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}
          </select>
          <p className="text-sm text-gray-600">{t('eventParticipants.labelConfig.legacyHint')}</p>
          <label htmlFor="label-template-name" className="block">{t('eventParticipants.labelConfig.templateName')}</label>
          <input id="label-template-name" maxLength={100} value={templateName} onChange={event => setTemplateName(event.target.value)} className="w-full rounded border p-2" />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void saveTemplate(false)} disabled={loading || !loaded || saving || !isConfigValid || !templateName.trim()} className="rounded border px-3 py-1 disabled:opacity-50">{t('eventParticipants.labelConfig.saveNew')}</button>
            <button type="button" onClick={() => void saveTemplate(true)} disabled={loading || !loaded || saving || !isConfigValid || !isStoredTemplate || !templateName.trim()} className="rounded border px-3 py-1 disabled:opacity-50">{t('eventParticipants.labelConfig.saveChanges')}</button>
            <button type="button" onClick={() => void deleteTemplate()} disabled={loading || !loaded || saving || !isStoredTemplate} className="rounded border px-3 py-1 disabled:opacity-50">{t('eventParticipants.labelConfig.deleteTemplate')}</button>
            {management && selectedId === '' && (
              <button type="button" onClick={() => void saveLegacy()} disabled={loading || !loaded || saving || !isConfigValid} className="rounded border px-3 py-1 disabled:opacity-50">{t('labelSettings.saveDefaults')}</button>
            )}
          </div>
        </div>
        {error && <div role="alert" className="text-red-700">{error} <button type="button" onClick={() => void loadLabelConfig()} className="underline">{t('eventParticipants.labelConfig.retry')}</button></div>}
        {success && <div role="status" className="text-green-700">{success}</div>}
        <p className="text-sm text-gray-700">{t('eventParticipants.labelConfig.printHint')}</p>
        {/* Rows and Columns */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="label-rows" className="block text-sm font-medium text-gray-700 mb-1">
              {t('eventParticipants.labelConfig.rows')}
            </label>
            <input
              id="label-rows"
              type="number"
              required
              min="1"
              max="20"
              value={Number.isFinite(config.rows) ? config.rows : ''}
              onChange={(e) => updateNumericField(0, e.target.value, true)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500 invalid:ring-red-500"
            />
          </div>

          <div>
            <label htmlFor="label-columns" className="block text-sm font-medium text-gray-700 mb-1">
              {t('eventParticipants.labelConfig.columns')}
            </label>
            <input
              id="label-columns"
              type="number"
              required
              min="1"
              max="10"
              value={Number.isFinite(config.columns) ? config.columns : ''}
              onChange={(e) => updateNumericField(1, e.target.value, true)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500 invalid:ring-red-500"
            />
          </div>
        </div>

        {/* Width and Height */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="label-width" className="block text-sm font-medium text-gray-700 mb-1">
              {t('eventParticipants.labelConfig.width')} (mm)
            </label>
            <LocalizedNumberInput
              id="label-width"
              required
              min={10}
              max={200}
              value={config.width}
              onValueChange={(value) => updateNumericField(2, value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500 invalid:ring-red-500"
            />
          </div>

          <div>
            <label htmlFor="label-height" className="block text-sm font-medium text-gray-700 mb-1">
              {t('eventParticipants.labelConfig.height')} (mm)
            </label>
            <LocalizedNumberInput
              id="label-height"
              required
              min={10}
              max={100}
              value={config.height}
              onValueChange={(value) => updateNumericField(3, value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500 invalid:ring-red-500"
            />
          </div>
        </div>

        {/* Margins */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="label-margin-top" className="block text-sm font-medium text-gray-700 mb-1">
              {t('eventParticipants.labelConfig.marginTop')} (mm)
            </label>
            <LocalizedNumberInput
              id="label-margin-top"
              required
              min={0}
              max={50}
              value={config.marginTop}
              onValueChange={(value) => updateNumericField(4, value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500 invalid:ring-red-500"
            />
          </div>

          <div>
            <label htmlFor="label-margin-left" className="block text-sm font-medium text-gray-700 mb-1">
              {t('eventParticipants.labelConfig.marginLeft')} (mm)
            </label>
            <LocalizedNumberInput
              id="label-margin-left"
              required
              min={0}
              max={50}
              value={config.marginLeft}
              onValueChange={(value) => updateNumericField(5, value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500 invalid:ring-red-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="label-margin-right" className="block text-sm font-medium text-gray-700 mb-1">
              {t('eventParticipants.labelConfig.marginRight')} (mm)
            </label>
            <LocalizedNumberInput
              id="label-margin-right"
              required
              min={0}
              max={50}
              value={config.marginRight}
              onValueChange={(value) => updateNumericField(6, value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500 invalid:ring-red-500"
            />
          </div>

          <div>
            <label htmlFor="label-margin-bottom" className="block text-sm font-medium text-gray-700 mb-1">
              {t('eventParticipants.labelConfig.marginBottom')} (mm)
            </label>
            <LocalizedNumberInput
              id="label-margin-bottom"
              required
              min={0}
              max={50}
              value={config.marginBottom}
              onValueChange={(value) => updateNumericField(7, value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500 invalid:ring-red-500"
            />
          </div>
        </div>

        {(!management || selectedId !== '') && <div className="grid grid-cols-2 gap-4">
          {(['gapX', 'gapY', 'offsetX', 'offsetY'] as const).map((field, index) => (
            <div key={field}>
              <label htmlFor={`label-${field}`} className="block text-sm font-medium text-gray-700 mb-1">{t(`eventParticipants.labelConfig.${field}`)} (mm)</label>
              <LocalizedNumberInput id={`label-${field}`} required min={index < 2 ? 0 : -20} max={index < 2 ? 50 : 20}
                value={config[field]} onValueChange={value => updateNumericField(index + 10, value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2" />
            </div>
          ))}
        </div>}
        {!isConfigValid && <p role="alert" className="text-red-700">{t('eventParticipants.labelConfig.invalidLayout')}</p>}

        {/* Show Borders Checkbox */}
        <div className="flex items-center">
          <input
            id="showBorders"
            type="checkbox"
            checked={config.showBorders}
            onChange={(e) => setConfig({ ...config, showBorders: e.target.checked })}
            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
          />
          <label htmlFor="showBorders" className="ml-2 block text-sm text-gray-900">
            {t('eventParticipants.labelConfig.showBorders')}
          </label>
        </div>

        {management && onTestPrint && (
          <button type="button" onClick={() => onTestPrint(config)} disabled={loading || !loaded || !isConfigValid} className="px-4 py-2 border rounded-md disabled:opacity-50">
            {t('eventParticipants.labelConfig.testPage')}
          </button>
        )}

        {!management && <><div>
          <label htmlFor="label-design" className="block font-medium">{t('labelDesign.select')}</label>
          <select id="label-design" value={designId} onChange={event => setDesignId(event.target.value)} disabled={loading || !loaded} className="w-full rounded border p-2">
            {designs.map(design => <option key={design.id} value={design.id}>{design.name}</option>)}
          </select>
          {designs.some(design => String(design.id) === designId &&
            (design.layout.format.width !== config.width || design.layout.format.height !== config.height)) && (
            <p className="text-sm text-amber-700">{t('labelDesign.formatWarning')}</p>
          )}
        </div><div>
          <label htmlFor="label-sort" className="block font-medium">{t('eventParticipants.labelConfig.sortBy')}</label>
          <select id="label-sort" value={config.sortBy} onChange={event => setConfig(previous => ({ ...previous, sortBy: event.target.value === 'club' ? 'club' : 'squad' }))} className="w-full rounded border p-2">
            <option value="squad">{t('eventParticipants.labelConfig.sortSquad')}</option>
            <option value="club">{t('eventParticipants.labelConfig.sortClub')}</option>
          </select>
        </div>

        {/* Start Row / Start Column (48c) */}
        <div>
          <h4 className="font-medium text-gray-900 mb-2">{t('eventParticipants.labelConfig.startPositionTitle')}</h4>
          <p className="text-xs text-gray-500 mb-3">{t('eventParticipants.labelConfig.startPositionHint')}</p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('eventParticipants.labelConfig.startRow')}
              </label>
              <input
                type="number"
                required
                min="1"
                max={Number.isFinite(config.rows) ? config.rows : undefined}
                value={Number.isFinite(config.startRow) ? config.startRow : ''}
                onChange={(e) => updateNumericField(8, e.target.value, true)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500 invalid:ring-red-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {t('eventParticipants.labelConfig.startColumn')}
              </label>
              <input
                type="number"
                required
                min="1"
                max={Number.isFinite(config.columns) ? config.columns : undefined}
                value={Number.isFinite(config.startColumn) ? config.startColumn : ''}
                onChange={(e) => updateNumericField(9, e.target.value, true)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500 invalid:ring-red-500"
              />
            </div>
          </div>
        </div>

        {/* Preview Info (48b) */}
        {(() => {
          const labelsPerPage = Number.isFinite(config.rows) && Number.isFinite(config.columns)
            ? config.rows * config.columns
            : 0;
          const skippedPositions = Number.isFinite(config.startRow) && Number.isFinite(config.columns)
            ? (config.startRow - 1) * config.columns + (config.startColumn - 1)
            : 0;
          const availableOnFirstPage = labelsPerPage - skippedPositions;
          const totalLabels = participantCount;
          const pagesNeeded = totalLabels <= 0
            ? 0
            : availableOnFirstPage >= totalLabels
              ? 1
              : 1 + Math.ceil((totalLabels - availableOnFirstPage) / labelsPerPage);
          return (
            <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg">
              <h4 className="font-medium text-blue-900 mb-2">{t('eventParticipants.labelConfig.previewInfo')}</h4>
              <ul className="text-sm text-blue-800 space-y-1">
                <li>{t('eventParticipants.labelConfig.labelsPerPage', { rows: config.rows, columns: config.columns, count: labelsPerPage })}</li>
                <li>{t('eventParticipants.labelConfig.participantCount', { count: totalLabels })}</li>
                {skippedPositions > 0 && (
                  <li>{t('eventParticipants.labelConfig.skippedLabels', { count: skippedPositions })}</li>
                )}
                {totalLabels > 0 && (
                  <li className="font-medium">{t('eventParticipants.labelConfig.pagesNeeded', { pages: pagesNeeded })}</li>
                )}
              </ul>
            </div>
          );
        })()}

        {/* Action Buttons */}
        <div className="flex justify-end space-x-3 mt-6">
          <button type="button" onClick={() => onTestPrint?.(config)} disabled={loading || !loaded || !isConfigValid} className="px-4 py-2 border rounded-md disabled:opacity-50">
            {t('eventParticipants.labelConfig.testPage')}
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 transition-colors"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handlePrint}
            disabled={loading || !loaded || !isConfigValid || !designId}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {t('eventParticipants.labelConfig.generatePDF')}
          </button>
        </div></>}
      </div>
  );
}
