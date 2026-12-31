import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ExerciseCatalogModal from '@/components/ExerciseCatalogModal';

vi.mock('react-i18next', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});
afterEach(() => vi.unstubAllGlobals());

describe('exercise catalog', () => {
  it('creates a level with an optional maximum and uploads an image', async () => {
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (url === '/api/exercise-catalog/programs') return { ok: true, json: async () => [{ id: 1, name: 'P 2019', used: false }] };
      if (url === '/api/exercise-catalog/programs/1/exercises' && options?.method === 'POST') return { ok: true, json: async () => ({ id: 10 }) };
      if (url === '/api/exercise-catalog/programs/1/exercises') return { ok: true, json: async () => [{ id: 10, disciplineId: 7, level: 'P5', maxScore: 10, images: [], used: false }] };
      if (url === '/api/exercise-catalog/exercises/10/images') return { ok: true, json: async () => ({ id: 81 }) };
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<ExerciseCatalogModal discipline={{ id: 7, name: 'Boden' }} onClose={vi.fn()} />);
    await user.selectOptions(await screen.findByLabelText('exerciseCatalog.program'), '1');
    await user.type(screen.getByLabelText('exerciseCatalog.level'), 'P5');
    await user.type(screen.getByLabelText('exerciseCatalog.maximum'), '10');
    await user.click(screen.getByRole('button', { name: 'exerciseCatalog.addLevel' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/exercise-catalog/programs/1/exercises', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ disciplineId: 7, level: 'P5', maxScore: 10 }),
    })));
    await user.upload(await screen.findByLabelText('exerciseCatalog.uploadFor P5'), new File(['image'], 'p5.png', { type: 'image/png' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/exercise-catalog/exercises/10/images', expect.objectContaining({ method: 'POST' })));
  });

  it('edits an unused level but displays a conflict if it became used', async () => {
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (url === '/api/exercise-catalog/programs') return { ok: true, json: async () => [{ id: 1, name: 'P 2019', used: false }] };
      if (url === '/api/exercise-catalog/programs/1/exercises') return { ok: true, json: async () => [{ id: 10, disciplineId: 7, level: 'P5', maxScore: 10, images: [], used: false }] };
      if (url === '/api/exercise-catalog/exercises/10' && options?.method === 'PUT') return { ok: false, status: 409 };
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<ExerciseCatalogModal discipline={{ id: 7, name: 'Boden' }} onClose={vi.fn()} />);
    await user.selectOptions(await screen.findByLabelText('exerciseCatalog.program'), '1');
    await user.click(await screen.findByRole('button', { name: 'exerciseCatalog.editLevel P5' }));
    await user.clear(screen.getByLabelText('exerciseCatalog.level'));
    await user.type(screen.getByLabelText('exerciseCatalog.level'), 'P6');
    await user.click(screen.getByRole('button', { name: 'exerciseCatalog.saveLevel' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('exerciseCatalog.inUse');
    expect(fetchMock).toHaveBeenCalledWith('/api/exercise-catalog/exercises/10', expect.objectContaining({
      method: 'PUT', body: JSON.stringify({ level: 'P6', maxScore: 10 }),
    }));
  });
});
