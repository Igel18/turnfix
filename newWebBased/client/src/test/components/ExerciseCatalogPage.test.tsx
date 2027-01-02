import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ExerciseCatalogUnified from '@/pages/ExerciseCatalogUnified';

vi.mock('react-i18next', () => {
  const t = (key: string) => key;
  const i18n = { language: 'de', changeLanguage: vi.fn() };
  return { useTranslation: () => ({ t, i18n }), initReactI18next: { type: '3rdParty', init: vi.fn() } };
});
vi.mock('@/components/LanguageSwitcher', () => ({ LanguageSwitcher: () => null, default: () => null }));

type Level = {
  id: number; programId: number; disciplineId: number; level: string; maxScore: number | null;
  used: boolean; images: { id: number; name: string }[]; hasTexts: boolean; attachmentCount: number;
};
const level = (values: Partial<Level> & { id: number; level: string }): Level => ({
  programId: 1, disciplineId: 7, maxScore: 10, used: false, images: [], hasTexts: false, attachmentCount: 0, ...values,
});

let programs: { id: number; name: string; used: boolean }[];
let levels: Level[];
let conflict: boolean;
const requests: { method: string; url: string; body?: unknown }[] = [];
const ok = (value?: unknown, status = 200) => ({ ok: true, status, json: async () => value });

