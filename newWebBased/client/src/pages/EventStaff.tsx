import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams, Link } from 'react-router-dom';
import { UserGroupIcon } from '@heroicons/react/24/outline';
import { useEvent } from '@/contexts/EventContext';
import { EventManagementTemplate, UnifiedActionButtons } from '@/components/templates/EventManagementTemplate';
import UnifiedModal, { UnifiedConfirmModal } from '@/components/UnifiedModal';
import { StaffTaskMappingError, uploadGymnetStaff, type StaffTaskMapping, type UnresolvedStaffTask } from '@/utils/gymnetStaffImport';
import { invalidateCache } from '@/utils/api';
import { useFilterPanel } from '@/hooks/useFilterPanel';
import type { StaffTaskType } from './StaffTaskTypes';

interface Person {
  int_personenid: number;
  var_vorname: string | null;
  var_nachname: string | null;
  verein_name?: string | null;
}
interface Staff {
  int_veranstaltungen_mitarbeiterid: number;
  int_personenid: number;
  var_aufgabe: string | null;
  tfx_personen: Person & { tfx_verein: { var_name: string | null } | null };
  tfx_aufgaben: Array<{
    int_veranstaltungen_mitarbeiter_aufgabenid: number;
    var_bezeichnung: string;
    var_kategorie: string | null;
    txt_lizenzen: string | null;
    int_aufgabentypid: number | null;
  }>;
  tfx_manuelle_aufgaben: Array<{ int_aufgabentypid: number; tfx_aufgabentyp: StaffTaskType }>;
}

