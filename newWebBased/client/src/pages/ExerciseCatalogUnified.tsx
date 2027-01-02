import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { BookOpenIcon, DocumentDuplicateIcon, PencilIcon, QueueListIcon, TrashIcon } from '@heroicons/react/24/outline';
import { DatabaseManagementTemplate } from '../components/DatabaseManagementTemplate';
import { SortableTableHeader, useTableSort } from '../components/SortableTableHeader';
import { UnifiedConfirmModal } from '../components/UnifiedModal';
import ExerciseLevelModal from '../components/ExerciseLevelModal';
import ExerciseProgramsModal from '../components/ExerciseProgramsModal';
import ExerciseDuplicateModal from '../components/ExerciseDuplicateModal';
import {
  catalogErrorKey, catalogRequest, type CatalogDiscipline, type CatalogExercise, type ExerciseProgram,
} from '../components/exerciseCatalogApi';

type Row = CatalogExercise & { programName: string; disciplineName: string };

// Pads numbers so that P2 sorts before P10
const levelSortValue = (level: string) => level.replace(/\d+/g, digits => digits.padStart(10, '0'));

export default function ExerciseCatalogUnified() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const linkedDiscipline = searchParams.get('disciplineId') ?? '';
  const [programs, setPrograms] = useState<ExerciseProgram[]>([]);
  const [disciplines, setDisciplines] = useState<CatalogDiscipline[]>([]);
  const [exercises, setExercises] = useState<CatalogExercise[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [programFilter, setProgramFilter] = useState('');
  const [disciplineFilter, setDisciplineFilter] = useState(linkedDiscipline);
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [managingPrograms, setManagingPrograms] = useState(false);
  const [toDelete, setToDelete] = useState<Row | null>(null);
  const [toDuplicate, setToDuplicate] = useState<Row | null>(null);
  const { sortKey, sortDirection, handleSort, sortData } = useTableSort<Row>();

  const reload = useCallback(async () => {
    const [programResponse, exerciseResponse] = await Promise.all([catalogRequest('/programs'), catalogRequest('/exercises')]);
    setPrograms(await programResponse.json());
    setExercises(await exerciseResponse.json());
  }, []);

  useEffect(() => {
    const loadDisciplines = async () => {
      const response = await fetch('/api/disciplines?limit=10000');
      if (!response.ok) throw new Error(`Failed to load disciplines: ${response.status}`);
      const data: CatalogDiscipline[] = await response.json();
      const duplicates = new Set(data.map(item => item.name).filter((name, index, names) => names.indexOf(name) !== index));
      setDisciplines(data
        .map(item => ({ id: item.id, name: duplicates.has(item.name) ? `${item.name} (ID ${item.id})` : item.name }))
        .sort((a, b) => a.name.localeCompare(b.name)));
    };
    Promise.all([loadDisciplines(), reload()])
      .catch(err => { console.error(err); setLoadError(true); })
      .finally(() => setIsLoading(false));
  }, [reload]);

  const programNames = new Map(programs.map(item => [item.id, item.name]));
  const disciplineNames = new Map(disciplines.map(item => [item.id, item.name]));
  const rows: Row[] = exercises
    .map(item => ({
      ...item,
      programName: programNames.get(item.programId) ?? '',
      disciplineName: disciplineNames.get(item.disciplineId) ?? '',
    }))
    .sort((a, b) => a.programName.localeCompare(b.programName) || a.disciplineName.localeCompare(b.disciplineName)
      || levelSortValue(a.level).localeCompare(levelSortValue(b.level)));
  const term = search.trim().toLowerCase();
  const filtered = sortData(rows.filter(row =>
    (!programFilter || String(row.programId) === programFilter)
    && (!disciplineFilter || String(row.disciplineId) === disciplineFilter)
    && (!term || [row.level, row.programName, row.disciplineName].some(value => value.toLowerCase().includes(term)))),
  (row, key) => key === 'level' ? levelSortValue(row.level) : row[key as keyof Row]);

  const remove = async (row: Row) => {
    setActionError('');
    setNotice('');
    try {
      const response = await catalogRequest(`/exercises/${row.id}`, 'DELETE');
      if (response.status === 202) setNotice(t('exerciseCatalog.deletionPending'));
      await reload();
    } catch (err) {
      console.error(err);
      setActionError(t(catalogErrorKey(err)));
    }
  };

  const material = (row: Row) => {
    const parts = [
      row.images.length > 0 && `${t('exerciseCatalog.images')}: ${row.images.length}`,
      row.hasTexts && t('exerciseCatalog.texts'),
      row.attachmentCount > 0 && `${t('exerciseCatalog.attachments')}: ${row.attachmentCount}`,
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : '–';
  };

  const status = (row: Row) => (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${row.used ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800'}`}>
      {t(row.used ? 'exerciseCatalog.statusUsed' : 'exerciseCatalog.statusFree')}
    </span>
  );

  const actions = (row: Row) => (
    <div className="flex justify-center space-x-2">
      <button type="button" onClick={() => setEditing(row.id)} className="text-blue-600 hover:text-blue-800"
        title={t('exerciseCatalog.editLevel')} aria-label={`${t('exerciseCatalog.editLevel')} ${row.level}`}>
        <PencilIcon className="h-4 w-4" />
      </button>
      <button type="button" onClick={() => setToDuplicate(row)} className="text-gray-600 hover:text-gray-800"
        title={t('exerciseCatalog.duplicateLevel')} aria-label={`${t('exerciseCatalog.duplicateLevel')} ${row.level}`}>
        <DocumentDuplicateIcon className="h-4 w-4" />
      </button>
      <button type="button" onClick={() => setToDelete(row)} disabled={row.used} className="text-red-600 hover:text-red-800 disabled:text-gray-300"
        title={t(row.used ? 'exerciseCatalog.levelUsed' : 'exerciseCatalog.deleteLevel')} aria-label={`${t('exerciseCatalog.deleteLevel')} ${row.level}`}>
        <TrashIcon className="h-4 w-4" />
      </button>
    </div>
  );

  const sortable = (label: string, key: string) => (
    <SortableTableHeader label={t(label)} sortKey={key} currentSortKey={sortKey} currentSortDirection={sortDirection} onSort={handleSort} />
  );
  const heading = 'px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500';

  return (
    <>
      <DatabaseManagementTemplate
        title={t('exerciseCatalog.title')}
        subtitle={t('exerciseCatalog.subtitle')}
        icon={BookOpenIcon}
        data={filtered}
        isLoading={isLoading}
        error={loadError ? t('exerciseCatalog.loadError') : null}
        searchTerm={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('exerciseCatalog.search')}
        showFilters
        filterOptions={[
          {
            value: 'program', label: t('exerciseCatalog.programs'), selectedValue: programFilter, onChange: setProgramFilter,
            options: programs.map(item => ({ value: String(item.id), label: item.name })),
          },
          {
            value: 'discipline', label: t('exerciseCatalog.apparatusPlural'), selectedValue: disciplineFilter, onChange: setDisciplineFilter,
            options: disciplines.map(item => ({ value: String(item.id), label: item.name })),
          },
        ]}
        onClearAllFilters={() => { setSearch(''); setProgramFilter(''); setDisciplineFilter(''); }}
        helpLabel={t('exerciseCatalog.help')}
        helpContent={
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>{t('exerciseCatalog.helpPrograms')}</li>
            <li>{t('exerciseCatalog.helpLevels')}</li>
            <li>{t('exerciseCatalog.helpUsed')}</li>
            <li>{t('exerciseCatalog.helpAssign')}</li>
          </ul>
        }
        onAdd={isLoading || loadError ? undefined : () => setEditing('new')}
        addLabel={t('exerciseCatalog.addLevel')}
        additionalContent={(!isLoading && !loadError) && (
          <div className="mb-4 space-y-2">
            <button type="button" onClick={() => setManagingPrograms(true)}
              className="inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50">
              <QueueListIcon className="mr-2 h-4 w-4" />
              {t('exerciseCatalog.managePrograms')}
            </button>
            {actionError && <p role="alert" className="text-sm text-red-700">{actionError}</p>}
            {notice && <p role="status" className="text-sm text-amber-700">{notice}</p>}
          </div>
        )}
        viewStorageKey="exercise-catalog-view"
        itemsPerPage={50}
        renderEmptyState={() => <p className="py-12 text-center text-sm text-gray-500">{t('exerciseCatalog.empty')}</p>}
        renderTableHeaders={() => (
          <tr>
            {sortable('exerciseCatalog.program', 'programName')}
            {sortable('exerciseCatalog.apparatus', 'disciplineName')}
            {sortable('exerciseCatalog.level', 'level')}
            {sortable('exerciseCatalog.maximumShort', 'maxScore')}
            <th className={heading}>{t('exerciseCatalog.material')}</th>
            <th className={heading}>{t('exerciseCatalog.status')}</th>
            <th className={`${heading} text-center`}>{t('exerciseCatalog.actions')}</th>
          </tr>
        )}
        renderTableRow={(row: Row) => (
          <tr className="hover:bg-gray-50">
            <td className="px-6 py-4 text-sm text-gray-900">{row.programName}</td>
            <td className="px-6 py-4 text-sm text-gray-900">{row.disciplineName}</td>
            <td className="px-6 py-4 text-sm font-medium text-gray-900">{row.level}</td>
            <td className="px-6 py-4 text-sm text-gray-900">{row.maxScore ?? '–'}</td>
            <td className="px-6 py-4 text-sm text-gray-600">{material(row)}</td>
            <td className="px-6 py-4">{status(row)}</td>
            <td className="px-6 py-4">{actions(row)}</td>
          </tr>
        )}
        renderCard={(row: Row) => (
          <div className="rounded-lg border border-gray-200 bg-white p-6 transition-shadow hover:shadow-md">
            <div className="flex items-start justify-between">
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-gray-900">{row.level} · {row.disciplineName}</h3>
                <p className="text-sm text-gray-600">{row.programName}</p>
                <p className="text-sm text-gray-600">{t('exerciseCatalog.maximumShort')}: {row.maxScore ?? '–'}</p>
                <p className="text-sm text-gray-600">{material(row)}</p>
                {status(row)}
              </div>
              {actions(row)}
            </div>
          </div>
        )}
      />

      {editing !== null && (editing === 'new' || exercises.some(item => item.id === editing)) && (
        <ExerciseLevelModal
          key={editing}
          exercise={exercises.find(item => item.id === editing) ?? null}
          programs={programs}
          disciplines={disciplines}
          defaultProgramId={programFilter}
          defaultDisciplineId={disciplineFilter}
          onChanged={reload}
          onCreated={setEditing}
          onClose={() => setEditing(null)}
        />
      )}
      {toDuplicate && (
        <ExerciseDuplicateModal
          exercise={toDuplicate}
          programs={programs}
          onDuplicated={async id => {
            await reload();
            setToDuplicate(null);
            setEditing(id);
          }}
          onClose={() => setToDuplicate(null)}
        />
      )}
      {managingPrograms && <ExerciseProgramsModal programs={programs} onChanged={reload} onClose={() => setManagingPrograms(false)} />}
      <UnifiedConfirmModal
        isOpen={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => void remove(toDelete!)}
        title={t('exerciseCatalog.deleteLevel')}
        message={t('exerciseCatalog.deleteLevelConfirm')}
        confirmLabel={t('common.delete')}
        confirmStyle="danger"
      />
    </>
  );
}
