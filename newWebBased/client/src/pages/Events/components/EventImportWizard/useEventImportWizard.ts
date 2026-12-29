/**
 * useEventImportWizard
 *
 * Business logic for event details, XML and optional staff selection,
 * import, conflict review and results.
 */

import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { debugLog } from '../../../../utils/debug'
import type { WizardStepDef } from '../../../../components/WizardModal'
import type { Venue, ImportEventData, ImportApiResult, DisciplineHint, GymnetStandardExportData } from '../../Events.types'
import { EMPTY_IMPORT_DATA } from '../../Events.types'
import { StaffTaskMappingError, uploadGymnetStaff, type StaffTaskMapping, type UnresolvedStaffTask } from '../../../../utils/gymnetStaffImport'
import type { StaffTaskType } from '../../../StaffTaskTypes'

// ── Helpers ────────────────────────────────────────────────────

/** Converts a GymNet date string ("YYYY-MM-DD..." or "DD.MM.YYYY") to the format required by <input type="date">. */
function normalizeGymnetDateToInputValue(value: string): string {
  const trimmed = value.trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10)
  }
  const germanMatch = trimmed.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)
  if (germanMatch) {
    const [, day, month, year] = germanMatch
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  }
  return ''
}

// ── Types ─────────────────────────────────────────────────────────────────────

export type EventImportStep = 'eventDetails' | 'fileSelection' | 'staffSelection' | 'importing' | 'review' | 'staffReview' | 'results'
export type ImportState = 'idle' | 'uploading' | 'completed' | 'error'

export interface IdentityChange {
  kind: 'club' | 'participant'
  id: number
  label: string
  field: string
  before: string
  after: string
}

export interface UseEventImportWizardProps {
  isOpen: boolean
  venues: Venue[]
  onImportComplete: () => void
  onClose: () => void
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useEventImportWizard({
  isOpen,
  venues: _venues,
  onImportComplete,
  onClose,
}: UseEventImportWizardProps) {
  const { t } = useTranslation()

  const [step, setStep] = useState<EventImportStep>('eventDetails')
  const [importFiles, setImportFiles] = useState<File[]>([])
  const [staffFile, setStaffFile] = useState<File | null>(null)
  const [importState, setImportState] = useState<ImportState>('idle')
  const [progressText, setProgressText] = useState('')
  const [progressPercent, setProgressPercent] = useState(0)
  const [importResult, setImportResult] = useState<ImportApiResult | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [importEventData, setImportEventData] = useState<ImportEventData>({ ...EMPTY_IMPORT_DATA })
  const [acceptedHints, setAcceptedHints] = useState<Set<number>>(new Set())
  const [acceptingHint, setAcceptingHint] = useState<number | null>(null)
  const [standardExportData, setStandardExportData] = useState<GymnetStandardExportData | null>(null)
  const [isParsingStandardExport, setIsParsingStandardExport] = useState(false)
  const [standardExportWarning, setStandardExportWarning] = useState<string | null>(null)
  const [standardExportError, setStandardExportError] = useState<string | null>(null)
  const [identityChanges, setIdentityChanges] = useState<IdentityChange[]>([])
  const [unresolvedStaffTasks, setUnresolvedStaffTasks] = useState<UnresolvedStaffTask[]>([])
  const [staffTaskTypes, setStaffTaskTypes] = useState<StaffTaskType[]>([])
  const [staffMappingIds, setStaffMappingIds] = useState<Record<number, number>>({})
  const [acceptedStaffMappings, setAcceptedStaffMappings] = useState<StaffTaskMapping[]>([])
  const [staffMappingError, setStaffMappingError] = useState<string | null>(null)
  const [loadingStaffTypes, setLoadingStaffTypes] = useState(false)

  // ── Reset when opened ────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return
    setStep('eventDetails')
    setImportFiles([])
    setStaffFile(null)
    setImportState('idle')
    setProgressText('')
    setProgressPercent(0)
    setImportResult(null)
    setErrorMessage(null)
    setImportEventData({ ...EMPTY_IMPORT_DATA })
    setAcceptedHints(new Set())
    setAcceptingHint(null)
    setStandardExportData(null)
    setIsParsingStandardExport(false)
    setStandardExportWarning(null)
    setStandardExportError(null)
    setIdentityChanges([])
    setUnresolvedStaffTasks([])
    setStaffTaskTypes([])
    setStaffMappingIds({})
    setAcceptedStaffMappings([])
    setStaffMappingError(null)
    setLoadingStaffTypes(false)
  }, [isOpen]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Auto-advance from 'importing' to 'results' when import finishes ────────
  useEffect(() => {
    if (step === 'importing' && (importState === 'completed' || importState === 'error')) {
      setStep('results')
    }
  }, [importState, step])

