import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ClipboardDocumentCheckIcon } from '@heroicons/react/24/outline';
import { EventManagementTemplate, UnifiedActionButtons } from '@/components/templates/EventManagementTemplate';
import { UnifiedAssignmentModal, type AssignmentConfig } from '@/components/assignment';
import { ParticipantCard } from '@/components/cards/ParticipantCard';
import { useFilterPanel } from '@/hooks/useFilterPanel';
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
  tfx_aufgaben: Array<{ var_bezeichnung: string; tfx_aufgabentyp?: { var_statistik_kategorie: string } | null }>;
  tfx_manuelle_aufgaben: Array<{ tfx_aufgabentyp: { var_bezeichnung: string; var_statistik_kategorie: string } }>;
}
type StationItem = Station & { id: string; name: string };
type StaffItem = { id: number; firstname: string; lastname: string; name: string; clubName: string; additionalInfo: string };
const keyForStation = (station: Station) => `${station.round}:${station.lane}:${station.disciplineId}`;

export default function JudgeAssignments() {
  const { t } = useTranslation();
  const { selectedEvent } = useEvent();
  const [params] = useSearchParams();
  const eventId = selectedEvent?.int_eventid.toString() || params.get('eventId') || '';
  const currentEventId = useRef(eventId);
  const loadedEventId = useRef('');
  currentEventId.current = eventId;
  const [data, setData] = useState<PlanningData | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [round, setRound] = useState<number | null>(null);
  const [stationId, setStationId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [club, setClub] = useState('');
  const [category, setCategory] = useState('');
  const [lane, setLane] = useState('');
  const [discipline, setDiscipline] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const isBusy = busy || refreshing;
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Judge | null>(null);
  const [formStation, setFormStation] = useState('');
  const [formStaff, setFormStaff] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Judge | null>(null);

  useEffect(() => {
    setData(null);
    loadedEventId.current = '';
    setStaff([]);
    setRound(null);
    setStationId(null);
    setRefreshing(false);
    setSearch('');
    setClub(''); setCategory(''); setLane(''); setDiscipline('');
    setError('');
    setFormOpen(false);
    setEditing(null);
    setPendingDelete(null);
  }, [eventId]);

  useEffect(() => {
    let active = true;
    if (!eventId) { setLoading(false); return; }
    if (loadedEventId.current !== eventId) setLoading(true);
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
          loadedEventId.current = eventId;
          setStaff(people.staff);
          setRound(previous => previous !== null && planning.rounds.includes(previous) ? previous : planning.rounds[0] ?? null);
        }
      } catch (loadError) {
        console.error('Failed to load judge planning:', loadError);
        if (active) { setData(null); setStaff([]); setError(t('judgeAssignments.loadError')); }
      } finally {
        if (active) { setLoading(false); setRefreshing(false); }
      }
    };
    void load();
    return () => { active = false; };
  }, [eventId, version, t]);

  const resetFilters = () => { setSearch(''); setClub(''); setCategory(''); setLane(''); setDiscipline(''); };
  const { showFilters, toggleFilters } = useFilterPanel(!!(search || club || category || lane || discipline), resetFilters);
  const roundStations = data?.stations.filter(station => station.round === round) ?? [];
  const stations: StationItem[] = roundStations.filter(station =>
    (!lane || String(station.lane) === lane) && (!discipline || String(station.disciplineId) === discipline))
    .map(station => ({ ...station, id: keyForStation(station),
      name: `${station.disciplineName || `${t('judgeAssignments.discipline')} ${station.disciplineId}`} · ${t('judgeAssignments.lane')} ${station.lane}` }));
  const selectedStation = stations.find(station => keyForStation(station) === stationId) ?? null;
  const unassigned = data?.unassignedCompetitions.filter(competition => competition.round === round) ?? [];
  const available = staff.filter(member => {
    if (selectedStation?.judges.some(judge => judge.staffId === member.int_veranstaltungen_mitarbeiterid)) return false;
    const person = member.tfx_personen;
    const taskTypes = [
      ...(member.var_aufgabe?.trim() ? ['unclassified'] : []),
      ...member.tfx_aufgaben.map(task => task.tfx_aufgabentyp?.var_statistik_kategorie || 'unclassified'),
      ...(member.tfx_manuelle_aufgaben || []).map(task => task.tfx_aufgabentyp.var_statistik_kategorie),
    ];
    const searchText = `${personName(person.var_vorname, person.var_nachname)} ${person.tfx_verein?.var_name ?? ''}`;
    return searchText.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
      && (!club || person.tfx_verein?.var_name === club)
      && (!category || taskTypes.includes(category));
  }).map(member => ({
    id: member.int_veranstaltungen_mitarbeiterid,
    firstname: member.tfx_personen.var_vorname || '',
    lastname: member.tfx_personen.var_nachname || '',
    name: personName(member.tfx_personen.var_vorname, member.tfx_personen.var_nachname) || `#${member.int_veranstaltungen_mitarbeiterid}`,
    clubName: member.tfx_personen.tfx_verein?.var_name || '',
    additionalInfo: [member.var_aufgabe, ...member.tfx_aufgaben.map(task => task.var_bezeichnung),
      ...(member.tfx_manuelle_aufgaben || []).map(task => task.tfx_aufgabentyp.var_bezeichnung)].filter(Boolean).join(', '),
  }));
  const validStations = data?.stations.filter(station => !station.stale) ?? [];
  const targetStation = validStations.find(station => keyForStation(station) === formStation);

  const openForm = (judge: Judge | null = null, staffId?: number) => {
    setError('');
    setEditing(judge);
    setFormStaff(String(judge?.staffId ?? staffId ?? ''));
    setFormStation(selectedStation && !selectedStation.stale ? keyForStation(selectedStation) : '');
    setFormOpen(true);
  };

  const changeAssignment = async (method: 'POST' | 'PUT' | 'DELETE', assignmentId?: number, direct?: { station: Station; staffId: number }) => {
    const station = direct?.station ?? targetStation;
    const staffId = direct?.staffId ?? Number(formStaff);
    if (isBusy || (method !== 'DELETE' && (!station || station.stale || !staffId)) || (method !== 'POST' && !assignmentId)) return;
    setBusy(true);
    setError('');
    try {
      const url = `/api/judge-assignments/${eventId}${method !== 'POST' ? `/${assignmentId}` : ''}`;
      const response = await fetch(url, method !== 'DELETE' && station ? {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staffId, disciplineId: station.disciplineId,
          round: station.round, lane: station.lane,
        }),
      } : { method });
      if (!response.ok) throw new Error(response.status === 409 ? 'conflict' : 'failed');
      if (currentEventId.current === eventId) {
        if (method !== 'DELETE' && station) {
          setRound(station.round);
          setStationId(keyForStation(station));
          setLane('');
          setDiscipline('');
        }
        setFormOpen(false);
        setPendingDelete(null);
        setRefreshing(true);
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

  const config: AssignmentConfig<StationItem, StaffItem> = {
    entityNames: { master: t('judgeAssignments.station'), masterPlural: t('judgeAssignments.stations'),
      available: t('judgeAssignments.person'), availablePlural: t('judgeAssignments.people') },
    labels: { selectFirst: t('judgeAssignments.selectStation'), noSelection: t('judgeAssignments.selectStation'),
      selectionHelp: t('judgeAssignments.selectionHelp'), details: t('judgeAssignments.stationDetails') },
    getMasterMetadata: station => ({ itemCount: station.judges.length,
      subtitle: `${t('judgeAssignments.judgeCount', { count: station.judges.length })}${station.stale ? ` · ${t('judgeAssignments.stale')}` : ''}` }),
    getAvailableMetadata: member => ({ subtitle: member.clubName }),
    filterMasterItems: (items, value) => items.filter(station =>
      `${station.name} ${station.judges.map(judge => `${personName(judge.firstName, judge.lastName)} ${judge.club || ''}`).join(' ')}`
        .toLocaleLowerCase().includes(value.trim().toLocaleLowerCase())),
    filterAvailableItems: (items, filters) => {
      const value = (filters.columnSearches?.available || '').trim().toLocaleLowerCase();
      return items.filter(member => `${member.name} ${member.clubName} ${member.additionalInfo}`.toLocaleLowerCase().includes(value));
    },
    isAssignmentDisabled: station => isBusy || station.stale,
    getAssignLabel: member => t('judgeAssignments.assignPerson', { name: member.name }),
    onAssign: async (member, masterId) => {
      const station = stations.find(item => item.id === masterId);
      if (station && !station.stale) await changeAssignment('POST', undefined, { station, staffId: member.id });
    },
    onUnassign: async (_masterId, assignmentId) => { await changeAssignment('DELETE', Number(assignmentId)); },
    renderDetailPane: station => <section aria-label={t('judgeAssignments.assigned')}>
      {station.stale && <p role="alert" className="mb-3 text-sm text-amber-700">{t('judgeAssignments.staleHelp')}</p>}
      {!station.judges.length && <p className="text-sm text-gray-600">{t('judgeAssignments.noJudges')}</p>}
      <div className="space-y-2">{station.judges.map(judge => {
        const name = personName(judge.firstName, judge.lastName) || `#${judge.staffId}`;
        return <ParticipantCard key={judge.id} participant={{ id: judge.staffId, name, clubName: judge.club || undefined }}
          actionButton={!isBusy && <UnifiedActionButtons
            editTitle={t('judgeAssignments.editPerson', { name })} deleteTitle={t('judgeAssignments.removePerson', { name })}
            onEdit={() => openForm(judge)} onDelete={() => setPendingDelete(judge)} />} />;
      })}</div>
    </section>,
    features: { allowCreate: false, allowDelete: false, allowExport: true, showFilters: true, showSearch: true, supportsVirtual: false },
  };

  const exportPdf = () => {
    if (!data || !eventId || isBusy || loading || !data.rounds.length) return;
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
    showFilters={showFilters} onToggleFilters={toggleFilters}
    filterSection={<div className="grid grid-cols-1 gap-4 md:grid-cols-5">
      <label className="block text-sm">{t('judgeAssignments.search')}
        <input value={search} onChange={event => setSearch(event.target.value)} className="mt-1 block w-full rounded border p-2" /></label>
      <label className="block text-sm">{t('eventStaff.club')}
        <select value={club} onChange={event => setClub(event.target.value)} className="mt-1 block w-full rounded border p-2">
          <option value="">{t('common.all')}</option>
          {[...new Set(staff.flatMap(member => member.tfx_personen.tfx_verein?.var_name ? [member.tfx_personen.tfx_verein.var_name] : []))]
            .sort((a, b) => a.localeCompare(b)).map(value => <option key={value} value={value}>{value}</option>)}
        </select></label>
      <label className="block text-sm">{t('eventStaff.statisticsCategory')}
        <select value={category} onChange={event => setCategory(event.target.value)} className="mt-1 block w-full rounded border p-2">
          <option value="">{t('common.all')}</option>
          {['judge', 'helper', 'office', 'other', 'unclassified'].map(value => <option key={value} value={value}>{t(`eventStaff.categories.${value}`)}</option>)}
        </select></label>
      <label className="block text-sm">{t('judgeAssignments.lane')}
        <select value={lane} onChange={event => { setLane(event.target.value); setStationId(null); }} className="mt-1 block w-full rounded border p-2">
          <option value="">{t('common.all')}</option>
          {[...new Set(roundStations.map(station => station.lane))].sort((a, b) => a - b).map(value => <option key={value} value={value}>{value}</option>)}
        </select></label>
      <label className="block text-sm">{t('judgeAssignments.discipline')}
        <select value={discipline} onChange={event => { setDiscipline(event.target.value); setStationId(null); }} className="mt-1 block w-full rounded border p-2">
          <option value="">{t('common.all')}</option>
          {[...new Map(roundStations.map(station => [station.disciplineId, station])).values()].map(station =>
            <option key={station.disciplineId} value={station.disciplineId}>{station.disciplineName || station.disciplineId}</option>)}
        </select></label>
      <button type="button" onClick={resetFilters} className="rounded border px-3 py-2 text-sm">{t('common.resetFilters')}</button>
    </div>}
    showExportPDF={!!eventId && !!data?.rounds.length && !isBusy && !loading} onExportPDF={exportPdf}
    showAddButton={!!eventId && !!data && !!validStations.length && !!staff.length && !isBusy && !loading}
    addButtonText={t('judgeAssignments.addAssignment')} onAdd={() => openForm()}>
    <div className="space-y-4 p-4">
      {!eventId && <p role="alert">{t('judgeAssignments.selectEvent')}</p>}
      {error && !formOpen && <p role="alert" className="text-red-700">{error}{' '}
        <button type="button" className="underline" onClick={() => setVersion(previous => previous + 1)}>{t('judgeAssignments.reload')}</button>
      </p>}
      {eventId && !loading && data && <>
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col text-sm">{t('judgeAssignments.round')}
            <select value={round ?? ''} disabled={isBusy || !data.rounds.length} className="rounded border p-2"
              onChange={event => { setRound(Number(event.target.value)); setStationId(null); setLane(''); setDiscipline(''); }}>
              {!data.rounds.length && <option value="">{t('judgeAssignments.noRounds')}</option>}
              {data.rounds.map(value => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
        </div>
        {unassigned.length > 0 && <div role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          {t('judgeAssignments.unassignedCompetitions')} {unassigned.map(item =>
            [item.number, item.name].filter(Boolean).join(' ') || `#${item.id}`).join(', ')}.{' '}
          <Link className="underline" to={`/time-planning/rotation?eventId=${eventId}`}>{t('judgeAssignments.planLanes')}</Link>
        </div>}
        {!stations.length && <p className="text-sm text-gray-600">{t('judgeAssignments.noStations')}</p>}
        {!staff.length && <p className="text-sm text-gray-600">{t('judgeAssignments.noStaff')}</p>}
        <UnifiedAssignmentModal masterItems={stations} availableItems={available} assignments={[]} config={config}
          selectedMaster={selectedStation} onSelectMaster={station => setStationId(station?.id || null)}
          columnSearchPlaceholders={{ master: t('judgeAssignments.searchStations'), available: t('judgeAssignments.searchPeople') }} />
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
