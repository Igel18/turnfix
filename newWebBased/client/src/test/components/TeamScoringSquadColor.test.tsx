import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import EntityScoringSelector from '@/components/EntityScoringSelector';
import { TeamScoreTable } from '@/pages/GroupTeamScoring/components/TeamScoreTable';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const squad = { name: 'Rote Riege', backgroundColor: '#ff0000', textColor: '#ffffff' };

describe('team scoring squad colors', () => {
  it('colors the selected team, its option and its squad label without affecting other teams', () => {
    render(
      <EntityScoringSelector
        entities={[
          { id: 1, name: 'Team A', metadata: { riege: squad.name } },
          { id: 2, name: 'Team B', metadata: { riege: 'Andere' } },
        ]}
        selectedEntityId={1}
        onEntityChange={vi.fn()}
        entityType="team"
        disciplines={[]}
        selectedDisciplineId={null}
        onDisciplineChange={vi.fn()}
        squads={[squad]}
      />,
    );

    expect(screen.getByRole('option', { name: /Team A/ })).toHaveStyle({ backgroundColor: '#ff0000', color: '#ffffff' });
    expect(screen.getByRole('option', { name: /Team B/ })).not.toHaveStyle({ backgroundColor: '#ff0000' });
    expect(screen.getAllByRole('combobox')[0]).toHaveStyle({ backgroundColor: '#ff0000' });
    expect(screen.getByText(squad.name)).toHaveStyle({ backgroundColor: '#ff0000', color: '#ffffff' });
  });

  it('colors the squad in the score table', () => {
    render(
      <TeamScoreTable
        team={{ id: 1, clubName: 'Team A', riege: squad.name }}
        squad={squad}
        disciplineFields={[{ id: 1, name: 'Note', isFinalScore: false }]}
        maxAttempts={1}
        inputMask="0.000"
        onScoreChange={vi.fn()}
        onSaveScore={vi.fn().mockResolvedValue(undefined)}
        scoreMatrix={{}}
        calculateFinalScore={() => null}
      />,
    );
    expect(screen.getByText(squad.name)).toHaveStyle({ backgroundColor: '#ff0000', color: '#ffffff' });
  });

  it('blocks autosave for an attempt until every rejected field is corrected', () => {
    const onScoreChange = vi.fn();
    const onSaveScore = vi.fn().mockResolvedValue(undefined);
    render(
      <TeamScoreTable
        team={{ id: 1 }}
        disciplineFields={[
          { id: 1, name: 'A', isFinalScore: false },
          { id: 2, name: 'B', isFinalScore: false },
        ]}
        maxAttempts={1}
        inputMask="0.000"
        onScoreChange={onScoreChange}
        onSaveScore={onSaveScore}
        scoreMatrix={{ 'team-1-attempt-1-field-1': '12', 'team-1-attempt-1-field-2': '5' }}
        calculateFinalScore={() => null}
      />,
    );
    const [a, b] = screen.getAllByRole('textbox');
    fireEvent.change(a, { target: { value: '12abc' } });
    expect(a).toHaveValue('12');
    expect(onScoreChange).not.toHaveBeenCalled();
    fireEvent.blur(b);
    expect(onSaveScore).not.toHaveBeenCalled();
    expect(screen.getByText('Buchstaben sind nicht erlaubt.')).toBeInTheDocument();
    fireEvent.change(a, { target: { value: '12,5' } });
    fireEvent.blur(a);
    expect(onSaveScore).toHaveBeenCalledWith(1);
  });
});
