import { test, expect, type Page } from '@playwright/test';

type Mode = 'simple' | 'builtIn' | 'linked';
const origin = `http://127.0.0.1:${Number(process.env.TURNFIX_CLIENT_E2E_PORT || 41750)}`;

async function openScoring(page: Page, view: 'score-capture' | 'score-capture-v2', mode: Mode, withMetadata = false, delayAttachments = false) {
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  const unexpected: string[] = [];
  let metadata = {
    statusId: null as number | null, exerciseLevel: null as string | null,
    exerciseId: null as number | null, notes: null as string | null, version: 0, showExerciseLevel: true,
    exerciseOptions: [{ id: 103, level: 'P4', maxScore: null as number | null, imageIds: [] as number[] }],
    selectedExercise: null,
  };
  let attachments: { id: number; name: string; size: number; createdAt: string }[] = [];
  let releaseInitialAttachments!: () => void;
  const initialAttachmentsGate = new Promise<void>(resolve => { releaseInitialAttachments = resolve; });
  const formula = mode === 'linked' ? 'A + B' : mode === 'builtIn' ? '1*x' : '';
  const discipline = {
    int_disziplinid: 100, var_name: 'Boden', int_berechnung: 2, maxScore: 20,
    var_formel: formula, int_formelid: mode === 'linked' ? 5 : null, attempts: 1,
  };
  const fields = mode === 'linked' ? [
    { id: 11, disciplineId: 100, name: 'D-Note', sortOrder: 1, enabled: true },
    { id: 12, disciplineId: 100, name: 'E-Note', sortOrder: 2, enabled: true },
    { id: 13, disciplineId: 100, name: 'Endwert', sortOrder: 3, enabled: true, isFinalScore: true },
  ] : [];
  await page.routeWebSocket('**/socket.io/**', socket => socket.close());
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith('/socket.io/')) return route.abort();
    if (!url.pathname.startsWith('/api')) {
      if (url.origin === origin) return route.continue();
      return route.abort();
    }
    let response: unknown;
    if (url.pathname === '/api/event-participants') response = { participants: [{
      id: 1, firstname: 'Anna', lastname: 'Alt', club: 'TV Test', startNumber: 1,
      squad_name: 'Riege A', assignedCompetitions: [10],
      ...(withMetadata ? { evaluations: [{ id: 55, competitionId: 10, squadName: 'Riege A', teamId: null }] } : {}),
    }] };
    else if (url.pathname === '/api/squad-management') response = { squads: [{ name: 'Riege A', participant_count: 1 }] };
    else if (url.pathname === '/api/competitions') response = [{ id: 10, name: 'WK', disciplines: [{ int_disziplinid: 100 }] }];
    else if (url.pathname === '/api/competitions/10/disciplines') response = { disciplines: [discipline] };
    else if (url.pathname === '/api/disciplines/100') response = discipline;
    else if (url.pathname === '/api/discipline-fields') response = fields;
    else if (url.pathname === '/api/formulas/5') response = { var_formel: formula };
    else if (url.pathname === '/api/scores') response = { results: [] };
    else if (url.pathname === '/api/jury-results') response = { results: [] };
    else if (url.pathname === '/api/statuses') response = { statuses: withMetadata ? [{ int_statusid: 7, var_name: 'Bereit', ary_colorcode: '#000000' }] : [] };
    else if (url.pathname === '/api/squad-disciplines') response = { squadDisciplines: [] };
    else if (url.pathname === '/api/participant-status') response = { participants: [] };
    else if (url.pathname === '/api/system/version') response = { build: { gitHash: 'test' } };
    else if (url.pathname === '/api/apparatus-metadata/55/100' && request.method() === 'GET') response = metadata;
    else if (url.pathname === '/api/apparatus-metadata/55/100' && request.method() === 'PUT') {
      const body = request.postDataJSON();
      writes.push({ path: url.pathname, body });
      metadata = { ...metadata, ...body, version: metadata.version + 1 };
      response = metadata;
    } else if (url.pathname === '/api/exercise-catalog/exercises/103/material') {
      response = { version: 0, notes: 'Hinweis für P4', errors: 'Fehler P4', description: 'Ablauf P4', elements: [], attachments: [] };
    } else if (url.pathname === '/api/apparatus-attachments/55/100' && request.method() === 'GET') {
      response = attachments;
      if (delayAttachments) {
        delayAttachments = false;
        await initialAttachmentsGate;
      }
    }
    else if (url.pathname === '/api/apparatus-attachments/55/100' && request.method() === 'POST') {
      attachments = [{ id: 4, name: 'uebung.txt', size: 5, createdAt: '2026-01-01T00:00:00Z' }];
      if (metadata.version === 0) metadata.version = 1;
      response = attachments[0];
    } else if (url.pathname === '/api/apparatus-attachments/55/100/4' && request.method() === 'DELETE') {
      attachments = [];
      return route.fulfill({ status: 204 });
    }
    else if (request.method() === 'POST' && ['/api/scores/save-value', '/api/jury-results/save-field-score'].includes(url.pathname)) {
      writes.push({ path: url.pathname, body: request.postDataJSON() });
      response = { success: true, wertungenId: 55, data: { id: 1 } };
    } else {
      unexpected.push(`${request.method()} ${url.pathname}`);
      return route.fulfill({ status: 500, json: { error: 'Unexpected test request' } });
    }
    await route.fulfill({ json: response });
  });
  await page.addInitScript(() => {
    localStorage.setItem('turnfix-selected-event', JSON.stringify({ int_eventid: 1, var_eventname: 'Test-Cup' }));
    localStorage.setItem('turnfix-selected-competition', JSON.stringify({ id: 10, name: 'WK' }));
    localStorage.setItem('turnfix-selected-squad', JSON.stringify({ squad_name: 'Riege A' }));
    localStorage.setItem('turnfix-selected-discipline', JSON.stringify({ int_disziplinid: 100, var_name: 'Boden' }));
  });
  await page.goto(`/${view}?eventId=1&competitionId=10`);
  const input = view === 'score-capture-v2'
    ? page.getByTestId('scoring-split-view').getByRole('textbox').first()
    : mode === 'linked'
      ? page.getByText('D-Note', { exact: true }).locator('..').getByRole('textbox')
      : page.locator('input[data-participant="1"][data-discipline="100"]');
  await expect(input).toBeVisible({ timeout: 30000 });
  return { input, writes, unexpected, releaseInitialAttachments };
}

