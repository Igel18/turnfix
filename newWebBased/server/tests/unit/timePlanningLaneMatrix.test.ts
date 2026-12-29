import express from 'express';
import request from 'supertest';

const mockDb = {
  $transaction: jest.fn(),
  tfx_wertungen: { findMany: jest.fn() },
  tfx_riegen_x_disziplinen: { findMany: jest.fn(), deleteMany: jest.fn(), create: jest.fn() },
  tfx_status: { findFirst: jest.fn() },
};

jest.mock('../../src/lib/prisma', () => ({ __esModule: true, default: mockDb }));
jest.mock('../../src/middleware/authBypass', () => ({
  authenticateToken: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
const router = (require('../../src/routes/timePlanningMatrix') as typeof import('../../src/routes/timePlanningMatrix')).default;
const app = express();
app.use(express.json());
app.use('/time-planning', router);

const competition = (id: number, lane: number, squad: string) => ({
  var_riege: squad,
  tfx_wettkaempfe: {
    int_wettkaempfeid: id,
    int_durchgang: 1,
    int_bahn: lane,
    var_name: `WK ${id}`,
    var_nummer: String(id),
    tfx_wettkaempfe_x_disziplinen: [{ int_disziplinenid: 10 }],
  },
});
const row = (id: number, squad: string) => ({
  int_riegen_x_disziplinenid: id,
  int_disziplinenid: 10,
  int_runde: 1,
  var_riege: squad,
  int_statusid: 1,
  bol_erstes_geraet: false,
});
const base = { eventId: 1, disciplineId: 10, round: 1, session: 1, lane: 1 };

describe('lane-specific matrix changes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDb.$transaction.mockImplementation(callback => callback(mockDb));
    mockDb.tfx_wertungen.findMany.mockResolvedValue([
      competition(1, 1, 'Rot'), competition(2, 2, 'Blau'),
      competition(3, 1, 'Gelb'),
    ]);
    mockDb.tfx_riegen_x_disziplinen.findMany.mockResolvedValue([row(1, 'Rot'), row(2, 'Blau')]);
    mockDb.tfx_status.findFirst.mockResolvedValue({ int_statusid: 1 });
    mockDb.tfx_riegen_x_disziplinen.deleteMany.mockResolvedValue({ count: 1 });
    mockDb.tfx_riegen_x_disziplinen.create.mockResolvedValue({});
  });

  it('replaces only the selected lane and leaves the other squad intact', async () => {
    await request(app).put('/time-planning/matrix/lane-cell')
      .send({ ...base, previousSquadName: 'Rot', squadName: 'Gelb' }).expect(200);
    expect(mockDb.tfx_riegen_x_disziplinen.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ var_riege: 'Rot' }) }),
    );
    expect(mockDb.tfx_riegen_x_disziplinen.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ var_riege: 'Gelb' }) }),
    );
  });

  it('rejects a stale cell and does not delete anything', async () => {
    await request(app).put('/time-planning/matrix/lane-cell')
      .send({ ...base, previousSquadName: '', squadName: 'Gelb' }).expect(409);
    expect(mockDb.tfx_riegen_x_disziplinen.deleteMany).not.toHaveBeenCalled();
  });

  it('rejects a coupled assignment if its other lane is occupied', async () => {
    mockDb.tfx_wertungen.findMany.mockResolvedValue([
      competition(1, 1, 'Rot'), competition(2, 2, 'Blau'),
      competition(3, 1, 'Gelb'), competition(4, 2, 'Gelb'),
    ]);
    await request(app).put('/time-planning/matrix/lane-cell')
      .send({ ...base, previousSquadName: 'Rot', squadName: 'Gelb' }).expect(409);
    expect(mockDb.tfx_riegen_x_disziplinen.deleteMany).not.toHaveBeenCalled();
  });

  it('does not discard a status that has already progressed', async () => {
    mockDb.tfx_riegen_x_disziplinen.findMany.mockResolvedValue([{ ...row(1, 'Rot'), int_statusid: 5 }]);
    await request(app).put('/time-planning/matrix/lane-cell')
      .send({ ...base, previousSquadName: 'Rot', squadName: '' }).expect(409)
      .expect(({ body }) => expect(body.code).toBe('STATUS_IN_USE'));
    expect(mockDb.tfx_riegen_x_disziplinen.deleteMany).not.toHaveBeenCalled();
  });

  it('does not discard a start device marker', async () => {
    mockDb.tfx_riegen_x_disziplinen.findMany.mockResolvedValue([{ ...row(1, 'Rot'), bol_erstes_geraet: true }]);
    await request(app).put('/time-planning/matrix/lane-cell')
      .send({ ...base, previousSquadName: 'Rot', squadName: '' }).expect(409)
      .expect(({ body }) => expect(body.code).toBe('START_DEVICE_IN_USE'));
    expect(mockDb.tfx_riegen_x_disziplinen.deleteMany).not.toHaveBeenCalled();
  });

  it('refuses to create a row whose session cannot be inferred', async () => {
    mockDb.tfx_wertungen.findMany.mockResolvedValue([
      competition(1, 1, 'Rot'),
      { ...competition(2, 1, 'Rot'), tfx_wettkaempfe: { ...competition(2, 1, 'Rot').tfx_wettkaempfe, int_durchgang: 2 } },
    ]);
    mockDb.tfx_riegen_x_disziplinen.findMany.mockResolvedValue([]);
    await request(app).put('/time-planning/matrix/lane-cell')
      .send({ ...base, previousSquadName: '', squadName: 'Rot' }).expect(409)
      .expect(({ body }) => expect(body.code).toBe('AMBIGUOUS_SESSION'));
    expect(mockDb.tfx_riegen_x_disziplinen.create).not.toHaveBeenCalled();
  });

  it('refuses to remove the only assignment anchoring a session', async () => {
    mockDb.tfx_wertungen.findMany.mockResolvedValue([
      competition(1, 1, 'Rot'), competition(2, 2, 'Blau'),
      { ...competition(3, 1, 'Rot'), tfx_wettkaempfe: { ...competition(3, 1, 'Rot').tfx_wettkaempfe, int_durchgang: 2 } },
    ]);
    await request(app).put('/time-planning/matrix/lane-cell')
      .send({ ...base, lane: 2, previousSquadName: 'Blau', squadName: '' }).expect(409)
      .expect(({ body }) => expect(body.code).toBe('AMBIGUOUS_SESSION'));
    expect(mockDb.tfx_riegen_x_disziplinen.deleteMany).not.toHaveBeenCalled();
  });
});
