import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MasterList } from '@/components/assignment/MasterList';
import { createSquadConfig } from '@/pages/SquadManagement/squadAssignmentConfig';
import type { Squad } from '@/pages/SquadManagement/SquadManagement.types';

describe('Squad list colors', () => {
  it('renders configured colors on the squad card', () => {
    const squad: Squad = {
      id: 'rot', name: 'rot', eventId: 1, participantCount: 0,
      participants: [], competitions: [], backgroundColor: '#ff0202', textColor: '#ffffff',
    };
    const config = createSquadConfig({
      t: key => key, competitionSelection: { id: null, name: null },
      onCompetitionClick: vi.fn(), onRemoveParticipant: vi.fn(),
      participantHasSelectedCompetition: () => false,
    });
    render(
      <MasterList items={[squad]} selectedItem={null} onSelect={vi.fn()} entityName="Squads"
        getMetadata={config.getMasterMetadata} />
    );
    expect(screen.getByText('rot').closest('div.cursor-pointer')).toHaveStyle({
      backgroundColor: '#ff0202', color: '#ffffff',
    });
  });
});
