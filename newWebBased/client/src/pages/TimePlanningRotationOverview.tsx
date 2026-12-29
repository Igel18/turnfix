import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { buildBahnenForRound } from "./useTimePlanningRotationModel";
import type { TimePlanningRotationProps } from "./TimePlanningRotation.types";
import type { Bahn, Device } from "./TimePlanningRotation.types";
import { DEFAULT_TIME_SETTINGS, type MatrixData, type SessionGroup, type TimeSettings } from "./TimePlanning/TimePlanning.types";
import { buildMatrixRoundRows, getAvailableSessions, getUnresolvedMatrixAssignments } from "./TimePlanning/scheduleMatrixUtils";

const ROTATION_ROW_EVEN_CLASS = "bg-white";
const ROTATION_ROW_ODD_CLASS = "bg-gray-50";

type TimePlanningRotationOverviewProps = Pick<
  TimePlanningRotationProps,
  "competitions" | "devices" | "squads"
> & {
  selectedRound?: number | null;
  onSelectedRoundChange?: (round: number) => void;
  devicesByCompetition?: Record<number, Device[]>;
  matrixData?: MatrixData | null;
  sessionGroups?: SessionGroup[];
  timeSettings?: TimeSettings;
  baseStartTime?: string | null;
};

export default function TimePlanningRotationOverview({
  competitions,
  selectedRound,
  squads,
  matrixData,
  sessionGroups = [],
  timeSettings = DEFAULT_TIME_SETTINGS,
  baseStartTime = null,
}: TimePlanningRotationOverviewProps) {
  const { t } = useTranslation();
  const rounds = selectedRound == null
    ? Array.from(new Set(competitions.map(comp => comp.round || 1))).sort((a, b) => a - b)
    : [selectedRound];

  if (rounds.length === 0) return <p className="text-center text-gray-400 italic py-8">{t("timePlanning.noLanesYet")}</p>;

  return <div className="space-y-6">{rounds.map(round => (
    <RotationRoundOverview key={round} activeRound={round} squads={squads}
      matrixData={matrixData} sessionGroups={sessionGroups} timeSettings={timeSettings} baseStartTime={baseStartTime}
      competitions={selectedRound == null ? competitions.filter(comp => (comp.round || 1) === round) : competitions} />
  ))}</div>;
}

