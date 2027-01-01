import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { UnifiedConfirmModal, UnifiedModal } from './UnifiedModal';
import ExerciseMaterialEditor from './ExerciseMaterialEditor';
import { catalogErrorKey, catalogRequest, type CatalogDiscipline, type CatalogExercise, type ExerciseProgram } from './exerciseCatalogApi';

const field = 'block w-full rounded-md border border-gray-300 px-3 py-2 disabled:bg-gray-100';

type Props = {
  /** null creates a new level */
  exercise: CatalogExercise | null;
  programs: ExerciseProgram[];
  disciplines: CatalogDiscipline[];
  defaultProgramId: string;
  defaultDisciplineId: string;
  onChanged: () => Promise<void>;
  onCreated: (id: number) => void;
  onClose: () => void;
};

export default function ExerciseLevelModal({ exercise, programs, disciplines, defaultProgramId, defaultDisciplineId, onChanged, onCreated, onClose }: Props) {
  const { t } = useTranslation();
  const [programId, setProgramId] = useState(exercise ? String(exercise.programId) : defaultProgramId);
  const [disciplineId, setDisciplineId] = useState(exercise ? String(exercise.disciplineId) : defaultDisciplineId);
  const [level, setLevel] = useState(exercise?.level ?? '');
  const [maximum, setMaximum] = useState(exercise?.maxScore == null ? '' : String(exercise.maxScore));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [materialDirty, setMaterialDirty] = useState(false);
  const [materialBusy, setMaterialBusy] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [imageToDelete, setImageToDelete] = useState<number | null>(null);
  const locked = !!exercise?.used;
  const working = busy || materialBusy;
  const validMaximum = maximum === '' || (/^(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/.test(maximum) && Number(maximum) <= 99999.999);
  const title = t(exercise ? 'exerciseCatalog.editLevel' : 'exerciseCatalog.addLevel');

  const run = async (operation: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setNotice('');
    try { await operation(); }
    catch (err) { console.error(err); setError(t(catalogErrorKey(err))); }
    finally { setBusy(false); }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (locked || working || !programId || !disciplineId || !level.trim() || !validMaximum) return;
    const values = { level: level.trim(), maxScore: maximum === '' ? null : Number(maximum) };
    void run(async () => {
      if (exercise) {
        await catalogRequest(`/exercises/${exercise.id}`, 'PUT', values);
        await onChanged();
        setNotice(t('exerciseCatalog.saved'));
        return;
      }
      const response = await catalogRequest(`/programs/${programId}/exercises`, 'POST', { disciplineId: Number(disciplineId), ...values });
      const created: { id: number } = await response.json();
      await onChanged();
      onCreated(created.id);
    });
  };

  const upload = (file: File) => run(async () => {
    const data = new FormData();
    data.append('file', file);
    await catalogRequest(`/exercises/${exercise!.id}/images`, 'POST', data);
    await onChanged();
  });

  const removeImage = (id: number) => run(async () => {
    const response = await catalogRequest(`/images/${id}`, 'DELETE');
    if (response.status === 202) setNotice(t('exerciseCatalog.deletionPending'));
    await onChanged();
  });

  const close = () => {
    if (working) return;
    if (materialDirty) setDiscarding(true);
    else onClose();
  };

  return <>
    <UnifiedModal isOpen onClose={close} closeDisabled={working || discarding || imageToDelete !== null} title={title} showFooter={false} size="3xl" fullHeight>
      {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
      {notice && <p role="status" className="mb-4 text-amber-700">{notice}</p>}
      <div className="space-y-6">
        <form onSubmit={save} className="space-y-4">
          {locked && <p className="text-sm text-amber-700">{t('exerciseCatalog.levelUsed')}</p>}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block text-sm font-medium text-gray-700">{t('exerciseCatalog.program')}
              <select className={field} value={programId} disabled={!!exercise || busy} onChange={event => setProgramId(event.target.value)}>
                <option value="">{t('exerciseCatalog.chooseProgram')}</option>
                {programs.map(program => <option key={program.id} value={program.id}>{program.name}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-gray-700">{t('exerciseCatalog.apparatus')}
              <select className={field} value={disciplineId} disabled={!!exercise || busy} onChange={event => setDisciplineId(event.target.value)}>
                <option value="">{t('exerciseCatalog.chooseApparatus')}</option>
                {disciplines.map(discipline => <option key={discipline.id} value={discipline.id}>{discipline.name}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-gray-700">{t('exerciseCatalog.level')}
              <input className={field} maxLength={100} value={level} disabled={locked || busy} onChange={event => setLevel(event.target.value)} />
            </label>
            <label className="block text-sm font-medium text-gray-700">{t('exerciseCatalog.maximum')}
              <input className={field} type="number" min="0" max="99999.999" step="0.001" value={maximum} disabled={locked || busy} onChange={event => setMaximum(event.target.value)} />
            </label>
          </div>
          {!locked && <div className="flex justify-end">
            <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:bg-gray-400"
              disabled={working || !programId || !disciplineId || !level.trim() || !validMaximum}>{t('common.save')}</button>
          </div>}
        </form>

        {!exercise && <p className="text-sm text-gray-600">{t('exerciseCatalog.saveLevelFirst')}</p>}
        {exercise && <>
          <section className="space-y-3 border-t pt-4">
            <h3 className="font-semibold text-gray-900">{t('exerciseCatalog.images')}</h3>
            {exercise.images.length === 0 && <p className="text-sm text-gray-500">{t('exerciseCatalog.noImages')}</p>}
            <div className="flex flex-wrap gap-3">
              {exercise.images.map(image => <div key={image.id} className="space-y-1">
                <img src={`/api/exercise-catalog/images/${image.id}`} alt={image.name} className="max-h-40 max-w-48 object-contain" />
                <button type="button" disabled={working} className="block text-sm text-red-700 underline disabled:opacity-50" onClick={() => setImageToDelete(image.id)}>{t('exerciseCatalog.deleteImage')} {image.name}</button>
              </div>)}
            </div>
            <label className="block text-sm">{t('exerciseCatalog.uploadFor')} {exercise.level}
              <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" disabled={working} className="block" onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void upload(file);
              }} />
            </label>
          </section>
          <ExerciseMaterialEditor key={exercise.id} exerciseId={exercise.id} onDirtyChange={setMaterialDirty} onBusyChange={setMaterialBusy} />
        </>}
      </div>
    </UnifiedModal>
    <UnifiedConfirmModal
      isOpen={discarding}
      onClose={() => setDiscarding(false)}
      onConfirm={onClose}
      title={t('exerciseCatalog.discardTitle')}
      message={t('exerciseMaterial.discard')}
      confirmLabel={t('exerciseCatalog.discard')}
      confirmStyle="warning"
    />
    <UnifiedConfirmModal
      isOpen={imageToDelete !== null}
      onClose={() => setImageToDelete(null)}
      onConfirm={() => void removeImage(imageToDelete!)}
      title={t('exerciseCatalog.deleteImage')}
      message={t('exerciseCatalog.deleteImageConfirm')}
      confirmLabel={t('common.delete')}
      confirmStyle="danger"
    />
  </>;
}
