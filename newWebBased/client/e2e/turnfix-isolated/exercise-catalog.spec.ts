import { expect, test } from '@playwright/test';

test('creates a program and exercise for a discipline and assigns it to a competition', async ({ page }) => {
  const origin = `http://127.0.0.1:${Number(process.env.TURNFIX_CLIENT_E2E_PORT || 41750)}`;
  const programs: { id: number; name: string; used: boolean }[] = [];
  const exercises: { id: number; disciplineId: number; level: string; maxScore: number | null; used: boolean; images: { id: number; name: string }[] }[] = [];
  let material: { version: number; notes: string | null; errors: string | null; description: string | null; elements: unknown[]; attachments: { id: number; kind: string; name: string; contentType: string }[] } = {
    version: 0, notes: null, errors: null, description: null, elements: [], attachments: [],
  };
  let assigned: number | null = null;
  await page.routeWebSocket('**/socket.io/**', socket => socket.close());
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (!url.pathname.startsWith('/api')) {
      if (url.origin === origin) return route.continue();
      return route.abort();
    }
    let response: unknown;
    if (url.pathname === '/api/disciplines') response = [{ id: 7, name: 'Boden', short_name: 'Bo', attempts: 1, sport_id: 1, male_allowed: true, female_allowed: true }];
    else if (url.pathname === '/api/formulas') response = { formulas: [] };
    else if (url.pathname === '/api/sports') response = { sports: [{ int_sportid: 1, var_name: 'Turnen' }] };
    else if (url.pathname === '/api/discipline-fields') response = { disciplineFields: [] };
    else if (url.pathname === '/api/competitions') response = [{
      id: 10, name: 'WK', description: '', status: 'upcoming', gender: 'gemischt', participantCount: 0,
      ageFrom: 6, ageTo: 18, competitionType: 0, disciplines: [{ disciplineId: 7, name: 'Boden', short_name: 'Bo', apparatus: 'Boden', maxScore: 20 }],
    }];
    else if (url.pathname === '/api/exercise-catalog/programs' && request.method() === 'GET') response = programs;
    else if (url.pathname === '/api/exercise-catalog/programs' && request.method() === 'POST') {
      const program = { id: 1, name: String(request.postDataJSON().name), used: false };
      programs.push(program);
      response = program;
    } else if (url.pathname === '/api/exercise-catalog/programs/1' && request.method() === 'PUT') {
      programs[0].name = String(request.postDataJSON().name);
      return route.fulfill({ status: 204 });
    } else if (url.pathname === '/api/exercise-catalog/exercises' && request.method() === 'GET') {
      response = exercises.map(exercise => ({
        ...exercise, programId: 1,
        hasTexts: [material.notes, material.errors, material.description].some(Boolean),
        attachmentCount: material.attachments.length,
      }));
    } else if (url.pathname === '/api/exercise-catalog/programs/1/exercises' && request.method() === 'POST') {
      exercises.push({ id: 11, ...request.postDataJSON(), images: [], used: false });
      response = { id: 11 };
    } else if (url.pathname === '/api/exercise-catalog/exercises/11' && request.method() === 'PUT') {
      Object.assign(exercises[0], request.postDataJSON());
      return route.fulfill({ status: 204 });
    } else if (url.pathname === '/api/exercise-catalog/exercises/11/material' && request.method() === 'GET') response = material;
    else if (url.pathname === '/api/exercise-catalog/exercises/11/material' && request.method() === 'PUT') {
      material = { ...material, ...request.postDataJSON(), version: material.version + 1 };
      response = material;
    } else if (url.pathname === '/api/exercise-catalog/exercises/11/material-attachments' && request.method() === 'POST') {
      const kind = request.postData()?.includes('\r\n\r\nhead\r\n') ? 'head' : 'description';
      material.attachments.push({ id: 20 + material.attachments.length, kind, name: kind === 'head' ? 'kopf.pdf' : 'ablauf.pdf', contentType: 'application/pdf' });
      response = { id: material.attachments.at(-1)?.id };
    } else if (url.pathname === '/api/exercise-catalog/material-attachments/21' && request.method() === 'DELETE') {
      material.attachments = material.attachments.filter(file => file.id !== 21);
      return route.fulfill({ status: 204 });
    } else if (url.pathname === '/api/exercise-catalog/assignments/10/7' && request.method() === 'GET') response = { programId: assigned };
    else if (url.pathname === '/api/exercise-catalog/assignments/10/7' && request.method() === 'PUT') {
      assigned = request.postDataJSON().programId;
      programs[0].used = true;
      exercises[0].used = true;
      return route.fulfill({ status: 204 });
    } else if (url.pathname === '/api/system/version') response = { build: { gitHash: 'test' } };
    else if (url.pathname === '/api/exercise-catalog/exercises/11/duplicate' && request.method() === 'POST') {
      exercises.push({ ...exercises[0], ...request.postDataJSON(), id: 12, used: false });
      response = { id: 12 };
    } else if (url.pathname === '/api/exercise-catalog/exercises/12/material') response = material;
    else if (url.pathname === '/api/areas') response = [];
    else return route.fulfill({ status: 404, json: { error: `Unexpected request ${request.method()} ${url.pathname}` } });
    return route.fulfill({ json: response });
  });
  await page.addInitScript(() => localStorage.setItem('turnfix-selected-event', JSON.stringify({ int_eventid: 1, var_eventname: 'Test-Cup' })));
  await page.goto('/disciplines');
  await page.getByRole('button', { name: 'Übungskatalog Boden' }).click();
  await expect(page).toHaveURL(/\/exercise-catalog\?disciplineId=7$/);
  await expect(page.getByRole('heading', { name: 'Übungskatalog', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: 'Programme verwalten' }).click();
  const programDialog = page.getByRole('dialog', { name: 'Programme verwalten' });
  await programDialog.getByLabel('Neues Programm').fill('P 2019');
  await programDialog.getByRole('button', { name: 'Programm anlegen' }).click();
  await expect(programDialog.getByLabel('Programmname ändern P 2019')).toHaveValue('P 2019');
  await page.keyboard.press('Escape');
  await expect(programDialog).toBeHidden();

  await page.getByRole('button', { name: 'Übungsstufe anlegen' }).click();
  const createDialog = page.getByRole('dialog', { name: 'Übungsstufe anlegen' });
  await createDialog.getByRole('combobox', { name: 'Programm', exact: true }).selectOption('1');
  await expect(createDialog.getByRole('combobox', { name: 'Gerät' })).toHaveValue('7');
  await createDialog.getByLabel('Übungsstufe').fill('P5');
  await createDialog.getByLabel('Maximalpunktzahl (optional)').fill('10');
  await createDialog.getByRole('button', { name: 'Speichern', exact: true }).click();

  const level = page.getByRole('dialog', { name: 'Übungsstufe bearbeiten' });
  await expect(level).toBeVisible();
  expect(exercises[0]).toMatchObject({ disciplineId: 7, level: 'P5', maxScore: 10 });
  await level.getByLabel('Maximalpunktzahl (optional)').fill('11');
  await level.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect.poll(() => exercises[0].maxScore).toBe(11);
  // Escape is ignored while a request is still running
  const idle = level.getByRole('button', { name: 'Speichern', exact: true });
  await expect(idle).toBeEnabled();

  await level.getByLabel('Allgemeine Hinweise').fill('Eigener Hinweis');
  await page.keyboard.press('Escape');
  const discard = page.getByRole('dialog', { name: 'Änderungen verwerfen' });
  await discard.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(level.getByLabel('Allgemeine Hinweise')).toHaveValue('Eigener Hinweis');
  await level.getByLabel('Fehlerkategorien').fill('Eigene Fehlerkategorien');
  await level.getByLabel('Übungsbeschreibung').fill('Eigener Ablauf');
  await level.getByRole('button', { name: 'Element hinzufügen' }).click();
  await level.getByLabel('Übungsinhalt 1').fill('Aufschwung vorlings in den Stütz');
  await level.getByLabel('Übungsinhalt 1').selectText();
  await level.getByRole('button', { name: 'Fett 1' }).click();
  await level.getByLabel('Wert D 1.1').fill('0.5');
  await level.getByLabel('Fehlerhinweise 1.1.1').fill('Gebeugte Arme');
  await level.getByLabel('Mittlerer Abzug 1.1.1').check();
  await level.getByRole('button', { name: 'Vorschau' }).click();
  await expect(level.getByText('Summe D: 0,5')).toBeVisible();
  await level.getByRole('button', { name: 'Übungsinformationen speichern' }).click();
  await expect.poll(() => material.description).toBe('Eigener Ablauf');
  const pdf = { name: 'kopf.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') };
  await level.getByLabel('Wertungskopf hinzufügen', { exact: false }).setInputFiles(pdf);
  await expect(level.getByRole('link', { name: 'kopf.pdf' })).toBeVisible();
  await level.getByLabel('Übungsdokument hinzufügen', { exact: false }).setInputFiles({ ...pdf, name: 'ablauf.pdf' });
  await expect(level.getByRole('link', { name: 'ablauf.pdf' })).toBeVisible();
  await level.getByRole('button', { name: 'Anhang löschen ablauf.pdf' }).click();
  await page.getByRole('dialog').last().getByRole('button', { name: 'Löschen', exact: true }).click();
  await expect(level.getByRole('link', { name: 'ablauf.pdf' })).toHaveCount(0);
  await expect(idle).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(level).toBeHidden();

  await page.getByRole('button', { name: 'Programme verwalten' }).click();
  await programDialog.getByLabel('Programmname ändern P 2019').fill('P 2019 korrigiert');
  await programDialog.getByRole('button', { name: 'Programmname speichern P 2019' }).click();
  await expect.poll(() => programs[0].name).toBe('P 2019 korrigiert');

  await page.goto('/competitions?eventId=1');
  await page.getByRole('button', { name: 'Übungsprogramme zuordnen WK' }).click();
  const assignment = page.getByRole('dialog', { name: 'Übungsprogramme zuordnen: WK' });
  await assignment.getByRole('combobox', { name: 'Boden' }).selectOption('1');
  await assignment.getByRole('button', { name: 'Programm speichern für Boden' }).click();
  await expect.poll(() => assigned).toBe(1);

  await page.goto('/exercise-catalog');
  await expect(page.getByRole('button', { name: 'Übungsstufe löschen P5' })).toBeDisabled();
  await page.getByRole('button', { name: 'Programme verwalten' }).click();
  await expect(programDialog.getByText('Dieses Programm wurde bereits zugeordnet', { exact: false })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Übungsstufe bearbeiten P5' }).click();
  await expect(level.getByText('Diese Übungsstufe wurde bereits ausgewählt', { exact: false })).toBeVisible();
  await expect(level.getByLabel('Allgemeine Hinweise')).toHaveValue('Eigener Hinweis');
  await level.getByLabel('Allgemeine Hinweise').fill('Hinweis nach Verwendung');
  await level.getByRole('button', { name: 'Übungsinformationen speichern' }).click();
  await expect.poll(() => material.notes).toBe('Hinweis nach Verwendung');
  // Escape is ignored until the save has finished
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(level).toBeHidden({ timeout: 500 });
  }).toPass();

  await page.getByRole('button', { name: 'Übungsstufe duplizieren P5' }).click();
  const duplicate = page.getByRole('dialog', { name: 'Übungsstufe duplizieren' });
  await expect(duplicate.getByLabel('Übungsstufe')).toHaveValue('P5 (Kopie)');
  await page.screenshot({ path: test.info().outputPath('duplicate-level.png') });
  await duplicate.getByRole('button', { name: 'Duplizieren' }).click();
  await expect(level.getByLabel('Übungsstufe', { exact: true })).toHaveValue('P5 (Kopie)');
  await expect(level.getByLabel('Übungsstufe', { exact: true })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(level).toBeHidden();
  await page.getByRole('button', { name: 'Programme verwalten' }).click();
  await expect(programDialog.getByRole('button', { name: 'Programm duplizieren P 2019 korrigiert' })).toBeEnabled();
  await page.screenshot({ path: test.info().outputPath('programs.png') });
});