test('waits for the initial attachment list before accepting uploads', async ({ page }) => {
  const { releaseInitialAttachments } = await openScoring(page, 'score-capture', 'simple', true, true);
  try {
    await page.getByRole('button', { name: 'Gerätedaten' }).click();
    const dialog = page.getByRole('dialog', { name: 'Teilnehmer und Gerät' });
    const upload = dialog.getByLabel('Datei hinzufügen (max. 50 MiB)');
    await expect(upload).toBeDisabled();
    releaseInitialAttachments();
    await expect(upload).toBeEnabled();
    await upload.setInputFiles({ name: 'uebung.txt', mimeType: 'text/plain', buffer: Buffer.from('12345') });
    await expect(dialog.getByRole('link', { name: 'uebung.txt' })).toBeVisible();
  } finally {
    releaseInitialAttachments();
  }
});

for (const view of ['score-capture', 'score-capture-v2'] as const) {
  test(`${view}: edits apparatus data and manages attachments`, async ({ page }) => {
    const { writes, unexpected } = await openScoring(page, view, 'simple', true);
    await page.getByRole('button', { name: 'Gerätedaten' }).click();
    const dialog = page.getByRole('dialog', { name: 'Teilnehmer und Gerät' });
    await dialog.getByLabel('Gerätestatus').selectOption('7');
    await dialog.getByLabel('Übungsstufe').selectOption('103');
    await dialog.getByLabel('Übungsaufzeichnung').fill('Salto');
    await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
    await expect.poll(() => writes.find(write => write.path === '/api/apparatus-metadata/55/100')?.body)
      .toMatchObject({ version: 0, statusId: 7, exerciseId: 103, notes: 'Salto' });
    await expect(dialog.getByRole('button', { name: 'Speichern', exact: true })).toBeDisabled();
    await dialog.getByLabel('Datei hinzufügen (max. 50 MiB)').setInputFiles({
      name: 'uebung.txt', mimeType: 'text/plain', buffer: Buffer.from('12345'),
    });
    await expect(dialog.getByRole('link', { name: 'uebung.txt' })).toHaveAttribute('href', '/api/apparatus-attachments/55/100/4');
    page.once('dialog', prompt => prompt.accept());
    await dialog.getByRole('button', { name: 'Löschen' }).click();
    await expect(dialog.getByRole('link', { name: 'uebung.txt' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Schließen' }).click();
    await expect(page.getByText('Übungsstufe: P4', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Übung anzeigen' }).click();
    const exercise = page.getByRole('dialog', { name: 'Übung: P4' });
    await expect(exercise.getByText('Fehler P4')).toBeVisible();
    await exercise.getByRole('button', { name: 'Schließen' }).click();
    expect(writes.filter(write => write.path === '/api/apparatus-metadata/55/100')).toHaveLength(1);
    await page.getByRole('button', { name: 'Gerätedaten' }).click();
    await expect(dialog.getByLabel('Übungsaufzeichnung')).toHaveValue('Salto');
    expect(unexpected).toEqual([]);
  });

  for (const mode of ['simple', 'builtIn'] as const) {
    test(`${view} ${mode}: blocks rejected input on blur and Enter`, async ({ page }) => {
      const { input, writes, unexpected } = await openScoring(page, view, mode);
      await input.fill('12');
      await input.press('End');
      await input.press('a');
      await expect(input).toHaveValue('12');
      await expect(page.getByText('Buchstaben sind nicht erlaubt.', { exact: false })).toBeVisible();
      await input.fill('12abc');
      await expect(input).toHaveValue('12');
      await input.fill('ä');
      await expect(input).toHaveValue('12');
      await input.press('Enter');
      await input.blur();
      expect(writes).toHaveLength(0);
      await input.fill('8,5');
      if (view === 'score-capture-v2') await page.getByTestId('save-score-button').click();
      else await input.blur();
      await expect.poll(() => writes.some(write => write.path === '/api/scores/save-value')).toBe(true);
      expect(writes.find(write => write.path === '/api/scores/save-value')?.body.score).toBe(8.5);
      expect(unexpected).toEqual([]);
    });
  }

  if (view === 'score-capture') test('score-capture linked: does not save a calculated total while a field is rejected', async ({ page }) => {
    const { input, writes, unexpected } = await openScoring(page, 'score-capture', 'linked');
    const second = page.getByText('E-Note', { exact: true }).locator('..').getByRole('textbox');
    await input.fill('12');
    await second.fill('3');
    await expect.poll(() => writes.some(write =>
      write.path === '/api/scores/save-value' && write.body.score === 15
    )).toBe(true);
    writes.length = 0;
    await input.fill('12abc');
    await second.fill('4');
    await expect.poll(() => writes.some(write =>
      write.path === '/api/jury-results/save-field-score' && write.body.performance === 4
    )).toBe(true);
    await page.waitForTimeout(300);
    expect(writes.filter(write => write.path === '/api/scores/save-value')).toHaveLength(0);
    await input.fill('13');
    await expect.poll(() => writes.some(write =>
      write.path === '/api/scores/save-value' && write.body.score === 17
    )).toBe(true);
    expect(unexpected).toEqual([]);
  });

  test(`${view} linked: rejected input cannot schedule a partial field save`, async ({ page }) => {
    const { input, writes, unexpected } = await openScoring(page, view, 'linked');
    await input.fill('12');
    if (view === 'score-capture') {
      await expect.poll(() => writes.filter(write => write.path === '/api/jury-results/save-field-score').length).toBe(1);
    }
    await input.press('End');
    await input.press('a');
    await expect(input).toHaveValue('12');
    await expect(page.getByText('Buchstaben sind nicht erlaubt.', { exact: false })).toBeVisible();
    const previousWrites = writes.length;
    await page.waitForTimeout(1300);
    expect(writes).toHaveLength(previousWrites);
    expect(writes.filter(write => write.path === '/api/jury-results/save-field-score'))
      .toHaveLength(view === 'score-capture' ? 1 : 0);
    await input.fill('8');
    await expect.poll(() => writes.some(write =>
      write.path === '/api/jury-results/save-field-score' && write.body.performance === 8
    )).toBe(true);
    expect(unexpected).toEqual([]);
  });
}
