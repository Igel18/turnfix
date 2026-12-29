import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ScheduleAssignmentTable } from '@/pages/TimePlanning/components/ScheduleAssignmentTable';
import type { AnyColumn } from '@/pages/TimePlanning/matrixColumnHelpers';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe('ScheduleAssignmentTable', () => {
  it('keeps headers and cells aligned when pause columns are hidden for a session', () => {
    const columns: AnyColumn[] = [
      { kind: 'discipline', id: 1, name: 'Boden', shortName: 'BO' },
      { kind: 'pause', id: 'pause', label: 'Pause' },
      { kind: 'discipline', id: 2, name: 'Reck', shortName: 'RE' },
    ];
    render(
      <ScheduleAssignmentTable
        matrixData={{ disciplines: [], availableDisciplines: [], squads: [], maxRound: 1, assignments: [] }}
        localColumns={columns} activeColumns={columns}
        roundRows={[{ round: 1, roundTime: '09:00', sessionInfo: { session: 1, startTime: '09:00' } }]}
        selectedSession={null} squadNames={[]}
        dragColKey={null} dragOverColKey={null}
        onColumnDragStart={vi.fn()} onColumnDragOver={vi.fn()} onColumnDrop={vi.fn()} onColumnDragEnd={vi.fn()}
        getLaneLabel={() => null} isDisciplineRemovable={() => false}
        onRemoveDiscipline={vi.fn()} onRemovePause={vi.fn()}
        savingCell={null} conflictCells={new Set()} getCellValue={() => ''} onCellChange={vi.fn()}
      />,
    );
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('columnheader')).toHaveLength(3);
    expect(within(table).getAllByRole('row')[1].querySelectorAll('td')).toHaveLength(3);
  });
});
