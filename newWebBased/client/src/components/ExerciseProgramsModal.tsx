import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { UnifiedConfirmModal, UnifiedModal } from './UnifiedModal';
import { catalogErrorKey, catalogRequest, duplicateErrorKey, type ExerciseProgram } from './exerciseCatalogApi';

const field = 'block w-full rounded-md border border-gray-300 px-3 py-2 disabled:bg-gray-100';
const button = 'rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50';

export default function ExerciseProgramsModal({ programs, onChanged, onClose }: {
  programs: ExerciseProgram[];
  onChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [newName, setNewName] = useState('');
  const [names, setNames] = useState<Record<number, string>>({});
  const [toDelete, setToDelete] = useState<ExerciseProgram | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (operation: () => Promise<unknown>, errorKey: (err: unknown) => string = catalogErrorKey) => {
    setBusy(true);
    setError('');
    try {
      await operation();
      await onChanged();
    } catch (err) {
      console.error(err);
      setError(t(errorKey(err)));
    } finally { setBusy(false); }
  };

  const create = (event: FormEvent) => {
    event.preventDefault();
    if (busy || !newName.trim()) return;
    void run(async () => {
      await catalogRequest('/programs', 'POST', { name: newName.trim() });
      setNewName('');
    });
  };

  return <>
    <UnifiedModal isOpen onClose={onClose} closeDisabled={busy || toDelete !== null} title={t('exerciseCatalog.managePrograms')} showFooter={false} size="2xl">
      {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
      <form onSubmit={create} className="mb-6 flex items-end gap-2">
        <label className="flex-1 text-sm font-medium text-gray-700">{t('exerciseCatalog.newProgram')}
          <input className={field} maxLength={150} value={newName} onChange={event => setNewName(event.target.value)} />
        </label>
        <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:bg-gray-400" disabled={busy || !newName.trim()}>{t('exerciseCatalog.addProgram')}</button>
      </form>
      <ul className="divide-y divide-gray-200">
        {programs.map(program => {
          const name = names[program.id] ?? program.name;
          return <li key={program.id} className="py-3">
            <div className="flex items-center gap-2">
              <input className={field} maxLength={150} value={name} disabled={program.used || busy}
                aria-label={`${t('exerciseCatalog.renameProgram')} ${program.name}`}
                onChange={event => setNames({ ...names, [program.id]: event.target.value })} />
              {!program.used && <>
                <button type="button" className={button} disabled={busy || !name.trim() || name === program.name}
                  aria-label={`${t('exerciseCatalog.saveProgramName')} ${program.name}`}
                  onClick={() => void run(() => catalogRequest(`/programs/${program.id}`, 'PUT', { name: name.trim() }))}>{t('common.save')}</button>
                <button type="button" className={`${button} text-red-700`} disabled={busy}
                  aria-label={`${t('exerciseCatalog.deleteProgram')} ${program.name}`}
                  onClick={() => setToDelete(program)}>{t('common.delete')}</button>
              </>}
              <button type="button" className={button} disabled={busy}
                aria-label={`${t('exerciseCatalog.duplicateProgram')} ${program.name}`}
                onClick={() => void run(() => catalogRequest(`/programs/${program.id}/duplicate`, 'POST', {
                  name: `${program.name} (${t('exerciseCatalog.copySuffix')})`.slice(0, 150),
                }), duplicateErrorKey)}>{t('exerciseCatalog.duplicate')}</button>
            </div>
            {program.used && <p className="mt-1 text-sm text-amber-700">{t('exerciseCatalog.programUsed')}</p>}
          </li>;
        })}
      </ul>
    </UnifiedModal>
    <UnifiedConfirmModal
      isOpen={toDelete !== null}
      onClose={() => setToDelete(null)}
      onConfirm={() => void run(() => catalogRequest(`/programs/${toDelete!.id}`, 'DELETE'))}
      title={t('exerciseCatalog.deleteProgram')}
      message={t('exerciseCatalog.deleteProgramConfirm')}
      confirmLabel={t('common.delete')}
      confirmStyle="danger"
    />
  </>;
}
