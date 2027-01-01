import { test, expect, type Page } from '@playwright/test';

type Mode = 'simple' | 'builtIn' | 'linked';
const origin = `http://127.0.0.1:${Number(process.env.TURNFIX_JURY_E2E_PORT || 41749)}`;

async function walkToScoring(page: Page, guided = false) {
  await page.locator('select').first().selectOption('1');
  await page.getByRole('button', { name: /Weiter zur Riegeneinteilung/ }).click();
  if (guided) {
    await page.getByRole('button', { name: /Kim Muster/ }).click();
    await page.getByRole('button', { name: /Boden.*Bahn 1/ }).click();
  }
  await page.getByRole('heading', { name: 'Riege A', exact: true }).click();
  await page.getByRole('heading', { name: 'Boden' }).click();
  await expect(page.getByRole('heading', { name: 'Teilnehmer (2)' })).toBeVisible();
}

async function openScoring(page: Page, mode: Mode, guided = false, navigate = true, withMetadata = false, conflict = false, previous: 'legacy' | 'old-program' | null = null, failMetadataOnce = false) {
  const savedScores: Record<string, unknown>[] = [];
  const savedFields: Record<string, unknown>[] = [];
  const savedMetadata: Record<string, unknown>[] = [];
  let metadata = {
    statusId: null as number | null, exerciseLevel: null as string | null,
    exerciseId: null as number | null, notes: null as string | null, version: 0, showExerciseLevel: true,
    exerciseOptions: [
      { id: 101, level: 'P5', maxScore: 10, imageIds: [81] },
      { id: 102, level: 'P3', maxScore: null, imageIds: [] },
      { id: 103, level: 'P4', maxScore: null, imageIds: [] },
    ],
    selectedExercise: null as null | { id: number; level: string; maxScore: number | null; imageIds: number[]; programName: string; isCurrent: boolean },
  };
  if (previous === 'legacy') metadata = { ...metadata, exerciseLevel: 'Freitext P4' };
  if (previous === 'old-program') metadata = {
    ...metadata, exerciseId: 99,
    selectedExercise: { id: 99, level: 'P4', maxScore: 9, imageIds: [], programName: 'P 2019', isCurrent: false },
  };
  const formula = mode === 'linked' ? 'A + B' : mode === 'builtIn' ? '1*x' : '';
  const discipline = {
    int_disziplinid: 100, var_name: 'Boden', int_berechnung: 2, maxScore: 20,
    var_formel: formula, int_formelid: mode === 'linked' ? 5 : null,
  };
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
    if (url.pathname === '/api/events') response = { events: [{ int_eventid: 1, var_eventname: 'Test-Cup' }] };
    else if (url.pathname === '/api/judge-assignments/1') response = { stations: guided ? [{
      round: 1, lane: 1, disciplineId: 100, disciplineName: 'Boden', stale: false,
      judges: [{ staffId: 8, firstName: 'Kim', lastName: 'Muster', club: 'TV' }],
    }] : [] };
    else if (url.pathname === '/api/statuses') response = { statuses: withMetadata ? [{ int_statusid: 7, var_name: 'Bereit', ary_colorcode: '#000000' }] : [] };
    else if (url.pathname === '/api/squad-management' && request.method() === 'GET') response = { squads: [{
      id: 1, name: 'Riege A', participantCount: 2, participants: [
        { id: 1, firstname: 'Anna', lastname: 'Alt', startNumber: 1, competitions: [{ id: 10 }],
          ...(withMetadata ? { evaluations: [{ id: 55, competitionId: 10, squadName: 'Riege A', teamId: null }] } : {}) },
        { id: 2, firstname: 'Berta', lastname: 'Bunt', startNumber: 2, competitions: [{ id: 10 }] },
      ],
    }] };
    else if (url.pathname === '/api/competitions') response = [
      { id: 10, name: 'WK', eventId: 1, disciplines: [{ int_disziplinid: 100, disciplineId: 100 }] },
    ];
    else if (url.pathname === '/api/competitions/10/disciplines') response = { disciplines: [discipline] };
    else if (url.pathname === '/api/time-planning/durchgaenge') response = { durchgaenge: guided ? [{
      durchgang: 1, startTime: null, competitions: [{ id: 10, name: 'WK', number: '10' }],
      squads: [{ name: 'Riege A', participantCount: 2 }],
    }] : [] };
    else if (url.pathname === '/api/time-planning/bahn-details') response = { bahnen: guided ? [{
      durchgang: 1, bahn: 1, competitions: [{ id: 10, name: 'WK', number: '10', disciplineIds: [100] }],
      squads: [{ name: 'Riege A', participantCount: 2 }],
    }] : [] };
    else if (url.pathname === '/api/time-planning/active-squads') response = { currentTime: '', squadInfos: [] };
    else if (url.pathname === '/api/time-planning/squad-rotation') response = { devices: [] };
    else if (url.pathname === '/api/squad-disciplines') response = { squadDisciplines: [] };
    else if (url.pathname === '/api/participant-status') response = { participants: [] };
    else if (url.pathname === '/api/formulas/5') response = { var_formel: formula };
    else if (url.pathname === '/api/discipline-fields') response = mode === 'linked' ? [
      { id: 11, disciplineId: 100, name: 'D-Note', sortOrder: 1, enabled: true },
      { id: 12, disciplineId: 100, name: 'E-Note', sortOrder: 2, enabled: true },
      { id: 13, disciplineId: 100, name: 'Endwert', sortOrder: 3, enabled: true, isFinalScore: true },
    ] : [];
    else if (url.pathname === '/api/scores') response = { results: savedScores.map((score, index) => ({ ...score, id: 55 + index })) };
    else if (url.pathname === '/api/jury-results' && request.method() === 'GET') response = { results: [] };
    else if (url.pathname === '/api/apparatus-metadata/55/100' && request.method() === 'GET') {
      if (failMetadataOnce) {
        failMetadataOnce = false;
        return route.fulfill({ status: 500, json: { error: 'Test failure' } });
      }
      response = metadata;
    }
    else if (url.pathname === '/api/apparatus-metadata/55/100' && request.method() === 'PUT') {
      const body = request.postDataJSON();
      savedMetadata.push(body);
      if (conflict) return route.fulfill({ status: 409, json: { error: 'Conflict' } });
      metadata = { ...metadata, ...body, version: metadata.version + 1 };
      response = metadata;
    }
    else if (url.pathname === '/api/exercise-catalog/images/81' && request.method() === 'GET') {
      return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/rN8AAAAASUVORK5CYII=', 'base64') });
    }
    else if (url.pathname === '/api/exercise-catalog/exercises/101/material' && request.method() === 'GET') response = {
      version: 1, notes: 'Hinweis für P5', errors: 'Klein: 0,1 Punkte', description: 'Übungsablauf P5',
            elements: [{ content: '**Aufschwung** vorlings', parts: [{ value: 0.5, faults: [{ text: 'Gebeugte Arme', small: true, medium: false, large: false }] }] }],
      attachments: [
        { id: 82, kind: 'head', name: 'Wertungskopf.png', contentType: 'image/png' },
        { id: 83, kind: 'description', name: 'Ablauf.pdf', contentType: 'application/pdf' },
      ],
    };
    else if (url.pathname === '/api/exercise-catalog/material-attachments/82' && request.method() === 'GET') {
      return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/rN8AAAAASUVORK5CYII=', 'base64') });
    }
    else if (url.pathname === '/api/scores/create-wertung') response = { success: true, wertungenId: 55 };
    else if (url.pathname === '/api/scores/save-value' && request.method() === 'POST') {
      savedScores.push(request.postDataJSON());
      response = { success: true, wertungenId: 55 };
    } else if (url.pathname === '/api/jury-results' && request.method() === 'POST') {
      savedFields.push(request.postDataJSON());
      response = { success: true };
    } else {
      throw new Error(`Unexpected API request: ${request.method()} ${url.pathname}`);
    }
    await route.fulfill({ json: response });
  });
  await page.addInitScript(() => localStorage.setItem('juryPortal_filterToday', 'false'));
  await page.goto('/jury/');
  if (navigate) await walkToScoring(page, guided);
  return { savedScores, savedFields, savedMetadata };
}

