import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface Conflict {
  type: string;
  value: string;
  clubId: number;
  clubName: string | null;
}

interface ImportIds {
  verID: string;
  verDTBKennung: string;
  conflicts: Conflict[];
}

export default function ClubImportIds({ clubId }: { clubId: number }) {
  const { t } = useTranslation();
  const [values, setValues] = useState<ImportIds>({ verID: '', verDTBKennung: '', conflicts: [] });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const load = async () => {
    setLoaded(false);
    setError('');
    try {
      const response = await fetch(`/api/clubs/${clubId}/import-ids`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data: ImportIds = await response.json();
      setValues(data);
      setLoaded(true);
      return true;
    } catch (error) {
      console.error('Failed to load club import IDs:', error);
      setError(t('clubs.importIds.loadError'));
      return false;
    }
  };

  useEffect(() => {
    void load();
  }, [clubId]);

  const save = async () => {
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const response = await fetch(`/api/clubs/${clubId}/import-ids`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verID: values.verID, verDTBKennung: values.verDTBKennung }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (await load()) setSaved(true);
    } catch (error) {
      console.error('Failed to save club import IDs:', error);
      setError(t('clubs.importIds.saveError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-3 rounded border p-4">
      <h3 className="font-medium">{t('clubs.importIds.title')}</h3>
      <p className="text-sm text-gray-600">{t('clubs.importIds.hint')}</p>
      {(['verID', 'verDTBKennung'] as const).map(field => (
        <div key={field}>
          <label htmlFor={`club-${field}`} className="block text-sm font-medium">{t(`clubs.importIds.${field}`)}</label>
          <input id={`club-${field}`} value={values[field]} maxLength={255} disabled={!loaded || saving}
            onChange={event => { setSaved(false); setValues(previous => ({ ...previous, [field]: event.target.value })); }}
            className="w-full rounded border px-3 py-2" />
        </div>
      ))}
      {error && <p role="alert" className="text-red-700">{error} <button type="button" className="underline" onClick={() => void load()}>{t('clubs.importIds.retry')}</button></p>}
      {saved && <p role="status" className="text-green-700">{t('clubs.importIds.saved')}</p>}
      {loaded && values.conflicts.length > 0 && (
        <div role="alert" className="text-amber-700">
          <p>{t('clubs.importIds.conflicts')}</p>
          <ul>{values.conflicts.map(conflict => (
            <li key={`${conflict.type}-${conflict.clubId}`}>{conflict.type}: {conflict.value} — {conflict.clubName || `#${conflict.clubId}`}</li>
          ))}</ul>
        </div>
      )}
      <button type="button" disabled={!loaded || saving} onClick={() => void save()} className="rounded border px-3 py-2 disabled:opacity-50">
        {t('clubs.importIds.save')}
      </button>
    </section>
  );
}
