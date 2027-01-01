/**
 * useManagementStatistics Hook
 * Fetches counts for the DatabaseManagement section tiles.
 */

import { useState, useEffect } from 'react'
import { apiGet } from '@/utils/api'
import { INITIAL_STATISTICS, type Statistics } from '../ManagementCenter.constants'

async function loadLabelCount(url: string): Promise<number | undefined> {
  try {
    const data: unknown = await apiGet(url)
    if (!Array.isArray(data)) throw new Error('Invalid list response')
    return data.length
  } catch (error) {
    console.error(`Error fetching ${url}:`, error)
    return undefined
  }
}

async function loadStaffTaskTypeCount(): Promise<number | undefined> {
  try {
    const response = await fetch('/api/event-staff/task-types')
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data: unknown = await response.json()
    if (!data || typeof data !== 'object' || !('types' in data) || !Array.isArray(data.types)) {
      throw new Error('Invalid staff task type list response')
    }
    return data.types.length
  } catch (error) {
    console.error('Error fetching staff task types:', error)
    return undefined
  }
}

export function useManagementStatistics(): Statistics {
  const [statistics, setStatistics] = useState<Statistics>(INITIAL_STATISTICS)

  useEffect(() => {
    const fetchStatistics = async () => {
      try {
        const [eventsRes, clubsRes, participantsRes] = await Promise.all([
          fetch('/api/events'),
          fetch('/api/clubs'),
          fetch('/api/participants'),
        ])

        let events: any = { events: [] }
        let clubs: any = { clubs: [] }
        let participants: any = { participants: [] }

        if (eventsRes.ok)       { try { events       = await eventsRes.json()       } catch { /* noop */ } }
        if (clubsRes.ok)        { try { clubs        = await clubsRes.json()        } catch { /* noop */ } }
        if (participantsRes.ok) { try { participants = await participantsRes.json() } catch { /* noop */ } }

        const additionalApis = [
          '/countries/count',
          '/regions/count',
          '/associations/count',
          '/disciplines/count',
          '/venues/count',
          '/persons/count',
          '/sports/count',
          '/formulas/count',
          '/discipline-groups/count',
          '/discipline-fields/count',
          '/layouts/count',
          '/statuses',
          '/areas/count',
          '/documents/count',
        ]

        const [additionalResults, totalLabelFormats, totalLabelDesigns, totalStaffTaskTypes, totalExercises] = await Promise.all([
          Promise.all(additionalApis.map(url => apiGet(url).catch(() => ({ pagination: { total: 0 }, count: 0 })))),
          loadLabelCount('/configuration/label-templates'),
          loadLabelCount('/configuration/label-designs'),
          loadStaffTaskTypeCount(),
          loadLabelCount('/exercise-catalog/exercises'),
        ])

        const [
          countriesData, regionsData, associationsData, disciplinesData, venuesData,
          personsData, sportsData, formulasData, disciplineGroupsData,
          disciplineFieldsData, layoutsData, statusesData, areasCountData, documentsCountData,
        ] = additionalResults

        setStatistics({
          activeEvents:           events.pagination?.total        || 0,
          registeredClubs:        clubs.pagination?.total         || 0,
          totalAthletes:          participants.pagination?.total  || 0,
          totalCountries:         countriesData?.count            || 0,
          totalAreas:             areasCountData?.count           || 0,
          totalRegions:           regionsData?.count              || 0,
          totalAssociations:      associationsData?.count         || 0,
          totalDisciplines:       disciplinesData?.count          || 0,
          totalLocations:         venuesData?.count               || 0,
          totalPersons:           personsData?.count              || 0,
          totalStaffTaskTypes,
          totalExercises,
          totalSports:            sportsData?.count               || 0,
          totalFormulas:          formulasData?.count             || 0,
          totalDisciplineGroups:  disciplineGroupsData?.count     || 0,
          totalDisciplineFields:  disciplineFieldsData?.count     || 0,
          totalCertificateLayouts: layoutsData?.count             || 0,
          totalLabelFormats,
          totalLabelDesigns,
          totalStatuses:          statusesData?.pagination?.total || 0,
          totalDocuments:         documentsCountData?.count       || 0,
          loading: false,
        })
      } catch (error) {
        console.error('Error fetching statistics:', error)
        setStatistics(prev => ({ ...prev, loading: false }))
      }
    }

    fetchStatistics()
  }, [])

  return statistics
}
