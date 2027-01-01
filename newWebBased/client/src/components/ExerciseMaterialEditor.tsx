import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isExerciseMaterial, type ExerciseMaterial } from '@turnfix/shared';
import { UnifiedConfirmModal } from './UnifiedModal';
import ExerciseElementsEditor from './ExerciseElementsEditor';

type Props = { exerciseId: number; onDirtyChange: (dirty: boolean) => void; onBusyChange?: (busy: boolean) => void };
type TextField = 'notes' | 'errors' | 'description';

export default function ExerciseMaterialEditor({ exerciseId, onDirtyChange, onBusyChange }: Props) {
  const { t } = useTranslation();
  const [data, setData] = useState<ExerciseMaterial | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fileToDelete, setFileToDelete] = useState<number | null>(null);
  const base = `/api/exercise-catalog/exercises/${exerciseId}`;

  // An open confirmation also blocks the surrounding dialog from closing
  useEffect(() => { onBusyChange?.(busy || fileToDelete !== null); }, [busy, fileToDelete]);

  const load = async (signal?: AbortSignal) => {
    const response = await fetch(`${base}/material`, { signal, cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const value: unknown = await response.json();
    if (!isExerciseMaterial(value)) throw new Error('Invalid exercise material');
    setData(value);
  };

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    load(controller.signal).catch(err => {
      if (!controller.signal.aborted) { console.error(err); setError(t('exerciseMaterial.loadError')); }
    }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => { controller.abort(); onBusyChange?.(false); };
  }, [exerciseId]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = <F extends TextField | 'elements'>(field: F, value: ExerciseMaterial[F]) => {
    if (!data) return;
    setData({ ...data, [field]: value });
    setDirty(true);
    onDirtyChange(true);
  };
  const save = async () => {
    if (!data || !dirty || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`${base}/material`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: data.version, notes: data.notes, errors: data.errors, description: data.description, elements: data.elements }),
      });
      if (response.status === 409) { setError(t('exerciseMaterial.conflict')); return; }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const value: unknown = await response.json();
      if (!isExerciseMaterial(value)) throw new Error('Invalid exercise material');
      setData(value);
      setDirty(false);
      onDirtyChange(false);
    } catch (err) {
      console.error(err);
      setError(t('exerciseMaterial.saveError'));
    } finally { setBusy(false); }
  };
  const upload = async (kind: 'head' | 'description', file: File) => {
    if (busy || dirty) return;
    if (file.size > 50 * 1024 * 1024) { setError(t('exerciseMaterial.tooLarge')); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const body = new FormData();
      body.append('kind', kind);
      body.append('file', file);
      const response = await fetch(`${base}/material-attachments`, { method: 'POST', body });
      if (response.status === 400) { setError(t('exerciseMaterial.invalidFile')); return; }
      if (response.status === 413) { setError(t('exerciseMaterial.tooLarge')); return; }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await load();
    } catch (err) {
      console.error(err);
      setError(t('exerciseMaterial.fileOperationError'));
    } finally { setBusy(false); }
  };
  const remove = async (id: number) => {
    if (busy || dirty) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/exercise-catalog/material-attachments/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (response.status === 202) setNotice(t('exerciseMaterial.deletionPending'));
      await load();
    } catch (err) {
      console.error(err);
      setError(t('exerciseMaterial.fileOperationError'));
    } finally { setBusy(false); }
  };

  return <section className="space-y-3 border-t pt-3">
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="text-sm text-amber-700">{notice}</p>}
    {!data && busy && <p>{t('exerciseMaterial.loading')}</p>}
    {data && <>
      <ExerciseElementsEditor elements={data.elements} disabled={busy} onChange={elements => change('elements', elements)} />
      {(['notes', 'errors', 'description'] as const).map(field => <label key={field} className="block text-sm">
        {t(`exerciseMaterial.${field}`)}
        <textarea className="block w-full border rounded p-2" rows={3} maxLength={100000} disabled={busy} value={data[field] ?? ''} onChange={event => change(field, event.target.value)} />
      </label>)}
      <button type="button" className="px-3 py-2 bg-blue-600 text-white rounded disabled:opacity-50" disabled={busy || !dirty} onClick={() => void save()}>{t('exerciseMaterial.save')}</button>
      {dirty && <p className="text-sm text-gray-600">{t('exerciseMaterial.saveFirst')}</p>}
      {(['head', 'description'] as const).map(kind => <div key={kind} className="space-y-2">
        <h4 className="font-semibold">{t(kind === 'head' ? 'exerciseMaterial.heads' : 'exerciseMaterial.documents')}</h4>
        {data.attachments.filter(file => file.kind === kind).map(file => <div key={file.id} className="space-y-1">
          <a className="text-blue-700 underline break-all" href={`/api/exercise-catalog/material-attachments/${file.id}`} download>{file.name}</a>
          {file.contentType.startsWith('image/') && <img className="max-w-48 max-h-40 object-contain" src={`/api/exercise-catalog/material-attachments/${file.id}`} alt={file.name} onError={() => setError(t('exerciseMaterial.fileError'))} />}
          <button type="button" disabled={busy || dirty} className="block text-red-700 underline disabled:opacity-50" onClick={() => setFileToDelete(file.id)}>{t('exerciseMaterial.deleteFile')} {file.name}</button>
        </div>)}
        <label className="block text-sm">{t(kind === 'head' ? 'exerciseMaterial.uploadHead' : 'exerciseMaterial.uploadDocument')}
          <input type="file" className="block" accept="application/pdf,image/png,image/jpeg,image/gif,image/webp" disabled={busy || dirty} onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void upload(kind, file);
          }} />
        </label>
      </div>)}
    </>}
    <UnifiedConfirmModal
      isOpen={fileToDelete !== null}
      onClose={() => setFileToDelete(null)}
      onConfirm={() => void remove(fileToDelete!)}
      title={t('exerciseMaterial.deleteFile')}
      message={t('exerciseMaterial.deleteConfirm')}
      confirmLabel={t('common.delete')}
      confirmStyle="danger"
    />
  </section>;
}
