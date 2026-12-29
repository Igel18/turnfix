import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ClockIcon,
  CalendarDaysIcon,
  Cog6ToothIcon,
  DocumentChartBarIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline'

import { useEvent } from '@/contexts/EventContext'
import { useEventSquads } from '@/hooks/useEventSquads'
import { SquadLoadError } from '@/components/SquadLoadError'
import { EventManagementTemplate } from '@/components/templates/EventManagementTemplate'
import UnifiedModal from '@/components/UnifiedModal'
import TimePlanningRotation, { TimePlanningRotationRef } from '@/pages/TimePlanningRotation'
import { SquadAssignmentNotice } from '@/pages/TimePlanning/components/SquadAssignmentNotice'
import {
  HelpPanels,
  TimePlanningFilters,
  TimeSettingsModal,
  TimePlanningWizard,
} from '@/pages/TimePlanning/components'
import {
  useTimePlanningData,
  useExportTimeplan,
  useTimePlanningPageFilters,
} from '@/pages/TimePlanning/hooks'
import type { TimeSettings } from '@/pages/TimePlanning/TimePlanning.types'
import { DEFAULT_TIME_SETTINGS } from '@/pages/TimePlanning/TimePlanning.types'
import {
  loadTimeSettingsFromStorage,
  saveTimeSettingsToStorage,
} from '@/pages/TimePlanning/timePlanningSettingsStorage'
import { getRotationRoundFromSessionFilter } from '@/pages/TimePlanning/rotationUtils'

const HELP_BUTTON_ACTIVE_CLASS = 'bg-blue-600 text-white border-blue-600'
const HELP_BUTTON_DEFAULT_CLASS = 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
const MODAL_SIZE_2XL = '2xl'

