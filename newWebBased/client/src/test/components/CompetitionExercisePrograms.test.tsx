import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CompetitionExercisePrograms from '@/components/CompetitionExercisePrograms';

vi.mock('react-i18next', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});
afterEach(() => vi.unstubAllGlobals());

describe('competition exercise programs', () => {
  it('assigns the selected program to a competition apparatus', async () => {
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (url === '/api/exercise-catalog/programs') return { ok: true, json: async () => [{ id: 1, name: 'P 2019' }] };
      if (url === '/api/exercise-catalog/assignments/10/7' && options?.method === 'PUT') return { ok: true };
      if (url === '/api/exercise-catalog/assignments/10/7') return { ok: true, json: async () => ({ programId: null }) };
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<CompetitionExercisePrograms competition={{ id: 10, name: 'WK', disciplines: [{ disciplineId: 7, name: 'Boden' }] }} onClose={vi.fn()} />);
    await user.selectOptions(await screen.findByLabelText('Boden'), '1');
    await user.click(screen.getByRole('button', { name: 'exerciseCatalog.saveProgram Boden' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/exercise-catalog/assignments/10/7', expect.objectContaining({
      method: 'PUT', body: JSON.stringify({ programId: 1 }),
    })));
  });
});
