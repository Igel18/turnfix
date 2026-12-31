import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UnifiedModal } from './UnifiedModal';

type Program = { id: number; name: string };
type Competition = { id: number; name: string; disciplines: { disciplineId: number; name: string }[] };

export default function CompetitionExercisePrograms({ competition, onClose }: { competition: Competition; onClose: () => void }) {
  const { t } = useTranslation();
  const [programs, setPrograms] = useState<Program[]>([]);
  const [values, setValues] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [savedId, setSavedId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/exercise-catalog/programs').then(async response => {
        if (!response.ok) throw new Error('Failed to load programs');
        return response.json() as Promise<Program[]>;
      }),
      Promise.all(competition.disciplines.map(async discipline => {
        const response = await fetch(`/api/exercise-catalog/assignments/${competition.id}/${discipline.disciplineId}`);
        if (!response.ok) throw new Error('Failed to load program assignment');
        const assignment: { programId: number | null } = await response.json();
        return [discipline.disciplineId, assignment.programId === null ? '' : String(assignment.programId)] as const;
      })),
    ]).then(([items, assignments]) => {
      if (active) { setPrograms(items); setValues(Object.fromEntries(assignments)); }
    }).catch(err => { console.error(err); if (active) { setError(t('exerciseCatalog.loadError')); setLoadFailed(true); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [competition, t]);

  const save = async (disciplineId: number) => {
    setSaving(true); setError(''); setSavedId(null);
    try {
      const response = await fetch(`/api/exercise-catalog/assignments/${competition.id}/${disciplineId}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ programId: values[disciplineId] ? Number(values[disciplineId]) : null }),
      });
      if (!response.ok) throw new Error('Failed to save program assignment');
      setSavedId(disciplineId);
    } catch (err) { console.error(err); setError(t('exerciseCatalog.saveError')); }
    finally { setSaving(false); }
  };

  return <UnifiedModal isOpen onClose={onClose} closeDisabled={saving} title={`${t('exerciseCatalog.assignTitle')}: ${competition.name}`} showFooter={false} size="xl">
    <p className="mb-4 text-sm text-gray-600">{t('exerciseCatalog.assignmentHint')}</p>
    {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}
    {competition.disciplines.length === 0 && <p>{t('exerciseCatalog.noDisciplines')}</p>}
    <div className="space-y-3">
      {competition.disciplines.map(discipline => <div className="flex gap-2 items-end" key={discipline.disciplineId}>
        <label className="flex-1">{discipline.name}
          <select className="block w-full border rounded p-2" value={values[discipline.disciplineId] ?? ''} disabled={loading || saving || loadFailed} onChange={event => { setValues({ ...values, [discipline.disciplineId]: event.target.value }); setSavedId(null); }}>
            <option value="">{t('exerciseCatalog.noProgram')}</option>
            {programs.map(program => <option value={program.id} key={program.id}>{program.name}</option>)}
          </select>
        </label>
        <button type="button" aria-label={`${t('exerciseCatalog.saveProgram')} ${discipline.name}`} disabled={loading || saving || loadFailed} className="px-3 py-2 bg-blue-600 text-white rounded disabled:opacity-50" onClick={() => void save(discipline.disciplineId)}>{t('common.save')}</button>
        {savedId === discipline.disciplineId && <span role="status">{t('exerciseCatalog.saved')}</span>}
      </div>)}
    </div>
  </UnifiedModal>;
}
