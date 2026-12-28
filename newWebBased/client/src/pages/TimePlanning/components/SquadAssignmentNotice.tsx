import { useTranslation } from 'react-i18next'

export function SquadAssignmentNotice() {
  const { t } = useTranslation()
  return (
    <div role="status" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
      {t('timePlanning.squadAssignmentRequired')}
    </div>
  )
}
