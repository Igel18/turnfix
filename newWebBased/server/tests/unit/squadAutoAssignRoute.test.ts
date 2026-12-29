import express from 'express';
import request from 'supertest';

const mockDb = {
  $queryRawUnsafe: jest.fn(),
  $transaction: jest.fn(),
  $executeRawUnsafe: jest.fn(),
  tfx_riegen: { upsert: jest.fn(), findMany: jest.fn() },
};

jest.mock('../../src/lib/prisma', () => ({ __esModule: true, default: mockDb }));
const router = (require('../../src/routes/squadAutoAssign') as typeof import('../../src/routes/squadAutoAssign')).default;

const app = express();
app.use(express.json());
app.use('/squad-management', router);

describe('automatic squad assignment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDb.$transaction.mockImplementation(callback => callback(mockDb));
    mockDb.$executeRawUnsafe.mockResolvedValue(1);
    mockDb.tfx_riegen.upsert.mockResolvedValue({});
  });

  it('generates full color names and unique names after the palette repeats', async () => {
    mockDb.$queryRawUnsafe.mockResolvedValue(Array.from({ length: 42 }, (_, index) => ({
      int_teilnehmerid: index + 1, var_vorname: 'A', var_nachname: 'B',
      int_vereineid: 1, int_geschlecht: 1, dat_geburtstag: null, verein_name: 'Club',
    })));
    const response = await request(app).post('/squad-management/auto-assign/generate').send({
      eventId: 1, maxParticipantsPerSquad: 2, numberOfProposals: 1,
      keepClubsTogether: false, namingPrefix: 'gender',
    }).expect(200);
    const squads = response.body.proposals[0].squads;
    expect(squads).toHaveLength(21);
    expect(squads.map((squad: { name: string }) => squad.name)).toContain('mSchwarz');
    expect(new Set(squads.map((squad: { name: string }) => squad.name)).size).toBe(21);
    expect(squads[0]).toMatchObject({ colorName: 'Rot', backgroundColor: '#ff0000', textColor: '#ffffff' });
  });

  it('stores proposed colors for new squads without overwriting existing squad properties', async () => {
    await request(app).post('/squad-management/auto-assign/apply').send({
      eventId: 1, clearExisting: false,
      squads: [{ name: 'mSchwarz', participantIds: [9], backgroundColor: '#000000', textColor: '#ffffff' }],
    }).expect(200);
    expect(mockDb.tfx_riegen.upsert).toHaveBeenCalledWith({
      where: { int_veranstaltungenid_var_name: { int_veranstaltungenid: 1, var_name: 'mSchwarz' } },
      create: { int_veranstaltungenid: 1, var_name: 'mSchwarz', var_hintergrundfarbe: '#000000', var_schriftfarbe: '#ffffff' },
      update: {},
    });
  });

  it('does not truncate or duplicate generated pause names', async () => {
    mockDb.$queryRawUnsafe.mockResolvedValue([
      { int_teilnehmerid: 1, var_vorname: 'A', var_nachname: 'B', int_vereineid: 1, int_geschlecht: 1 },
    ]);
    const response = await request(app).post('/squad-management/auto-assign/generate').send({
      eventId: 1, breakCount: 10, numberOfProposals: 1,
    }).expect(200);
    const names = response.body.proposals[0].squads.filter((squad: { isBreak: boolean }) => squad.isBreak)
      .map((squad: { name: string }) => squad.name);
    expect(names).toContain('Paus10');
    expect(new Set(names).size).toBe(10);
  });

  it('rejects invalid submitted colors', async () => {
    await request(app).post('/squad-management/auto-assign/apply').send({
      eventId: 1, squads: [{ name: 'R1', participantIds: [9], backgroundColor: 'red' }],
    }).expect(400);
    expect(mockDb.$transaction).not.toHaveBeenCalled();
  });
});
