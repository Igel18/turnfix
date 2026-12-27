import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import UnifiedModal from './UnifiedModal';

interface Props {
  discipline: { id: number; name: string } | null;
  onClose: () => void;
}

export default function GymnetDisciplineMappingModal({ discipline, onClose }: Props) {
  const { t } = useTranslation();
  const [ids, setIds] = useState('');
  const [numbers, setNumbers] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!discipline) return;
    const controller = new AbortController();
    setIds('');
    setNumbers('');
    setError(null);
    setLoaded(false);
    setLoading(true);
    fetch(`/api/disciplines/${discipline.id}/gymnet-mapping`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error(t('disciplines.gymnet.loadError'));
        const data: { wedDisIDs: string[]; wedDisNrs: string[] } = await response.json();
        setIds(data.wedDisIDs.join(', '));
        setNumbers(data.wedDisNrs.join(', '));
        setLoaded(true);
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : t('disciplines.gymnet.loadError'));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [discipline?.id, t]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!discipline) return;
    const split = (value: string) => value.split(/[,\s;]+/).filter(Boolean);
    const wedDisIDs = split(ids);
    const wedDisNrs = split(numbers);
    const valid = (values: string[]) => new Set(values).size === values.length &&
      values.every(value => /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)));
    if (!valid(wedDisIDs) || !valid(wedDisNrs)) {
      setError(t('disciplines.gymnet.invalid'));
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const response = await fetch(`/api/disciplines/${discipline.id}/gymnet-mapping`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wedDisIDs, wedDisNrs }),
      });
      if (!response.ok) {
        throw new Error(t(response.status === 409 ? 'disciplines.gymnet.conflict' : 'disciplines.gymnet.saveError'));
      }
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : t('disciplines.gymnet.saveError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <UnifiedModal isOpen={!!discipline} onClose={onClose} title={t('disciplines.gymnet.title', { name: discipline?.name })} showFooter={false}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-sm text-gray-600">{t('disciplines.gymnet.help')}</p>
        <label className="block text-sm font-medium">
          wedDisID
          <input className="mt-1 block w-full rounded-md border border-gray-300 p-2" value={ids} onChange={event => setIds(event.target.value)} disabled={loading || saving} />
        </label>
        <label className="block text-sm font-medium">
          wedDisNr
          <input className="mt-1 block w-full rounded-md border border-gray-300 p-2" value={numbers} onChange={event => setNumbers(event.target.value)} disabled={loading || saving} />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="px-4 py-2" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50" disabled={loading || saving || !loaded}>{t('common.save')}</button>
        </div>
      </form>
    </UnifiedModal>
  );
}