export default function EventStaff() {
  const { t } = useTranslation();
  const { selectedEvent } = useEvent();
  const [params] = useSearchParams();
  const eventId = selectedEvent?.int_eventid.toString() || params.get('eventId') || '';
  const currentEventId = useRef(eventId);
  currentEventId.current = eventId;
  const [staff, setStaff] = useState<Staff[]>([]);
  const [persons, setPersons] = useState<Person[]>([]);
  const [types, setTypes] = useState<StaffTaskType[]>([]);
  const [search, setSearch] = useState('');
  const [clubFilter, setClubFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  const [personId, setPersonId] = useState('');
  const [task, setTask] = useState('');
  const [editTask, setEditTask] = useState('');
  const [manualTypeIds, setManualTypeIds] = useState<number[]>([]);
  const [importedTypes, setImportedTypes] = useState<Record<number, number>>({});
  const [mappingFile, setMappingFile] = useState<File | null>(null);
  const [unresolved, setUnresolved] = useState<UnresolvedStaffTask[]>([]);
  const [mappingIds, setMappingIds] = useState<Record<number, number>>({});
  const [editing, setEditing] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const editingStaff = staff.find(item => item.int_veranstaltungen_mitarbeiterid === editing);
  const searchValue = search.trim().toLocaleLowerCase();
  const filteredStaff = staff.filter(item => {
    const matchesSearch = !searchValue || [
      item.tfx_personen.var_vorname, item.tfx_personen.var_nachname, item.tfx_personen.tfx_verein?.var_name,
      item.var_aufgabe, ...item.tfx_aufgaben.map(task => task.var_bezeichnung),
      ...item.tfx_manuelle_aufgaben.map(task => task.tfx_aufgabentyp.var_bezeichnung),
    ].some(value => value?.toLocaleLowerCase().includes(searchValue));
    const categories = [
      ...(item.var_aufgabe?.trim() ? ['unclassified'] : []),
      ...item.tfx_aufgaben.map(task => types.find(type => type.int_aufgabentypid === task.int_aufgabentypid)?.var_statistik_kategorie || 'unclassified'),
      ...item.tfx_manuelle_aufgaben.map(task => task.tfx_aufgabentyp.var_statistik_kategorie),
    ];
    return matchesSearch && (!clubFilter || item.tfx_personen.tfx_verein?.var_name === clubFilter)
      && (!categoryFilter || categories.includes(categoryFilter));
  });
  const resetFilters = () => { setSearch(''); setClubFilter(''); setCategoryFilter(''); };
  const { showFilters, toggleFilters } = useFilterPanel(!!(search || clubFilter || categoryFilter), resetFilters);

  useEffect(() => { setMessage(''); resetFilters(); }, [eventId]);

  useEffect(() => {
    let active = true;
    setStaff([]);
    setPersons([]);
    setError('');
    setPersonId('');
    setTask('');
    setEditTask('');
    setManualTypeIds([]);
    setImportedTypes({});
    setEditing(null);
    setFormOpen(false);
    setPendingDelete(null);
    setMappingFile(null);
    setUnresolved([]);
    if (!eventId) { setLoading(false); return; }
    setLoading(true);
    const load = async () => {
      try {
        const staffResponse = await fetch(`/api/event-staff/${eventId}`);
        if (!staffResponse.ok) throw new Error(`HTTP ${staffResponse.status}`);
        const staffData = await staffResponse.json();
        if (!Array.isArray(staffData.staff)) throw new Error('Invalid staff response');
        const typeResponse = await fetch('/api/event-staff/task-types');
        if (!typeResponse.ok) throw new Error(`HTTP ${typeResponse.status}`);
        const typeData = await typeResponse.json();
        if (!Array.isArray(typeData.types)) throw new Error('Invalid task types response');
        const allPersons: Person[] = [];
        let offset = 0;
        let more = true;
        while (more) {
          const response = await fetch(`/api/persons?limit=1000&offset=${offset}`);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.json();
          if (!Array.isArray(data.persons) || typeof data.pagination?.hasMore !== 'boolean'
            || (data.pagination.hasMore && !data.persons.length)) throw new Error('Invalid person response');
          allPersons.push(...data.persons);
          offset += data.persons.length;
          more = data.pagination.hasMore;
        }
        if (active) { setStaff(staffData.staff); setPersons(allPersons); setTypes(typeData.types); }
      } catch (loadError) {
        console.error('Failed to load event staff:', loadError);
        if (active) setError(t('eventStaff.loadError'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [eventId, version, t]);

  const mutate = async (url: string, method: string, body?: object) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(url, {
        method, ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || `HTTP ${response.status}`);
      }
      if (currentEventId.current === eventId) {
        invalidateCache(`/events/${eventId}/statistics`);
        setEditing(null);
        setFormOpen(false);
        setVersion(value => value + 1);
      }
    } catch (mutationError) {
      console.error('Failed to change event staff:', mutationError);
      if (currentEventId.current === eventId) setError(mutationError instanceof Error ? mutationError.message : t('eventStaff.saveError'));
    } finally { setBusy(false); }
  };

  const handleUpload = async (file: File, mappings: StaffTaskMapping[] = []) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await uploadGymnetStaff(eventId, file, mappings);
      if (currentEventId.current === eventId) {
        invalidateCache(`/events/${eventId}/statistics`);
        setMappingFile(null);
        setUnresolved([]);
        setVersion(value => value + 1);
        setMessage([t('eventStaff.imported', { count: result.persons }), ...(result.warnings || [])].join(' '));
      }
    } catch (importError) {
      console.error('Failed to import event staff:', importError);
      if (currentEventId.current === eventId) {
        if (importError instanceof StaffTaskMappingError) {
          setMappingFile(file);
          setUnresolved(importError.tasks);
          setMappingIds({});
        } else setError(importError instanceof Error ? importError.message : t('eventStaff.saveError'));
      }
    } finally { setBusy(false); }
  };

  return <EventManagementTemplate title={t('eventStaff.title')} description={t('eventStaff.description')}
    icon={UserGroupIcon} showViewToggle={false} loading={loading} itemCount={staff.length}
    searchTerm={search} onSearchChange={setSearch} searchPlaceholder={t('eventStaff.search')}
    showFilters={showFilters} onToggleFilters={toggleFilters}
    filterSection={<div className="grid gap-4 md:grid-cols-3">
      <label className="text-sm">{t('common.search')}
        <input value={search} onChange={event => setSearch(event.target.value)} placeholder={t('eventStaff.search')} className="mt-1 block w-full rounded border p-2" /></label>
      <label className="text-sm">{t('eventStaff.club')}
        <select value={clubFilter} onChange={event => setClubFilter(event.target.value)} className="mt-1 block w-full rounded border p-2">
          <option value="">{t('common.all')}</option>
          {[...new Set(staff.flatMap(item => item.tfx_personen.tfx_verein?.var_name ? [item.tfx_personen.tfx_verein.var_name] : []))]
            .sort((a, b) => a.localeCompare(b)).map(value => <option key={value} value={value}>{value}</option>)}
        </select></label>
      <label className="text-sm">{t('eventStaff.statisticsCategory')}
        <select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)} className="mt-1 block w-full rounded border p-2">
          <option value="">{t('common.all')}</option>
          {['judge', 'helper', 'office', 'other', 'unclassified'].map(value => <option key={value} value={value}>{t(`eventStaff.categories.${value}`)}</option>)}
        </select></label>
      <button type="button" onClick={resetFilters} className="rounded border px-3 py-2 text-sm">{t('common.resetFilters')}</button>
    </div>}
    showAddButton={!!eventId && !loading && !busy && !error}
    addButtonText={t('eventStaff.add')} onAdd={() => { setEditing(null); setPersonId(''); setTask(''); setManualTypeIds([]); setFormOpen(true); }}
    showImportButton={!!eventId && !loading && !busy} importLabel={t('eventStaff.import')}
    onImport={() => fileInput.current?.click()}>
    <div className="space-y-4 p-6">
      {!eventId && <p role="alert">{t('eventStaff.selectEvent')}</p>}
      {error && !formOpen && <p role="alert" className="text-red-700">{error} <button type="button" className="underline" onClick={() => setVersion(value => value + 1)}>{t('eventStaff.reload')}</button></p>}
      {message && <p role="status">{message}</p>}
      {eventId && <>
        <p className="text-sm text-gray-600">{t('eventStaff.importHelp')} <Link className="underline" to="/clubs">{t('eventStaff.clubs')}</Link> · <Link className="underline" to="/persons">{t('eventStaff.persons')}</Link></p>
        <input ref={fileInput} aria-label={t('eventStaff.import')} type="file" accept=".xlsx,.xls" disabled={busy || loading}
          className="sr-only" onChange={event => {
            const file = event.target.files?.[0];
            if (file) void handleUpload(file);
            event.target.value = '';
          }} />
        {loading ? <p>{t('eventStaff.loading')}</p> : <div>
          <h3 className="mb-4 text-lg font-semibold text-gray-900">{t('eventStaff.title')} ({filteredStaff.length})</h3>
          <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50"><tr>{['person', 'club', 'tasks', 'actions'].map(key =>
              <th key={key} scope="col" className={`px-6 py-3 text-xs font-medium uppercase tracking-wider text-gray-500 ${key === 'actions' ? 'text-right' : 'text-left'}`}>{t(`eventStaff.${key}`)}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-200 bg-white">{filteredStaff.map(item => <tr key={item.int_veranstaltungen_mitarbeiterid} className="hover:bg-gray-50">
              <td className="px-6 py-4">{item.tfx_personen.var_nachname}, {item.tfx_personen.var_vorname}</td>
              <td className="px-6 py-4">{item.tfx_personen.tfx_verein?.var_name || '—'}</td>
              <td className="px-6 py-4">
                {item.var_aufgabe}
                {item.tfx_manuelle_aufgaben.map(entry => <div key={entry.int_aufgabentypid}>{entry.tfx_aufgabentyp.var_bezeichnung}</div>)}
                {item.tfx_aufgaben.map(entry => <div key={entry.int_veranstaltungen_mitarbeiter_aufgabenid}>
                  {entry.var_bezeichnung} ({t('eventStaff.importedTask')})
                  {entry.var_kategorie && <div>{entry.var_kategorie}</div>}
                  {entry.txt_lizenzen && <div>{t('eventStaff.licences')}: {entry.txt_lizenzen}</div>}
                </div>)}
              </td>
              <td className="px-6 py-4"><div className="flex justify-end">
                {!busy && <UnifiedActionButtons editTitle={t('eventStaff.edit')} deleteTitle={t('eventStaff.remove')}
                  onEdit={() => {
                    setError(''); setEditing(item.int_veranstaltungen_mitarbeiterid); setEditTask(item.var_aufgabe || '');
                    setManualTypeIds(item.tfx_manuelle_aufgaben.map(entry => entry.int_aufgabentypid));
                    setImportedTypes(Object.fromEntries(item.tfx_aufgaben.flatMap(entry =>
                      entry.int_aufgabentypid === null ? [] : [[entry.int_veranstaltungen_mitarbeiter_aufgabenid, entry.int_aufgabentypid]])));
                    setFormOpen(true);
                  }}
                  onDelete={() => setPendingDelete(item.int_veranstaltungen_mitarbeiterid)} />}</div>
              </td>
            </tr>)}</tbody>
          </table>
          {!staff.length && <p className="py-12 text-center text-gray-500">{t('eventStaff.empty')}</p>}
          {!!staff.length && !filteredStaff.length && <p className="py-12 text-center text-gray-500">{t('eventStaff.noSearchResults')}</p>}
          </div>
        </div>}
      </>}
    </div>
    <UnifiedModal isOpen={formOpen} onClose={() => { if (!busy) { setFormOpen(false); setError(''); } }}
      closeDisabled={busy} title={t(editing === null ? 'eventStaff.add' : 'eventStaff.edit')}
      saveLabel={t('eventStaff.save')} saveDisabled={busy || (editing === null && !personId)}
      onSave={() => {
        if (editing === null) void mutate(`/api/event-staff/${eventId}`, 'POST', { personId: Number(personId), task, manualTypeIds });
        else void mutate(`/api/event-staff/${eventId}/${editing}`, 'PUT', { task: editTask, manualTypeIds,
          importedTypes: Object.entries(importedTypes).map(([id, typeId]) => ({ id: Number(id), typeId })) });
      }}>
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
      {editingStaff && <p className="mb-4 font-medium">
        {editingStaff.tfx_personen.var_vorname} {editingStaff.tfx_personen.var_nachname}
      </p>}
      {editing === null && <label className="mb-4 block text-sm">{t('eventStaff.person')}
        <select value={personId} disabled={busy} onChange={event => setPersonId(event.target.value)} className="mt-1 block w-full rounded border p-2">
          <option value="">{t('eventStaff.selectPerson')}</option>
          {persons.filter(person => !staff.some(item => item.int_personenid === person.int_personenid)).map(person =>
            <option key={person.int_personenid} value={person.int_personenid}>
              {person.var_nachname}, {person.var_vorname}{person.verein_name ? ` (${person.verein_name})` : ''}
            </option>)}
        </select>
      </label>}
      <label className="block text-sm">{t('eventStaff.task')}
        <input maxLength={255} value={editing === null ? task : editTask} disabled={busy}
          onChange={event => editing === null ? setTask(event.target.value) : setEditTask(event.target.value)}
          className="mt-1 block w-full rounded border p-2" />
      </label>
      <label className="mt-4 block text-sm">{t('eventStaff.manualTasks')}
        <select multiple value={manualTypeIds.map(String)} disabled={busy} className="mt-1 block w-full rounded border p-2" size={6}
          onChange={event => setManualTypeIds(Array.from(event.target.selectedOptions, option => Number(option.value)))}>
          {types.map(type => <option key={type.int_aufgabentypid} value={type.int_aufgabentypid}>
            {type.var_wa_nr} · {type.var_bezeichnung}
          </option>)}
        </select>
      </label>
      {editingStaff?.tfx_aufgaben.map(entry => <label key={entry.int_veranstaltungen_mitarbeiter_aufgabenid} className="mt-3 block text-sm">
        {t('eventStaff.importedTask')}: {entry.var_bezeichnung}
        <select disabled={busy} value={importedTypes[entry.int_veranstaltungen_mitarbeiter_aufgabenid] ?? ''}
          onChange={event => setImportedTypes(previous => ({ ...previous, [entry.int_veranstaltungen_mitarbeiter_aufgabenid]: Number(event.target.value) }))}
          className="mt-1 block w-full rounded border p-2">
          <option value="" disabled>{t('eventStaff.unclassified')}</option>
          {types.map(type => <option key={type.int_aufgabentypid} value={type.int_aufgabentypid}>
            {type.var_wa_nr} · {type.var_bezeichnung}
          </option>)}
        </select>
      </label>)}
    </UnifiedModal>
    <UnifiedModal isOpen={mappingFile !== null} onClose={() => { if (!busy) { setMappingFile(null); setUnresolved([]); } }}
      closeDisabled={busy} title={t('eventStaff.resolveTasks')} saveLabel={t('eventStaff.continueImport')}
      saveDisabled={busy || unresolved.some((_, index) => !mappingIds[index])}
      onSave={() => {
        if (mappingFile) void handleUpload(mappingFile, unresolved.map((entry, index) => ({
          number: entry.number, name: entry.name, typeId: mappingIds[index],
        })));
      }}>
      <p className="mb-4 text-sm">{t('eventStaff.resolveTasksHelp')}</p>
      {error && <p role="alert" className="mb-3 text-red-700">{error}</p>}
      {unresolved.map((entry, index) => <label className="mb-3 block text-sm" key={JSON.stringify([entry.number, entry.name])}>
        {entry.number || '—'} · {entry.name}
        <select value={mappingIds[index] ?? ''} disabled={busy}
          onChange={event => setMappingIds(previous => ({ ...previous, [index]: Number(event.target.value) }))}
          className="mt-1 block w-full rounded border p-2">
          <option value="">{t('eventStaff.selectTaskType')}</option>
          {types.filter(type => !entry.candidateIds.length || entry.candidateIds.includes(type.int_aufgabentypid))
            .map(type => <option key={type.int_aufgabentypid} value={type.int_aufgabentypid}>
              {type.var_wa_nr} · {type.var_bezeichnung}
            </option>)}
        </select>
      </label>)}
    </UnifiedModal>
    <UnifiedConfirmModal isOpen={pendingDelete !== null} onClose={() => setPendingDelete(null)}
      onConfirm={() => { if (pendingDelete !== null) void mutate(`/api/event-staff/${eventId}/${pendingDelete}`, 'DELETE'); setPendingDelete(null); }}
      title={t('eventStaff.remove')} message={t('eventStaff.confirmRemove')} confirmLabel={t('eventStaff.remove')} confirmStyle="danger" />
  </EventManagementTemplate>;
}
