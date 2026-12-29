import { PaintBrushIcon, TagIcon } from '@heroicons/react/24/outline'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import UnifiedPageHeader from '@/components/UnifiedPageHeader'
import UnifiedModal, { UnifiedConfirmModal } from '@/components/UnifiedModal'
import { AddButton } from '@/components/ui/ActionButtons'
import { UnifiedActionButtons } from '@/components/templates/EventManagementTemplate'
import { LabelConfigEditor, type LabelTemplate } from '@/pages/EventParticipants/components/LabelConfigModal'
import { useLabelPrinting } from '@/pages/EventParticipants/hooks/useLabelPrinting'
import type { LabelDesign } from '@/pages/EventParticipants/labelDesign'
import { apiDelete, apiGet, apiPut, invalidateCache } from '@/utils/api'
import { useFilterPanel } from '@/hooks/useFilterPanel'
import LabelDesignManager from './LabelDesignManager'

type Preferences = { templateId: number | null; designId: number | null }
type Dialog = { kind: 'template' | 'design'; id: number | null }

export default function LabelSettings({ kind }: { kind: 'template' | 'design' }) {
  const { t } = useTranslation()
  const { generateLabelTestPDF } = useLabelPrinting({ participants: [], competitions: [], eventId: 'settings' })
  const [templates, setTemplates] = useState<LabelTemplate[]>([])
  const [designs, setDesigns] = useState<LabelDesign[]>([])
  const [preferences, setPreferences] = useState<Preferences>({ templateId: null, designId: null })
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Dialog | null>(null)
  const [formatId, setFormatId] = useState('')
  const [dirty, setDirty] = useState(false)
  const [dialogSaving, setDialogSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [defaultFilter, setDefaultFilter] = useState('')
  const [formatFilter, setFormatFilter] = useState('')
  const resetFilters = () => { setSearch(''); setDefaultFilter(''); setFormatFilter('') }
  const { showFilters, toggleFilters } = useFilterPanel(!!(search || defaultFilter || formatFilter), resetFilters)
  const markDirty = useCallback(() => setDirty(true), [])

  const load = async () => {
    setLoading(true)
    setLoaded(false)
    setError('')
    try {
      invalidateCache('/configuration/label-preferences')
      invalidateCache('/configuration/label-templates')
      invalidateCache('/configuration/label-designs')
      const selected: Preferences = await apiGet('/configuration/label-preferences')
      const [profiles, layouts]: [LabelTemplate[], LabelDesign[]] = await Promise.all([
        apiGet('/configuration/label-templates'), kind === 'design' ? apiGet('/configuration/label-designs') : Promise.resolve([]),
      ])
      if (!Array.isArray(profiles) || !Array.isArray(layouts) ||
        (selected.templateId !== null && !profiles.some(item => item.id === selected.templateId)) ||
        (kind === 'design' && selected.designId !== null && !layouts.some(item => item.id === selected.designId))) {
        throw new Error('Invalid label settings response')
      }
      setTemplates(profiles)
      setDesigns(layouts)
      setPreferences(selected)
      setLoaded(true)
    } catch (loadError) {
      console.error('Failed to load label settings:', loadError)
      setError(t(loadError instanceof Error && loadError.message === 'Invalid legacy label settings'
        ? 'labelSettings.legacyError' : 'labelSettings.loadError'))
    } finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [])

  const openDialog = (next: Dialog) => {
    setError('')
    setDirty(false)
    if (next.kind === 'design') {
      const design = designs.find(item => item.id === next.id)
      const match = templates.find(item => item.config.width === design?.layout.format.width &&
        item.config.height === design?.layout.format.height)
      setFormatId(design && !match ? 'original' : String(match?.id ?? preferences.templateId ?? templates[0]?.id ?? ''))
    }
    setDialog(next)
  }
  const closeDialog = () => {
    if (dialogSaving) return
    if (dirty && !window.confirm(t('labelSettings.discardConfirm'))) return
    setDialog(null)
    setDirty(false)
  }
  const saved = () => {
    setDialog(null)
    setDirty(false)
    setDialogSaving(false)
    void load()
  }
  const setDefault = async (kind: 'template' | 'design', id: number) => {
    setBusy(true)
    setError('')
    try {
      const next: Preferences = await apiPut('/configuration/label-preferences', kind === 'template' ? { templateId: id } : { designId: id })
      setPreferences(next)
      invalidateCache('/configuration/label-preferences')
    } catch (saveError) {
      console.error('Failed to update label default:', saveError)
      setError(t('labelSettings.defaultError'))
    } finally { setBusy(false) }
  }
  const remove = async () => {
    if (busy || !pendingDelete || pendingDelete.id === null) return
    setBusy(true)
    setError('')
    try {
      const endpoint = pendingDelete.kind === 'template' ? 'label-templates' : 'label-designs'
      await apiDelete(`/configuration/${endpoint}/${pendingDelete.id}`)
      setPendingDelete(null)
      await load()
    } catch (deleteError) {
      console.error('Failed to delete label item:', deleteError)
      setPendingDelete(null)
      setError(t('labelSettings.deleteError'))
    } finally { setBusy(false) }
  }
  const selectedFormat = templates.find(item => String(item.id) === formatId)
  const originalFormat = designs.find(item => dialog?.kind === 'design' && item.id === dialog.id)?.layout.format
  const format = formatId === 'original' && originalFormat ? originalFormat
    : selectedFormat ? { width: selectedFormat.config.width, height: selectedFormat.config.height }
      : { width: Number.NaN, height: Number.NaN }
  const entries = kind === 'template' ? templates : designs
  const defaultId = kind === 'template' ? preferences.templateId : preferences.designId
  const formatKey = (item: LabelTemplate | LabelDesign) => 'config' in item
    ? `${item.config.width} × ${item.config.height} mm` : `${item.layout.format.width} × ${item.layout.format.height} mm`
  const filteredEntries = entries.filter(item => item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) &&
    (!defaultFilter || (defaultFilter === 'default' ? item.id === defaultId : item.id !== defaultId)) &&
    (!formatFilter || formatKey(item) === formatFilter))

  return <div className="max-w-7xl mx-auto">
    <UnifiedPageHeader title={t(kind === 'template' ? 'labelSettings.formatsTitle' : 'labelDesign.title')}
      subtitle={t(kind === 'template' ? 'labelSettings.formatsSubtitle' : 'labelSettings.designsSubtitle')}
      icon={kind === 'template' ? TagIcon : PaintBrushIcon} showEventContext={false}
      searchTerm={search} onSearchChange={setSearch} searchPlaceholder={t('labelSettings.search')}
      hasFilters showFilters={showFilters} onToggleFilters={toggleFilters} onClearAllFilters={resetFilters}
      filterOptions={[
        { value: 'default', label: t('labelSettings.default'), selectedValue: defaultFilter, onChange: setDefaultFilter,
          options: [{ value: 'default', label: t('labelSettings.default') }, { value: 'other', label: t('labelSettings.notDefault') }] },
        { value: 'format', label: t('labelSettings.format'), selectedValue: formatFilter, onChange: setFormatFilter,
          options: [...new Set(entries.map(formatKey))].sort().map(value => ({ value, label: value })) },
      ]}
      customBelowActions={<AddButton onClick={() => openDialog({ kind, id: null })}
        label={t(kind === 'template' ? 'labelSettings.addProfile' : 'labelDesign.newDesign')}
        disabled={loading || !loaded || busy || (kind === 'design' && !templates.length)} />} />
    <div className="space-y-6 p-6">
      {error && <p role="alert" className="text-red-700">{error}{' '}
        <button type="button" className="underline" onClick={() => void load()}>{t('labelDesign.retry')}</button></p>}
      {kind === 'design' && loaded && !loading && !templates.length && <p>
        {t('labelSettings.noFormatForDesign')}{' '}
        <Link className="text-blue-700 underline" to="/label-formats">{t('labelSettings.formatsTitle')}</Link>
      </p>}
      {loading ? <p>{t('common.loading')}</p> : loaded && <section className="overflow-x-auto rounded-lg border bg-white shadow-sm">
          {!filteredEntries.length ? <p className="p-6">{t(entries.length ? 'labelSettings.noResults' : 'labelSettings.empty')}</p> :
            <table className="min-w-full divide-y divide-gray-300">
              <thead className="bg-gray-50"><tr>{['name', 'default', 'actions'].map(key =>
                <th key={key} scope="col" className={`px-6 py-3 text-xs font-medium uppercase tracking-wider text-gray-500 ${key === 'actions' ? 'text-right' : 'text-left'}`}>
                  {t(`labelSettings.${key}`)}
                </th>)}</tr></thead>
              <tbody className="divide-y divide-gray-200 bg-white">{filteredEntries.map(item => <tr key={item.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 text-sm text-gray-900">{item.name}</td>
                <td className="px-6 py-4 text-sm text-gray-500"><label><input type="radio" aria-label={t('labelSettings.setDefaultFor', { name: item.name })} name={`default-${kind}`} checked={item.id === defaultId} disabled={busy}
                  onChange={() => void setDefault(kind, item.id)} /> {t('labelSettings.default')}</label></td>
                <td className="px-6 py-4 text-sm"><div className="flex justify-end">{!busy && <UnifiedActionButtons
                  editTitle={t('common.edit')} deleteTitle={t('common.delete')}
                  onEdit={() => openDialog({ kind, id: item.id })} onDelete={() => setPendingDelete({ kind, id: item.id })} />}</div></td>
              </tr>)}</tbody>
            </table>}
        </section>}
    </div>
    <UnifiedModal isOpen={dialog !== null} onClose={closeDialog} closeDisabled={dialogSaving} size="3xl" fullHeight showFooter={false}
      title={t(dialog?.kind === 'template'
        ? dialog.id === null ? 'labelSettings.addProfile' : 'labelSettings.editProfile'
        : dialog?.id === null ? 'labelDesign.newDesign' : 'labelSettings.editDesign')}>
      {dialog?.kind === 'template' && <LabelConfigEditor isOpen management initialTemplateId={dialog.id}
        onClose={closeDialog} onTestPrint={generateLabelTestPDF} onSaved={saved} onDirtyChange={markDirty} onSavingChange={setDialogSaving} />}
      {dialog?.kind === 'design' && <>
        <label className="block font-medium">{t('labelSettings.format')}
          <select value={formatId} disabled={dialogSaving} onChange={event => { setFormatId(event.target.value); setDirty(true) }} className="mt-1 w-full rounded border p-2">
            {originalFormat && !templates.some(item => item.config.width === originalFormat.width && item.config.height === originalFormat.height) && <option value="original">
              {t('labelSettings.originalFormat')} ({originalFormat.width} × {originalFormat.height} mm)
            </option>}
            {templates.map(item => <option key={item.id} value={item.id}>{item.name} ({item.config.width} × {item.config.height} mm)</option>)}
          </select>
        </label>
        <LabelDesignManager format={format} initialDesignId={dialog.id} onSaved={saved} onDirtyChange={setDirty} onSavingChange={setDialogSaving} onClose={closeDialog} />
      </>}
    </UnifiedModal>
    <UnifiedConfirmModal isOpen={pendingDelete !== null} onClose={() => setPendingDelete(null)}
      onConfirm={() => void remove()} title={t('common.confirmDeleteTitle')} message={t('labelSettings.deleteConfirm')}
      confirmLabel={t('common.delete')} confirmStyle="danger" />
  </div>
}