beforeEach(() => {
  programs = [{ id: 1, name: 'P 2019', used: false }, { id: 2, name: 'Kür', used: true }];
  levels = [level({ id: 11, level: 'P5' }), level({ id: 12, level: 'K1', programId: 2, disciplineId: 8, used: true, hasTexts: true })];
  conflict = false;
  requests.length = 0;
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (input: string, options?: RequestInit) => {
    const url = String(input);
    const method = options?.method ?? 'GET';
    const body = typeof options?.body === 'string' ? JSON.parse(options.body) : undefined;
    if (url.includes('/system/version')) return ok({ build: { gitHash: 'test' } });
    requests.push({ method, url, body });
    if (url === '/api/disciplines?limit=10000') return ok([{ id: 7, name: 'Boden' }, { id: 8, name: 'Reck' }]);
    if (url === '/api/exercise-catalog/programs' && method === 'GET') return ok(programs);
    if (url === '/api/exercise-catalog/exercises') return ok(levels);
    if (url === '/api/exercise-catalog/programs' && method === 'POST') {
      programs = [...programs, { id: 3, name: body.name, used: false }];
      return ok({ id: 3, name: body.name }, 201);
    }
    if (url === '/api/exercise-catalog/programs/1' && method === 'PUT') return ok(undefined, 204);
    if (url === '/api/exercise-catalog/programs/1' && method === 'DELETE') return ok(undefined, 204);
    if (url === '/api/exercise-catalog/programs/1/exercises' && method === 'POST') {
      levels = [...levels, level({ id: 13, level: body.level, disciplineId: body.disciplineId, maxScore: body.maxScore })];
      return ok({ id: 13 }, 201);
    }
    if (url === '/api/exercise-catalog/exercises/11' && method === 'PUT') {
      return conflict ? { ok: false, status: 409, json: async () => ({}) } : ok(undefined, 204);
    }
    if (url === '/api/exercise-catalog/exercises/11' && method === 'DELETE') {
      levels = levels.filter(item => item.id !== 11);
      return ok(undefined, 204);
    }
    if (url === '/api/exercise-catalog/exercises/12/duplicate' && method === 'POST') {
      levels = [...levels, level({ id: 14, level: body.level, programId: body.programId, disciplineId: 8 })];
      return ok({ id: 14 }, 201);
    }
    if (url === '/api/exercise-catalog/exercises/11/duplicate' && conflict) return { ok: false, status: 409, json: async () => ({}) };
    if (url === '/api/exercise-catalog/programs/2/duplicate' && method === 'POST') {
      programs = [...programs, { id: 4, name: body.name, used: false }];
      return ok({ id: 4, name: body.name }, 201);
    }
    if (url.endsWith('/images') && method === 'POST') return ok({ id: 81 }, 201);
    if (url.endsWith('/material')) return ok({ version: 0, notes: null, errors: null, description: null, elements: [], attachments: [] });
    throw new Error(`Unexpected request: ${method} ${url}`);
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const renderPage = (path = '/exercise-catalog') => render(
  <MemoryRouter initialEntries={[path]}><ExerciseCatalogUnified /></MemoryRouter>,
);

describe('exercise catalog page', () => {
  it('lists the levels of all programs and narrows them by search', async () => {
    const user = userEvent.setup();
    renderPage();
    const p5 = await screen.findByRole('row', { name: /P5/ });
    expect(p5).toHaveTextContent('P 2019');
    expect(p5).toHaveTextContent('Boden');
    expect(screen.getByRole('row', { name: /K1/ })).toHaveTextContent('Reck');
    await user.type(screen.getByPlaceholderText('exerciseCatalog.search'), 'reck');
    expect(screen.queryByRole('row', { name: /P5/ })).not.toBeInTheDocument();
    expect(screen.getByRole('row', { name: /K1/ })).toBeInTheDocument();
  });

  it('is filtered by the apparatus from the link and preselects it for a new level', async () => {
    const user = userEvent.setup();
    renderPage('/exercise-catalog?disciplineId=7');
    await screen.findByRole('row', { name: /P5/ });
    expect(screen.queryByRole('row', { name: /K1/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /exerciseCatalog.addLevel/ }));
    const dialog = screen.getByRole('dialog', { name: 'exerciseCatalog.addLevel' });
    expect(within(dialog).getByLabelText('exerciseCatalog.apparatus')).toHaveValue('7');
    await user.selectOptions(within(dialog).getByLabelText('exerciseCatalog.program'), '1');
    await user.type(within(dialog).getByLabelText('exerciseCatalog.level'), 'P6');
    await user.type(within(dialog).getByLabelText('exerciseCatalog.maximum'), '12.5');
    await user.click(within(dialog).getByRole('button', { name: 'common.save' }));
    await waitFor(() => expect(requests).toContainEqual({
      method: 'POST', url: '/api/exercise-catalog/programs/1/exercises', body: { disciplineId: 7, level: 'P6', maxScore: 12.5 },
    }));
    const edit = await screen.findByRole('dialog', { name: 'exerciseCatalog.editLevel' });
    await user.upload(within(edit).getByLabelText('exerciseCatalog.uploadFor P6'), new File(['x'], 'p6.png', { type: 'image/png' }));
    await waitFor(() => expect(requests.some(item => item.url === '/api/exercise-catalog/exercises/13/images')).toBe(true));
    expect(await within(edit).findByLabelText('exerciseMaterial.notes')).toBeInTheDocument();
  });

  it('keeps level data of a used exercise read-only while material stays editable', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'exerciseCatalog.editLevel K1' }));
    const dialog = screen.getByRole('dialog', { name: 'exerciseCatalog.editLevel' });
    expect(within(dialog).getByLabelText('exerciseCatalog.level')).toBeDisabled();
    expect(within(dialog).queryByRole('button', { name: 'common.save' })).not.toBeInTheDocument();
    expect(await within(dialog).findByLabelText('exerciseMaterial.notes')).toBeEnabled();
    expect(screen.getByRole('button', { name: 'exerciseCatalog.deleteLevel K1' })).toBeDisabled();
  });

  it('reports a conflict when a level became used in the meantime', async () => {
    conflict = true;
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'exerciseCatalog.editLevel P5' }));
    const dialog = screen.getByRole('dialog', { name: 'exerciseCatalog.editLevel' });
    await user.click(within(dialog).getByRole('button', { name: 'common.save' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('exerciseCatalog.inUse');
  });

  it('asks with the standard dialogs before deleting or discarding a draft', async () => {
    const nativeConfirm = vi.spyOn(window, 'confirm');
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'exerciseCatalog.editLevel P5' }));
    const dialog = screen.getByRole('dialog', { name: 'exerciseCatalog.editLevel' });
    await user.type(await within(dialog).findByLabelText('exerciseMaterial.notes'), 'Entwurf');
    await user.keyboard('{Escape}');
    const discard = screen.getByRole('dialog', { name: 'exerciseCatalog.discardTitle' });
    await user.click(within(discard).getByRole('button', { name: 'common.cancel' }));
    expect(within(dialog).getByLabelText('exerciseMaterial.notes')).toHaveValue('Entwurf');
    await user.click(within(dialog).getByRole('button', { name: 'common.close' }));
    await user.click(within(screen.getByRole('dialog', { name: 'exerciseCatalog.discardTitle' })).getByRole('button', { name: 'exerciseCatalog.discard' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'exerciseCatalog.deleteLevel P5' }));
    expect(requests.some(item => item.method === 'DELETE')).toBe(false);
    await user.click(within(screen.getByRole('dialog', { name: 'exerciseCatalog.deleteLevel' })).getByRole('button', { name: 'common.delete' }));
    await waitFor(() => expect(screen.queryByRole('row', { name: /P5/ })).not.toBeInTheDocument());
    expect(nativeConfirm).not.toHaveBeenCalled();
  });

  it('manages programs in their own dialog and locks used ones', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'exerciseCatalog.managePrograms' }));
    const dialog = screen.getByRole('dialog', { name: 'exerciseCatalog.managePrograms' });
    await user.type(within(dialog).getByLabelText('exerciseCatalog.newProgram'), 'P 2024');
    await user.click(within(dialog).getByRole('button', { name: 'exerciseCatalog.addProgram' }));
    expect(await within(dialog).findByDisplayValue('P 2024')).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'exerciseCatalog.renameProgram Kür' })).toBeDisabled();
    expect(within(dialog).queryByRole('button', { name: 'exerciseCatalog.deleteProgram Kür' })).not.toBeInTheDocument();
    const name = within(dialog).getByRole('textbox', { name: 'exerciseCatalog.renameProgram P 2019' });
    await user.clear(name);
    await user.type(name, 'P 2019 neu');
    await user.click(within(dialog).getByRole('button', { name: 'exerciseCatalog.saveProgramName P 2019' }));
    await waitFor(() => expect(requests).toContainEqual({ method: 'PUT', url: '/api/exercise-catalog/programs/1', body: { name: 'P 2019 neu' } }));
    await user.click(within(dialog).getByRole('button', { name: 'exerciseCatalog.deleteProgram P 2019' }));
    await user.click(within(screen.getByRole('dialog', { name: 'exerciseCatalog.deleteProgram' })).getByRole('button', { name: 'common.delete' }));
    await waitFor(() => expect(requests.some(item => item.method === 'DELETE' && item.url === '/api/exercise-catalog/programs/1')).toBe(true));
  });

  it('duplicates a used level into a chosen program under a new name', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'exerciseCatalog.duplicateLevel K1' }));
    const dialog = screen.getByRole('dialog', { name: 'exerciseCatalog.duplicateLevel' });
    expect(within(dialog).getByLabelText('exerciseCatalog.program')).toHaveValue('2');
    expect(within(dialog).getByLabelText('exerciseCatalog.level')).toHaveValue('K1 (exerciseCatalog.copySuffix)');
    await user.selectOptions(within(dialog).getByLabelText('exerciseCatalog.program'), '1');
    await user.clear(within(dialog).getByLabelText('exerciseCatalog.level'));
    await user.type(within(dialog).getByLabelText('exerciseCatalog.level'), 'K1 Verein');
    await user.click(within(dialog).getByRole('button', { name: 'exerciseCatalog.duplicate' }));
    expect(await screen.findByRole('dialog', { name: 'exerciseCatalog.editLevel' })).toBeInTheDocument();
    expect(requests).toContainEqual({
      method: 'POST', url: '/api/exercise-catalog/exercises/12/duplicate', body: { programId: 1, level: 'K1 Verein' },
    });
  });

  it('keeps the duplicate dialog open when the name is taken', async () => {
    conflict = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'exerciseCatalog.duplicateLevel P5' }));
    const dialog = screen.getByRole('dialog', { name: 'exerciseCatalog.duplicateLevel' });
    await user.click(within(dialog).getByRole('button', { name: 'exerciseCatalog.duplicate' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('exerciseCatalog.duplicateExists');
  });

  it('duplicates a whole program, even a used one', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'exerciseCatalog.managePrograms' }));
    const dialog = screen.getByRole('dialog', { name: 'exerciseCatalog.managePrograms' });
    await user.click(within(dialog).getByRole('button', { name: 'exerciseCatalog.duplicateProgram Kür' }));
    expect(await within(dialog).findByDisplayValue('Kür (exerciseCatalog.copySuffix)')).toBeInTheDocument();
    expect(requests).toContainEqual({
      method: 'POST', url: '/api/exercise-catalog/programs/2/duplicate', body: { name: 'Kür (exerciseCatalog.copySuffix)' },
    });
  });

  it('shows a load error instead of an empty catalog', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })));
    renderPage();
    expect(await screen.findByText('exerciseCatalog.loadError')).toBeInTheDocument();
    expect(screen.queryByText('exerciseCatalog.empty')).not.toBeInTheDocument();
  });
});
