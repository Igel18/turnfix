import prisma, { getCurrentDatabaseName } from '../../src/lib/prisma';
import { loadMappingProfile } from '../../src/utils/gymnetMapping';
import { importLegacyGymnetDisciplineMappings } from '../../src/scripts/importLegacyGymnetDisciplineMappings';

jest.mock('../../src/lib/prisma', () => {
  const client = {
    tfx_disziplinen: { findMany: jest.fn(), findUnique: jest.fn() },
    tfx_disziplinen_import_ids: { findMany: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(),
  };
  client.$transaction.mockImplementation(callback => callback(client));
  return { __esModule: true, default: client, getCurrentDatabaseName: jest.fn() };
});
jest.mock('../../src/utils/gymnetMapping', () => ({ loadMappingProfile: jest.fn() }));

describe('legacy GymNet discipline mapping import', () => {
  const originalUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/testdb';
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.mocked(getCurrentDatabaseName).mockResolvedValue('testdb');
    jest.mocked(loadMappingProfile).mockReturnValue({
      profile: 'preset',
      byWedDisId: { '1731': { id: 1, name: 'Sprung' }, '1732': { id: 2, name: 'Other' } },
      byWedDisNr: { '160': { id: 1, name: 'Sprung' } },
    });
    jest.mocked(prisma.tfx_disziplinen.findMany).mockResolvedValue([
      { int_disziplinenid: 1, var_name: 'Sprung' }, { int_disziplinenid: 2, var_name: 'Mismatch' },
    ] as never);
    jest.mocked(prisma.tfx_disziplinen.findUnique).mockResolvedValue({ int_disziplinenid: 1, var_name: 'Sprung' } as never);
    jest.mocked(prisma.tfx_disziplinen_import_ids.findMany).mockResolvedValue([
      { var_typ: 'wedDisNr', var_import_id: '160', int_disziplinenid: 3 },
    ] as never);
  });

  afterEach(() => {
    process.env.DATABASE_URL = originalUrl;
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('only previews unless database target and profile are both confirmed', async () => {
    await importLegacyGymnetDisciplineMappings(['--profile', 'preset']);
    await expect(importLegacyGymnetDisciplineMappings(['--profile', 'preset', '--apply']))
      .rejects.toThrow('ausdrücklich bestätigt');
    expect(prisma.tfx_disziplinen_import_ids.create).not.toHaveBeenCalled();
  });

  it('imports only name-verified, unassigned entries', async () => {
    await importLegacyGymnetDisciplineMappings(['--profile', 'preset']);
    const preview = JSON.parse(jest.mocked(console.log).mock.calls[0][0] as string).preview as string;
    await importLegacyGymnetDisciplineMappings([
      '--profile', 'preset', '--apply', '--confirm-profile', 'preset',
      '--confirm-target', 'localhost:5432/testdb?schema=public', '--confirm-preview', preview,
    ]);
    expect(prisma.tfx_disziplinen_import_ids.create).toHaveBeenCalledTimes(1);
    expect(prisma.tfx_disziplinen_import_ids.create).toHaveBeenCalledWith({
      data: { int_disziplinenid: 1, var_quelle: 'gymnet', var_typ: 'wedDisID', var_import_id: '1731' },
    });
  });

  it('refuses to apply a changed preview', async () => {
    await importLegacyGymnetDisciplineMappings(['--profile', 'preset']);
    const preview = JSON.parse(jest.mocked(console.log).mock.calls[0][0] as string).preview as string;
    jest.mocked(prisma.tfx_disziplinen_import_ids.findMany).mockResolvedValueOnce([]);
    await expect(importLegacyGymnetDisciplineMappings([
      '--profile', 'preset', '--apply', '--confirm-profile', 'preset',
      '--confirm-target', 'localhost:5432/testdb?schema=public', '--confirm-preview', preview,
    ])).rejects.toThrow('unveränderte Vorschau');
    expect(prisma.tfx_disziplinen_import_ids.create).not.toHaveBeenCalled();
  });
});
