import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams, Link } from 'react-router-dom';
import { UserGroupIcon } from '@heroicons/react/24/outline';
import { useEvent } from '@/contexts/EventContext';
import { EventManagementTemplate } from '@/components/templates/EventManagementTemplate';
import { UnifiedConfirmModal } from '@/components/UnifiedModal';
import { uploadGymnetStaff } from '@/utils/gymnetStaffImport';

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
  }>;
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
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  const [personId, setPersonId] = useState('');
  const [task, setTask] = useState('');
  const [editTask, setEditTask] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);

  useEffect(() => { setMessage(''); }, [eventId]);

  useEffect(() => {
    let active = true;
    setStaff([]);
    setPersons([]);
    setError('');
    setPersonId('');
    setTask('');
    setEditTask('');
    setEditing(null);
    setPendingDelete(null);
    if (!eventId) { setLoading(false); return; }
    setLoading(true);
    const load = async () => {
      try {
        const staffResponse = await fetch(`/api/event-staff/${eventId}`);
        if (!staffResponse.ok) throw new Error(`HTTP ${staffResponse.status}`);
        const staffData = await staffResponse.json();
        if (!Array.isArray(staffData.staff)) throw new Error('Invalid staff response');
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
        if (active) { setStaff(staffData.staff); setPersons(allPersons); }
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
        setEditing(null);
        setVersion(value => value + 1);
      }
    } catch (mutationError) {
      console.error('Failed to change event staff:', mutationError);
      if (currentEventId.current === eventId) setError(mutationError instanceof Error ? mutationError.message : t('eventStaff.saveError'));
    } finally { setBusy(false); }
  };

  const handleUpload = async (file: File) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await uploadGymnetStaff(eventId, file);
      if (currentEventId.current === eventId) {
        setVersion(value => value + 1);
        setMessage([t('eventStaff.imported', { count: result.persons }), ...(result.warnings || [])].join(' '));
      }
    } catch (importError) {
      console.error('Failed to import event staff:', importError);
      if (currentEventId.current === eventId) setError(importError instanceof Error ? importError.message : t('eventStaff.saveError'));
    } finally { setBusy(false); }
  };

  return <EventManagementTemplate title={t('eventStaff.title')} description={t('eventStaff.description')}
    icon={UserGroupIcon} showViewToggle={false} loading={loading} itemCount={staff.length}>
    <div className="space-y-4 p-4">
      {!eventId && <p role="alert">{t('eventStaff.selectEvent')}</p>}
      {error && <p role="alert" className="text-red-700">{error} <button type="button" className="underline" onClick={() => setVersion(value => value + 1)}>{t('eventStaff.reload')}</button></p>}
      {message && <p role="status">{message}</p>}
      {eventId && <>
        <p className="text-sm text-gray-600">{t('eventStaff.importHelp')} <Link className="underline" to="/clubs">{t('eventStaff.clubs')}</Link> · <Link className="underline" to="/persons">{t('eventStaff.persons')}</Link></p>
        <label className="inline-flex cursor-pointer rounded bg-blue-600 px-4 py-2 text-sm text-white">
          {t('eventStaff.import')}
          <input type="file" accept=".xlsx,.xls" disabled={busy || loading} className="sr-only" onChange={event => {
            const file = event.target.files?.[0];
            if (file) void handleUpload(file);
            event.target.value = '';
          }} />
        </label>
        <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
          event.preventDefault();
          void mutate(`/api/event-staff/${eventId}`, 'POST', { personId: Number(personId), task });
        }}>
          <label className="flex flex-col text-sm">{t('eventStaff.person')}
            <select value={personId} required disabled={busy || loading || !!error} onChange={event => setPersonId(event.target.value)} className="rounded border p-2">
              <option value="">{t('eventStaff.selectPerson')}</option>
              {persons.filter(person => !staff.some(item => item.int_personenid === person.int_personenid)).map(person =>
                <option key={person.int_personenid} value={person.int_personenid}>
                  {person.var_nachname}, {person.var_vorname}{person.verein_name ? ` (${person.verein_name})` : ''}
                </option>)}
            </select>
          </label>
          <label className="flex flex-col text-sm">{t('eventStaff.task')}
            <input maxLength={255} value={task} disabled={busy || loading} onChange={event => setTask(event.target.value)} className="rounded border p-2" />
          </label>
          <button type="submit" disabled={busy || loading || !!error || !personId} className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">{t('eventStaff.add')}</button>
        </form>
        {loading ? <p>{t('eventStaff.loading')}</p> : <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr><th>{t('eventStaff.person')}</th><th>{t('eventStaff.club')}</th><th>{t('eventStaff.task')}</th><th>{t('eventStaff.actions')}</th></tr></thead>
            <tbody>{staff.map(item => <tr key={item.int_veranstaltungen_mitarbeiterid} className="border-t">
              <td className="p-2">{item.tfx_personen.var_nachname}, {item.tfx_personen.var_vorname}</td>
              <td className="p-2">{item.tfx_personen.tfx_verein?.var_name || '—'}</td>
              <td className="p-2">
                {editing === item.int_veranstaltungen_mitarbeiterid
                  ? <input aria-label={t('eventStaff.task')} maxLength={255} value={editTask} onChange={event => setEditTask(event.target.value)} className="rounded border p-2" />
                  : item.var_aufgabe}
                {item.tfx_aufgaben.map(entry => <div key={entry.int_veranstaltungen_mitarbeiter_aufgabenid}>
                  {entry.var_bezeichnung} ({t('eventStaff.importedTask')})
                  {entry.var_kategorie && <div>{entry.var_kategorie}</div>}
                  {entry.txt_lizenzen && <div>{t('eventStaff.licences')}: {entry.txt_lizenzen}</div>}
                </div>)}
              </td>
              <td className="space-x-2 p-2">
                {editing === item.int_veranstaltungen_mitarbeiterid
                  ? <><button type="button" disabled={busy} onClick={() => void mutate(`/api/event-staff/${eventId}/${editing}`, 'PUT', { task: editTask })}>{t('eventStaff.save')}</button>
                    <button type="button" onClick={() => setEditing(null)}>{t('eventStaff.cancel')}</button></>
                  : <button type="button" disabled={busy} onClick={() => { setEditing(item.int_veranstaltungen_mitarbeiterid); setEditTask(item.var_aufgabe || ''); }}>{t('eventStaff.edit')}</button>}
                <button type="button" disabled={busy} onClick={() => setPendingDelete(item.int_veranstaltungen_mitarbeiterid)}>{t('eventStaff.remove')}</button>
              </td>
            </tr>)}</tbody>
          </table>
          {!staff.length && <p className="py-4">{t('eventStaff.empty')}</p>}
        </div>}
      </>}
    </div>
    <UnifiedConfirmModal isOpen={pendingDelete !== null} onClose={() => setPendingDelete(null)}
      onConfirm={() => { if (pendingDelete !== null) void mutate(`/api/event-staff/${eventId}/${pendingDelete}`, 'DELETE'); setPendingDelete(null); }}
      title={t('eventStaff.remove')} message={t('eventStaff.confirmRemove')} />
  </EventManagementTemplate>;
}