function RotationRoundOverview({ competitions, squads, activeRound, matrixData, sessionGroups, timeSettings, baseStartTime }: Pick<
  TimePlanningRotationProps, "competitions" | "squads"
> & { activeRound: number; matrixData?: MatrixData | null; sessionGroups: SessionGroup[];
  timeSettings: TimeSettings; baseStartTime: string | null }) {
  const { t } = useTranslation();

  const bahnenInRound = useMemo(
    () => buildBahnenForRound(competitions, squads, activeRound),
    [competitions, squads, activeRound],
  );

  const allEventLaneNumbers = useMemo(() => {
    const lanes = Array.from(
      new Set(
        competitions
          .map((comp) => comp.int_bahn)
          .filter((lane): lane is number => typeof lane === "number" && lane > 0),
      ),
    ).sort((a, b) => a - b);

    return lanes.length > 0 ? lanes : [1];
  }, [competitions]);

  const bahnen = useMemo(() => {
    const byNumber = new Map<number, Bahn>(bahnenInRound.map((bahn) => [bahn.bahnNumber, bahn]));
    return allEventLaneNumbers.map((bahnNumber) => byNumber.get(bahnNumber) || { bahnNumber, round: activeRound, competitions: [] });
  }, [allEventLaneNumbers, bahnenInRound, activeRound]);

  const allRows = matrixData ? buildMatrixRoundRows(matrixData.maxRound, sessionGroups, timeSettings, baseStartTime,
    matrixData.assignments, matrixData.laneMemberships) : [];
  const unresolved = matrixData ? getUnresolvedMatrixAssignments(matrixData, allRows,
    getAvailableSessions(sessionGroups, matrixData.sessionDisciplineIds)) : [];
  const rows = matrixData ? allRows
    .filter(row => row.sessionInfo?.session === activeRound ||
      (!row.ambiguous && !row.sessionInfo && sessionGroups.length <= 1 &&
        new Set(competitions.map(comp => comp.round || 1)).size === 1)) : [];

  return (
    <div className="space-y-4">
      {unresolved.length > 0 && (
        <p role="alert" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {t("timePlanning.matrix.unassignedWarning")}
        </p>
      )}
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-semibold text-gray-900">
          {t("timePlanning.rotationMatrix")}
        </h3>
        <div className="text-sm text-gray-500">
          {t("timePlanning.session")} {activeRound}
        </div>
      </div>

      {bahnen.length === 0 ? (
        <div className="text-center text-gray-400 italic py-8">
          {t("timePlanning.noLanesYet")}
        </div>
      ) : (
        <div className="space-y-6">
          {bahnen.map((bahn) => {
            const allSquadsOnBahn = Array.from(new Map(
              bahn.competitions.flatMap(comp => comp.squads).map(squad => [squad.name, squad])
            ).values());

            if (allSquadsOnBahn.length === 0) {
              return (
                <div
                  key={bahn.bahnNumber}
                  className="bg-gray-50 border border-gray-200 rounded-lg p-6"
                >
                  <h4 className="text-lg font-semibold text-blue-700 mb-3">
                    {t("timePlanning.laneLabel")} {bahn.bahnNumber}
                  </h4>
                  <p className="text-sm text-gray-500 italic">
                    {t("timePlanning.noCompetitionsOnLane")}
                  </p>
                </div>
              );
            }

            return (
              <div
                key={bahn.bahnNumber}
                className="bg-white border border-gray-300 rounded-lg overflow-hidden shadow-sm"
              >
                <div className="bg-blue-600 px-4 py-3">
                  <h4 className="text-lg font-semibold text-white">
                    {t("timePlanning.laneLabel")} {bahn.bahnNumber}
                    <span className="ml-3 text-sm font-normal text-blue-100">
                      ({bahn.competitions.length} {bahn.competitions.length === 1 ? t("timePlanning.competitionSingle") : t("timePlanning.competitions")}, {allSquadsOnBahn.length} {allSquadsOnBahn.length === 1 ? t("timePlanning.squad") : t("timePlanning.squads")})
                    </span>
                  </h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-center">
                    <thead className="bg-gray-100">
                      <tr>
                        <th className="border border-gray-300 px-4 py-3 font-semibold text-gray-700">
                          {t("timePlanning.rotations")}
                        </th>
                        {allSquadsOnBahn.map((squad, index) => (
                          <th
                            key={`${squad.name}-${index}`}
                            className="border border-gray-300 px-4 py-3 font-semibold text-gray-700"
                            style={{ backgroundColor: squad.backgroundColor ?? undefined, color: squad.textColor ?? undefined }}
                          >
                            {squad.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={allSquadsOnBahn.length + 1}
                            className="border border-gray-300 px-4 py-3 text-center text-gray-500 italic"
                          >
                            {t("timePlanning.noStartDeviceSelected")}
                          </td>
                        </tr>
                      ) : (
                        rows.map((row, idx) => (
                          <tr
                            key={row.round}
                            className={idx % 2 === 0 ? ROTATION_ROW_EVEN_CLASS : ROTATION_ROW_ODD_CLASS}
                          >
                            <td className="border border-gray-300 px-4 py-3 font-semibold text-blue-700">
                              {t("timePlanning.rotationNumber")} {idx + 1}
                              <div className="text-xs font-normal text-gray-500">{row.roundTime}</div>
                            </td>
                            {allSquadsOnBahn.map((squad) => {
                              const competitionIds = new Set(bahn.competitions.map(item => item.competition.id));
                              const assignments = matrixData?.assignments.filter(assignment =>
                                assignment.round === row.round && assignment.squadName === squad.name &&
                                matrixData.laneMemberships?.some(member =>
                                  member.session === activeRound && member.lane === bahn.bahnNumber &&
                                  member.disciplineId === assignment.disciplineId && member.squadName === squad.name &&
                                  competitionIds.has(member.competitionId))) ?? [];
                              const names = assignments.map(assignment =>
                                matrixData?.disciplines.find(device => device.id === assignment.disciplineId)?.name
                                  || String(assignment.disciplineId));
                              return (
                              <td
                                key={squad.name}
                                className="border border-gray-300 px-4 py-3 text-gray-900"
                              >
                                {names.length ? names.join(", ") : "–"}
                              </td>
                              );
                            })}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}