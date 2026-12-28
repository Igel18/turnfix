import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ClipboardDocumentCheckIcon } from '@heroicons/react/24/outline';
import { EventManagementTemplate, UnifiedActionButtons } from '@/components/templates/EventManagementTemplate';
import UnifiedModal, { UnifiedConfirmModal } from '@/components/UnifiedModal';
import { useEvent } from '@/contexts/EventContext';
import { createJudgeAssignmentsPdf, personName } from './judgeAssignmentsPdf';
import type { Judge, PlanningData, Station } from './judgeAssignmentsPdf';
interface Staff {
  int_veranstaltungen_mitarbeiterid: number;
  var_aufgabe: string | null;
  tfx_personen: {
    var_vorname: string | null;
    var_nachname: string | null;
    tfx_verein: { var_name: string | null } | null;
  };
  tfx_aufgaben: Array<{ var_bezeichnung: string }>;
}
const keyForStation = (station: Station) => `${station.round}:${station.lane}:${station.disciplineId}`;

export default function JudgeAssignments() {
  const { t } = useTranslation();
  const { selectedEvent } = useEvent();
  const [params] = useSearchParams();
  const eventId = selectedEvent?.int_eventid.toString() || params.get('eventId') || '';
  const currentEventId = useRef(eventId);
  currentEventId.current = eventId;
  const [data, setData] = useState<PlanningData | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [round, setRound] = useState<number | null>(null);
  const [stationId, setStationId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Judge | null>(null);
  const [formStation, setFormStation] = useState('');
  const [formStaff, setFormStaff] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Judge | null>(null);

  useEffect(() => {
    setData(null);
    setStaff([]);
    setRound(null);
    setStationId(null);
    setSearch('');
    setError('');
    setFormOpen(false);
    setEditing(null);
    setPendingDelete(null);
  }, [eventId]);

  useEffect(() => {
    let active = true;
    if (!eventId) { setLoading(false); return; }
    setLoading(true);
    setError('');
    const load = async () => {
      try {
        const [planningResponse, staffResponse] = await Promise.all([
          fetch(`/api/judge-assignments/${eventId}`), fetch(`/api/event-staff/${eventId}`),
        ]);
        if (!planningResponse.ok || !staffResponse.ok) throw new Error('Failed to load planning data');
        const planning = await planningResponse.json();
        const people = await staffResponse.json();
        if (!Array.isArray(planning.rounds) || !Array.isArray(planning.stations)
          || !Array.isArray(planning.unassignedCompetitions) || !Array.isArray(people.staff)) {
          throw new Error('Invalid planning response');
        }
        if (active) {
          setData(planning);
          setStaff(people.staff);
          setRound(previous => previous !== null && planning.rounds.includes(previous) ? previous : planning.rounds[0] ?? null);
        }
      } catch (loadError) {
        console.error('Failed to load judge planning:', loadError);
        if (active) { setData(null); setStaff([]); setError(t('judgeAssignments.loadError')); }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [eventId, version, t]);

  const stations = data?.stations.filter(station => station.round === round) ?? [];
  const selectedStation = stations.find(station => keyForStation(station) === stationId) ?? null;
  const unassigned = data?.unassignedCompetitions.filter(competition => competition.round === round) ?? [];
  const available = staff.filter(member => {
    if (selectedStation?.judges.some(judge => judge.staffId === member.int_veranstaltungen_mitarbeiterid)) return false;
    const person = member.tfx_personen;
    const searchText = `${personName(person.var_vorname, person.var_nachname)} ${person.tfx_verein?.var_name ?? ''}`;
    return searchText.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  });
  const validStations = data?.stations.filter(station => !station.stale) ?? [];
  const targetStation = validStations.find(station => keyForStation(station) === formStation);

  const openForm = (judge: Judge | null = null, staffId?: number) => {
    setError('');
    setEditing(judge);
    setFormStaff(String(judge?.staffId ?? staffId ?? ''));
    setFormStation(selectedStation && !selectedStation.stale ? keyForStation(selectedStation) : '');
    setFormOpen(true);
  };

  const changeAssignment = async (method: 'POST' | 'PUT' | 'DELETE', assignmentId?: number) => {
    if (busy || (method !== 'DELETE' && (!targetStation || !formStaff)) || (method !== 'POST' && !assignmentId)) return;
    setBusy(true);
    setError('');
    try {
      const url = `/api/judge-assignments/${eventId}${method !== 'POST' ? `/${assignmentId}` : ''}`;
      const response = await fetch(url, method !== 'DELETE' && targetStation ? {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffId: Number(formStaff), disciplineId: targetStation.disciplineId,
          round: targetStation.round, lane: targetStation.lane,
        }),
      } : { method });
      if (!response.ok) throw new Error(response.status === 409 ? 'conflict' : 'failed');
      if (currentEventId.current === eventId) {
        if (method !== 'DELETE' && targetStation) {
          setRound(targetStation.round);
          setStationId(keyForStation(targetStation));
        }
        setFormOpen(false);
        setPendingDelete(null);
        setVersion(previous => previous + 1);
      }
    } catch (mutationError) {
      console.error('Failed to change judge assignment:', mutationError);
      if (currentEventId.current === eventId) setError(
        mutationError instanceof Error && mutationError.message === 'conflict'
          ? t('judgeAssignments.conflict') : t('judgeAssignments.saveError'),
      );
    } finally { setBusy(false); }
  };

  const exportPdf = () => {
    if (!data || !eventId || busy || loading || !data.rounds.length) return;
    try {
      const event = selectedEvent || {
        int_eventid: Number(eventId), var_eventname: `${t('judgeAssignments.pdf.event')} #${eventId}`,
        dat_eventstartdate: '', dat_eventenddate: '', var_location: '', status: 'active' as const,
      };
      createJudgeAssignmentsPdf(data, event, t).save(`judge-assignments-${eventId}.pdf`);
    } catch (exportError) {
      console.error('Failed to export judge assignments:', exportError);
      setError(t('judgeAssignments.pdf.error'));
    }
  };

  return <EventManagementTemplate title={t('judgeAssignments.title')} description={t('judgeAssignments.description')}
    icon={ClipboardDocumentCheckIcon} showViewToggle={false} loading={loading}
    showExportPDF={!!eventId && !!data?.rounds.length && !busy && !loading} onExportPDF={exportPdf}
    showAddButton={!!eventId && !!data && !!validStations.length && !!staff.length && !busy && !loading}
    addButtonText={t('judgeAssignments.addAssignment')} onAdd={() => openForm()}>
    <div className="space-y-4 p-4">
      {!eventId && <p role="alert">{t('judgeAssignments.selectEvent')}</p>}
      {error && !formOpen && <p role="alert" className="text-red-700">{error}{' '}
        <button type="button" className="underline" onClick={() => setVersion(previous => previous + 1)}>{t('judgeAssignments.reload')}</button>
      </p>}
      {eventId && !loading && data && <>
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col text-sm">{t('judgeAssignments.round')}
            <select value={round ?? ''} disabled={busy || !data.rounds.length} className="rounded border p-2"
              onChange={event => { setRound(Number(event.target.value)); setStationId(null); }}>
              {!data.rounds.length && <option value="">{t('judgeAssignments.noRounds')}</option>}
              {data.rounds.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <Link className="text-sm underline" to={`/event-staff?eventId=${eventId}`}>{t('judgeAssignments.manageStaff')}</Link>
        </div>
        {unassigned.length > 0 && <div role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {t('judgeAssignments.unassignedCompetitions')} {unassigned.map(item =>
            [item.number, item.name].filter(Boolean).join(' ') || `#${item.id}`).join(', ')}.{' '}
          <Link className="underline" to={`/time-planning/rotation?eventId=${eventId}`}>{t('judgeAssignments.planLanes')}</Link>
        </div>}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section aria-label={t('judgeAssignments.stations')}>
            <h2 className="mb-3 text-lg font-semibold">{t('judgeAssignments.stations')}</h2>
            {!stations.length && <p className="text-sm text-gray-600">{t('judgeAssignments.noStations')}</p>}
            <div className="space-y-2">{stations.map(station => {
              const stationKey = keyForStation(station);
              return <button type="button" key={stationKey} aria-pressed={stationId === stationKey}
                onClick={() => setStationId(stationKey)}
                className={`w-full rounded-lg border p-3 text-left ${stationId === stationKey ? 'border-blue-500 bg-blue-50' : 'bg-white'}`}>
                <span className="block font-medium">{station.disciplineName || `${t('judgeAssignments.discipline')} ${station.disciplineId}`} · {t('judgeAssignments.lane')} {station.lane}</span>
                <span className="block text-sm text-gray-600">{t('judgeAssignments.judgeCount', { count: station.judges.length })}</span>
                {station.stale && <span className="block text-sm font-medium text-amber-700">{t('judgeAssignments.stale')}</span>}
              </button>;
            })}</div>
          </section>
          <section aria-label={t('judgeAssignments.people')}>
            <h2 className="mb-3 text-lg font-semibold">{t('judgeAssignments.people')}</h2>
            <label className="block text-sm">{t('judgeAssignments.search')}
              <input value={search} onChange={event => setSearch(event.target.value)} className="mb-3 block w-full rounded border p-2" />
            </label>
            {!staff.length && <p className="text-sm text-gray-600">{t('judgeAssignments.noStaff')}</p>}
            <div className="space-y-2">{available.map(member => {
              const person = member.tfx_personen;
              const name = personName(person.var_vorname, person.var_nachname) || `#${member.int_veranstaltungen_mitarbeiterid}`;
              const tasks = [member.var_aufgabe, ...member.tfx_aufgaben.map(task => task.var_bezeichnung)].filter(Boolean);
              return <div key={member.int_veranstaltungen_mitarbeiterid} className="flex items-center justify-between rounded-lg border bg-white p-3">
                <div><div className="font-medium">{name}</div>
                  <div className="text-sm text-gray-600">{person.tfx_verein?.var_name || t('judgeAssignments.noClub')}</div>
                  {tasks.length > 0 && <div className="text-xs text-gray-500">{tasks.join(', ')}</div>}
                </div>
                <button type="button" disabled={!selectedStation || selectedStation.stale || busy}
                  aria-label={t('judgeAssignments.assignPerson', { name })}
                  onClick={() => openForm(null, member.int_veranstaltungen_mitarbeiterid)}
                  className="rounded px-2 py-1 text-blue-700 disabled:opacity-40">{t('judgeAssignments.assign')}</button>
              </div>;
            })}</div>
          </section>
          <section aria-label={t('judgeAssignments.assigned')}>
            <h2 className="mb-3 text-lg font-semibold">{t('judgeAssignments.assigned')}</h2>
            {!selectedStation && <p className="text-sm text-gray-600">{t('judgeAssignments.selectStation')}</p>}
            {selectedStation?.stale && <p role="alert" className="mb-3 text-sm text-amber-700">{t('judgeAssignments.staleHelp')}</p>}
            {selectedStation && !selectedStation.judges.length && <p className="text-sm text-gray-600">{t('judgeAssignments.noJudges')}</p>}
            <div className="space-y-2">{selectedStation?.judges.map(judge => {
              const name = personName(judge.firstName, judge.lastName) || `#${judge.staffId}`;
              return <div key={judge.id} className="flex items-center justify-between rounded-lg border bg-white p-3">
                <div><div className="font-medium">{name}</div><div className="text-sm text-gray-600">{judge.club || t('judgeAssignments.noClub')}</div></div>
                {!busy && <UnifiedActionButtons
                  editTitle={t('judgeAssignments.editPerson', { name })}
                  deleteTitle={t('judgeAssignments.removePerson', { name })}
                  onEdit={() => openForm(judge)} onDelete={() => setPendingDelete(judge)} />}
              </div>;
            })}</div>
          </section>
        </div>
      </>}
    </div>
    <UnifiedModal isOpen={formOpen} onClose={() => { if (!busy) { setFormOpen(false); setError(''); } }}
      closeDisabled={busy} title={t(editing ? 'judgeAssignments.editAssignment' : 'judgeAssignments.addAssignment')}
      saveLabel={t('common.save')} saveDisabled={busy || !targetStation || !formStaff}
      onSave={() => void changeAssignment(editing ? 'PUT' : 'POST', editing?.id)}>
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
      <label className="mb-4 block text-sm">{t('judgeAssignments.people')}
        <select value={formStaff} disabled={busy} onChange={event => setFormStaff(event.target.value)} className="mt-1 block w-full rounded border p-2">
          <option value="">{t('judgeAssignments.selectPerson')}</option>
          {staff.map(member => {
            const person = member.tfx_personen;
            return <option key={member.int_veranstaltungen_mitarbeiterid} value={member.int_veranstaltungen_mitarbeiterid}>
              {personName(person.var_vorname, person.var_nachname) || `#${member.int_veranstaltungen_mitarbeiterid}`}
              {person.tfx_verein?.var_name ? ` (${person.tfx_verein.var_name})` : ''}
            </option>;
          })}
        </select>
      </label>
      <label className="block text-sm">{t('judgeAssignments.stations')}
        <select value={formStation} disabled={busy} onChange={event => setFormStation(event.target.value)} className="mt-1 block w-full rounded border p-2">
          <option value="">{t('judgeAssignments.selectStationOption')}</option>
          {validStations.map(station => <option key={keyForStation(station)} value={keyForStation(station)}>
            {t('judgeAssignments.round')} {station.round} · {station.disciplineName || `${t('judgeAssignments.discipline')} ${station.disciplineId}`} · {t('judgeAssignments.lane')} {station.lane}
          </option>)}
        </select>
      </label>
    </UnifiedModal>
    <UnifiedConfirmModal isOpen={pendingDelete !== null} onClose={() => setPendingDelete(null)}
      onConfirm={() => { if (pendingDelete) { void changeAssignment('DELETE', pendingDelete.id); setPendingDelete(null); } }}
      title={t('judgeAssignments.remove')} message={t('judgeAssignments.confirmRemove', {
        name: pendingDelete ? personName(pendingDelete.firstName, pendingDelete.lastName) : '',
      })} confirmLabel={t('judgeAssignments.remove')} confirmStyle="danger" />
  </EventManagementTemplate>;
}
