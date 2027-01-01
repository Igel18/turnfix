import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from '@/contexts/AuthContext'
import { EventProvider } from '@/contexts/EventContext'
import { CertificateLayoutProvider } from '@/contexts/CertificateLayoutContext'
import { LanguageProvider } from '@/contexts/LanguageContext'
import ErrorBoundary from '@/components/ErrorBoundary'
import SectionNavigationLayout from '@/components/SectionNavigationLayout'
import {
  competitionDayActions,
  eventSetupActions,
  timePlanningActions,
} from '@/pages/ManagementCenter/ManagementCenter.constants'
import './i18n'
import Home from '@/pages/Home'
import Login from '@/pages/Login'
import ManagementCenter from '@/pages/ManagementCenter'
import Events from '@/pages/Events'
import EventManagement from '@/pages/EventManagement'
import ClubsUnified from '@/pages/ClubsUnified'
import Groups from '@/pages/Groups'
import Teams from '@/pages/Teams'
import Regions from '@/pages/Regions'
import Countries from '@/pages/Countries'
import Associations from '@/pages/Associations'
import ParticipantsUnified from '@/pages/ParticipantsUnified'
import Results from '@/pages/Results'
import ScoreCapture from '@/pages/ScoreCapture'
import Competitions from '@/pages/Competitions'
import Areas from '@/pages/Areas'
import DisciplinesUnified from '@/pages/DisciplinesUnified'
import ExerciseCatalogUnified from '@/pages/ExerciseCatalogUnified'
import DisciplineFieldsUnified from '@/pages/DisciplineFieldsUnified'
import SquadManagement from '@/pages/SquadManagement'
import { SquadStatusManagement } from '@/pages/SquadStatusManagement'
import { ParticipantStatusManagement } from '@/pages/ParticipantStatusManagement'
import CompetitionStatusManagement from '@/pages/CompetitionStatusManagement'
import EventParticipants from '@/pages/EventParticipants'
import EventStaff from '@/pages/EventStaff'
import StaffTaskTypes from '@/pages/StaffTaskTypes'
import JudgeAssignments from '@/pages/JudgeAssignments'
import CertificateLayouts from '@/pages/CertificateLayouts'
import StatusUnified from '@/pages/StatusUnified'
import LocationsUnified from '@/pages/LocationsUnified'
import LocationsDebug from '@/pages/LocationsDebug'
import PersonsUnified from '@/pages/PersonsUnified'
import SportsUnified from '@/pages/SportsUnified'
import FormulasUnified from '@/pages/FormulasUnified'
import DisciplineGroupsUnified from '@/pages/DisciplineGroupsUnified'
import Meldematrix from '@/pages/Meldematrix'
import Medallienspiegel from '@/pages/Medallienspiegel'
import Configuration from '@/pages/Configuration'
import TimePlanningRounds from '@/pages/TimePlanningRounds'
import TimePlanningRotationPage from '@/pages/TimePlanningRotationPage'
import TimePlanningRotationOverviewPage from '@/pages/TimePlanningRotationOverviewPage'
import TimePlanningMatrixPage from '@/pages/TimePlanningMatrixPage'
import LiveScoresPage from '@/pages/LiveScoresPage'
import GroupScoreCapture from '@/pages/GroupTeamScoring/GroupScoreCapture'
import TeamScoreCapture from '@/pages/GroupTeamScoring/TeamScoreCapture'
import Documents from '@/pages/Documents'
import Analyzer from '@/pages/Analyzer'
import ScoreCaptureV2 from '@/pages/ScoreCaptureV2'
import LabelSettings from '@/pages/LabelSettings'

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <LanguageProvider>
          <EventProvider>
            <CertificateLayoutProvider>
              <div className="min-h-screen bg-background">
                <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/management" element={<ManagementCenter />} />
            <Route path="/events" element={<Events />} />
            <Route element={<SectionNavigationLayout actions={eventSetupActions} titleKey="managementCenter.eventManagement.eventSetup.title" />}>
              <Route path="/analyzer" element={<Analyzer />} />
              <Route path="/event-management" element={<EventManagement />} />
              <Route path="/competitions" element={<Competitions />} />
              <Route path="/event-participants" element={<EventParticipants />} />
              <Route path="/event-staff" element={<EventStaff />} />
              <Route path="/judge-assignments" element={<JudgeAssignments />} />
              <Route path="/squads" element={<SquadManagement />} />
              <Route path="/groups" element={<Groups />} />
              <Route path="/teams" element={<Teams />} />
              <Route path="/meldematrix" element={<Meldematrix />} />
            </Route>
            <Route path="/clubs" element={<ClubsUnified />} />
            <Route path="/regions" element={<Regions />} />
            <Route path="/countries" element={<Countries />} />
            <Route path="/associations" element={<Associations />} />
            <Route path="/participants" element={<ParticipantsUnified />} />
            <Route path="/results" element={<Results />} />
            <Route element={<SectionNavigationLayout actions={timePlanningActions} titleKey="managementCenter.eventManagement.timePlanning.title" />}>
              <Route path="/time-planning" element={<TimePlanningRounds />} />
              <Route path="/time-planning/rounds" element={<TimePlanningRounds />} />
              <Route path="/time-planning/rotation" element={<TimePlanningRotationPage />} />
              <Route path="/time-planning/rotation-overview" element={<TimePlanningRotationOverviewPage />} />
              <Route path="/time-planning/matrix" element={<TimePlanningMatrixPage />} />
            </Route>
            <Route element={<SectionNavigationLayout actions={competitionDayActions} titleKey="managementCenter.eventManagement.competitionDay.title" />}>
              <Route path="/squad-status" element={<SquadStatusManagement />} />
              <Route path="/participant-status" element={<ParticipantStatusManagement />} />
              <Route path="/competition-status" element={<CompetitionStatusManagement />} />
              <Route path="/live-scores" element={<LiveScoresPage />} />
              <Route path="/score-capture" element={<ScoreCapture />} />
              <Route path="/score-capture-v2" element={<ScoreCaptureV2 />} />
              <Route path="/group-scoring" element={<GroupScoreCapture />} />
              <Route path="/team-scoring" element={<TeamScoreCapture />} />
            </Route>
            <Route path="/medallienspiegel" element={<Medallienspiegel />} />
            <Route path="/areas" element={<Areas />} />
            <Route path="/disciplines" element={<DisciplinesUnified />} />
            <Route path="/exercise-catalog" element={<ExerciseCatalogUnified />} />
            <Route path="/discipline-fields" element={<DisciplineFieldsUnified />} />
            <Route path="/sports" element={<SportsUnified />} />
            <Route path="/formulas" element={<FormulasUnified />} />
            <Route path="/discipline-groups" element={<DisciplineGroupsUnified />} />
            <Route path="/locations" element={<LocationsUnified />} />
            <Route path="/locations-debug" element={<LocationsDebug />} />
            <Route path="/persons" element={<PersonsUnified />} />
            <Route path="/staff-task-types" element={<StaffTaskTypes />} />
            <Route path="/certificate-layouts" element={<CertificateLayouts />} />
            <Route path="/label-settings" element={<Navigate to="/label-formats" replace />} />
            <Route path="/label-formats" element={<LabelSettings key="template" kind="template" />} />
            <Route path="/label-designs" element={<LabelSettings key="design" kind="design" />} />
            <Route path="/status-management" element={<StatusUnified />} />
            <Route path="/documents" element={<Documents />} />
            <Route path="/configuration" element={<Configuration />} />
          </Routes>
        </div>
        </CertificateLayoutProvider>
      </EventProvider>
      </LanguageProvider>
    </AuthProvider>
    </ErrorBoundary>
  )
}

export default App
