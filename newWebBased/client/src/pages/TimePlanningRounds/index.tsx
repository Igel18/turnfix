import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ClockIcon,
  CalendarDaysIcon,
  Cog6ToothIcon,
  ArrowPathIcon,
  DocumentChartBarIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline'

import { useEvent } from '@/contexts/EventContext'
import { useEventSquads } from '@/hooks/useEventSquads'
import { SquadLoadError } from '@/components/SquadLoadError'
import { apiPost, apiPut, invalidateCache } from '@/utils/api'
import { EventManagementTemplate } from '@/components/templates/EventManagementTemplate'
import UnifiedModal from '@/components/UnifiedModal'

import {
  SessionsView,
  TimeSettingsModal,
  HelpPanels,
  EditCompetitionModal,
  TimePlanningWizard,
  TimePlanningFilters,
} from '@/pages/TimePlanning/components'
import SquadStartDeviceEditor from '@/pages/TimePlanning/components/SquadStartDeviceEditor'
import { SquadAssignmentNotice } from '@/pages/TimePlanning/components/SquadAssignmentNotice'
import {
  useDragDrop,
  useTimeCalculation,
  useTimePlanningData,
  useCalculateDeviceSchedule,
  useExportTimeplan,
  useTimePlanningPageFilters,
} from '@/pages/TimePlanning/hooks'
import type { TimeSettings, Competition, DeviceSchedule } from '@/pages/TimePlanning/TimePlanning.types'
import { DEFAULT_TIME_SETTINGS } from '@/pages/TimePlanning/TimePlanning.types'
import {
  loadTimeSettingsFromStorage,
  saveTimeSettingsToStorage,
} from '@/pages/TimePlanning/timePlanningSettingsStorage'

const HELP_BUTTON_ACTIVE_CLASS = 'bg-blue-600 text-white border-blue-600'
const HELP_BUTTON_DEFAULT_CLASS = 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
const MODAL_SIZE_MD = 'md'
const MODAL_SIZE_2XL = '2xl'

