import { useEffect, useState } from 'react'
import { ClipboardDocumentListIcon, PencilIcon } from '@heroicons/react/24/outline'
import { useTranslation } from 'react-i18next'
import DatabaseManagementTemplate from '@/components/DatabaseManagementTemplate'
import { SortableTableHeader, useTableSort } from '@/components/SortableTableHeader'
import UnifiedModal from '@/components/UnifiedModal'
import { invalidateCache } from '@/utils/api'

export type StaffTaskCategory = 'judge' | 'helper' | 'office' | 'other'
export type StaffTaskType = {
  int_aufgabentypid: number
  var_wa_nr: string
  var_bezeichnung: string
  var_statistik_kategorie: StaffTaskCategory
}

const categories: StaffTaskCategory[] = ['judge', 'helper', 'office', 'other']

export default function StaffTaskTypes() {
  const { t } = useTranslation()
  const [types, setTypes] = useState<StaffTaskType[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [formError, setFormError] = useState('')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [editing, setEditing] = useState<StaffTaskType | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [number, setNumber] = useState('')
  const [name, setName] = useState('')
  const [category, setCategory] = useState<StaffTaskCategory>('other')
  const { sortKey, sortDirection, handleSort, sortData } = useTableSort<StaffTaskType>('var_wa_nr', 'asc')

  const load = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const response = await fetch('/api/event-staff/task-types')
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data: { types: StaffTaskType[] } = await response.json()
      if (!Array.isArray(data.types)) throw new Error('Invalid task types response')
      setTypes(data.types)
    } catch (error) {
      console.error('Failed to load staff task types:', error)
      setLoadError(t('eventStaff.taskTypeLoadError'))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void load() }, [])

  const openForm = (type: StaffTaskType | null) => {
    setEditing(type)
    setNumber(type?.var_wa_nr ?? '')
    setName(type?.var_bezeichnung ?? '')
    setCategory(type?.var_statistik_kategorie ?? 'other')
    setFormError('')
    setOpen(true)
  }

  const save = async () => {
    if (busy || !number.trim() || !name.trim()) return
    setBusy(true)
    setFormError('')
    try {
      const response = await fetch(`/api/event-staff/task-types${editing ? `/${editing.int_aufgabentypid}` : ''}`, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ number: number.trim(), name: name.trim(), category }),
      })
      if (!response.ok) {
        if (response.status === 409) {
          setFormError(t('eventStaff.taskTypeDuplicate'))
          return
        }
        throw new Error(`HTTP ${response.status}`)
      }
      invalidateCache('/statistics')
      setOpen(false)
      await load()
    } catch (error) {
      console.error('Failed to save staff task type:', error)
      setFormError(t('eventStaff.taskTypeSaveError'))
    } finally {
      setBusy(false)
    }
  }

  const filtered = sortData(types.filter(type => (!categoryFilter || type.var_statistik_kategorie === categoryFilter) &&
    `${type.var_wa_nr} ${type.var_bezeichnung} ${t(`eventStaff.categories.${type.var_statistik_kategorie}`)}`
      .toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  ), (type, key) => key === 'var_statistik_kategorie'
    ? t(`eventStaff.categories.${type.var_statistik_kategorie}`)
    : key === 'var_bezeichnung' ? type.var_bezeichnung : type.var_wa_nr)

  const editButton = (type: StaffTaskType) => <button type="button" disabled={busy}
    title={t('common.edit')} aria-label={`${t('common.edit')}: ${type.var_bezeichnung}`}
    className="rounded-md p-1 text-blue-600 transition-colors hover:bg-blue-50 hover:text-blue-800 disabled:opacity-50"
    onClick={() => openForm(type)}><PencilIcon className="h-4 w-4" /></button>

  return <>
    <DatabaseManagementTemplate title={t('eventStaff.taskTypesTitle')} subtitle={t('eventStaff.taskTypesDescription')}
      icon={ClipboardDocumentListIcon} data={filtered} isLoading={loading} error={loadError}
      searchTerm={search} onSearchChange={setSearch} searchPlaceholder={t('eventStaff.searchTypes')}
      filterOptions={[{ value: 'category', label: t('eventStaff.statisticsCategory'), selectedValue: categoryFilter,
        options: categories.map(value => ({ value, label: t(`eventStaff.categories.${value}`) })), onChange: setCategoryFilter }]}
      onToggleFilters={() => { setSearch(''); setCategoryFilter('') }}
      onClearAllFilters={() => { setSearch(''); setCategoryFilter('') }}
      viewStorageKey="staff-task-types-view" onAdd={!loading && !loadError && !busy ? () => openForm(null) : undefined}
      addLabel={t('eventStaff.addTaskType')}
      additionalContent={loadError && <button type="button" className="mb-4 text-blue-700 underline" onClick={() => void load()}>{t('eventStaff.reload')}</button>}
      renderEmptyState={() => <p className="py-12 text-center text-gray-500">{t('eventStaff.noTaskTypes')}</p>}
      renderTableHeaders={() => <tr>
        {([
          ['var_wa_nr', 'eventStaff.taskNumber'],
          ['var_bezeichnung', 'eventStaff.taskTypeName'],
          ['var_statistik_kategorie', 'eventStaff.statisticsCategory'],
        ] as const).map(([key, label]) =>
          <SortableTableHeader key={key} label={t(label)}
            sortKey={key} currentSortKey={sortKey} currentSortDirection={sortDirection} onSort={handleSort} />)}
        <th scope="col" className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">{t('eventStaff.actions')}</th>
      </tr>}
      renderTableRow={(type: StaffTaskType) => <tr className="hover:bg-gray-50">
        <td className="px-6 py-4 text-sm text-gray-900">{type.var_wa_nr}</td>
        <td className="px-6 py-4 text-sm text-gray-900">{type.var_bezeichnung}</td>
        <td className="px-6 py-4 text-sm text-gray-500">{t(`eventStaff.categories.${type.var_statistik_kategorie}`)}</td>
        <td className="px-6 py-4"><div className="flex justify-end">{editButton(type)}</div></td>
      </tr>}
      renderCard={(type: StaffTaskType) => <div className="rounded-lg bg-white p-6 shadow">
        <div className="flex items-start justify-between"><div>
          <h3 className="font-medium text-gray-900">{type.var_bezeichnung}</h3>
          <p className="text-sm text-gray-500">{t('eventStaff.taskNumber')}: {type.var_wa_nr}</p>
          <p className="text-sm text-gray-500">{t(`eventStaff.categories.${type.var_statistik_kategorie}`)}</p>
        </div>{editButton(type)}</div>
      </div>} />
    <UnifiedModal isOpen={open} onClose={() => { if (!busy) setOpen(false) }} closeDisabled={busy}
      title={t(editing ? 'eventStaff.editTaskType' : 'eventStaff.addTaskType')}
      saveLabel={t('common.save')} saveDisabled={busy || !number.trim() || !name.trim()} onSave={() => void save()}>
      {formError && <p role="alert" className="mb-3 text-red-700">{formError}</p>}
      <div className="space-y-4">
        <label className="block text-sm">{t('eventStaff.taskNumber')}
          <input value={number} maxLength={255} disabled={busy} onChange={event => setNumber(event.target.value)}
            className="mt-1 block w-full rounded border p-2" /></label>
        <label className="block text-sm">{t('eventStaff.taskTypeName')}
          <input value={name} maxLength={255} disabled={busy} onChange={event => setName(event.target.value)}
            className="mt-1 block w-full rounded border p-2" /></label>
        <label className="block text-sm">{t('eventStaff.statisticsCategory')}
          <select value={category} disabled={busy} onChange={event => {
            const value = categories.find(item => item === event.target.value)
            if (value) setCategory(value)
          }} className="mt-1 block w-full rounded border p-2">
            {categories.map(value => <option value={value} key={value}>{t(`eventStaff.categories.${value}`)}</option>)}
          </select></label>
      </div>
    </UnifiedModal>
  </>
}