test('shows exercise reference texts and attachments read-only in the jury portal', async ({ page }) => {
  const { savedMetadata } = await openScoring(page, 'simple', false, true, true);
  await page.getByRole('button', { name: 'Gerätedaten' }).click();
  const dialog = page.getByRole('dialog', { name: 'Teilnehmer und Gerät' });
  await dialog.getByLabel('Übungsstufe').selectOption('101');
  await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect.poll(() => savedMetadata.length).toBe(1);
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await expect(page.getByText('Übungsstufe: P5', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Übung anzeigen' }).click();
  const exercise = page.getByRole('dialog', { name: 'Übung: P5' });
  if (page.viewportSize()?.width === 768) {
    expect((await exercise.boundingBox())?.width).toBeGreaterThan(768 * 0.9);
  }
  await expect(exercise.getByText('Hinweis für P5')).toBeVisible();
  await expect(exercise.getByText('Klein: 0,1 Punkte')).toBeVisible();
  await expect(exercise.getByText('Übungsablauf P5')).toBeVisible();
  await expect(exercise.getByRole('img', { name: 'Wertungskopf.png' })).toBeVisible();
  await expect(exercise.getByRole('link', { name: 'Ablauf.pdf' })).toHaveAttribute('href', '/api/exercise-catalog/material-attachments/83');
  await expect(exercise.getByRole('button', { name: /löschen/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(exercise).toHaveCount(0);
  expect(savedMetadata).toHaveLength(1);
  await page.getByText('Berta Bunt').first().click();
  await expect(page.getByText('Übungsstufe: P5', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Übung anzeigen' })).toHaveCount(0);
});

test('reports and retries a failed exercise level lookup', async ({ page }) => {
  await openScoring(page, 'simple', false, true, true, false, null, true);
  await expect(page.getByRole('alert')).toContainText('Gerätedaten konnten nicht geladen werden');
  await page.getByRole('button', { name: 'Erneut laden' }).click();
  await expect(page.getByText('Übungsstufe: Keine Übungsstufe', { exact: true })).toBeVisible();
});

test('previewing an unsaved exercise does not change the saved selection', async ({ page }) => {
  const { savedMetadata } = await openScoring(page, 'simple', false, true, true);
  await expect(page.getByText('Übungsstufe: Keine Übungsstufe', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Gerätedaten' }).click();
  const editor = page.getByRole('dialog', { name: 'Teilnehmer und Gerät' });
  await editor.getByLabel('Übungsstufe').selectOption('101');
  await editor.getByRole('button', { name: 'Übung anzeigen' }).click();
  await page.getByRole('dialog', { name: 'Übung: P5' }).getByRole('button', { name: 'Schließen' }).click();
  page.once('dialog', prompt => prompt.accept());
  await editor.getByRole('button', { name: 'Schließen' }).click();
  await expect(page.getByText('Übungsstufe: Keine Übungsstufe', { exact: true })).toBeVisible();
  expect(savedMetadata).toHaveLength(0);
});

test('preserves a previous program selection and identifies it as no longer matching', async ({ page }) => {
  const { savedMetadata } = await openScoring(page, 'simple', false, true, true, false, 'old-program');
  await page.getByRole('button', { name: 'Gerätedaten' }).click();
  const dialog = page.getByRole('dialog', { name: 'Teilnehmer und Gerät' });
  await expect(dialog.getByText('P 2019', { exact: false })).toBeVisible();
  await expect(dialog.getByText('nicht zum aktuellen Programm', { exact: false })).toBeVisible();
  await dialog.getByLabel('Übungsaufzeichnung').fill('Notiz');
  await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect.poll(() => savedMetadata[0]).toMatchObject({ notes: 'Notiz' });
  expect(savedMetadata[0]).not.toHaveProperty('exerciseId');
});

test('retains a legacy free text when saving an unrelated apparatus field', async ({ page }) => {
  const { savedMetadata } = await openScoring(page, 'simple', false, true, true, false, 'legacy');
  await page.getByRole('button', { name: 'Gerätedaten' }).click();
  const dialog = page.getByRole('dialog', { name: 'Teilnehmer und Gerät' });
  await expect(dialog.getByLabel('Übungsstufe')).toHaveValue('legacy');
  await dialog.getByLabel('Übungsaufzeichnung').fill('Notiz');
  await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect.poll(() => savedMetadata[0]).toMatchObject({ notes: 'Notiz' });
  expect(savedMetadata[0]).not.toHaveProperty('exerciseId');
});

test('selects a catalog exercise and displays its image and maximum', async ({ page }) => {
  const { savedMetadata, savedScores } = await openScoring(page, 'simple', false, true, true);
  await page.getByRole('button', { name: 'Gerätedaten' }).click();
  const dialog = page.getByRole('dialog', { name: 'Teilnehmer und Gerät' });
  await dialog.getByLabel('Übungsstufe').selectOption('101');
  await expect(dialog.getByText('Maximalpunktzahl: 10', { exact: false })).toBeVisible();
  await dialog.getByRole('button', { name: 'Übung anzeigen' }).click();
  const exercise = page.getByRole('dialog', { name: 'Übung: P5' });
  await expect(exercise.getByRole('img', { name: /P5/ })).toBeVisible();
  await exercise.getByRole('button', { name: 'Schließen' }).click();
  await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect.poll(() => savedMetadata[0]).toMatchObject({ exerciseId: 101 });
  expect(savedScores).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await page.getByRole('textbox').fill('12');
  await page.getByRole('button', { name: /Bewertung speichern/ }).click();
  await expect.poll(() => savedScores[0]).toMatchObject({ score: 12 });
});

test('apparatus status, exercise level and notes can be saved before a score without exposing files', async ({ page }) => {
  const { savedScores, savedMetadata } = await openScoring(page, 'simple', false, true, true);
  await page.getByRole('button', { name: 'Gerätedaten' }).click();
  const dialog = page.getByRole('dialog', { name: 'Teilnehmer und Gerät' });
  await dialog.getByLabel('Gerätestatus').selectOption('7');
  await dialog.getByLabel('Übungsstufe').selectOption('103');
  await dialog.getByLabel('Übungsaufzeichnung').fill('Salto');
  await expect(dialog.getByText('Anlagen', { exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect.poll(() => savedMetadata[0]).toMatchObject({ version: 0, statusId: 7, exerciseId: 103, notes: 'Salto' });
  expect(savedScores).toHaveLength(0);
  await expect(dialog.getByRole('button', { name: 'Speichern', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await page.getByRole('button', { name: 'Gerätedaten' }).click();
  await expect(dialog.getByLabel('Übungsaufzeichnung')).toHaveValue('Salto');
});

test('a concurrent edit keeps the draft and warns before it is discarded', async ({ page }) => {
  await openScoring(page, 'simple', false, true, true, true);
  await page.getByRole('button', { name: 'Gerätedaten' }).click();
  const editor = page.getByRole('dialog', { name: 'Teilnehmer und Gerät' });
  await editor.getByLabel('Übungsaufzeichnung').fill('Entwurf');
  await editor.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(editor.getByRole('alert')).toContainText('zwischenzeitlich geändert');
  await expect(editor.getByLabel('Übungsaufzeichnung')).toHaveValue('Entwurf');
  page.once('dialog', prompt => prompt.dismiss());
  await editor.getByRole('button', { name: 'Schließen' }).click();
  await expect(editor).toBeVisible();
  page.once('dialog', prompt => prompt.accept());
  await editor.getByRole('button', { name: 'Schließen' }).click();
  await expect(editor).toHaveCount(0);
});

test('selection and participant navigation work with the keyboard and have visible focus', async ({ page }) => {
  await openScoring(page, 'simple', false, false);
  const event = page.getByLabel('Event auswählen:');
  await event.selectOption('1');
  await event.focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /Weiter zur Riegeneinteilung/ })).toBeFocused();
  await page.keyboard.press('Enter');

  await page.getByRole('button', { name: '← Zurück' }).focus();
  await page.keyboard.press('Tab');
  const squad = page.getByRole('button', { name: /Riege A/ });
  await expect(squad).toBeFocused();
  expect(await squad.evaluate(element => getComputedStyle(element).outlineStyle)).not.toBe('none');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('button', { name: /Boden/ })).toBeVisible();
  await page.getByRole('button', { name: '← Zurück' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /Boden/ })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByLabel('Wertung eingeben', { exact: false })).toBeVisible();
  await expect(page.getByLabel('Status', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Wertung eingeben', { exact: false })).toBeFocused();

  const participant = page.getByRole('button', { name: /Berta Bunt/ });
  await participant.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Berta Bunt' })).toBeVisible();
});

for (const mode of ['simple', 'builtIn', 'linked'] as const) {
  test(`${mode}: score fields have accessible labels`, async ({ page }) => {
    await openScoring(page, mode);
    if (mode === 'linked') {
      await expect(page.getByLabel('A: D-Note')).toBeVisible();
      await expect(page.getByLabel('B: E-Note')).toBeVisible();
    } else {
      await expect(page.getByLabel(mode === 'simple' ? /Wertung eingeben/ : /x-Wertung/)).toBeVisible();
    }
  });
}

test('important touch controls are at least 44 pixels high on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { savedScores } = await openScoring(page, 'simple', false, false);
  const checkboxLabel = page.getByLabel(/Nur heutige Events anzeigen/).locator('..').locator('..');
  expect((await checkboxLabel.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await walkToScoring(page);
  await page.getByRole('button', { name: 'Geräteübersicht ausklappen' }).click();
  for (const name of ['← Zurück', 'Gerät abschließen', '✓ Bewertung speichern', '← Vorheriger', 'Nächster →']) {
    const button = page.getByRole('button', { name, exact: true });
    await button.scrollIntoViewIfNeeded();
    const box = await button.boundingBox();
    expect(box, name).not.toBeNull();
    expect(box!.height, name).toBeGreaterThanOrEqual(44);
    expect(box!.width, name).toBeGreaterThanOrEqual(44);
  }
  await page.getByLabel(/Wertung eingeben/).fill('8,5');
  await page.getByRole('button', { name: /Bewertung speichern/ }).click();
  await expect.poll(() => savedScores.length).toBe(1);
  expect(savedScores[0]).toMatchObject({ participantId: 1, score: 8.5 });
});

test('compact header preserves context, input and rotation controls when toggled', async ({ page }) => {
  const { savedScores } = await openScoring(page, 'simple', true);
  const header = page.getByTestId('scoring-header');
  const toggle = page.getByRole('button', { name: 'Geräteübersicht ausklappen' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(header.locator('span').getByText('Aktuelles Gerät', { exact: true })).toBeVisible();
  await expect(header.getByRole('heading', { name: 'Boden' })).toBeVisible();
  for (const [key, value] of [['judge', 'Kim Muster'], ['durchgang', '1'], ['squad', 'Riege A'], ['bahn', '1']]) {
    await expect(header.getByTestId(`context-${key}`)).toContainText(value);
  }
  const row = await Promise.all([
    header.getByRole('button', { name: '← Zurück' }).boundingBox(),
    header.getByRole('heading', { name: 'Boden' }).locator('..').locator('..').boundingBox(),
    header.getByTestId('context-judge').boundingBox(),
    header.getByTestId('context-durchgang').boundingBox(),
    header.getByTestId('context-squad').boundingBox(),
    header.getByTestId('context-bahn').boundingBox(),
    toggle.boundingBox(),
  ]);
  const centers = row.map(box => box!.y + box!.height / 2);
  expect(Math.max(...centers) - Math.min(...centers), JSON.stringify(row)).toBeLessThan(3);
  await expect(page.getByTestId('rotation-status')).not.toBeVisible();
  const compactHeight = (await header.boundingBox())!.height;
  const score = page.getByLabel(/Wertung eingeben/);
  await score.fill('8.50');

  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Geräteübersicht einklappen' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('rotation-status')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gerät abschließen' })).toBeVisible();
  expect((await header.boundingBox())!.height).toBeGreaterThan(compactHeight);
  await expect(score).toHaveValue('8.50');
  await page.getByRole('button', { name: 'Geräteübersicht einklappen' }).click();
  await expect(score).toHaveValue('8.50');
  await page.getByRole('button', { name: /Bewertung speichern/ }).click();
  await expect.poll(() => savedScores.length).toBe(1);
});

test('compact header wraps without losing context on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openScoring(page, 'simple', true);
  const header = page.getByTestId('scoring-header');
  for (const key of ['judge', 'durchgang', 'squad', 'bahn']) {
    await expect(header.getByTestId(`context-${key}`)).toBeVisible();
  }
  await expect(header.getByRole('button', { name: '← Zurück' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Geräteübersicht ausklappen' })).toBeVisible();
  expect(await header.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
});

test('event, judge, squad and device selection share the same width', async ({ page }) => {
  await openScoring(page, 'simple', true, false);
  const panel = page.getByTestId('selection-panel');
  const widths: number[] = [(await panel.boundingBox())!.width];
  await page.getByLabel('Event auswählen:').selectOption('1');
  await page.getByRole('button', { name: /Weiter zur Riegeneinteilung/ }).click();
  await expect(page.getByRole('heading', { name: 'Kampfrichter auswählen' })).toBeVisible();
  widths.push((await panel.boundingBox())!.width);
  await page.getByRole('button', { name: /Kim Muster/ }).click();
  await page.getByRole('button', { name: /Boden.*Bahn 1/ }).click();
  await expect(page.getByRole('heading', { name: 'Riege auswählen' })).toBeVisible();
  widths.push((await panel.boundingBox())!.width);
  await page.getByRole('heading', { name: 'Riege A', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gerät auswählen' })).toBeVisible();
  widths.push((await panel.boundingBox())!.width);
  expect(new Set(widths).size).toBe(1);
});

for (const mode of ['simple', 'builtIn'] as const) {
  test(`${mode}: saves decimal scores for the selected participant`, async ({ page }) => {
    const { savedScores } = await openScoring(page, mode);
    await page.getByRole('textbox').fill('8.5');
    await page.getByRole('button', { name: /Bewertung speichern/ }).click();
    await expect.poll(() => savedScores.length).toBe(1);
    expect(savedScores[0]).toMatchObject({ participantId: 1, competitionId: 10, disciplineId: 100, score: 8.5 });
    await expect(page.getByText('Bewertung gespeichert!', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: /Nächster/ }).click();
    await expect(page.getByRole('heading', { name: 'Berta Bunt' })).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveValue('');
  });
}

test('guided judge selection is retained in the scoring context', async ({ page }) => {
  const { savedScores } = await openScoring(page, 'simple', true);
  await expect(page.getByTestId('context-judge')).toContainText('Kim Muster');
  await expect(page.getByTestId('context-squad')).toContainText('Riege A');
  await page.getByRole('textbox').fill('9');
  await page.getByRole('button', { name: /Bewertung speichern/ }).click();
  await expect.poll(() => savedScores.length).toBe(1);
  expect(savedScores[0]).toMatchObject({ participantId: 1, score: 9 });
});

test('a saved simple score is restored after reopening the scoring view', async ({ page }) => {
  await openScoring(page, 'simple');
  await page.getByRole('textbox').fill('8,5');
  await page.getByRole('button', { name: /Bewertung speichern/ }).click();
  await expect(page.getByText('Bewertung gespeichert!', { exact: false })).toBeVisible();
  await page.reload();
  await walkToScoring(page);
  await page.getByText('Anna Alt', { exact: true }).click();
  await expect(page.getByRole('textbox')).toHaveValue('8.50');
});

test('linked formula saves its individual fields and calculated total', async ({ page }) => {
  const { savedScores, savedFields } = await openScoring(page, 'linked');
  const inputs = page.getByRole('textbox');
  await inputs.nth(0).fill('5');
  await inputs.nth(1).fill('7,5');
  await expect(page.getByText('12.50', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Bewertung speichern/ }).click();
  await expect.poll(() => savedScores.length).toBe(1);
  expect(savedScores[0]).toMatchObject({ participantId: 1, competitionId: 10, disciplineId: 100, score: 12.5 });
  expect(savedFields.map(field => [field.disciplineFieldId, field.performance])).toEqual([[11, 5], [12, 7.5], [13, 12.5]]);
});

for (const mode of ['simple', 'builtIn', 'linked'] as const) {
  test(`${mode}: rejects letters from typing and replacement without saving a partial value`, async ({ page }) => {
    const { savedScores } = await openScoring(page, mode);
    const input = page.getByRole('textbox').first();
    if (mode === 'linked') await page.getByRole('textbox').nth(1).fill('5');
    await input.fill('7,5');
    await input.press('End');
    await input.press('a');
    await expect(input).toHaveValue('7,5');
    await expect(page.getByText('Buchstaben sind nicht erlaubt.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Bewertung speichern/ })).toBeDisabled();
    expect(savedScores).toHaveLength(0);

    await input.selectText();
    await page.keyboard.insertText('12abc');
    await expect(input).toHaveValue('7,5');
    await expect(page.getByRole('button', { name: /Bewertung speichern/ })).toBeDisabled();

    await input.selectText();
    await page.keyboard.insertText('ä');
    await expect(input).toHaveValue('7,5');
    await expect(page.getByRole('button', { name: /Bewertung speichern/ })).toBeDisabled();

    await input.fill('-');
    await expect(input).toHaveValue('-');
    await input.fill('-1,5');
    await expect(input).toHaveValue('-1,5');
    await input.fill('8,5');
    await expect(page.getByText('Buchstaben sind nicht erlaubt.')).not.toBeVisible();
    await page.getByRole('button', { name: /Bewertung speichern/ }).click();
    await expect.poll(() => savedScores.length).toBe(1);
    expect(savedScores[0].score).toBe(mode === 'linked' ? 13.5 : 8.5);
  });
}

test('linked formula requires each rejected field to be corrected independently', async ({ page }) => {
  const { savedScores } = await openScoring(page, 'linked');
  const [a, b] = [page.getByRole('textbox').nth(0), page.getByRole('textbox').nth(1)];
  await a.fill('5');
  await b.fill('7');
  await a.fill('5a');
  await b.fill('7b');
  await expect(page.getByRole('alert')).toHaveCount(2);
  await a.fill('6');
  await expect(page.getByRole('alert')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /Bewertung speichern/ })).toBeDisabled();
  await b.fill('8');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: /Bewertung speichern/ }).click();
  await expect.poll(() => savedScores.length).toBe(1);
  expect(savedScores[0].score).toBe(14);
});
