import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ExerciseMaterialEditor from '@/components/ExerciseMaterialEditor';

vi.mock('react-i18next', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});
afterEach(() => vi.unstubAllGlobals());

describe('exercise material editor', () => {
  it('saves reference texts and uploads a head to a used exercise', async () => {
    let material = { version: 0, notes: null as string | null, errors: null as string | null, description: null as string | null, elements: [], attachments: [] };
    const fetchMock = vi.fn(async (url: string, options?: RequestInit) => {
      if (url === '/api/exercise-catalog/exercises/10/material' && options?.method === 'PUT') {
        material = { ...material, ...JSON.parse(String(options.body)), version: 1 };
        return { ok: true, json: async () => material };
      }
      if (url === '/api/exercise-catalog/exercises/10/material') return { ok: true, json: async () => material };
      if (url === '/api/exercise-catalog/exercises/10/material-attachments') return { ok: true, json: async () => ({ id: 5 }) };
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(<ExerciseMaterialEditor exerciseId={10} onDirtyChange={vi.fn()} />);
    await user.type(await screen.findByLabelText('exerciseMaterial.notes'), 'Hinweis');
    await user.type(screen.getByLabelText('exerciseMaterial.errors'), 'Klein 0,1');
    await user.type(screen.getByLabelText('exerciseMaterial.description'), 'Ablauf');
    await user.click(screen.getByRole('button', { name: 'exerciseMaterial.save' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/exercise-catalog/exercises/10/material', expect.objectContaining({
      method: 'PUT', body: JSON.stringify({ version: 0, notes: 'Hinweis', errors: 'Klein 0,1', description: 'Ablauf', elements: [] }),
    })));
    await user.upload(screen.getByLabelText('exerciseMaterial.uploadHead'), new File(['%PDF-1.4'], 'kopf.pdf', { type: 'application/pdf' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/exercise-catalog/exercises/10/material-attachments', expect.objectContaining({ method: 'POST' })));
  });

  it('retains the unsaved draft and blocks uploads after a version conflict', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string, options?: RequestInit) => options?.method === 'PUT'
      ? { ok: false, status: 409 }
      : { ok: true, json: async () => ({ version: 1, notes: null, errors: null, description: null, elements: [], attachments: [] }) }));
    const onDirtyChange = vi.fn();
    const user = userEvent.setup();
    render(<ExerciseMaterialEditor exerciseId={10} onDirtyChange={onDirtyChange} />);
    const notes = await screen.findByLabelText('exerciseMaterial.notes');
    await user.type(notes, 'Draft');
    await user.click(screen.getByRole('button', { name: 'exerciseMaterial.save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('exerciseMaterial.conflict');
    expect(notes).toHaveValue('Draft');
    expect(screen.getByLabelText('exerciseMaterial.uploadHead')).toBeDisabled();
    expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  });
});
