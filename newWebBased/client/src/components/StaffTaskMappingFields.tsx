import { useTranslation } from 'react-i18next'
import type { StaffTaskType } from '@/pages/StaffTaskTypes'
import type { UnresolvedStaffTask } from '@/utils/gymnetStaffImport'

interface Props {
  tasks: UnresolvedStaffTask[]
  types: StaffTaskType[]
  mappingIds: Record<number, number>
  onChange: (index: number, typeId: number) => void
  disabled?: boolean
}

export function StaffTaskMappingFields({ tasks, types, mappingIds, onChange, disabled }: Props) {
  const { t } = useTranslation()
  return <>
    <p className="mb-4 text-sm">{t('eventStaff.resolveTasksHelp')}</p>
    {tasks.map((entry, index) => <label className="mb-3 block text-sm" key={JSON.stringify([entry.number, entry.name])}>
      {entry.number || '—'} · {entry.name}
      <select value={mappingIds[index] ?? ''} disabled={disabled}
        onChange={event => onChange(index, Number(event.target.value))}
        className="mt-1 block w-full rounded border p-2">
        <option value="">{t('eventStaff.selectTaskType')}</option>
        {types.filter(type => !entry.candidateIds.length || entry.candidateIds.includes(type.int_aufgabentypid))
          .map(type => <option key={type.int_aufgabentypid} value={type.int_aufgabentypid}>
            {type.var_wa_nr} · {type.var_bezeichnung}
          </option>)}
      </select>
    </label>)}
  </>
}
