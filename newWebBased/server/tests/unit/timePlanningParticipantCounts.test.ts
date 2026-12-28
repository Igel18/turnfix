import express from 'express';
import request from 'supertest';

const mockDb = {
  tfx_wettkaempfe: { findMany: jest.fn() },
  tfx_wettkaempfe_x_disziplinen: { groupBy: jest.fn() },
  tfx_riegen_x_disziplinen: { findMany: jest.fn() },
  tfx_disziplinen: { findMany: jest.fn() },
  tfx_status: { findMany: jest.fn() },
  tfx_wertungen: { findMany: jest.fn() },
  tfx_startreihenfolge: { findMany: jest.fn() },
  $queryRawUnsafe: jest.fn(),
};

jest.mock('../../src/lib/prisma', () => ({ __esModule: true, default: mockDb }));
import router from '../../src/routes/timePlanningOverview';

const app = express();
app.use('/time-planning', router);

it('returns distinct participant identities per competition without requiring squad assignment', async () => {
  mockDb.tfx_wettkaempfe.findMany.mockResolvedValue([
    {
      int_wettkaempfeid: 1, var_name: 'A', var_nummer: '1', int_durchgang: 1,
      int_bahn: 1, tim_startzeit: null, tim_einturnen: null,
      tfx_veranstaltungen: { dat_von: null }, _count: { tfx_wertungen: 4 },
      tfx_wertungen: [
        { int_teilnehmerid: 1, var_riege: null }, { int_teilnehmerid: 1, var_riege: null },
        { int_teilnehmerid: 2, var_riege: 'Blau' }, { int_teilnehmerid: null, var_riege: 'Blau' },
      ],
    },
    {
      int_wettkaempfeid: 2, var_name: 'B', var_nummer: '2', int_durchgang: 1,
      int_bahn: 2, tim_startzeit: null, tim_einturnen: null,
      tfx_veranstaltungen: { dat_von: null }, _count: { tfx_wertungen: 2 },
      tfx_wertungen: [{ int_teilnehmerid: 2, var_riege: 'Blau' }, { int_teilnehmerid: 3, var_riege: 'Rot' }],
    },
  ]);
  mockDb.tfx_wettkaempfe_x_disziplinen.groupBy.mockResolvedValue([]);
  mockDb.tfx_riegen_x_disziplinen.findMany.mockResolvedValue([]);
  mockDb.tfx_disziplinen.findMany.mockResolvedValue([]);
  mockDb.tfx_status.findMany.mockResolvedValue([]);
  mockDb.tfx_wertungen.findMany.mockResolvedValue([]);
  mockDb.tfx_startreihenfolge.findMany.mockResolvedValue([]);
  mockDb.$queryRawUnsafe.mockResolvedValue([]);

  const response = await request(app).get('/time-planning').query({ eventId: 7 }).expect(200);
  expect(response.body.competitions.map((c: { participantIds: number[] }) => c.participantIds))
    .toEqual([[1, 2], [2, 3]]);
  expect(response.body.competitions.map((c: { participantIdsBySquad: Record<string, number[]> }) => c.participantIdsBySquad))
    .toEqual([{ Blau: [2] }, { Blau: [2], Rot: [3] }]);
  expect(mockDb.tfx_wettkaempfe.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { int_veranstaltungenid: 7 },
    select: expect.objectContaining({ tfx_wertungen: { select: { int_teilnehmerid: true, var_riege: true } } }),
  }));
});
