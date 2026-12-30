/**
 * Type definitions for the Jury Portal.
 * 
 * Extracted from JuryPortal.tsx for Separation of Concerns.
 * Contains all interfaces used across jury portal components and hooks.
 */

export interface Participant {
  id: number;
  name: string;
  club: string;
  startNumber: number;
  currentScore?: number;
  status: 'completed' | 'current' | 'pending';
  participantId: number;
  firstName: string;
  lastName: string;
  firstname?: string; // API sometimes uses this format
  lastname?: string;  // API sometimes uses this format
  clubName: string;
  wertungenId?: number;
  evaluationCompetitionId?: number;
  evaluationIssue?: 'missing' | 'ambiguous';
  assignedCompetitions?: number[];
  /** Participant status fields */
  statusId?: number | null;
  statusName?: string | null;
  statusColor?: string | null;
  /** Event participant flag: true means participant does not start in competition */
  startet_nicht?: boolean;
}

import type { StatusOption } from '@turnfix/shared';

/**
 * Available status option from /api/participant-status/statuses
 * Maps to StatusOption { id, name, colorCode } — the canonical server shape.
 */
export type JuryStatus = StatusOption;

export interface Squad {
  id: number;
  name: string;
  backgroundColor?: string | null;
  textColor?: string | null;
  participants: Participant[];
}

export interface Device {
  id: number;
  name: string;
  icon: string; // Can be emoji or icon path
  iconPath?: string | null; // Optional: database icon path (web-accessible URL)
  disciplineId: number;
  int_disziplinid?: number;
  maxScore?: number; // Maximum allowed score for this discipline
  int_berechnung?: number; // Number of decimal places (0-3)
  var_maske?: string; // Format pattern (e.g., "0.00", "0,000", "0:00:00")
  var_formel?: string; // Formula for calculation (e.g., "(10 + A) - B")
  int_formelid?: number; // Formula ID reference
  var_einheit?: string; // Display unit (e.g., Pkt., sec)
}

export interface DisciplineField {
  id: number;
  disciplineId: number;
  name: string;
  sortOrder: number;
  enabled: boolean;
  isEndValue: boolean;
  isStartValue: boolean;
}

export interface Competition {
  id: number;
  name: string;
  eventId: number;
  disciplines?: Device[];
}

export type JuryStep = 'event' | 'judge' | 'durchgang' | 'squad' | 'device' | 'bahn' | 'scoring';

export interface JudgeStation {
  round: number;
  lane: number;
  disciplineId: number;
  disciplineName: string | null;
  stale: boolean;
  judges: { staffId: number; firstName: string | null; lastName: string | null; club: string | null }[];
}

/** Bahn (lane) within a Durchgang as returned by /api/time-planning/bahn-details */
export interface BahnDetail {
  durchgang: number;
  bahn: number;
  competitions: { id: number; name: string | null; number: string | null; disciplineIds: number[] }[];
  squads: { name: string; participantCount: number }[];
}

/** A selectable Bahn for the chosen squad and discipline */
/** Device of a squad's rotation as returned by /api/time-planning/squad-rotation */
export interface RotationDevice {
  round: number | null;
  disciplineId: number;
  name: string;
  shortName: string;
  icon: string | null;
}

export interface BahnOption {
  bahn: number;
  durchgang: number;
  competitions: { id: number; name: string | null; number: string | null }[];
  /** Competitions of this Bahn that include the chosen discipline */
  competitionIds: number[];
  participantCount: number;
}

/** Durchgang (competition round) as returned by /api/time-planning/durchgaenge */
export interface Durchgang {
  durchgang: number;
  /** HH:MM of the earliest competition start, or null if not planned */
  startTime: string | null;
  competitions: { id: number; name: string | null; number: string | null }[];
  squads: { name: string; participantCount: number }[];
}

/** Per-squad time-based status returned by /api/time-planning/active-squads */
export interface ActiveSquadInfo {
  squadName: string;
  /** 'active'   — currently on the floor
   *  'upcoming' — starting within the next 30 minutes
   *  'past'     — all rotation slots have finished
   *  'unknown'  — no time planning data available */
  status: 'active' | 'upcoming' | 'past' | 'unknown';
  /** Name of the device the squad is (or will be) at */
  currentDeviceName: string | null;
  currentDisciplineId: number | null;
  /** Human-readable time string, e.g. "10:15 – 10:45 Uhr" or "ab 11:00 Uhr" */
  timeInfo: string;
}

export interface ActiveSquadsResponse {
  currentTime: string; // HH:MM
  squadInfos: ActiveSquadInfo[];
}

// API configuration — delegates to the shared serverOrigin utility
import { getApiBaseUrl } from '../../utils/serverOrigin';
export const API_BASE_URL = getApiBaseUrl();
