import {
  buildGymnetResultsServiceUrl,
  getGymnetDuplicateWarning,
  loadGymnetEventIdMapping,
  saveGymnetEventIdMapping,
} from '../../src/utils/gymnetEventIdStore';
import { findDuplicateImportEventIds, findImportEventId, saveImportEventId } from '../../src/utils/importEventIdStore';

jest.mock('../../src/utils/importEventIdStore', () => ({
  findDuplicateImportEventIds: jest.fn(),
  findImportEventId: jest.fn(),
  saveImportEventId: jest.fn(),
}));

const metadata = { evName: 'Event', evStart: '2026-05-01', evStop: '2026-05-02' };
const timestamp = new Date('2026-01-01T00:00:00.000Z');
const record = {
  int_veranstaltungen_import_idsid: 1,
  int_veranstaltungenid: 1,
  var_quelle: 'gymnet',
  var_import_id: '123',
  dat_aktualisiert: timestamp,
  js_metadaten: metadata,
};

describe('GymNet event ID store', () => {
  it('saves and restores all metadata', async () => {
    jest.mocked(saveImportEventId).mockResolvedValueOnce(record);
    const saved = await saveGymnetEventIdMapping(1, { gymnetEventId: '123', ...metadata });
    expect(saveImportEventId).toHaveBeenCalledWith(1, 'gymnet', '123', metadata);
    jest.mocked(findImportEventId).mockResolvedValueOnce(record);
    expect(await loadGymnetEventIdMapping(1)).toEqual(saved);
  });

  it('returns null if absent and propagates database failures', async () => {
    jest.mocked(findImportEventId).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('database unavailable'));
    expect(await loadGymnetEventIdMapping(1)).toBeNull();
    await expect(loadGymnetEventIdMapping(1)).rejects.toThrow('database unavailable');
  });

  it('warns only when other events use the same source and ID', async () => {
    jest.mocked(findDuplicateImportEventIds).mockResolvedValueOnce([{ int_veranstaltungenid: 42 }]).mockResolvedValueOnce([]);
    expect(await getGymnetDuplicateWarning(1, '123')).toContain('42');
    expect(findDuplicateImportEventIds).toHaveBeenCalledWith(1, 'gymnet', '123');
    expect(await getGymnetDuplicateWarning(1, '123')).toBeNull();
  });

  it('encodes the results service URL', () => {
    expect(buildGymnetResultsServiceUrl('abc def')).toBe('https://m.ergebnisse.dtb-gymnet.de/index.php?eventID=abc%20def');
  });
});
