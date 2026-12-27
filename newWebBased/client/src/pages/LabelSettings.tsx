import { PrinterIcon } from '@heroicons/react/24/outline'
import { useTranslation } from 'react-i18next'
import UnifiedPageHeader from '@/components/UnifiedPageHeader'
import { LabelConfigEditor } from '@/pages/EventParticipants/components/LabelConfigModal'
import { useLabelPrinting } from '@/pages/EventParticipants/hooks/useLabelPrinting'

export default function LabelSettings() {
  const { t } = useTranslation()
  const { generateLabelTestPDF } = useLabelPrinting({ participants: [], competitions: [], eventId: 'settings' })

  return (
    <div className="max-w-7xl mx-auto">
      <UnifiedPageHeader title={t('labelSettings.title')} subtitle={t('labelSettings.subtitle')}
        icon={PrinterIcon} showEventContext={false} />
      <div className="p-6">
        <div className="max-w-3xl bg-white rounded-lg shadow border p-6">
          <LabelConfigEditor isOpen management onTestPrint={generateLabelTestPDF} />
        </div>
      </div>
    </div>
  )
}