export default function TimePlanningRounds() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { selectedEvent } = useEvent()
  const [searchParams] = useSearchParams()
  const eventId = searchParams.get('eventId') || selectedEvent?.int_eventid?.toString()
  const { squads: eventSquads, loading: squadsLoading, error: squadsError, retry: retrySquads } = useEventSquads(eventId)

  const [timeSettings, setTimeSettings] = useState<TimeSettings>(() =>
    eventId ? loadTimeSettingsFromStorage(eventId) : DEFAULT_TIME_SETTINGS
  )
  const [_deviceSchedule, setDeviceSchedule] = useState<DeviceSchedule[]>([])
  const [selectedSession, setSelectedSession] = useState<number | null>(null)
  const [showTimeSettings, setShowTimeSettings] = useState(false)
  const [editingCompetition, setEditingCompetition] = useState<Competition | null>(null)
  const [showEditModal, setShowEditModal] = useState(false)
  const [showWizard, setShowWizard] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [editingSession, setEditingSession] = useState<number | null>(null)
  const [sessionStartTime, setSessionStartTime] = useState('')
  const [editingStartDevices, setEditingStartDevices] = useState<{
    competitionId: number
    competitionName: string
    round: number
  } | null>(null)

  const { addMinutesToTime } = useTimeCalculation()

  const {
    loading,
    competitions,
    squads,
    squadDisciplines,
    sessionGroups,
    extraRounds,
    setExtraRounds,
    disciplineCache,
    groupCompetitionsBySessions,
    refetch,
  } = useTimePlanningData({ eventId })

  const { calculateDeviceSchedule } = useCalculateDeviceSchedule({
    squadDisciplines,
    disciplineCache,
    timeSettings,
    addMinutesToTime,
  })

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

  const { handleDragStart, handleDragOver, handleDrop } = useDragDrop({
    onDrop: async (compId: number, newRound: number) => {
      await apiPut(`/time-planning/competition/${compId}/round`, { round: newRound })
      invalidateCache('/api/time-planning')
      refetch()
    },
  })

  const saveTimeSettings = () => {
    if (eventId) saveTimeSettingsToStorage(eventId, timeSettings)
    setShowTimeSettings(false)
  }

  const timeSettingsTitle = t('timePlanning.timeSettings.title')
  const wizardStartLabel = t('timePlanning.wizard.startButton')
  const helpLabel = t('timePlanning.help.button')
  const addRoundLabel = t('timePlanning.addRound')
  const saveLabel = t('common.save')
  const cancelLabel = t('common.cancel')
  const editingSessionHasCompetitions = sessionGroups.some(
    group => group.session === editingSession && group.competitions.length > 0
  )

  const generateAutomaticSchedule = () => {
    sessionGroups.forEach(group => {
      if (group.startTime) {
        const schedule = calculateDeviceSchedule(group)
        setDeviceSchedule(prev => [...prev, ...schedule])
      }
    })
  }

  const handleAddRound = async () => {
    if (!eventId) return
    const resp = await apiPost('/time-planning/round', { eventId })
    if (resp && resp.round) {
      invalidateCache('/api/time-planning')
      const newExtraRounds = extraRounds.includes(resp.round)
        ? extraRounds
        : [...extraRounds, resp.round]
      setExtraRounds(newExtraRounds)
      groupCompetitionsBySessions(competitions, squads, newExtraRounds)
    }
  }

  const handleEditCompetition = (competition: Competition) => {
    setEditingCompetition(competition)
    setShowEditModal(true)
  }

  const handleSaveCompetitionTimes = async () => {
    if (!editingCompetition) return
    try {
      await apiPut(`/competitions/${editingCompetition.id}`, {
        startTime: editingCompetition.startTime,
        warmupTime: editingCompetition.warmupTime,
      })
      invalidateCache('/competitions')
      invalidateCache('/time-planning')
      await refetch()
      setShowEditModal(false)
      setEditingCompetition(null)
    } catch (error) {
      console.error('Failed to update competition times:', error)
    }
  }

  const handleOpenEditSessionTimes = (session: number) => {
    setEditingSession(session)
    const group = sessionGroups.find(g => g.session === session)
    setSessionStartTime(group?.startTime || '')
  }

  const handleSaveSessionTimes = async () => {
    if (!editingSession || !sessionStartTime) return
    const group = sessionGroups.find(g => g.session === editingSession)
    if (!group || group.competitions.length === 0) return

    try {
      await Promise.all(
        group.competitions.map(comp =>
          apiPut(`/competitions/${comp.id}`, {
            startTime: sessionStartTime,
            warmupTime: comp.warmupTime,
          })
        )
      )
      invalidateCache('/competitions')
      invalidateCache('/time-planning')
      await refetch()
      setEditingSession(null)
      setSessionStartTime('')
    } catch (error) {
      console.error('Failed to update session start times:', error)
    }
  }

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

  return (
    <EventManagementTemplate
      title={t('timePlanning.pages.rounds.title')}
      subtitle={t('timePlanning.pages.rounds.subtitle')}
      icon={ClockIcon}
      showEventContext={true}
      showViewToggle={false}
      showAddButton={true}
      addButtonText={addRoundLabel}
      onAdd={handleAddRound}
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
          key="generate"
          onClick={generateAutomaticSchedule}
          className="inline-flex items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50"
        >
          <ArrowPathIcon className="h-4 w-4 mr-2" />
          {t('timePlanning.generateSchedule')}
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
      ) : timePlanningFilters.filteredCompetitions.length === 0 && timePlanningFilters.filteredSquads.length === 0 ? (
        <div className="text-center py-8">
          <ClockIcon className="mx-auto h-12 w-12 text-gray-400 mb-4" />
          <h3 className="text-lg font-medium text-gray-900 mb-2">{t('timePlanning.noData')}</h3>
          <p className="text-sm text-gray-600">{t('timePlanning.noDataDescription')}</p>
        </div>
      ) : (
        <SessionsView
          squadColors={eventSquads}
          sessionGroups={timePlanningFilters.filteredSessionGroups}
          selectedSession={selectedSession}
          setSelectedSession={setSelectedSession}
          timeSettings={timeSettings}
          handleEditCompetition={handleEditCompetition}
          handleEditStartDevices={comp =>
            setEditingStartDevices({
              competitionId: comp.id,
              competitionName: comp.name,
              round: comp.round,
            })
          }
          handleDragStart={handleDragStart}
          handleDragOver={handleDragOver}
          handleDrop={handleDrop}
          calculateDeviceSchedule={calculateDeviceSchedule}
          setDeviceSchedule={setDeviceSchedule}
          onOpenMatrix={() => navigate(`/time-planning/matrix?eventId=${eventId}`)}
          onEditSessionTimes={handleOpenEditSessionTimes}
        />
      )}

      <UnifiedModal
        isOpen={editingSession !== null}
        onClose={() => {
          setEditingSession(null)
          setSessionStartTime('')
        }}
        title={t('timePlanning.editSessionTimes')}
        size={MODAL_SIZE_MD}
        showFooter={true}
        onSave={handleSaveSessionTimes}
        saveLabel={saveLabel}
        saveDisabled={!editingSessionHasCompetitions || !sessionStartTime}
        showCancel={true}
        cancelLabel={cancelLabel}
      >
        <div className="space-y-4">
          <p className={editingSessionHasCompetitions ? 'text-sm text-gray-700' : 'text-sm text-amber-700'}>
            {editingSessionHasCompetitions ? t('timePlanning.applySessionStartToAllCompetitions', {
              session: editingSession ?? '-',
            }) : t('timePlanning.sessionNeedsCompetition')}
          </p>
          <div>
            <label htmlFor="session-start-time" className="block text-sm font-medium text-gray-700 mb-1">
              {t('timePlanning.startTime')}
            </label>
            <input
              id="session-start-time"
              type="time"
              value={sessionStartTime}
              onChange={e => setSessionStartTime(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>
      </UnifiedModal>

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

      <EditCompetitionModal
        isOpen={showEditModal}
        editingCompetition={editingCompetition}
        selectedEvent={selectedEvent}
        onClose={() => { setShowEditModal(false); setEditingCompetition(null) }}
        onSave={handleSaveCompetitionTimes}
        onChange={setEditingCompetition}
      />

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

      {editingStartDevices && eventId && (
        <SquadStartDeviceEditor
          squadColors={eventSquads}
          eventId={Number(eventId)}
          competitionId={editingStartDevices.competitionId}
          competitionName={editingStartDevices.competitionName}
          round={editingStartDevices.round}
          onClose={() => setEditingStartDevices(null)}
          onSave={() => {
            refetch()
            setDeviceSchedule([])
          }}
        />
      )}
    </EventManagementTemplate>
  )
}
