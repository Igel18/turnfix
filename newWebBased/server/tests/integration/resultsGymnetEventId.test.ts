import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import * as XLSX from 'xlsx';
import { TestUtils } from '../utils/testUtils';
import resultsGymnetEventIdRoutes from '../../src/routes/resultsGymnetEventId';
import * as gymnetStore from '../../src/utils/gymnetEventIdStore';

jest.mock('../../src/utils/gymnetEventIdStore', () => ({
  __esModule: true,
  ...jest.requireActual('../../src/utils/gymnetEventIdStore'),
}));

const app = express();
app.use(express.json());
app.use('/api/results', resultsGymnetEventIdRoutes);

describe('resultsGymnetEventId router', () => {
  let event: any;

  beforeAll(() => {
    TestUtils.getPrisma();
  });

  afterAll(async () => {
    await TestUtils.cleanup();
    await TestUtils.disconnect();
  });

  beforeEach(async () => {
    event = await TestUtils.createTestEvent({ name: `GymNet mapping ${Date.now()}` });
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await TestUtils.cleanupCreatedRecords();
  });

  function standardExport(rows: string[][]): Buffer {
    const worksheet = XLSX.utils.aoa_to_sheet([['evName', 'evStart', 'evStop', 'evID'], ...rows]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Meldungen');
    return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  }

  it('imports a Standardexport, exposes the service URL, and reads the mapping back', async () => {
    const upload = standardExport([['Test event', '2026-05-01', '2026-05-02', '654321']]);
    const imported = await request(app)
      .post(`/api/results/gymnet-event-id/${event.int_veranstaltungenid}`)
      .attach('xlsFile', upload, { filename: 'Standardexport.xlsx' })
      .expect(200);

    expect(imported.body.mapping.gymnetEventId).toBe('654321');
    expect(imported.body.resultsServiceUrl).toContain('eventID=654321');
    expect(imported.body.warning).toBeNull();

    const loaded = await request(app)
      .get(`/api/results/gymnet-event-id/${event.int_veranstaltungenid}`)
      .expect(200);
    expect(loaded.body.mapping).toEqual(imported.body.mapping);
  });

  it('keeps sources separate and warns about duplicate GymNet IDs on save and load', async () => {
    const otherEvent = await TestUtils.createTestEvent({ name: 'Another event' });
    const prisma = TestUtils.getPrisma();
    await prisma.tfx_veranstaltungen_import_ids.create({
      data: { int_veranstaltungenid: event.int_veranstaltungenid, var_quelle: 'other', var_import_id: '123' },
    });
    await request(app).put(`/api/results/gymnet-event-id/${event.int_veranstaltungenid}`)
      .send({ gymnetEventId: '123', evName: 'First' }).expect(200);
    const duplicate = await request(app).put(`/api/results/gymnet-event-id/${otherEvent.int_veranstaltungenid}`)
      .send({ gymnetEventId: '123', evName: 'Second' }).expect(200);
    expect(duplicate.body.warning).toContain(String(event.int_veranstaltungenid));
    const loaded = await request(app).get(`/api/results/gymnet-event-id/${event.int_veranstaltungenid}`).expect(200);
    expect(loaded.body.warning).toContain(String(otherEvent.int_veranstaltungenid));
    await request(app).put(`/api/results/gymnet-event-id/${event.int_veranstaltungenid}`)
      .send({ gymnetEventId: '456', evName: 'Updated' }).expect(200);
    expect((await request(app).get(`/api/results/gymnet-event-id/${otherEvent.int_veranstaltungenid}`)).body.warning).toBeNull();
    expect(await prisma.tfx_veranstaltungen_import_ids.count({
      where: { int_veranstaltungenid: event.int_veranstaltungenid },
    })).toBe(2);
  });

  it('rejects invalid and nonexistent events', async () => {
    await request(app).put('/api/results/gymnet-event-id/9999999999').send({ gymnetEventId: '123' }).expect(400);
    await request(app).put('/api/results/gymnet-event-id/2147483647').send({ gymnetEventId: '123' }).expect(404);
    await request(app).get(`/api/results/gymnet-event-id/${event.int_veranstaltungenid}`).expect(404);
  });

  it('does not warn when the same ID belongs only to another source', async () => {
    const otherEvent = await TestUtils.createTestEvent({ name: 'Another source' });
    await TestUtils.getPrisma().tfx_veranstaltungen_import_ids.create({
      data: { int_veranstaltungenid: otherEvent.int_veranstaltungenid, var_quelle: 'other', var_import_id: '123' },
    });
    const response = await request(app).put(`/api/results/gymnet-event-id/${event.int_veranstaltungenid}`)
      .send({ gymnetEventId: '123' }).expect(200);
    expect(response.body.warning).toBeNull();
  });

  it('reports database failures instead of treating them as missing mappings', async () => {
    jest.spyOn(gymnetStore, 'loadGymnetEventIdMapping').mockRejectedValueOnce(new Error('database unavailable'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await request(app).get(`/api/results/gymnet-event-id/${event.int_veranstaltungenid}`).expect(500);
    expect(console.error).toHaveBeenCalled();
  });

  it('accepts a pre-parsed mapping and validates event ids and required values', async () => {
    await request(app)
      .put(`/api/results/gymnet-event-id/${event.int_veranstaltungenid}`)
      .send({ gymnetEventId: '123456', evName: 'Imported Event' })
      .expect(200);

    await request(app)
      .get('/api/results/gymnet-event-id/not-a-number')
      .expect(400);
    await request(app)
      .put(`/api/results/gymnet-event-id/${event.int_veranstaltungenid}`)
      .send({ evName: 'Missing ID' })
      .expect(400);
  });
});
