import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SquadDisciplineSelector } from '@/components/scoreCapture/SquadDisciplineSelector';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe('score capture squad selection', () => {
  it('shows the selected squad colors and changes selection normally', () => {
    const squads = [{ name: 'rot', participant_count: 2 }, { name: 'blau', participant_count: 1 }];
    const onSquadChange = vi.fn();
    render(<SquadDisciplineSelector
      squads={squads}
      squadColors={[{ name: 'rot', backgroundColor: '#ff0000', textColor: '#ffffff' }]}
      activeSquad="rot"
      onSquadChange={onSquadChange}
      getFilteredSquads={() => squads}
      disciplines={[]}
      activeDiscipline=""
      onDisciplineChange={vi.fn()}
      getFilteredDisciplines={() => []}
      statuses={[]}
      squadStatus={null}
      onSquadStatusChange={vi.fn()}
      getStatusColor={() => ''}
      loading={false}
    />);
    const select = screen.getByTestId('squad-select');
    expect(select).toHaveStyle({ backgroundColor: '#ff0000', color: '#ffffff' });
    fireEvent.change(select, { target: { value: 'blau' } });
    expect(onSquadChange).toHaveBeenCalledWith('blau');
  });
});