export default function TimePlanningRotationPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { selectedEvent } = useEvent()
  const [searchParams] = useSearchParams()
  const eventId = searchParams.get('eventId') || selectedEvent?.int_eventid?.toString()
  const { squads: eventSquads, loading: squadsLoading, error: squadsError, retry: retrySquads } = useEventSquads(eventId)

  const [timeSettings, setTimeSettings] = useState<TimeSettings>(() =>
    eventId ? loadTimeSettingsFromStorage(eventId) : DEFAULT_TIME_SETTINGS
  )
  const [showTimeSettings, setShowTimeSettings] = useState(false)
  const [showWizard, setShowWizard] = useState(false)
  const [showHelp, setShowHelp] = useState(false)

  const rotationRef = useRef<TimePlanningRotationRef>(null)

  const {
    loading,
    competitions,
    squads,
    sessionGroups,
    squadDisciplines,
    disciplineCache,
    refetch,
  } = useTimePlanningData({ eventId })

  const { exportTimeplan } = useExportTimeplan({
    selectedEvent,
    eventId,
    sessionGroups,
    squads,
    squadColors: eventSquads,
    squadColorsLoading: squadsLoading,
    squadColorsError: squadsError,
    t,
  })

  const timePlanningFilters = useTimePlanningPageFilters({
    competitions,
    squads,
    sessionGroups,
  })

  // The session filter decides the round; no filter shows all rounds
  const selectedRotationRound = getRotationRoundFromSessionFilter(timePlanningFilters.sessionFilter)
  const setSelectedRotationRound = (round: number | null) =>
    timePlanningFilters.setSessionFilter(round === null ? '' : String(round))

  const saveTimeSettings = () => {
    if (eventId) saveTimeSettingsToStorage(eventId, timeSettings)
    setShowTimeSettings(false)
  }

  const timeSettingsTitle = t('timePlanning.timeSettings.title')
  const wizardStartLabel = t('timePlanning.wizard.startButton')
  const helpLabel = t('timePlanning.help.button')
  const addLaneLabel = t('timePlanning.addBahn')

  if (!eventId) {
    return (
      <div className="max-w-7xl mx-auto p-6">
        <div className="text-center py-8">
          <CalendarDaysIcon className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">{t('timePlanning.noEventSelected')}</h3>
          <p className="mt-1 text-sm text-gray-500">{t('timePlanning.selectEventToManageTime')}</p>
        </div>
      </div>
    )
  }

  const mappedSquads = timePlanningFilters.filteredSquads.map(s => {
    const mappedCompetitionIds: number[] = []

    if (Array.isArray((s as any).competitionIds) && (s as any).competitionIds.length > 0) {
      for (const id of (s as any).competitionIds) {
        if (Number.isFinite(id) && id > 0) {
          mappedCompetitionIds.push(id)
        }
      }
    } else if (Array.isArray(s.competitions) && s.competitions.length > 0) {
      for (const competitionName of s.competitions) {
        const compObj = timePlanningFilters.filteredCompetitions.find(c => c.name === competitionName)
        if (compObj) {
          mappedCompetitionIds.push(compObj.id)
        }
      }
    }

    const uniqueIds = Array.from(new Set(mappedCompetitionIds))
    return {
      name: s.name,
      backgroundColor: eventSquads.find(squad => squad.name === s.name)?.backgroundColor,
      textColor: eventSquads.find(squad => squad.name === s.name)?.textColor,
      participantCount: s.participantCount,
      competitionId: uniqueIds[0] ?? -1,
      competitionIds: uniqueIds,
    }
  })

  const mappedDevices = (() => {
    if (timePlanningFilters.filteredSessionGroups.length > 0 && timePlanningFilters.filteredSessionGroups[0].competitions.length > 0) {
      const comp = timePlanningFilters.filteredSessionGroups[0].competitions[0]
      const filtered = squadDisciplines.filter(sd => sd.tfx_disziplinen && sd.tfx_wettkaempfeid === comp.id)
      if (filtered.length > 0) return filtered.map(sd => ({ name: sd.tfx_disziplinen.var_name }))
      if (disciplineCache.current[comp.id]?.length > 0) {
        return disciplineCache.current[comp.id].map((d: any, idx: number) => ({
          name: d.var_name || d.var_disziplinname || d.name || `Device ${idx + 1}`,
        }))
      }
      if (comp.disciplineCount && comp.disciplineCount > 0) {
        return Array.from({ length: comp.disciplineCount }, (_, i) => ({ name: `Device ${i + 1}` }))
      }
    }
    return []
  })()

  return (
    <EventManagementTemplate
      title={t('timePlanning.pages.lanePlanning.title')}
      subtitle={t('timePlanning.pages.lanePlanning.subtitle')}
      icon={ClockIcon}
      showEventContext={true}
      showViewToggle={false}
      showAddButton={selectedRotationRound !== null}
      addButtonText={addLaneLabel}
      onAdd={() => rotationRef.current?.addBahn()}
      showWizardButton={true}
      wizardLabel={wizardStartLabel}
      onWizard={() => setShowWizard(true)}
      loading={loading}
      showFilters={timePlanningFilters.showFilters}
      onToggleFilters={timePlanningFilters.toggleFilters}
      filterSection={
        <TimePlanningFilters
          searchTerm={timePlanningFilters.searchTerm}
          onSearchTermChange={timePlanningFilters.setSearchTerm}
          sessionFilter={timePlanningFilters.sessionFilter}
          onSessionFilterChange={timePlanningFilters.setSessionFilter}
          laneFilter={timePlanningFilters.laneFilter}
          onLaneFilterChange={timePlanningFilters.setLaneFilter}
          squadFilter={timePlanningFilters.squadFilter}
          onSquadFilterChange={timePlanningFilters.setSquadFilter}
          competitionFilter={timePlanningFilters.competitionFilter}
          onCompetitionFilterChange={timePlanningFilters.setCompetitionFilter}
          sessionOptions={timePlanningFilters.sessionOptions}
          laneOptions={timePlanningFilters.laneOptions}
          squadOptions={timePlanningFilters.squadOptions}
          competitionOptions={timePlanningFilters.competitionOptions}
          onResetFilters={timePlanningFilters.resetFilters}
        />
      }
      customActions={[
        <button
          key="settings"
          onClick={() => setShowTimeSettings(true)}
          className="inline-flex items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50"
        >
          <Cog6ToothIcon className="h-4 w-4 mr-2" />
          {t('timePlanning.settings')}
        </button>,
        <button
          key="help"
          onClick={() => setShowHelp(!showHelp)}
          className={`inline-flex items-center px-4 py-2 border shadow-sm text-sm font-medium rounded-lg ${
            showHelp
              ? HELP_BUTTON_ACTIVE_CLASS
              : HELP_BUTTON_DEFAULT_CLASS
          }`}
        >
          <InformationCircleIcon className="h-4 w-4 mr-2" />
          {helpLabel}
        </button>,
        <button
          key="export"
          onClick={exportTimeplan}
          className="inline-flex items-center px-4 py-2 shadow-sm text-sm font-medium rounded-lg text-white bg-blue-600 hover:bg-blue-700"
        >
          <DocumentChartBarIcon className="h-4 w-4 mr-2" />
          {t('timePlanning.exportPDF')}
        </button>,
      ]}
    >
      {squadsError && <SquadLoadError onRetry={retrySquads} />}
      {showHelp && <HelpPanels />}
      {!loading && competitions.length > 0 && squads.length === 0 && <SquadAssignmentNotice />}

      {loading ? (
        <div className="text-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto" />
          <p className="mt-2 text-sm text-gray-600">{t('timePlanning.loading')}</p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white border rounded-lg p-6">
            <TimePlanningRotation
              ref={rotationRef}
              eventId={eventId}
              onDataChange={refetch}
              selectedRound={selectedRotationRound}
              onSelectedRoundChange={setSelectedRotationRound}
              squads={mappedSquads}
              devices={mappedDevices}
              competitions={timePlanningFilters.filteredCompetitions}
            />
          </div>
        </div>
      )}

      <UnifiedModal
        isOpen={showTimeSettings}
        onClose={() => setShowTimeSettings(false)}
        title={timeSettingsTitle}
        size={MODAL_SIZE_2XL}
        showFooter={false}
      >
        <TimeSettingsModal
          timeSettings={timeSettings}
          setTimeSettings={setTimeSettings}
          setShowTimeSettings={setShowTimeSettings}
          saveTimeSettings={saveTimeSettings}
        />
      </UnifiedModal>

      {showWizard && eventId && (
        <TimePlanningWizard
          isOpen={showWizard}
          onClose={() => { setShowWizard(false); refetch() }}
          eventId={eventId}
          competitions={competitions}
          timeSettings={timeSettings}
          setTimeSettings={(s) => {
            setTimeSettings(s)
            saveTimeSettingsToStorage(eventId, s)
          }}
          onRefetch={refetch}
          onViewMatrix={() => {
            navigate(`/time-planning/matrix?eventId=${eventId}`)
            setShowWizard(false)
          }}
        />
      )}
    </EventManagementTemplate>
  )
}