  // ── Wizard step definitions ────────────────────────────────────────────────
  const wizardSteps: WizardStepDef[] = [
    { key: 'eventDetails', label: t('events.importWizard.steps.eventDetails', 'Veranstaltungsdetails') },
    { key: 'fileSelection', label: t('events.importWizard.steps.fileSelection', 'XML auswählen') },
    { key: 'staffSelection', label: t('events.importWizard.steps.staffSelection') },
    { key: 'importing', label: t('events.importWizard.steps.importing') },
    { key: 'review', label: t('events.import.identityReview.step') },
    ...(step === 'staffReview' ? [{ key: 'staffReview', label: t('eventStaff.resolveTasks') }] : []),
    { key: 'results', label: t('events.importWizard.steps.results') },
  ]

  const title = t('events.importWizard.title')

  // ── canGoNext logic for navigation buttons ──
  const canGoNextEventDetails = importEventData.eventName.trim().length > 0
  const canGoNextFileSelection = importFiles.length > 0

  // ── Accept hint ───────────────────────────────────────────────────────────
  const handleAcceptHint = async (hint: DisciplineHint) => {
    if (hint.disciplines.length === 0 || acceptedHints.has(hint.competitionId)) return
    setAcceptingHint(hint.competitionId)
    try {
      await fetch('/api/events/accept-discipline-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ competitionId: hint.competitionId, disciplines: hint.disciplines })
      })
      setAcceptedHints(prev => {
        const next = new Set(prev)
        next.add(hint.competitionId)
        return next
      })
    } catch (e) {
      // Optionally handle error
    } finally {
      setAcceptingHint(null)
    }
  }

  // ── GymNet Standardexport.xls (optional) ──────────────────────────────────
  const handleStandardExportFile = async (file: File) => {
    setIsParsingStandardExport(true)
    setStandardExportError(null)
    setStandardExportWarning(null)
    try {
      const fd = new FormData()
      fd.append('xlsFile', file)
      const response = await fetch('/api/events/gymnet-standard-export/parse', {
        method: 'POST',
        body: fd,
      })
      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || 'Import fehlgeschlagen')
      }

      setStandardExportData({
        gymnetEventId: data.evId,
        evName: data.evName,
        evStart: data.evStart,
        evStop: data.evStop,
      })
      setImportEventData(prev => ({
        ...prev,
        eventName: data.evName || prev.eventName,
        startDate: normalizeGymnetDateToInputValue(data.evStart || '') || prev.startDate,
        endDate: normalizeGymnetDateToInputValue(data.evStop || '') || prev.endDate,
      }))
      setStandardExportWarning(data.warning ?? null)
    } catch (error) {
      setStandardExportError(error instanceof Error ? error.message : 'Import fehlgeschlagen')
    } finally {
      setIsParsingStandardExport(false)
    }
  }

  const loadStaffTaskTypes = async () => {
    setLoadingStaffTypes(true)
    setStaffMappingError(null)
    try {
      const response = await fetch('/api/event-staff/task-types')
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = await response.json()
      if (!Array.isArray(data.types)) throw new Error('Invalid task types response')
      setStaffTaskTypes(data.types)
    } catch (error) {
      console.error('Failed to load staff task types:', error)
      setStaffMappingError(t('eventStaff.loadError'))
    } finally {
      setLoadingStaffTypes(false)
    }
  }

  const importStaff = async (result: ImportApiResult, file: File, mappings: StaffTaskMapping[] = []) => {
    const eventId = result.createdEvent?.id
    if (!eventId) {
      result.warnings = [...(result.warnings || []), { type: 'warning', category: 'general', message: t('eventStaff.wizardImportFailed') }]
    } else {
      try {
        const staffResult = await uploadGymnetStaff(eventId, file, mappings)
        result.warnings = [...(result.warnings || []), {
          type: 'info', category: 'general',
          message: t('eventStaff.imported', { count: staffResult.persons }),
        }, ...(staffResult.warnings || []).map(message => ({ type: 'warning' as const, category: 'general' as const, message }))]
      } catch (error) {
        if (error instanceof StaffTaskMappingError) {
          setUnresolvedStaffTasks(error.tasks)
          setStaffMappingIds({})
          setImportResult(result)
          setStep('staffReview')
          setImportState('completed')
          await loadStaffTaskTypes()
          return
        }
        console.error('Failed to import GymNet staff:', error)
        result.warnings = [...(result.warnings || []), {
          type: 'warning', category: 'general',
          message: t('eventStaff.wizardImportFailed'),
          details: error instanceof Error ? error.message : undefined,
        }]
      }
    }
    setImportResult({ ...result })
    setProgressText(t('events.import.progress.completed'))
    setProgressPercent(100)
    setImportState('completed')
    setStep('results')
  }

  // ── Import logic ──────────────────────────────────────────────────────────
  const handleImportFile = async (approvedChanges?: IdentityChange[]) => {
    setImportState('uploading')
    setProgressText(t('events.import.progress.uploading', 'Datei wird hochgeladen und verarbeitet...'))
    setProgressPercent(30)
    setErrorMessage(null)
    try {
      const fd = new FormData()
      importFiles.forEach((file) => fd.append('files', file))
      fd.append('eventName', importEventData.eventName.trim())
      if (importEventData.startDate) fd.append('startDate', importEventData.startDate)
      if (importEventData.endDate) fd.append('endDate', importEventData.endDate)
      if (importEventData.locationId) fd.append('locationId', importEventData.locationId)
      if (importEventData.description) fd.append('description', importEventData.description.trim())
      fd.append('scoringMode', importEventData.scoringMode)
      if (approvedChanges) fd.append('approvedChanges', JSON.stringify(approvedChanges))

      const response = await fetch('/api/events/import-gymnet', {
        method: 'POST',
        body: fd,
      })
      const result: ImportApiResult & { code?: string; changes?: IdentityChange[] } = await response.json()
      if (response.status === 409 && result.code === 'CONFIRM_IDENTITY_CHANGES' && Array.isArray(result.changes)) {
        setIdentityChanges(result.changes)
        setImportState('idle')
        setStep('review')
        return
      }
      if (response.ok && result.success) {
        if (standardExportData && result.createdEvent?.id) {
          try {
            const linkResponse = await fetch(`/api/results/gymnet-event-id/${result.createdEvent.id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(standardExportData),
            })
            const linkResult = await linkResponse.json()
            if (!linkResponse.ok) throw new Error(linkResult.error || t('events.import.standardExport.linkError'))
            if (linkResult.warning) {
              result.warnings = [...(result.warnings || []), { type: 'warning', category: 'general', message: linkResult.warning }]
            }
          } catch (error) {
            console.error('Failed to link GymNet event ID:', error)
            result.warnings = [...(result.warnings || []), {
              type: 'warning', category: 'general',
              message: t('events.import.standardExport.linkError'),
              details: error instanceof Error ? error.message : undefined,
            }]
          }
        }
        if (staffFile) {
          await importStaff(result, staffFile)
          return
        }
        setProgressText(t('events.import.progress.completed'))
        setProgressPercent(100)
        setImportResult(result)
        setImportState('completed')
      } else {
        throw new Error(result.message || 'Import failed')
      }
    } catch (error) {
      debugLog('EventImportWizard: import error', error)
      const msg = error instanceof Error ? error.message : 'Unknown error occurred'
      setErrorMessage(msg)
      setProgressText(t('events.import.progress.failed') + ' ' + msg)
      setProgressPercent(0)
      setImportState('error')
    }
  }

  // Navigation logic for Next/Back buttons
  const goNextFromEventDetails = () => {
    if (canGoNextEventDetails) setStep('fileSelection')
  }
  const goNextFromFileSelection = () => {
    if (canGoNextFileSelection && !errorMessage) setStep('staffSelection')
  }
  const goBackFromFileSelection = () => setStep('eventDetails')
  const goNextFromStaffSelection = () => {
    setStep('importing')
    void handleImportFile()
  }

  const confirmStaffMappings = async () => {
    if (!importResult || !staffFile || unresolvedStaffTasks.some((_, index) => !staffMappingIds[index])) return
    const mappings = [...acceptedStaffMappings, ...unresolvedStaffTasks.map((task, index) => ({
      number: task.number, name: task.name, typeId: staffMappingIds[index],
    }))]
    setAcceptedStaffMappings(mappings)
    setImportState('uploading')
    await importStaff(importResult, staffFile, mappings)
  }

  const skipStaffMappings = () => {
    if (!importResult) return
    setImportResult({
      ...importResult,
      warnings: [...(importResult.warnings || []), { type: 'warning', category: 'general', message: t('eventStaff.wizardImportFailed') }],
    })
    setStep('results')
  }

  // Retry logic
  const retry = () => {
    setImportState('idle')
    setErrorMessage(null)
    setProgressPercent(0)
    setProgressText('')
    setStep('fileSelection')
  }

  // Reset and close
  const resetAndClose = () => {
    setStep('eventDetails')
    setImportFiles([])
    setStaffFile(null)
    setImportState('idle')
    setProgressText('')
    setProgressPercent(0)
    setImportResult(null)
    setErrorMessage(null)
    setImportEventData({ ...EMPTY_IMPORT_DATA })
    setAcceptedHints(new Set())
    setAcceptingHint(null)
    setStandardExportData(null)
    setIsParsingStandardExport(false)
    setStandardExportWarning(null)
    setStandardExportError(null)
    setIdentityChanges([])
    setUnresolvedStaffTasks([])
    setStaffTaskTypes([])
    setStaffMappingIds({})
    setAcceptedStaffMappings([])
    setStaffMappingError(null)
    if (importState === 'completed' && importResult?.success) {
      onImportComplete()
    }
    onClose()
  }

  return {
    step,
    setStep,
    importFiles,
    setImportFiles,
    staffFile,
    setStaffFile,
    importState,
    progressText,
    progressPercent,
    importResult,
    errorMessage,
    setErrorMessage,
    importEventData,
    setImportEventData,
    acceptedHints,
    setAcceptedHints,
    acceptingHint,
    setAcceptingHint,
    standardExportData,
    isParsingStandardExport,
    standardExportWarning,
    standardExportError,
    identityChanges,
    unresolvedStaffTasks,
    staffTaskTypes,
    staffMappingIds,
    setStaffMappingIds,
    staffMappingError,
    loadingStaffTypes,
    loadStaffTaskTypes,
    confirmStaffMappings,
    skipStaffMappings,
    confirmIdentityChanges: () => { setStep('importing'); void handleImportFile(identityChanges) },
    handleStandardExportFile,
    wizardSteps,
    title,
    canGoNextEventDetails,
    canGoNextFileSelection,
    goNextFromEventDetails,
    goNextFromFileSelection,
    goNextFromStaffSelection,
    goBackFromFileSelection,
    retry,
    resetAndClose,
    handleAcceptHint,
  }
}
