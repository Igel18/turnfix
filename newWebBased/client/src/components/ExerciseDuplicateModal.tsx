import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { UnifiedModal } from './UnifiedModal';
import { catalogRequest, duplicateErrorKey, type CatalogExercise, type ExerciseProgram } from './exerciseCatalogApi';

const field = 'mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 disabled:bg-gray-100';

export default function ExerciseDuplicateModal({ exercise, programs, onDuplicated, onClose }: {
  exercise: CatalogExercise;
  programs: ExerciseProgram[];
  onDuplicated: (id: number) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [programId, setProgramId] = useState(String(exercise.programId));
  const [level, setLevel] = useState(`${exercise.level} (${t('exerciseCatalog.copySuffix')})`.slice(0, 100));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !level.trim()) return;
    setBusy(true);
    setError('');
    try {
      const response = await catalogRequest(`/exercises/${exercise.id}/duplicate`, 'POST', {
        programId: Number(programId), level: level.trim(),
      });
      const { id } = await response.json();
      await onDuplicated(id);
    } catch (err) {
      console.error(err);
      setError(t(duplicateErrorKey(err)));
      setBusy(false);
    }
  };

  return <UnifiedModal isOpen onClose={onClose} closeDisabled={busy} title={t('exerciseCatalog.duplicateLevel')} showFooter={false} size="lg">
    <form onSubmit={submit} className="space-y-4">
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <p className="text-sm text-gray-600">{t('exerciseCatalog.duplicateHint')}</p>
      <label className="block text-sm font-medium text-gray-700">{t('exerciseCatalog.program')}
        <select className={field} value={programId} disabled={busy} onChange={event => setProgramId(event.target.value)}>
          {programs.map(program => <option key={program.id} value={program.id}>{program.name}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium text-gray-700">{t('exerciseCatalog.level')}
        <input className={field} maxLength={100} value={level} disabled={busy} onChange={event => setLevel(event.target.value)} />
      </label>
      <div className="flex justify-end">
        <button type="submit" disabled={busy || !level.trim()} className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:bg-gray-400">
          {t('exerciseCatalog.duplicate')}
        </button>
      </div>
    </form>
  </UnifiedModal>;
}
