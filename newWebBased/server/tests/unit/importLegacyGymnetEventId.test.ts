import fs from 'fs';
import prisma, { getCurrentDatabaseName } from '../../src/lib/prisma';
import { findDuplicateImportEventIds, findImportEventId } from '../../src/utils/importEventIdStore';
import { importLegacyGymnetEventId } from '../../src/scripts/importLegacyGymnetEventId';

jest.mock('../../src/lib/prisma', () => ({
  __esModule: true,
  default: {
    tfx_veranstaltungen: { findUnique: jest.fn() },
    tfx_veranstaltungen_import_ids: { create: jest.fn() },
  },
  getCurrentDatabaseName: jest.fn(),
}));
jest.mock('../../src/utils/importEventIdStore', () => ({
  findImportEventId: jest.fn(),
  findDuplicateImportEventIds: jest.fn(),
  saveImportEventId: jest.fn(),
}));

const legacy = {
  gymnetEventId: '123',
  evName: 'Event',
  evStart: '2026-01-01',
  evStop: '2026-01-02',
  updatedAt: '2026-02-01T00:00:00.000Z',
};
const target = 'localhost:5432/testdb?schema=public';

describe('legacy GymNet mapping import', () => {
  const originalUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/testdb';
    jest.spyOn(fs, 'readFileSync').mockReturnValue(JSON.stringify(legacy));
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.mocked(getCurrentDatabaseName).mockResolvedValue('testdb');
    jest.mocked(prisma.tfx_veranstaltungen.findUnique).mockResolvedValue({ int_veranstaltungenid: 42, var_name: 'Event' } as never);
    jest.mocked(findImportEventId).mockResolvedValue(null);
    jest.mocked(findDuplicateImportEventIds).mockResolvedValue([]);
  });

  afterEach(() => {
    process.env.DATABASE_URL = originalUrl;
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('only previews unless explicitly confirmed', async () => {
    await importLegacyGymnetEventId(['--event', '42']);
    expect(prisma.tfx_veranstaltungen_import_ids.create).not.toHaveBeenCalled();
    await expect(importLegacyGymnetEventId(['--event', '42', '--apply', '--confirm-target', 'wrong']))
      .rejects.toThrow('Datenbankziel');
    expect(prisma.tfx_veranstaltungen_import_ids.create).not.toHaveBeenCalled();
  });

  it('preserves metadata and timestamp, without overwriting an existing mapping', async () => {
    const args = ['--event', '42', '--apply', '--confirm-target', target];
    await importLegacyGymnetEventId(args);
    expect(prisma.tfx_veranstaltungen_import_ids.create).toHaveBeenCalledWith({
      data: {
        int_veranstaltungenid: 42, var_quelle: 'gymnet', var_import_id: '123',
        js_metadaten: { evName: legacy.evName, evStart: legacy.evStart, evStop: legacy.evStop },
        dat_aktualisiert: new Date(legacy.updatedAt),
      },
    });
    jest.mocked(findImportEventId).mockResolvedValueOnce({} as never);
    await expect(importLegacyGymnetEventId(args)).rejects.toThrow('bereits eine GymNet-Zuordnung');
    expect(prisma.tfx_veranstaltungen_import_ids.create).toHaveBeenCalledTimes(1);
  });
});
