/**
 * TypeScript type definitions for Squad Management
 * Extracted from SquadManagement.tsx for better code organization
 */

/**
 * Participant interface
 * Represents a gymnastics participant with squad and competition information
 */
export interface Participant {
  id: number;
  firstname: string;
  lastname: string;
  club: string;
  gender: string;
  birthdate?: string | Date;
  birthYear: number;
  age?: number;
  squadId?: number;
  squadName?: string;
  competitions?: { id: number; name: string; number: string }[];
  competitionCount?: number;
  competitionNames?: string;
  startNumber?: number | string; // Added for search functionality
  teamOnly?: boolean;
}

/**
 * Squad interface
 * Represents a gymnastics squad (Riege) with participants and competitions
 */
export interface Squad {
  id: number | string;
  name: string;
  eventId: number;
  participantCount: number;
  number?: number | null;
  areaId?: number | null;
  backgroundColor?: string | null;
  textColor?: string | null;
  competitions: { id: number; name: string; number: string }[];
  participants: Participant[];
  isVirtual?: boolean;
  createdAt?: string;
  hints?: {
    storage?: string;
    status?: string;
    warning?: string;
  };
}

/**
 * Filter state interface
 * Manages all filter criteria for participants
 */
export interface FilterState {
  searchTerm: string;
  genderFilter: string;
  competitionFilter: string;
  clubFilter: string;
  assignmentStatus: string; // 'all', 'assigned', 'unassigned'
  birthYear: string; // for Jahrgang filter
}

/**
 * Competition selection state interface
 * Used for highlighting participants by competition
 */
export interface CompetitionSelection {
  id: number | null;
  name: string | null;
}
