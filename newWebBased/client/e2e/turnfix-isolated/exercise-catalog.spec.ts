import { expect, test } from '@playwright/test';

test('creates a program and exercise for a discipline and assigns it to a competition', async ({ page }) => {
  const origin = `http://127.0.0.1:${Number(process.env.TURNFIX_CLIENT_E2E_PORT || 41750)}`;
  const programs: { id: number; name: string; used: boolean }[] = [];
  const exercises: { id: number; disciplineId: number; level: string; maxScore: number | null; used: boolean; images: { id: number; name: string }[] }[] = [];
  let material: { version: number; notes: string | null; errors: string | null; description: string | null; attachments: { id: number; kind: string; name: string; contentType: string }[] } = {
    version: 0, notes: null, errors: null, description: null, attachments: [],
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
    } else if (url.pathname === '/api/exercise-catalog/programs/1/exercises' && request.method() === 'GET') response = exercises;
    else if (url.pathname === '/api/exercise-catalog/programs/1/exercises' && request.method() === 'POST') {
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
    else if (url.pathname === '/api/areas') response = [];
    else return route.fulfill({ status: 404, json: { error: `Unexpected request ${request.method()} ${url.pathname}` } });
    return route.fulfill({ json: response });
  });
  await page.addInitScript(() => localStorage.setItem('turnfix-selected-event', JSON.stringify({ int_eventid: 1, var_eventname: 'Test-Cup' })));
  await page.goto('/disciplines');
  await page.getByRole('button', { name: 'Übungskatalog Boden' }).click();
  const catalog = page.getByRole('dialog', { name: 'Übungskatalog: Boden' });
  await catalog.getByLabel('Neues Programm').fill('P 2019');
  await catalog.getByRole('button', { name: 'Programm anlegen' }).click();
  await expect(catalog.getByRole('combobox', { name: 'Programm', exact: true })).toHaveValue('1');
  await catalog.getByLabel('Übungsstufe').fill('P5');
  await catalog.getByLabel('Maximalpunktzahl (optional)').fill('10');
  await catalog.getByRole('button', { name: 'Übungsstufe anlegen' }).click();
  await expect(catalog.getByRole('heading', { name: /P5/ })).toBeVisible();
  expect(exercises[0]).toMatchObject({ disciplineId: 7, level: 'P5', maxScore: 10 });
  await catalog.getByRole('button', { name: 'Übungsstufe bearbeiten P5' }).click();
  await catalog.getByLabel('Maximalpunktzahl (optional)').fill('11');
  await catalog.getByRole('button', { name: 'Übungsstufe speichern' }).click();
  await expect.poll(() => exercises[0].maxScore).toBe(11);
  await catalog.getByLabel('Programmname ändern').fill('P 2019 korrigiert');
  await catalog.getByRole('button', { name: 'Programmname speichern' }).click();
  await expect.poll(() => programs[0].name).toBe('P 2019 korrigiert');
  await catalog.getByRole('button', { name: 'Übungsinformationen bearbeiten P5' }).click();
  await catalog.getByLabel('Allgemeine Hinweise').fill('Eigener Hinweis');
  page.once('dialog', dialog => dialog.dismiss());
  await catalog.getByRole('button', { name: 'Schließen' }).click();
  await expect(catalog.getByLabel('Allgemeine Hinweise')).toHaveValue('Eigener Hinweis');
  await catalog.getByLabel('Fehlerkategorien').fill('Eigene Fehlerkategorien');
  await catalog.getByLabel('Übungsbeschreibung').fill('Eigener Ablauf');
  await catalog.getByRole('button', { name: 'Übungsinformationen speichern' }).click();
  await expect.poll(() => material.description).toBe('Eigener Ablauf');
  const pdf = { name: 'kopf.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') };
  await catalog.getByLabel('Wertungskopf hinzufügen', { exact: false }).setInputFiles(pdf);
  await expect(catalog.getByRole('link', { name: 'kopf.pdf' })).toBeVisible();
  await catalog.getByLabel('Übungsdokument hinzufügen', { exact: false }).setInputFiles({ ...pdf, name: 'ablauf.pdf' });
  await expect(catalog.getByRole('link', { name: 'ablauf.pdf' })).toBeVisible();
  page.once('dialog', dialog => dialog.accept());
  await catalog.getByRole('button', { name: 'Anhang löschen ablauf.pdf' }).click();
  await expect(catalog.getByRole('link', { name: 'ablauf.pdf' })).toHaveCount(0);
  await page.goto('/competitions?eventId=1');
  await page.getByRole('button', { name: 'Übungsprogramme zuordnen WK' }).click();
  const assignment = page.getByRole('dialog', { name: 'Übungsprogramme zuordnen: WK' });
  await assignment.getByRole('combobox', { name: 'Boden' }).selectOption('1');
  await assignment.getByRole('button', { name: 'Programm speichern für Boden' }).click();
  await expect.poll(() => assigned).toBe(1);
  await page.goto('/disciplines');
  await page.getByRole('button', { name: 'Übungskatalog Boden' }).click();
  await catalog.getByRole('combobox', { name: 'Programm', exact: true }).selectOption('1');
  await expect(catalog.getByText('Dieses Programm wurde bereits zugeordnet', { exact: false })).toBeVisible();
  await expect(catalog.getByText('Diese Übungsstufe wurde bereits ausgewählt', { exact: false })).toBeVisible();
  await catalog.getByRole('button', { name: 'Übungsinformationen bearbeiten P5' }).click();
  await expect(catalog.getByLabel('Allgemeine Hinweise')).toHaveValue('Eigener Hinweis');
  await catalog.getByLabel('Allgemeine Hinweise').fill('Hinweis nach Verwendung');
  await catalog.getByRole('button', { name: 'Übungsinformationen speichern' }).click();
  await expect.poll(() => material.notes).toBe('Hinweis nach Verwendung');
});
