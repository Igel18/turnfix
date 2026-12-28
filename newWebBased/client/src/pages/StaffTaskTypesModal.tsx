import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import UnifiedModal from '@/components/UnifiedModal'

export type StaffTaskCategory = 'judge' | 'helper' | 'office' | 'other'
export type StaffTaskType = {
  int_aufgabentypid: number
  var_wa_nr: string
  var_bezeichnung: string
  var_statistik_kategorie: StaffTaskCategory
}
const categories: StaffTaskCategory[] = ['judge', 'helper', 'office', 'other']

export default function StaffTaskTypesModal({ isOpen, onClose, types, onChanged }: {
  isOpen: boolean; onClose: () => void; types: StaffTaskType[]; onChanged: () => void
}) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState<number | null>(null)
  const [number, setNumber] = useState('')
  const [name, setName] = useState('')
  const [category, setCategory] = useState<StaffTaskCategory>('other')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const save = async () => {
    if (!number.trim() || !name.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch(`/api/event-staff/task-types${editing === null ? '' : `/${editing}`}`, {
        method: editing === null ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ number: number.trim(), name: name.trim(), category }),
      })
      if (!response.ok) {
        const result: { error?: string } = await response.json()
        throw new Error(result.error || `HTTP ${response.status}`)
      }
      setEditing(null); setNumber(''); setName(''); setCategory('other')
      onChanged()
    } catch (saveError) {
      console.error('Failed to save staff task type:', saveError)
      setError(t('eventStaff.taskTypeSaveError'))
    } finally { setBusy(false) }
  }
  return <UnifiedModal isOpen={isOpen} onClose={onClose} closeDisabled={busy}
    title={t('eventStaff.taskTypes')} size="3xl" fullHeight showFooter={false}>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <div className="grid gap-3 md:grid-cols-3">
      <label>{t('eventStaff.taskNumber')}<input value={number} maxLength={255} disabled={busy}
        onChange={event => setNumber(event.target.value)} className="block w-full rounded border p-2" /></label>
      <label>{t('eventStaff.taskTypeName')}<input value={name} maxLength={255} disabled={busy}
        onChange={event => setName(event.target.value)} className="block w-full rounded border p-2" /></label>
      <label>{t('eventStaff.statisticsCategory')}<select value={category} disabled={busy}
        onChange={event => {
          const value = categories.find(item => item === event.target.value)
          if (value) setCategory(value)
        }} className="block w-full rounded border p-2">
        {categories.map(value => <option value={value} key={value}>{t(`eventStaff.categories.${value}`)}</option>)}
      </select></label>
    </div>
    <div className="my-3 flex gap-2">
      <button type="button" disabled={busy || !number.trim() || !name.trim()} onClick={() => void save()}
        className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">{t(editing === null ? 'common.add' : 'common.save')}</button>
      {editing !== null && <button type="button" disabled={busy} onClick={() => { setEditing(null); setNumber(''); setName(''); setCategory('other') }}
        className="rounded border px-4 py-2">{t('common.cancel')}</button>}
    </div>
    <label className="mb-3 block text-sm">{t('eventStaff.searchTypes')}
      <input value={search} onChange={event => setSearch(event.target.value)} className="block w-full rounded border p-2" />
    </label>
    <div className="max-h-96 overflow-auto"><table className="w-full text-left text-sm">
      <thead><tr><th>{t('eventStaff.taskNumber')}</th><th>{t('eventStaff.taskTypeName')}</th><th>{t('eventStaff.statisticsCategory')}</th><th>{t('eventStaff.actions')}</th></tr></thead>
      <tbody>{types.filter(type => `${type.var_wa_nr} ${type.var_bezeichnung}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
        .map(type => <tr key={type.int_aufgabentypid} className="border-t">
        <td>{type.var_wa_nr}</td><td>{type.var_bezeichnung}</td><td>{t(`eventStaff.categories.${type.var_statistik_kategorie}`)}</td>
        <td><button type="button" disabled={busy} className="text-blue-700 underline" onClick={() => {
          setEditing(type.int_aufgabentypid); setNumber(type.var_wa_nr); setName(type.var_bezeichnung)
          setCategory(type.var_statistik_kategorie); setError('')
        }}>{t('common.edit')}</button></td>
      </tr>)}</tbody>
    </table></div>
  </UnifiedModal>
}
