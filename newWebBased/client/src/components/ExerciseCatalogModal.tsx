import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UnifiedModal } from './UnifiedModal';
import ExerciseMaterialEditor from './ExerciseMaterialEditor';

type Program = { id: number; name: string; used: boolean };
type Exercise = { id: number; disciplineId: number; level: string; maxScore: number | null; used: boolean; images: { id: number; name: string }[] };

function assertOk(response: Response) {
  if (response.status === 409) throw new Error('catalog-conflict');
  if (!response.ok) throw new Error(`Catalog request failed: ${response.status}`);
}

export default function ExerciseCatalogModal({ discipline, onClose }: {
  discipline: { id: number; name: string };
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [programs, setPrograms] = useState<Program[]>([]);
  const [programId, setProgramId] = useState('');
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [programName, setProgramName] = useState('');
  const [renamedProgram, setRenamedProgram] = useState('');
  const [level, setLevel] = useState('');
  const [maximum, setMaximum] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [materialId, setMaterialId] = useState<number | null>(null);
  const [materialDirty, setMaterialDirty] = useState(false);
  const [materialBusy, setMaterialBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingPrograms, setLoadingPrograms] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const readPrograms = async () => {
    const response = await fetch('/api/exercise-catalog/programs');
    if (!response.ok) throw new Error('Failed to load programs');
    setPrograms(await response.json());
  };
  const readExercises = async (id: string) => {
    const response = await fetch(`/api/exercise-catalog/programs/${id}/exercises`);
    if (!response.ok) throw new Error('Failed to load exercises');
    const data: Exercise[] = await response.json();
    setExercises(data.filter(item => item.disciplineId === discipline.id));
  };

  useEffect(() => {
    readPrograms().catch(err => { console.error(err); setError(t('exerciseCatalog.loadError')); setLoadFailed(true); }).finally(() => setLoadingPrograms(false));
  }, []);

  useEffect(() => {
    setExercises([]);
    if (!programId) { setLoading(false); return; }
    let active = true;
    setLoading(true);
    fetch(`/api/exercise-catalog/programs/${programId}/exercises`)
      .then(async response => {
        if (!response.ok) throw new Error('Failed to load exercises');
        const data: Exercise[] = await response.json();
        if (active) setExercises(data.filter(item => item.disciplineId === discipline.id));
      })
      .catch(err => { console.error(err); if (active) { setError(t('exerciseCatalog.loadError')); setLoadFailed(true); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [programId, discipline.id, t]);

  const run = async (operation: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setNotice('');
    try { await operation(); }
    catch (err) { console.error(err); setError(t(err instanceof Error && err.message === 'catalog-conflict' ? 'exerciseCatalog.inUse' : 'exerciseCatalog.saveError')); }
    finally { setBusy(false); }
  };
  const createProgram = () => run(async () => {
    const response = await fetch('/api/exercise-catalog/programs', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: programName.trim() }),
    });
    assertOk(response);
    const created: Program = await response.json();
    await readPrograms();
    setProgramName('');
    setRenamedProgram(created.name);
    setProgramId(String(created.id));
  });
  const renameProgram = () => run(async () => {
    const response = await fetch(`/api/exercise-catalog/programs/${programId}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: renamedProgram.trim() }),
    });
    assertOk(response);
    await readPrograms();
  });
  const deleteProgram = () => run(async () => {
    const response = await fetch(`/api/exercise-catalog/programs/${programId}`, { method: 'DELETE' });
    assertOk(response);
    setProgramId('');
    await readPrograms();
  });
  const createExercise = () => run(async () => {
    const response = await fetch(editingId === null ? `/api/exercise-catalog/programs/${programId}/exercises` : `/api/exercise-catalog/exercises/${editingId}`, {
      method: editingId === null ? 'POST' : 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(editingId === null ? { disciplineId: discipline.id } : {}), level: level.trim(), maxScore: maximum === '' ? null : Number(maximum) }),
    });
    assertOk(response);
    setLevel('');
    setMaximum('');
    setEditingId(null);
    await readExercises(programId);
  });
  const deleteExercise = (id: number) => run(async () => {
    const response = await fetch(`/api/exercise-catalog/exercises/${id}`, { method: 'DELETE' });
    assertOk(response);
    if (response.status === 202) setNotice(t('exerciseCatalog.deletionPending'));
    if (editingId === id) { setEditingId(null); setLevel(''); setMaximum(''); }
    await readExercises(programId);
  });
  const upload = (exerciseId: number, file: File) => run(async () => {
    const data = new FormData();
    data.append('file', file);
    const response = await fetch(`/api/exercise-catalog/exercises/${exerciseId}/images`, { method: 'POST', body: data });
    if (!response.ok) throw new Error('Failed to upload image');
    await readExercises(programId);
  });
  const removeImage = (imageId: number) => run(async () => {
    const response = await fetch(`/api/exercise-catalog/images/${imageId}`, { method: 'DELETE' });
    if (!response.ok) throw new Error('Failed to delete image');
    if (response.status === 202) setNotice(t('exerciseCatalog.deletionPending'));
    await readExercises(programId);
  });
  const canDiscardMaterial = () => !materialDirty || window.confirm(t('exerciseMaterial.discard'));
  const close = () => {
    if (busy || materialBusy || !canDiscardMaterial()) return;
    onClose();
  };

  return (
    <UnifiedModal isOpen onClose={close} closeDisabled={busy || materialBusy} title={`${t('exerciseCatalog.title')}: ${discipline.name}`} showFooter={false} size="2xl">
      {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
      {notice && <p role="status" className="mb-4 text-amber-700">{notice}</p>}
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 items-end">
          <label className="flex-1">{t('exerciseCatalog.newProgram')}<input className="block w-full border rounded p-2" value={programName} maxLength={150} onChange={event => setProgramName(event.target.value)} /></label>
          <button type="button" className="px-3 py-2 bg-blue-600 text-white rounded disabled:opacity-50" disabled={busy || materialBusy || materialDirty || loading || loadingPrograms || loadFailed || !programName.trim()} onClick={createProgram}>{t('exerciseCatalog.addProgram')}</button>
        </div>
        <label className="block">{t('exerciseCatalog.program')}
          <select className="block w-full border rounded p-2" value={programId} disabled={busy || materialBusy || loadingPrograms || loadFailed} onChange={event => {
            if (!canDiscardMaterial()) return;
            const id = event.target.value;
            setError(''); setProgramId(id); setRenamedProgram(programs.find(item => String(item.id) === id)?.name ?? '');
            setEditingId(null); setLevel(''); setMaximum(''); setMaterialId(null); setMaterialDirty(false);
          }}>
            <option value="">{t('exerciseCatalog.chooseProgram')}</option>
            {programs.map(program => <option key={program.id} value={program.id}>{program.name}</option>)}
          </select>
        </label>
        {programId && <>
          {programs.find(program => String(program.id) === programId)?.used
            ? <p className="text-sm text-amber-700">{t('exerciseCatalog.programUsed')}</p>
            : <div className="flex flex-wrap gap-2 items-end">
              <label className="flex-1">{t('exerciseCatalog.renameProgram')}<input className="block w-full border rounded p-2" maxLength={150} value={renamedProgram} onChange={event => setRenamedProgram(event.target.value)} /></label>
              <button type="button" className="px-3 py-2 border rounded disabled:opacity-50" disabled={busy || materialBusy || materialDirty || loading || loadFailed || !renamedProgram.trim()} onClick={renameProgram}>{t('exerciseCatalog.saveProgramName')}</button>
              <button type="button" className="px-3 py-2 border rounded text-red-700 disabled:opacity-50" disabled={busy || materialBusy || materialDirty || loading || loadFailed} onClick={() => { if (window.confirm(t('exerciseCatalog.deleteProgramConfirm'))) void deleteProgram(); }}>{t('exerciseCatalog.deleteProgram')}</button>
            </div>}
          <div className="flex flex-wrap gap-2 items-end">
            <label>{t('exerciseCatalog.level')}<input className="block border rounded p-2" maxLength={100} value={level} onChange={event => setLevel(event.target.value)} /></label>
            <label>{t('exerciseCatalog.maximum')}<input className="block border rounded p-2 w-32" type="number" min="0" max="99999.999" step="0.001" value={maximum} onChange={event => setMaximum(event.target.value)} /></label>
            <button type="button" className="px-3 py-2 bg-blue-600 text-white rounded disabled:opacity-50" disabled={busy || materialBusy || materialDirty || loading || loadFailed || !level.trim() || (maximum !== '' && (!/^(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/.test(maximum) || Number(maximum) > 99999.999))} onClick={createExercise}>{t(editingId === null ? 'exerciseCatalog.addLevel' : 'exerciseCatalog.saveLevel')}</button>
            {editingId !== null && <button type="button" className="px-3 py-2 border rounded" disabled={busy} onClick={() => { setEditingId(null); setLevel(''); setMaximum(''); }}>{t('common.cancel')}</button>}
          </div>
          {!loading && exercises.length === 0 && <p>{t('exerciseCatalog.noLevels')}</p>}
          {exercises.map(exercise => <section key={exercise.id} className="border rounded p-3 space-y-2">
            <h3 className="font-semibold">{exercise.level}{exercise.maxScore !== null && ` – ${t('exerciseCatalog.maximum')}: ${exercise.maxScore}`}</h3>
            {exercise.used ? <p className="text-sm text-amber-700">{t('exerciseCatalog.levelUsed')}</p> : <div className="flex gap-3">
              <button type="button" disabled={busy || materialBusy || materialDirty} className="text-blue-700 underline" aria-label={`${t('exerciseCatalog.editLevel')} ${exercise.level}`} onClick={() => { setEditingId(exercise.id); setLevel(exercise.level); setMaximum(exercise.maxScore === null ? '' : String(exercise.maxScore)); }}>{t('exerciseCatalog.editLevel')}</button>
              <button type="button" disabled={busy || materialBusy || materialDirty} className="text-red-700 underline" aria-label={`${t('exerciseCatalog.deleteLevel')} ${exercise.level}`} onClick={() => { if (window.confirm(t('exerciseCatalog.deleteLevelConfirm'))) void deleteExercise(exercise.id); }}>{t('exerciseCatalog.deleteLevel')}</button>
            </div>}
            {exercise.images.length === 0 && <p className="text-sm text-gray-500">{t('exerciseCatalog.noImages')}</p>}
            <div className="flex flex-wrap gap-3">
              {exercise.images.map(image => <div key={image.id} className="space-y-1">
                <img src={`/api/exercise-catalog/images/${image.id}`} alt={image.name} className="max-w-48 max-h-40 object-contain" />
                <button type="button" disabled={busy || materialBusy || materialDirty || loadFailed} className="block text-red-700 underline" onClick={() => { if (window.confirm(t('exerciseCatalog.deleteImageConfirm'))) void removeImage(image.id); }}>{t('exerciseCatalog.deleteImage')} {image.name}</button>
              </div>)}
            </div>
            <label className="block text-sm">{t('exerciseCatalog.uploadFor')} {exercise.level}
              <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" disabled={busy || materialBusy || materialDirty || loadFailed} className="block" onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void upload(exercise.id, file);
              }} />
            </label>
            <button type="button" disabled={busy || materialBusy} aria-expanded={materialId === exercise.id} className="block rounded border px-3 py-2 disabled:opacity-50" onClick={() => {
              if (!canDiscardMaterial()) return;
              setMaterialDirty(false);
              setMaterialId(materialId === exercise.id ? null : exercise.id);
            }}>{t('exerciseMaterial.open')} {exercise.level}</button>
            {materialId === exercise.id && <ExerciseMaterialEditor exerciseId={exercise.id} onDirtyChange={setMaterialDirty} onBusyChange={setMaterialBusy} />}
          </section>)}
        </>}
      </div>
    </UnifiedModal>
  );
}
