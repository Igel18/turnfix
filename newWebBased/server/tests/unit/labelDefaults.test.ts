import express from 'express';
import request from 'supertest';

const mockLoadConfig = jest.fn();
const mockSaveConfig = jest.fn();
jest.mock('../../src/utils/configurationUtils', () => ({
  loadConfig: (...args: unknown[]) => mockLoadConfig(...args),
  saveConfig: (...args: unknown[]) => mockSaveConfig(...args),
  getDefaultConfig: jest.fn(),
}));
jest.mock('../../src/lib/prisma', () => ({ getCurrentDatabaseName: jest.fn() }));
jest.mock('../../src/routes/configurationSeeding', () => require('express').Router());
jest.mock('../../src/routes/configurationDatabase', () => require('express').Router());
jest.mock('../../src/middleware/authBypass', () => ({
  authenticateToken: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import configurationRouter from '../../src/routes/configuration';

const app = express();
app.use(express.json());
app.use('/configuration', configurationRouter);

const layout = {
  rows: 7, columns: 2, width: 99.1, height: 38.1,
  marginTop: 15.15, marginBottom: 15.15, marginLeft: 4.65, marginRight: 4.65,
  gapX: 0, gapY: 0, offsetX: 0, offsetY: 0, showBorders: false,
};
const config = () => ({
  database: { db_host: 'localhost', db_name: 'turnfix' },
  printing: { default_page_size: 'A4', label_rows: 16, label_width: 48.5 },
  application: { server_port: 3001 },
});

describe('label defaults', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLoadConfig.mockImplementation(async () => config());
    mockSaveConfig.mockResolvedValue({});
  });

  it('updates only label defaults without reconnecting the database', async () => {
    await request(app).put('/configuration/label-defaults').send(layout).expect(200);
    expect(mockSaveConfig).toHaveBeenCalledWith(expect.objectContaining({
      database: config().database,
      application: config().application,
      printing: expect.objectContaining({ default_page_size: 'A4', label_rows: 7, label_width: 99.1 }),
    }), { reconfigureDatabase: false });
  });

  it.each([{ ...layout, rows: 20 }, { ...layout, offsetX: 1 }])('rejects invalid defaults', async invalid => {
    await request(app).put('/configuration/label-defaults').send(invalid).expect(400);
    expect(mockSaveConfig).not.toHaveBeenCalled();
  });

  it('preserves current label defaults when saving other configuration', async () => {
    await request(app).post('/configuration/save').send({
      database: config().database,
      printing: { default_page_size: 'Letter' },
    }).expect(200);
    expect(mockSaveConfig).toHaveBeenCalledWith(expect.objectContaining({
      printing: expect.objectContaining({ default_page_size: 'Letter', label_rows: 16, label_width: 48.5 }),
    }));
  });

  it('does not save or report success when existing settings cannot be loaded', async () => {
    mockLoadConfig.mockRejectedValue(new Error('unavailable'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await request(app).post('/configuration/save').send({
      database: config().database, printing: { default_page_size: 'A4' },
    }).expect(500);
    expect(mockSaveConfig).not.toHaveBeenCalled();
  });
});
